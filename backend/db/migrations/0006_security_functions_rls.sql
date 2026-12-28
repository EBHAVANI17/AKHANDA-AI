-- 0006: FORCE RLS, Revoked Direct DML & Narrow SECURITY DEFINER Functions (C-36, C-37, INV-01..INV-09)

-- 1. Enable FORCE RLS on tenant-owned tables
ALTER TABLE akhanda_data.tenant_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.tenant_products FORCE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.tenant_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.tenant_variants FORCE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.tenant_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.tenant_revisions FORCE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.tenant_current_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.tenant_current_revisions FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_iso_products ON akhanda_data.tenant_products
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);
CREATE POLICY tenant_iso_variants ON akhanda_data.tenant_variants
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);
CREATE POLICY tenant_iso_revisions ON akhanda_data.tenant_revisions
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);
CREATE POLICY tenant_iso_pointers ON akhanda_data.tenant_current_revisions
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

-- Expanded FORCE RLS on remaining tenant-owned & dual-scope tables (INV-04 / INV-09)
ALTER TABLE akhanda_data.tenant_to_global_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.tenant_to_global_mappings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_iso_mappings ON akhanda_data.tenant_to_global_mappings
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE akhanda_data.publication_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.publication_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_iso_pub_requests ON akhanda_data.publication_requests
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE akhanda_data.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.idempotency_keys FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_iso_idem_keys ON akhanda_data.idempotency_keys
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE akhanda_data.scan_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.scan_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_iso_scan_sessions ON akhanda_data.scan_sessions
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE akhanda_data.scan_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.scan_reports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_iso_scan_reports ON akhanda_data.scan_reports
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE akhanda_data.async_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.async_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_iso_async_jobs ON akhanda_data.async_jobs
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE akhanda_data.provider_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.provider_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_iso_provider_attempts ON akhanda_data.provider_attempts
    USING (org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE akhanda_data.normalized_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.normalized_fields FORCE ROW LEVEL SECURITY;
CREATE POLICY scope_iso_normalized_fields ON akhanda_data.normalized_fields
    USING (
        (scope = 'global' AND org_id IS NULL)
        OR org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    );

ALTER TABLE akhanda_data.evidence_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.evidence_nodes FORCE ROW LEVEL SECURITY;
CREATE POLICY scope_iso_evidence_nodes ON akhanda_data.evidence_nodes
    USING (
        (scope = 'global' AND org_id IS NULL)
        OR org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    );

ALTER TABLE akhanda_data.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE akhanda_data.product_images FORCE ROW LEVEL SECURITY;
CREATE POLICY scope_iso_product_images ON akhanda_data.product_images
    USING (
        (scope = 'global' AND org_id IS NULL)
        OR org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    );

-- 2. Revoke direct mutations on immutable / pointer tables
REVOKE INSERT, UPDATE, DELETE ON akhanda_data.global_revisions FROM akhanda_app, akhanda_worker;
REVOKE INSERT, UPDATE, DELETE ON akhanda_data.global_current_revisions FROM akhanda_app, akhanda_worker;
REVOKE INSERT, UPDATE, DELETE ON akhanda_data.tenant_revisions FROM akhanda_app, akhanda_worker;
REVOKE INSERT, UPDATE, DELETE ON akhanda_data.tenant_current_revisions FROM akhanda_app, akhanda_worker;
REVOKE UPDATE, DELETE ON akhanda_data.publication_decisions FROM akhanda_app, akhanda_worker;
REVOKE UPDATE, DELETE ON akhanda_data.scan_reports FROM akhanda_app, akhanda_worker;
REVOKE UPDATE, DELETE ON akhanda_data.audit_events FROM akhanda_app, akhanda_worker;

-- 3. Narrow SECURITY DEFINER function: Combined Graph Cycle + Depth < 32 Check (C-36 / INV-07)
CREATE OR REPLACE FUNCTION akhanda_sec.add_evidence_edge(
    p_graph_scope_id UUID,
    p_from_node UUID,
    p_to_node UUID,
    p_edge_role TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_from_scope TEXT;
    v_to_scope TEXT;
    v_from_graph UUID;
    v_to_graph UUID;
    v_anc_depth INT := 0;
    v_desc_depth INT := 0;
    v_cycle BOOLEAN := FALSE;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended('graph_scope:' || p_graph_scope_id::text, 0));

    SELECT scope, graph_scope_id INTO v_from_scope, v_from_graph
    FROM akhanda_data.evidence_nodes WHERE id = p_from_node;
    SELECT scope, graph_scope_id INTO v_to_scope, v_to_graph
    FROM akhanda_data.evidence_nodes WHERE id = p_to_node;

    IF v_from_scope IS NULL OR v_to_scope IS NULL THEN
        RAISE EXCEPTION 'EVIDENCE_NODE_NOT_FOUND';
    END IF;
    -- Ensure both nodes belong to the locked graph scope (INV-07)
    IF v_from_graph <> p_graph_scope_id OR v_to_graph <> p_graph_scope_id THEN
        RAISE EXCEPTION 'GRAPH_SCOPE_MISMATCH';
    END IF;
    -- Prevent private tenant evidence leaking into global catalog
    IF v_from_scope = 'global' AND v_to_scope = 'tenant' THEN
        RAISE EXCEPTION 'CROSS_SCOPE_EDGE_FORBIDDEN';
    END IF;

    IF p_edge_role IN ('SUPPORTS','DERIVED_FROM','SUPERSEDES') THEN
        -- Complete ancestor + descendant path check (max combined length < 32)
        WITH RECURSIVE anc(n, d) AS (
            SELECT p_from_node, 0
            UNION
            SELECT e.from_node_id, a.d + 1
            FROM akhanda_data.evidence_edges e
            JOIN anc a ON e.to_node_id = a.n
            WHERE e.edge_role IN ('SUPPORTS','DERIVED_FROM','SUPERSEDES') AND a.d < 32
        ),
        desc_nodes(n, d) AS (
            SELECT p_to_node, 0
            UNION
            SELECT e.to_node_id, dn.d + 1
            FROM akhanda_data.evidence_edges e
            JOIN desc_nodes dn ON e.from_node_id = dn.n
            WHERE e.edge_role IN ('SUPPORTS','DERIVED_FROM','SUPERSEDES') AND dn.d < 32
        )
        SELECT
            EXISTS (SELECT 1 FROM desc_nodes WHERE n = p_from_node),
            COALESCE((SELECT MAX(d) FROM anc), 0),
            COALESCE((SELECT MAX(d) FROM desc_nodes), 0)
        INTO v_cycle, v_anc_depth, v_desc_depth;

        IF v_cycle THEN
            RAISE EXCEPTION 'GRAPH_CYCLE_DETECTED';
        END IF;
        IF (v_anc_depth + 1 + v_desc_depth) >= 32 THEN
            RAISE EXCEPTION 'GRAPH_MAX_DEPTH_EXCEEDED';
        END IF;
    END IF;

    INSERT INTO akhanda_data.evidence_edges (from_node_id, to_node_id, edge_role)
    VALUES (p_from_node, p_to_node, p_edge_role);
END;
$$;

ALTER FUNCTION akhanda_sec.add_evidence_edge(UUID, UUID, UUID, TEXT) OWNER TO akhanda_fn_owner;
REVOKE ALL ON FUNCTION akhanda_sec.add_evidence_edge(UUID, UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION akhanda_sec.add_evidence_edge(UUID, UUID, UUID, TEXT) TO akhanda_app, akhanda_worker;
