-- 0004: Evidence Graph, Rights/Licences & Versioned Food Knowledge (INV-07)

CREATE TABLE akhanda_data.dataset_licenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    licence_code TEXT NOT NULL,
    source_record_id TEXT NOT NULL,
    requires_attribution BOOLEAN NOT NULL DEFAULT TRUE,
    share_alike BOOLEAN NOT NULL DEFAULT FALSE,
    commercial_ok BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','withdrawn','pending_review')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (licence_code, source_record_id)
);

CREATE TABLE akhanda_data.product_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope TEXT NOT NULL CHECK (scope IN ('global','tenant','consumer')),
    org_id UUID REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    image_role TEXT NOT NULL CHECK (image_role IN ('front','back','nutrition','ingredients','barcode','packaging')),
    sanitized_s3_uri TEXT NOT NULL,
    original_s3_uri TEXT,
    content_sha256 CHAR(64) NOT NULL,
    phash CHAR(16),
    license_id UUID REFERENCES akhanda_data.dataset_licenses(id) ON DELETE RESTRICT,
    training_eligible BOOLEAN NOT NULL DEFAULT FALSE,
    retention_expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.source_captures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_name TEXT NOT NULL,
    source_record_id TEXT NOT NULL,
    payload_sha256 CHAR(64) NOT NULL,
    retrieved_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.image_regions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    image_id UUID NOT NULL REFERENCES akhanda_data.product_images(id) ON DELETE RESTRICT,
    region_type TEXT NOT NULL,
    x1 NUMERIC(6,5) NOT NULL CHECK (x1 >= 0 AND x1 < 1),
    y1 NUMERIC(6,5) NOT NULL CHECK (y1 >= 0 AND y1 < 1),
    x2 NUMERIC(6,5) NOT NULL CHECK (x2 > x1 AND x2 <= 1),
    y2 NUMERIC(6,5) NOT NULL CHECK (y2 > y1 AND y2 <= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.normalized_fields (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope TEXT NOT NULL CHECK (scope IN ('global','tenant')),
    org_id UUID REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    field_key TEXT NOT NULL,
    raw_evidence TEXT NOT NULL,
    normalized_value TEXT,
    canonical_value TEXT,
    unit TEXT,
    basis TEXT CHECK (basis IN ('PER_100G','PER_100ML','PER_SERVING','AS_PREPARED','DRAINED_WEIGHT')),
    status TEXT NOT NULL CHECK (status IN ('VERIFIED','SOURCE_MATCHED','MODEL_EXTRACTED','CONFLICTED','MISSING','UNSUPPORTED')),
    reason_code TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.calculation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    formula_id TEXT NOT NULL,
    formula_version TEXT NOT NULL,
    output_value NUMERIC,
    unit TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.calculation_inputs (
    calc_run_id UUID NOT NULL REFERENCES akhanda_data.calculation_runs(id) ON DELETE RESTRICT,
    normalized_field_id UUID NOT NULL REFERENCES akhanda_data.normalized_fields(id) ON DELETE RESTRICT,
    input_role TEXT NOT NULL,
    PRIMARY KEY (calc_run_id, normalized_field_id, input_role)
);

CREATE TABLE akhanda_data.evidence_nodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    graph_scope_id UUID NOT NULL,
    scope TEXT NOT NULL CHECK (scope IN ('global','tenant')),
    org_id UUID REFERENCES akhanda_data.organizations(id) ON DELETE RESTRICT,
    node_type TEXT NOT NULL CHECK (node_type IN ('SOURCE_CAPTURE','IMAGE_REGION','OCR_FIELD','NORMALIZED_FIELD','CALCULATION_RUN','REVIEW_DECISION','FOOD_RULE','CLAIM')),
    ref_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE akhanda_data.evidence_edges (
    from_node_id UUID NOT NULL REFERENCES akhanda_data.evidence_nodes(id) ON DELETE RESTRICT,
    to_node_id UUID NOT NULL REFERENCES akhanda_data.evidence_nodes(id) ON DELETE RESTRICT,
    edge_role TEXT NOT NULL CHECK (edge_role IN ('SUPPORTS','CONTRADICTS','DERIVED_FROM','REVIEWED_BY','SUPERSEDES')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (from_node_id, to_node_id, edge_role),
    CHECK (from_node_id <> to_node_id)
);

CREATE TABLE akhanda_data.food_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_code TEXT NOT NULL,
    version TEXT NOT NULL,
    rule_type TEXT NOT NULL CHECK (rule_type IN ('NUTRITION_CALC','REGULATORY_STANDARD','DIETARY_GUIDANCE')),
    jurisdiction TEXT NOT NULL,
    effective_from DATE NOT NULL,
    effective_to DATE,
    threshold_json JSONB NOT NULL,
    UNIQUE (rule_code, version)
);
