-- 0007: P1.3 Narrow SECURITY DEFINER Stored Procedures (V2.4.6 / INV-01..INV-08)
-- Must execute after 0001..0006 as akhanda_migrator / superuser.
-- All procedures run with SET search_path = pg_catalog and explicit schema qualification.
-- Reminder (C-16): FastAPI is the identity-enforcement TCB; never accept untrusted client headers directly.

-- ---------------------------------------------------------------------------
-- 0. Grant exact table privileges required by akhanda_fn_owner
--    (akhanda_app / akhanda_worker remain blocked from direct DML on immutable/pointer tables.)
-- ---------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON akhanda_data.global_variants TO akhanda_fn_owner;
GRANT SELECT, INSERT ON akhanda_data.global_revisions TO akhanda_fn_owner;
GRANT SELECT, INSERT, UPDATE ON akhanda_data.global_current_revisions TO akhanda_fn_owner;
GRANT SELECT ON akhanda_data.tenant_revisions TO akhanda_fn_owner;
GRANT SELECT, UPDATE ON akhanda_data.publication_requests TO akhanda_fn_owner;
GRANT SELECT, INSERT ON akhanda_data.publication_decisions TO akhanda_fn_owner;
GRANT SELECT, UPDATE ON akhanda_data.async_jobs TO akhanda_fn_owner;
GRANT SELECT, INSERT, UPDATE ON akhanda_data.consumed_events TO akhanda_fn_owner;
GRANT SELECT, INSERT ON akhanda_data.consumed_nonces TO akhanda_fn_owner;
GRANT INSERT ON akhanda_data.security_rejections TO akhanda_fn_owner;
GRANT SELECT, UPDATE ON akhanda_data.tombstone_ledger_head TO akhanda_fn_owner;
GRANT SELECT, INSERT ON akhanda_data.tombstone_outbox TO akhanda_fn_owner;
GRANT INSERT ON akhanda_data.audit_events TO akhanda_fn_owner;
GRANT SELECT ON akhanda_data.evidence_nodes TO akhanda_fn_owner;
GRANT SELECT, INSERT ON akhanda_data.evidence_edges TO akhanda_fn_owner;

-- ---------------------------------------------------------------------------
-- 1. Create Global Variant + Mandatory Initial Revision + Pointer (INV-01)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION akhanda_sec.create_variant_with_initial_revision(
    p_product_id UUID,
    p_net_qty_value NUMERIC(12,3),
    p_net_qty_unit TEXT,
    p_pack_format TEXT,
    p_mrp_inr NUMERIC(12,2),
    p_market_code TEXT,
    p_source_type TEXT,
    p_payload_json JSONB,
    p_actor_id UUID,
    p_idempotency_key TEXT DEFAULT NULL
) RETURNS TABLE(variant_id UUID, revision_id UUID, revision_no INTEGER, lock_version INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_variant_id UUID;
    v_revision_id UUID;
    v_actor_hash CHAR(64);
BEGIN
    IF p_actor_id IS NULL THEN
        RAISE EXCEPTION 'ACTOR_REQUIRED';
    END IF;
    IF p_payload_json IS NULL THEN
        RAISE EXCEPTION 'PAYLOAD_REQUIRED';
    END IF;

    INSERT INTO akhanda_data.global_variants AS gv
        (product_id, net_qty_value, net_qty_unit, pack_format, mrp_inr, market_code, lifecycle_status)
    VALUES
        (p_product_id, p_net_qty_value, p_net_qty_unit, p_pack_format, p_mrp_inr, COALESCE(p_market_code, 'IN'), 'active')
    RETURNING gv.id INTO v_variant_id;

    INSERT INTO akhanda_data.global_revisions AS gr
        (variant_id, revision_no, parent_revision_id, status, source_type, idempotency_key, payload_json, created_by)
    VALUES
        (v_variant_id, 1, NULL, 'NEEDS_REVIEW', p_source_type, p_idempotency_key, p_payload_json, p_actor_id)
    RETURNING gr.id INTO v_revision_id;

    INSERT INTO akhanda_data.global_current_revisions
        (variant_id, current_revision_id, lock_version, updated_at)
    VALUES
        (v_variant_id, v_revision_id, 1, pg_catalog.clock_timestamp());

    v_actor_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_actor_id::text, 'UTF8')), 'hex');

    INSERT INTO akhanda_data.audit_events
        (org_id, actor_hash, action, target_type, target_id, metadata_json)
    VALUES
        (NULL, v_actor_hash, 'GLOBAL_VARIANT_CREATED', 'global_variant', v_variant_id,
         pg_catalog.jsonb_build_object('revision_id', v_revision_id, 'revision_no', 1, 'lock_version', 1));

    RETURN QUERY SELECT v_variant_id, v_revision_id, 1, 1;
END;
$$;

ALTER FUNCTION akhanda_sec.create_variant_with_initial_revision(
    UUID, NUMERIC, TEXT, TEXT, NUMERIC, TEXT, TEXT, JSONB, UUID, TEXT
) OWNER TO akhanda_fn_owner;
REVOKE ALL ON FUNCTION akhanda_sec.create_variant_with_initial_revision(
    UUID, NUMERIC, TEXT, TEXT, NUMERIC, TEXT, TEXT, JSONB, UUID, TEXT
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION akhanda_sec.create_variant_with_initial_revision(
    UUID, NUMERIC, TEXT, TEXT, NUMERIC, TEXT, TEXT, JSONB, UUID, TEXT
) TO akhanda_app;

-- ---------------------------------------------------------------------------
-- 2. Append Immutable Revision with Pointer Compare-and-Swap (INV-01 / INV-02)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION akhanda_sec.append_variant_revision(
    p_variant_id UUID,
    p_expected_lock_version INTEGER,
    p_status TEXT,
    p_source_type TEXT,
    p_payload_json JSONB,
    p_actor_id UUID,
    p_idempotency_key TEXT
) RETURNS TABLE(revision_id UUID, revision_no INTEGER, new_lock_version INTEGER, idempotent_replay BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_ptr RECORD;
    v_existing RECORD;
    v_next_rev INTEGER;
    v_new_rev_id UUID;
    v_new_lock INTEGER;
    v_actor_hash CHAR(64);
BEGIN
    IF p_actor_id IS NULL THEN
        RAISE EXCEPTION 'ACTOR_REQUIRED';
    END IF;
    IF p_idempotency_key IS NULL OR pg_catalog.btrim(p_idempotency_key) = '' THEN
        RAISE EXCEPTION 'IDEMPOTENCY_KEY_REQUIRED';
    END IF;

    -- Lock the mandatory current-revision pointer row to serialize revision allocation
    SELECT current_revision_id, lock_version
    INTO v_ptr
    FROM akhanda_data.global_current_revisions
    WHERE variant_id = p_variant_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'VARIANT_POINTER_NOT_FOUND';
    END IF;

    -- Check idempotent retry on (variant_id, idempotency_key)
    SELECT gr.id, gr.revision_no, gr.payload_json
    INTO v_existing
    FROM akhanda_data.global_revisions gr
    WHERE gr.variant_id = p_variant_id AND gr.idempotency_key = p_idempotency_key
    LIMIT 1;

    IF FOUND THEN
        IF v_existing.payload_json = p_payload_json THEN
            RETURN QUERY SELECT v_existing.id, v_existing.revision_no, v_ptr.lock_version, TRUE;
            RETURN;
        ELSE
            RAISE EXCEPTION 'IDEMPOTENCY_PAYLOAD_CONFLICT';
        END IF;
    END IF;

    -- Optimistic concurrency check
    IF v_ptr.lock_version <> p_expected_lock_version THEN
        RAISE EXCEPTION 'STALE_LOCK_VERSION: expected %, current %', p_expected_lock_version, v_ptr.lock_version;
    END IF;

    SELECT COALESCE(MAX(gr.revision_no), 0) + 1
    INTO v_next_rev
    FROM akhanda_data.global_revisions gr
    WHERE gr.variant_id = p_variant_id;

    INSERT INTO akhanda_data.global_revisions AS gr
        (variant_id, revision_no, parent_revision_id, status, source_type, idempotency_key, payload_json, created_by)
    VALUES
        (p_variant_id, v_next_rev, v_ptr.current_revision_id, p_status, p_source_type, p_idempotency_key, p_payload_json, p_actor_id)
    RETURNING gr.id INTO v_new_rev_id;

    v_new_lock := v_ptr.lock_version + 1;

    UPDATE akhanda_data.global_current_revisions
    SET current_revision_id = v_new_rev_id,
        lock_version = v_new_lock,
        updated_at = pg_catalog.clock_timestamp()
    WHERE variant_id = p_variant_id;

    v_actor_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_actor_id::text, 'UTF8')), 'hex');

    INSERT INTO akhanda_data.audit_events
        (org_id, actor_hash, action, target_type, target_id, metadata_json)
    VALUES
        (NULL, v_actor_hash, 'GLOBAL_REVISION_APPENDED', 'global_variant', p_variant_id,
         pg_catalog.jsonb_build_object(
             'previous_revision_id', v_ptr.current_revision_id,
             'new_revision_id', v_new_rev_id,
             'revision_no', v_next_rev,
             'lock_version', v_new_lock
         ));

    RETURN QUERY SELECT v_new_rev_id, v_next_rev, v_new_lock, FALSE;
END;
$$;

ALTER FUNCTION akhanda_sec.append_variant_revision(
    UUID, INTEGER, TEXT, TEXT, JSONB, UUID, TEXT
) OWNER TO akhanda_fn_owner;
REVOKE ALL ON FUNCTION akhanda_sec.append_variant_revision(
    UUID, INTEGER, TEXT, TEXT, JSONB, UUID, TEXT
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION akhanda_sec.append_variant_revision(
    UUID, INTEGER, TEXT, TEXT, JSONB, UUID, TEXT
) TO akhanda_app;

-- ---------------------------------------------------------------------------
-- 3. Three-Party Publication State Machine (INV-03)
--    Enforces submitter != reviewer != approver across all transitions.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION akhanda_sec.transition_publication_request(
    p_request_id UUID,
    p_stage TEXT,
    p_actor_id UUID,
    p_licence_snapshot_hash CHAR(64) DEFAULT NULL,
    p_dup_check_hash CHAR(64) DEFAULT NULL,
    p_rationale TEXT DEFAULT NULL,
    p_published_global_revision_id UUID DEFAULT NULL
) RETURNS TABLE(request_id UUID, new_state TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_req RECORD;
    v_next_state TEXT;
    v_new_reviewer UUID;
    v_new_approver UUID;
    v_new_pub_rev UUID;
    v_actor_hash CHAR(64);
BEGIN
    IF p_actor_id IS NULL THEN
        RAISE EXCEPTION 'ACTOR_REQUIRED';
    END IF;

    SELECT *
    INTO v_req
    FROM akhanda_data.publication_requests pr
    WHERE pr.id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'PUBLICATION_REQUEST_NOT_FOUND';
    END IF;

    v_new_reviewer := v_req.reviewer_id;
    v_new_approver := v_req.approver_id;
    v_new_pub_rev := v_req.published_global_revision_id;

    CASE p_stage
        WHEN 'SUBMIT' THEN
            IF v_req.state <> 'PRIVATE_DRAFT' THEN
                RAISE EXCEPTION 'INVALID_TRANSITION: % -> SUBMIT', v_req.state;
            END IF;
            IF p_actor_id <> v_req.submitter_id THEN
                RAISE EXCEPTION 'ONLY_SUBMITTER_MAY_SUBMIT';
            END IF;
            v_next_state := 'REVIEW_SUBMITTED';

        WHEN 'REVIEW' THEN
            IF v_req.state <> 'REVIEW_SUBMITTED' THEN
                RAISE EXCEPTION 'INVALID_TRANSITION: % -> REVIEW', v_req.state;
            END IF;
            IF p_actor_id = v_req.submitter_id THEN
                RAISE EXCEPTION 'SOD_VIOLATION_REVIEWER_EQUALS_SUBMITTER';
            END IF;
            v_new_reviewer := p_actor_id;
            v_next_state := 'REVIEWED';

        WHEN 'APPROVE' THEN
            IF v_req.state <> 'REVIEWED' THEN
                RAISE EXCEPTION 'INVALID_TRANSITION: % -> APPROVE', v_req.state;
            END IF;
            IF p_licence_snapshot_hash IS NULL OR p_dup_check_hash IS NULL THEN
                RAISE EXCEPTION 'LICENCE_AND_DUP_HASH_REQUIRED';
            END IF;
            IF p_actor_id = v_req.submitter_id THEN
                RAISE EXCEPTION 'SOD_VIOLATION_APPROVER_EQUALS_SUBMITTER';
            END IF;
            IF p_actor_id = v_req.reviewer_id THEN
                RAISE EXCEPTION 'SOD_VIOLATION_APPROVER_EQUALS_REVIEWER';
            END IF;
            v_new_approver := p_actor_id;
            IF p_published_global_revision_id IS NOT NULL THEN
                IF NOT EXISTS (
                    SELECT 1 FROM akhanda_data.global_revisions gr
                    WHERE gr.id = p_published_global_revision_id
                ) THEN
                    RAISE EXCEPTION 'PUBLISHED_GLOBAL_REVISION_NOT_FOUND';
                END IF;
                v_new_pub_rev := p_published_global_revision_id;
                v_next_state := 'GLOBAL_PUBLISHED';
            ELSE
                v_next_state := 'PUBLICATION_APPROVED';
            END IF;

        WHEN 'REJECT' THEN
            IF v_req.state NOT IN ('REVIEW_SUBMITTED', 'REVIEWED') THEN
                RAISE EXCEPTION 'INVALID_TRANSITION: % -> REJECT', v_req.state;
            END IF;
            IF p_actor_id NOT IN (v_req.reviewer_id, v_req.approver_id) AND p_actor_id = v_req.submitter_id THEN
                RAISE EXCEPTION 'SUBMITTER_CANNOT_SELF_REJECT_REVIEW';
            END IF;
            v_next_state := 'REJECTED';

        WHEN 'WITHDRAW' THEN
            IF v_req.state NOT IN ('PRIVATE_DRAFT', 'REVIEW_SUBMITTED', 'REVIEWED', 'PUBLICATION_APPROVED', 'GLOBAL_PUBLISHED') THEN
                RAISE EXCEPTION 'INVALID_TRANSITION: % -> WITHDRAW', v_req.state;
            END IF;
            IF p_actor_id IS DISTINCT FROM v_req.submitter_id
               AND p_actor_id IS DISTINCT FROM v_req.reviewer_id
               AND p_actor_id IS DISTINCT FROM v_req.approver_id THEN
                RAISE EXCEPTION 'UNAUTHORIZED_WITHDRAW_ACTOR';
            END IF;
            v_next_state := 'WITHDRAWN';

        ELSE
            RAISE EXCEPTION 'UNKNOWN_PUBLICATION_STAGE: %', p_stage;
    END CASE;

    UPDATE akhanda_data.publication_requests
    SET state = v_next_state,
        reviewer_id = v_new_reviewer,
        approver_id = v_new_approver,
        published_global_revision_id = v_new_pub_rev,
        updated_at = pg_catalog.clock_timestamp()
    WHERE id = p_request_id;

    INSERT INTO akhanda_data.publication_decisions
        (request_id, actor_id, stage, licence_snapshot_hash, dup_check_hash, rationale)
    VALUES
        (p_request_id, p_actor_id, p_stage, p_licence_snapshot_hash, p_dup_check_hash, p_rationale);

    v_actor_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_actor_id::text, 'UTF8')), 'hex');

    INSERT INTO akhanda_data.audit_events
        (org_id, actor_hash, action, target_type, target_id, metadata_json)
    VALUES
        (v_req.org_id, v_actor_hash, 'PUBLICATION_' || p_stage, 'publication_request', p_request_id,
         pg_catalog.jsonb_build_object('from_state', v_req.state, 'to_state', v_next_state));

    RETURN QUERY SELECT p_request_id, v_next_state;
END;
$$;

ALTER FUNCTION akhanda_sec.transition_publication_request(
    UUID, TEXT, UUID, CHAR, CHAR, TEXT, UUID
) OWNER TO akhanda_fn_owner;
REVOKE ALL ON FUNCTION akhanda_sec.transition_publication_request(
    UUID, TEXT, UUID, CHAR, CHAR, TEXT, UUID
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION akhanda_sec.transition_publication_request(
    UUID, TEXT, UUID, CHAR, CHAR, TEXT, UUID
) TO akhanda_app;

-- ---------------------------------------------------------------------------
-- 4. Atomic Worker Event/Nonce Replay Check + Lease Claim w/ Fencing Token (INV-05 / C-17)
--    Uses clock_timestamp() AFTER row lock acquisition (never stale NOW()).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION akhanda_sec.claim_job_and_consume_event(
    p_event_id UUID,
    p_key_id TEXT,
    p_execution_nonce TEXT,
    p_payload_sha256 CHAR(64),
    p_job_id UUID,
    p_worker_id TEXT,
    p_lease_seconds INTEGER DEFAULT 90
) RETURNS TABLE(outcome TEXT, fencing_token BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_job RECORD;
    v_evt RECORD;
    v_nonce RECORD;
    v_now TIMESTAMPTZ;
    v_new_token BIGINT;
BEGIN
    -- Lock job row first so clock_timestamp() reflects post-lock wall clock
    SELECT *
    INTO v_job
    FROM akhanda_data.async_jobs j
    WHERE j.id = p_job_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'JOB_NOT_FOUND';
    END IF;

    v_now := pg_catalog.clock_timestamp();

    -- Check event replay / payload conflict without poisoning valid completed state
    SELECT event_id, payload_sha256, job_id, state
    INTO v_evt
    FROM akhanda_data.consumed_events
    WHERE event_id = p_event_id;

    IF FOUND THEN
        IF v_evt.payload_sha256 <> p_payload_sha256 OR v_evt.job_id <> p_job_id THEN
            INSERT INTO akhanda_data.security_rejections (event_id, key_id, reason)
            VALUES (p_event_id, p_key_id, 'EVENT_PAYLOAD_OR_JOB_CONFLICT');
            RETURN QUERY SELECT 'REJECTED_PAYLOAD_CONFLICT'::TEXT, v_job.fencing_token;
            RETURN;
        END IF;
        IF v_evt.state = 'completed' THEN
            RETURN QUERY SELECT 'DUPLICATE_COMPLETED_ACK'::TEXT, v_job.fencing_token;
            RETURN;
        END IF;
    END IF;

    -- Check durable nonce uniqueness
    SELECT key_id, execution_nonce, event_id, payload_sha256, status
    INTO v_nonce
    FROM akhanda_data.consumed_nonces
    WHERE key_id = p_key_id AND execution_nonce = p_execution_nonce;

    IF FOUND THEN
        IF v_nonce.event_id <> p_event_id OR v_nonce.payload_sha256 <> p_payload_sha256 THEN
            INSERT INTO akhanda_data.security_rejections (event_id, key_id, reason)
            VALUES (p_event_id, p_key_id, 'NONCE_REUSE_DIFFERENT_EVENT_OR_PAYLOAD');
            RETURN QUERY SELECT 'REJECTED_NONCE_REUSE'::TEXT, v_job.fencing_token;
            RETURN;
        END IF;
        -- Legitimate redelivery of same event+nonce while job lease still active
        IF v_job.status = 'running' AND v_job.lease_expires_at IS NOT NULL AND v_job.lease_expires_at > v_now AND v_job.lease_owner <> p_worker_id THEN
            RETURN QUERY SELECT 'DEFERRED_LEASE_HELD'::TEXT, v_job.fencing_token;
            RETURN;
        END IF;
    ELSE
        -- Active lease held by another worker
        IF v_job.status = 'running' AND v_job.lease_expires_at IS NOT NULL AND v_job.lease_expires_at > v_now AND v_job.lease_owner <> p_worker_id THEN
            RETURN QUERY SELECT 'DEFERRED_LEASE_HELD'::TEXT, v_job.fencing_token;
            RETURN;
        END IF;

        INSERT INTO akhanda_data.consumed_nonces
            (key_id, execution_nonce, event_id, payload_sha256, status, consumed_at)
        VALUES
            (p_key_id, p_execution_nonce, p_event_id, p_payload_sha256, 'consumed', v_now);
    END IF;

    INSERT INTO akhanda_data.consumed_events (event_id, payload_sha256, job_id, state, updated_at)
    VALUES (p_event_id, p_payload_sha256, p_job_id, 'claimed', v_now)
    ON CONFLICT (event_id) DO UPDATE
        SET state = 'claimed',
            updated_at = v_now;

    v_new_token := v_job.fencing_token + 1;

    UPDATE akhanda_data.async_jobs
    SET status = 'running',
        fencing_token = v_new_token,
        lease_owner = p_worker_id,
        lease_expires_at = v_now + pg_catalog.make_interval(secs => GREATEST(10, p_lease_seconds)),
        attempt_count = attempt_count + 1
    WHERE id = p_job_id;

    RETURN QUERY SELECT 'CLAIMED'::TEXT, v_new_token;
END;
$$;

ALTER FUNCTION akhanda_sec.claim_job_and_consume_event(
    UUID, TEXT, TEXT, CHAR, UUID, TEXT, INTEGER
) OWNER TO akhanda_fn_owner;
REVOKE ALL ON FUNCTION akhanda_sec.claim_job_and_consume_event(
    UUID, TEXT, TEXT, CHAR, UUID, TEXT, INTEGER
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION akhanda_sec.claim_job_and_consume_event(
    UUID, TEXT, TEXT, CHAR, UUID, TEXT, INTEGER
) TO akhanda_worker;

-- ---------------------------------------------------------------------------
-- 5. Transactional Contiguous Tombstone Ledger Enqueue (INV-08 / C-34)
--    Single-row head lock replaces non-transactional PostgreSQL SEQUENCE.
--    last_verified_checkpoint advances ONLY after S3 WORM relay verifies object.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION akhanda_sec.enqueue_deletion_tombstone(
    p_deletion_id UUID,
    p_subject_hash CHAR(64),
    p_entry_json JSONB
) RETURNS TABLE(seq BIGINT, entry_hash CHAR(64), idempotent_replay BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_existing RECORD;
    v_head RECORD;
    v_next_seq BIGINT;
    v_hash_input TEXT;
    v_entry_hash CHAR(64);
    v_full_entry JSONB;
BEGIN
    IF p_deletion_id IS NULL OR p_subject_hash IS NULL THEN
        RAISE EXCEPTION 'DELETION_ID_AND_SUBJECT_HASH_REQUIRED';
    END IF;

    -- Check idempotency before acquiring a new sequence number
    SELECT t.seq, t.entry_hash
    INTO v_existing
    FROM akhanda_data.tombstone_outbox t
    WHERE t.deletion_id = p_deletion_id;

    IF FOUND THEN
        RETURN QUERY SELECT v_existing.seq, v_existing.entry_hash, TRUE;
        RETURN;
    END IF;

    -- Serialize contiguous sequence allocation via single-row ledger head lock
    SELECT id, last_seq, last_entry_hash
    INTO v_head
    FROM akhanda_data.tombstone_ledger_head
    WHERE id = 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'TOMBSTONE_LEDGER_HEAD_MISSING';
    END IF;

    v_next_seq := v_head.last_seq + 1;

    -- Domain-separated hash chain with explicit delimiters (C-34)
    v_hash_input := 'akhanda-tombstone-v1'
        || '|' || v_head.last_entry_hash
        || '|' || v_next_seq::text
        || '|' || p_deletion_id::text
        || '|' || p_subject_hash;

    v_entry_hash := pg_catalog.encode(
        pg_catalog.sha256(pg_catalog.convert_to(v_hash_input, 'UTF8')),
        'hex'
    );

    v_full_entry := COALESCE(p_entry_json, '{}'::jsonb) || pg_catalog.jsonb_build_object(
        'seq', v_next_seq,
        'prev_entry_hash', v_head.last_entry_hash,
        'entry_hash', v_entry_hash,
        'deletion_id', p_deletion_id,
        'subject_hash', p_subject_hash
    );

    INSERT INTO akhanda_data.tombstone_outbox
        (seq, deletion_id, subject_hash, entry_json, entry_hash, worm_status)
    VALUES
        (v_next_seq, p_deletion_id, p_subject_hash, v_full_entry, v_entry_hash, 'pending');

    UPDATE akhanda_data.tombstone_ledger_head
    SET last_seq = v_next_seq,
        last_entry_hash = v_entry_hash
    WHERE id = 1;

    RETURN QUERY SELECT v_next_seq, v_entry_hash, FALSE;
END;
$$;

ALTER FUNCTION akhanda_sec.enqueue_deletion_tombstone(UUID, CHAR, JSONB) OWNER TO akhanda_fn_owner;
REVOKE ALL ON FUNCTION akhanda_sec.enqueue_deletion_tombstone(UUID, CHAR, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION akhanda_sec.enqueue_deletion_tombstone(UUID, CHAR, JSONB) TO akhanda_app, akhanda_worker;
