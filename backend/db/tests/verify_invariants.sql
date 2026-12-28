-- Akhanda AI — V2.4.6 Invariant Smoke Test (Run inside rolled-back transaction)
-- Usage: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/db/tests/verify_invariants.sql
-- Covers: INV-01 (revisions & pointer CAS), INV-03 (3-party SoD),
--         INV-05 (event/nonce replay & fencing), INV-07 (graph cycle/depth),
--         INV-08 (contiguous tombstone hash chain).

BEGIN;

DO $$
DECLARE
    v_org UUID;
    v_u1 UUID;
    v_u2 UUID;
    v_u3 UUID;
    v_prod UUID;
    v_var RECORD;
    v_rev2 RECORD;
    v_rev2_replay RECORD;
    v_tprod UUID;
    v_tvar UUID;
    v_trev UUID;
    v_pub_req UUID;
    v_job UUID;
    v_evt UUID := pg_catalog.gen_random_uuid();
    v_claim1 RECORD;
    v_claim_conflict RECORD;
    v_t1 RECORD;
    v_t2 RECORD;
    v_t1_replay RECORD;
    v_n1 UUID;
    v_n2 UUID;
    v_raised BOOLEAN;
    v_hash_a CHAR(64) := pg_catalog.repeat('a', 64);
    v_hash_b CHAR(64) := pg_catalog.repeat('b', 64);
    v_subj CHAR(64) := pg_catalog.repeat('c', 64);
BEGIN
    -- Seed fixtures
    INSERT INTO akhanda_data.organizations (name) VALUES ('SmokeTestOrg') RETURNING id INTO v_org;
    INSERT INTO akhanda_data.users (email, name, password_hash, hash_algo, platform_role)
        VALUES ('sub@smoke.local', 'Sub', 'x', 'argon2id', 'user') RETURNING id INTO v_u1;
    INSERT INTO akhanda_data.users (email, name, password_hash, hash_algo, platform_role)
        VALUES ('rev@smoke.local', 'Rev', 'x', 'argon2id', 'admin') RETURNING id INTO v_u2;
    INSERT INTO akhanda_data.users (email, name, password_hash, hash_algo, platform_role)
        VALUES ('app@smoke.local', 'App', 'x', 'argon2id', 'admin') RETURNING id INTO v_u3;

    INSERT INTO akhanda_data.global_products (product_family_id, canonical_name)
        VALUES (pg_catalog.gen_random_uuid(), 'Smoke Biscuit') RETURNING id INTO v_prod;

    -- INV-01: create_variant_with_initial_revision + append_variant_revision + idempotency + stale lock
    SELECT * INTO v_var FROM akhanda_sec.create_variant_with_initial_revision(
        v_prod, 100, 'g', 'pouch', 20.00, 'IN', 'smoke_test', '{"kcal": 500}'::jsonb, v_u1, 'idem-init'
    );
    ASSERT v_var.revision_no = 1 AND v_var.lock_version = 1, 'INV-01 init failed';

    SELECT * INTO v_rev2 FROM akhanda_sec.append_variant_revision(
        v_var.variant_id, 1, 'VERIFIED', 'smoke_test', '{"kcal": 510}'::jsonb, v_u2, 'idem-r2'
    );
    ASSERT v_rev2.revision_no = 2 AND v_rev2.new_lock_version = 2 AND NOT v_rev2.idempotent_replay, 'INV-01 rev2 failed';

    -- Idempotent replay returns same revision without bumping lock_version
    SELECT * INTO v_rev2_replay FROM akhanda_sec.append_variant_revision(
        v_var.variant_id, 1, 'VERIFIED', 'smoke_test', '{"kcal": 510}'::jsonb, v_u2, 'idem-r2'
    );
    ASSERT v_rev2_replay.revision_id = v_rev2.revision_id AND v_rev2_replay.idempotent_replay, 'INV-01 replay failed';

    -- Stale lock version must fail
    v_raised := FALSE;
    BEGIN
        PERFORM * FROM akhanda_sec.append_variant_revision(
            v_var.variant_id, 1, 'VERIFIED', 'smoke_test', '{"kcal": 520}'::jsonb, v_u2, 'idem-stale'
        );
    EXCEPTION WHEN OTHERS THEN
        v_raised := SQLERRM LIKE '%STALE_LOCK_VERSION%';
    END;
    ASSERT v_raised, 'INV-01 stale lock check did not raise';

    -- INV-03: 3-party Separation of Duties (submitter != reviewer != approver)
    INSERT INTO akhanda_data.tenant_products (org_id, product_name) VALUES (v_org, 'TProd') RETURNING id INTO v_tprod;
    INSERT INTO akhanda_data.tenant_variants (org_id, product_id) VALUES (v_org, v_tprod) RETURNING id INTO v_tvar;
    INSERT INTO akhanda_data.tenant_revisions (org_id, variant_id, revision_no, status, created_by)
        VALUES (v_org, v_tvar, 1, 'PRIVATE_DRAFT', v_u1) RETURNING id INTO v_trev;
    INSERT INTO akhanda_data.publication_requests (org_id, tenant_revision_id, state, submitter_id)
        VALUES (v_org, v_trev, 'PRIVATE_DRAFT', v_u1) RETURNING id INTO v_pub_req;

    -- INV-09 fail-closed check: without app.current_org_id, FORCE RLS hides tenant row
    v_raised := FALSE;
    BEGIN
        PERFORM akhanda_sec.transition_publication_request(v_pub_req, 'SUBMIT', v_u1);
    EXCEPTION WHEN OTHERS THEN
        v_raised := SQLERRM LIKE '%PUBLICATION_REQUEST_NOT_FOUND%';
    END;
    ASSERT v_raised, 'INV-09 FORCE RLS did not fail closed without tenant context';

    -- Simulate FastAPI authenticated TCB transaction-local tenant context (C-16)
    PERFORM pg_catalog.set_config('app.current_org_id', v_org::text, true);

    PERFORM akhanda_sec.transition_publication_request(v_pub_req, 'SUBMIT', v_u1);

    -- Self-review must fail
    v_raised := FALSE;
    BEGIN
        PERFORM akhanda_sec.transition_publication_request(v_pub_req, 'REVIEW', v_u1);
    EXCEPTION WHEN OTHERS THEN
        v_raised := SQLERRM LIKE '%SOD_VIOLATION_REVIEWER_EQUALS_SUBMITTER%';
    END;
    ASSERT v_raised, 'INV-03 self-review not blocked';

    PERFORM akhanda_sec.transition_publication_request(v_pub_req, 'REVIEW', v_u2);

    -- Reviewer self-approve must fail
    v_raised := FALSE;
    BEGIN
        PERFORM akhanda_sec.transition_publication_request(v_pub_req, 'APPROVE', v_u2, v_hash_a, v_hash_b, 'bad');
    EXCEPTION WHEN OTHERS THEN
        v_raised := SQLERRM LIKE '%SOD_VIOLATION_APPROVER_EQUALS_REVIEWER%';
    END;
    ASSERT v_raised, 'INV-03 reviewer==approver not blocked';

    PERFORM akhanda_sec.transition_publication_request(v_pub_req, 'APPROVE', v_u3, v_hash_a, v_hash_b, 'ok', v_rev2.revision_id);

    -- INV-05: Event claim, fencing token, and payload conflict rejection
    INSERT INTO akhanda_data.async_jobs (org_id, user_id, job_type) VALUES (v_org, v_u1, 'ocr_parse') RETURNING id INTO v_job;
    SELECT * INTO v_claim1 FROM akhanda_sec.claim_job_and_consume_event(
        v_evt, 'k1', 'nonce-1', v_hash_a, v_job, 'worker-1', 60
    );
    ASSERT v_claim1.outcome = 'CLAIMED' AND v_claim1.fencing_token = 1, 'INV-05 initial claim failed';

    SELECT * INTO v_claim_conflict FROM akhanda_sec.claim_job_and_consume_event(
        v_evt, 'k1', 'nonce-2', v_hash_b, v_job, 'worker-2', 60
    );
    ASSERT v_claim_conflict.outcome = 'REJECTED_PAYLOAD_CONFLICT', 'INV-05 conflict check failed';

    -- INV-07: Evidence graph cycle detection & graph_scope_id guard
    INSERT INTO akhanda_data.evidence_nodes (graph_scope_id, scope, node_type, ref_id)
        VALUES (v_prod, 'global', 'CLAIM', pg_catalog.gen_random_uuid()) RETURNING id INTO v_n1;
    INSERT INTO akhanda_data.evidence_nodes (graph_scope_id, scope, node_type, ref_id)
        VALUES (v_prod, 'global', 'CLAIM', pg_catalog.gen_random_uuid()) RETURNING id INTO v_n2;
    PERFORM akhanda_sec.add_evidence_edge(v_prod, v_n1, v_n2, 'SUPPORTS');

    v_raised := FALSE;
    BEGIN
        PERFORM akhanda_sec.add_evidence_edge(v_prod, v_n2, v_n1, 'SUPPORTS');
    EXCEPTION WHEN OTHERS THEN
        v_raised := SQLERRM LIKE '%GRAPH_CYCLE_DETECTED%';
    END;
    ASSERT v_raised, 'INV-07 cycle not blocked';

    v_raised := FALSE;
    BEGIN
        PERFORM akhanda_sec.add_evidence_edge(pg_catalog.gen_random_uuid(), v_n1, v_n2, 'SUPPORTS');
    EXCEPTION WHEN OTHERS THEN
        v_raised := SQLERRM LIKE '%GRAPH_SCOPE_MISMATCH%';
    END;
    ASSERT v_raised, 'INV-07 graph_scope_id mismatch not blocked';

    -- INV-08: Contiguous tombstone ledger + idempotency
    SELECT * INTO v_t1 FROM akhanda_sec.enqueue_deletion_tombstone(pg_catalog.gen_random_uuid(), v_subj, '{}'::jsonb);
    SELECT * INTO v_t2 FROM akhanda_sec.enqueue_deletion_tombstone(pg_catalog.gen_random_uuid(), v_subj, '{}'::jsonb);
    ASSERT v_t2.seq = v_t1.seq + 1 AND v_t2.entry_hash <> v_t1.entry_hash, 'INV-08 contiguous seq failed';

    SELECT * INTO v_t1_replay FROM akhanda_sec.enqueue_deletion_tombstone(
        (SELECT deletion_id FROM akhanda_data.tombstone_outbox WHERE seq = v_t1.seq), v_subj, '{}'::jsonb
    );
    ASSERT v_t1_replay.seq = v_t1.seq AND v_t1_replay.idempotent_replay, 'INV-08 replay failed';

    RAISE NOTICE 'ALL V2.4.6 DB INVARIANT SMOKE TESTS PASSED (ROLLED BACK)';
END $$;

ROLLBACK;
