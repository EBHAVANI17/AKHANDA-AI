-- 0003: Global Public + Tenant-Private Catalogues, Append-Only Revisions & Publication (INV-01..INV-03)

CREATE TABLE akhanda_data.global_brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    parent_company TEXT,
    hq_country TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.global_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID REFERENCES akhanda_data.global_brands(id) ON DELETE RESTRICT,
    product_family_id UUID NOT NULL,
    canonical_name TEXT NOT NULL,
    category TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.global_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES akhanda_data.global_products(id) ON DELETE RESTRICT,
    net_qty_value NUMERIC(12,3) CHECK (net_qty_value IS NULL OR net_qty_value > 0),
    net_qty_unit TEXT,
    pack_format TEXT,
    mrp_inr NUMERIC(12,2),
    market_code TEXT NOT NULL DEFAULT 'IN',
    lifecycle_status TEXT NOT NULL DEFAULT 'active' CHECK (lifecycle_status IN ('active','archived','superseded')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.global_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    variant_id UUID NOT NULL REFERENCES akhanda_data.global_variants(id) ON DELETE RESTRICT,
    revision_no INTEGER NOT NULL CHECK (revision_no > 0),
    parent_revision_id UUID,
    status TEXT NOT NULL CHECK (status IN ('IMPORTED','NEEDS_REVIEW','VERIFIED','GLOBAL_PUBLISHED','GLOBAL_WITHDRAWN','SUPERSEDED')),
    source_type TEXT NOT NULL,
    idempotency_key TEXT,
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by UUID REFERENCES akhanda_data.users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (variant_id, revision_no),
    UNIQUE (variant_id, id)
);

CREATE UNIQUE INDEX uq_global_revisions_variant_idem
    ON akhanda_data.global_revisions(variant_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE TABLE akhanda_data.global_current_revisions (
    variant_id UUID PRIMARY KEY REFERENCES akhanda_data.global_variants(id) ON DELETE RESTRICT,
    current_revision_id UUID NOT NULL,
    lock_version INTEGER NOT NULL DEFAULT 1 CHECK (lock_version > 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    FOREIGN KEY (variant_id, current_revision_id) REFERENCES akhanda_data.global_revisions(variant_id, id) ON DELETE RESTRICT
);

CREATE TABLE akhanda_data.global_barcode_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    raw_barcode TEXT NOT NULL,
    normalized_gtin14 CHAR(14) NOT NULL,
    symbology TEXT NOT NULL CHECK (symbology IN ('EAN13','EAN8','UPC12','OTHER')),
    packaging_level TEXT NOT NULL DEFAULT 'UNIT' CHECK (packaging_level IN ('UNIT','MULTIPACK','CASE')),
    market_code TEXT NOT NULL DEFAULT 'IN',
    variant_id UUID NOT NULL REFERENCES akhanda_data.global_variants(id) ON DELETE RESTRICT,
    claim_status TEXT NOT NULL DEFAULT 'AMBIGUOUS' CHECK (claim_status IN ('UNIQUE_CONFIRMED','AMBIGUOUS','REUSED','DISPUTED')),
    effective_from DATE,
    effective_to DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (normalized_gtin14, market_code, packaging_level, variant_id)
);

-- Tenant-Private Catalogue (isolated via org_id + FORCE RLS)
CREATE TABLE akhanda_data.tenant_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    product_name TEXT NOT NULL,
    brand_name TEXT,
    category TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (org_id, id)
);

CREATE TABLE akhanda_data.tenant_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    product_id UUID NOT NULL,
    net_qty_value NUMERIC(12,3),
    net_qty_unit TEXT,
    lifecycle_status TEXT NOT NULL DEFAULT 'active' CHECK (lifecycle_status IN ('active','archived','superseded')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (org_id, id),
    FOREIGN KEY (org_id, product_id) REFERENCES akhanda_data.tenant_products(org_id, id) ON DELETE RESTRICT
);

CREATE TABLE akhanda_data.tenant_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    variant_id UUID NOT NULL,
    revision_no INTEGER NOT NULL CHECK (revision_no > 0),
    status TEXT NOT NULL DEFAULT 'PRIVATE_DRAFT',
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by UUID REFERENCES akhanda_data.users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (variant_id, revision_no),
    UNIQUE (org_id, id),
    UNIQUE (org_id, variant_id, id),
    FOREIGN KEY (org_id, variant_id) REFERENCES akhanda_data.tenant_variants(org_id, id) ON DELETE RESTRICT
);

CREATE TABLE akhanda_data.tenant_current_revisions (
    org_id UUID NOT NULL REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    variant_id UUID PRIMARY KEY,
    current_revision_id UUID NOT NULL,
    lock_version INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    FOREIGN KEY (org_id, variant_id, current_revision_id)
        REFERENCES akhanda_data.tenant_revisions(org_id, variant_id, id) ON DELETE RESTRICT
);

CREATE TABLE akhanda_data.tenant_to_global_mappings (
    org_id UUID NOT NULL,
    tenant_variant_id UUID PRIMARY KEY,
    global_variant_id UUID NOT NULL REFERENCES akhanda_data.global_variants(id) ON DELETE RESTRICT,
    matched_global_revision_id UUID NOT NULL,
    mapping_reason TEXT NOT NULL,
    approved_by UUID REFERENCES akhanda_data.users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    FOREIGN KEY (org_id, tenant_variant_id) REFERENCES akhanda_data.tenant_variants(org_id, id) ON DELETE RESTRICT,
    FOREIGN KEY (global_variant_id, matched_global_revision_id) REFERENCES akhanda_data.global_revisions(variant_id, id) ON DELETE RESTRICT
);

-- Three-Party Publication Lifecycle (INV-03)
CREATE TABLE akhanda_data.publication_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    tenant_revision_id UUID NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('PRIVATE_DRAFT','REVIEW_SUBMITTED','REVIEWED','PUBLICATION_APPROVED','GLOBAL_PUBLISHED','REJECTED','WITHDRAWN','SUPERSEDED')),
    submitter_id UUID NOT NULL REFERENCES akhanda_data.users(id) ON DELETE RESTRICT,
    reviewer_id UUID REFERENCES akhanda_data.users(id) ON DELETE RESTRICT,
    approver_id UUID REFERENCES akhanda_data.users(id) ON DELETE RESTRICT,
    published_global_revision_id UUID REFERENCES akhanda_data.global_revisions(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CHECK (reviewer_id IS NULL OR reviewer_id <> submitter_id),
    CHECK (approver_id IS NULL OR approver_id <> submitter_id),
    CHECK (approver_id IS NULL OR reviewer_id IS NULL OR approver_id <> reviewer_id),
    FOREIGN KEY (org_id, tenant_revision_id) REFERENCES akhanda_data.tenant_revisions(org_id, id) ON DELETE RESTRICT
);

CREATE TABLE akhanda_data.publication_decisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES akhanda_data.publication_requests(id) ON DELETE RESTRICT,
    actor_id UUID NOT NULL REFERENCES akhanda_data.users(id) ON DELETE RESTRICT,
    stage TEXT NOT NULL CHECK (stage IN ('SUBMIT','REVIEW','APPROVE','REJECT','WITHDRAW')),
    licence_snapshot_hash CHAR(64),
    dup_check_hash CHAR(64),
    rationale TEXT,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Alpha SQLite Import Staging (never auto-promoted to global_catalog)
CREATE TABLE akhanda_data.import_staging_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_name TEXT NOT NULL,
    source_record_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    raw_payload_json JSONB NOT NULL,
    trust_state TEXT NOT NULL DEFAULT 'IMPORTED' CHECK (trust_state IN ('IMPORTED','NEEDS_REVIEW','PARTIAL_MISSING_FIELDS','REJECTED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (source_name, source_record_id)
);
