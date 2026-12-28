-- 0005: Scans, Reports, Async Jobs, Outbox, Fencing, Provider Staging & Tombstone Ledger (INV-04..INV-08)

CREATE TABLE akhanda_data.scan_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    user_id UUID REFERENCES akhanda_data.users(id) ON DELETE SET NULL,
    global_revision_id UUID REFERENCES akhanda_data.global_revisions(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'created',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.scan_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_session_id UUID NOT NULL REFERENCES akhanda_data.scan_sessions(id) ON DELETE RESTRICT,
    report_version INTEGER NOT NULL CHECK (report_version > 0),
    org_id UUID REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    outcome_class TEXT NOT NULL CHECK (outcome_class IN ('COMPLETE_DETERMINISTIC','PARTIAL_EVIDENCE','AI_EXPLANATION_DEGRADED','INPUT_EXTRACTION_FAILED','REQUIRES_USER_RECAPTURE')),
    rule_set_version TEXT NOT NULL,
    norm_profile TEXT NOT NULL DEFAULT 'akhanda-norm-v1',
    serialization_version TEXT NOT NULL DEFAULT 'rfc8785-jcs',
    output_payload_sha256 CHAR(64) NOT NULL,
    payload_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (scan_session_id, report_version)
);

CREATE TABLE akhanda_data.async_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    user_id UUID REFERENCES akhanda_data.users(id) ON DELETE SET NULL,
    job_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','failed','aborted_auth','dlq')),
    fencing_token BIGINT NOT NULL DEFAULT 0,
    lease_owner TEXT,
    lease_expires_at TIMESTAMPTZ,
    next_eligible_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    attempt_count INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    error_code TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.outbox_events (
    event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID REFERENCES akhanda_data.async_jobs(id) ON DELETE RESTRICT,
    event_type TEXT NOT NULL,
    schema_version TEXT NOT NULL DEFAULT '1.0',
    payload_sha256 CHAR(64) NOT NULL,
    payload_json JSONB NOT NULL,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX idx_outbox_pending ON akhanda_data.outbox_events(created_at) WHERE published_at IS NULL;

CREATE TABLE akhanda_data.consumed_events (
    event_id UUID PRIMARY KEY,
    payload_sha256 CHAR(64) NOT NULL,
    job_id UUID NOT NULL REFERENCES akhanda_data.async_jobs(id) ON DELETE RESTRICT,
    state TEXT NOT NULL CHECK (state IN ('claimed','completed')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.consumed_nonces (
    key_id TEXT NOT NULL,
    execution_nonce TEXT NOT NULL,
    event_id UUID NOT NULL,
    payload_sha256 CHAR(64) NOT NULL,
    status TEXT NOT NULL DEFAULT 'consumed' CHECK (status IN ('consumed','superseded_consumed')),
    consumed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (key_id, execution_nonce)
);

CREATE TABLE akhanda_data.security_rejections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID,
    key_id TEXT,
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.idempotency_keys (
    org_id UUID NOT NULL,
    actor_id UUID NOT NULL,
    op_name TEXT NOT NULL,
    target_id UUID NOT NULL,
    idem_key TEXT NOT NULL,
    req_sha256 CHAR(64) NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('in_progress','completed','failed_retryable')),
    response_json JSONB,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (org_id, actor_id, op_name, target_id, idem_key)
);

CREATE TABLE akhanda_data.idempotency_archive (
    archived_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_row_json JSONB NOT NULL,
    archived_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.provider_attempts (
    provider_operation_id UUID NOT NULL,
    attempt_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES akhanda_data.async_jobs(id) ON DELETE RESTRICT,
    org_id UUID REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    provider_name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('NOT_SENT','DISPATCHING','RESPONSE_STAGED','RECOVERED_AND_PERSISTED','SENT_CONFIRMED_FAILURE','OUTCOME_UNKNOWN')),
    staged_s3_uri TEXT,
    response_sha256 CHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Transactional Tombstone Ledger Head (C-34 — replaces non-transactional SEQUENCE)
CREATE TABLE akhanda_data.tombstone_ledger_head (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_seq BIGINT NOT NULL DEFAULT 0,
    last_entry_hash CHAR(64) NOT NULL,
    last_verified_checkpoint BIGINT NOT NULL DEFAULT 0
);
INSERT INTO akhanda_data.tombstone_ledger_head (id, last_seq, last_entry_hash, last_verified_checkpoint)
VALUES (1, 0, repeat('0', 64), 0)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE akhanda_data.tombstone_outbox (
    seq BIGINT PRIMARY KEY,
    deletion_id UUID NOT NULL UNIQUE,
    subject_hash CHAR(64) NOT NULL,
    entry_json JSONB NOT NULL,
    entry_hash CHAR(64) NOT NULL,
    worm_status TEXT NOT NULL DEFAULT 'pending' CHECK (worm_status IN ('pending','verified')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID,
    actor_hash CHAR(64),
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id UUID,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Migration Tracking (C-41)
CREATE TABLE akhanda_data.migration_batches (
    batch_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_db_sha256 CHAR(64) NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('running','completed','failed')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    completed_at TIMESTAMPTZ
);

CREATE TABLE akhanda_data.migration_row_map (
    batch_id UUID NOT NULL REFERENCES akhanda_data.migration_batches(batch_id) ON DELETE RESTRICT,
    source_table TEXT NOT NULL,
    source_id TEXT NOT NULL,
    target_table TEXT NOT NULL,
    target_uuid UUID,
    status TEXT NOT NULL,
    error_reason TEXT,
    PRIMARY KEY (source_table, source_id)
);
