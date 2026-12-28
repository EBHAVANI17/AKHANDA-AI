-- 0002: Identity, Tenancy & 3-Tier Consent (V2.4.6)

CREATE TABLE akhanda_data.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_sqlite_id INTEGER UNIQUE,
    email CITEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    hash_algo TEXT NOT NULL CHECK (hash_algo IN ('legacy_sha256','pbkdf2_sha256','argon2id')),
    platform_role TEXT NOT NULL DEFAULT 'user' CHECK (platform_role IN ('user','admin','ml_engineer')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.tenant_memberships (
    org_id UUID NOT NULL REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES akhanda_data.users(id) ON DELETE CASCADE,
    org_role TEXT NOT NULL CHECK (org_role IN ('workspace_admin','reviewer','analyst','api_consumer')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (org_id, user_id)
);

CREATE TABLE akhanda_data.user_preferences (
    user_id UUID PRIMARY KEY REFERENCES akhanda_data.users(id) ON DELETE CASCADE,
    goals_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    sensitivities_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    preferred_language TEXT NOT NULL DEFAULT 'en-IN',
    retention_expires_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.consent_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES akhanda_data.users(id) ON DELETE CASCADE,
    consent_type TEXT NOT NULL CHECK (consent_type IN ('processing','retention','training')),
    granted BOOLEAN NOT NULL,
    policy_version TEXT NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX idx_consent_user_type ON akhanda_data.consent_records(user_id, consent_type, recorded_at DESC);
