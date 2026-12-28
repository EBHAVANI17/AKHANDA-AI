# Akhanda AI — PostgreSQL Database Foundation (V2.4.6 / P1.2)

Scaffolded SQL migrations targeting **PostgreSQL 16 + pgvector**. These files are ready for local Docker bootstrap and have **not yet been executed against a live PostgreSQL instance** in this workspace.

## Migration Order

1. `migrations/0001_extensions_schemas_roles.sql` — Extensions (`pgcrypto`, `citext`, `pg_trgm`; `vector` commented pending embedding dimensionality), isolated schemas (`akhanda_data`, `akhanda_sec`), and least-privilege roles (`akhanda_fn_owner`, `akhanda_app`, `akhanda_worker` with `NOSUPERUSER NOBYPASSRLS`).
2. `migrations/0002_identity_tenancy.sql` — Organizations, users (with `hash_algo` tagging for `legacy_sha256` migration), tenant memberships, preferences, and 3-tier consent records.
3. `migrations/0003_catalog_revisions.sql` — Separate global public and tenant-private catalogues, append-only revisions with separate `*_current_revisions` composite FK pointers, barcode claims, three-party publication workflow (`submitter != reviewer != approver`), and `import_staging_products`.
4. `migrations/0004_evidence_knowledge.sql` — Dataset licences, images, source captures, regions, normalized fields, calculation runs, evidence graph nodes/edges, and versioned food rules.
5. `migrations/0005_scans_jobs_outbox.sql` — Scan sessions/reports, async jobs with fencing tokens, outbox events, consumed events/nonces, security rejections, idempotency keys/archive, provider attempts (`DISPATCHING` → `RESPONSE_STAGED`), transactional `tombstone_ledger_head` counter + outbox, audit events, and migration tracking tables.
6. `migrations/0006_security_functions_rls.sql` — `FORCE ROW LEVEL SECURITY` on tenant tables, revoked direct DML on immutable/pointer tables, and `akhanda_sec.add_evidence_edge` (`SECURITY DEFINER`, `SET search_path = pg_catalog`, graph-scope advisory lock, cycle check, and combined path depth `< 32`).
7. `migrations/0007_security_procedures.sql` — Narrow `SECURITY DEFINER` procedures for the core write boundaries (`create_variant_with_initial_revision`, `append_variant_revision`, `transition_publication_request`, `claim_job_and_consume_event`, `enqueue_deletion_tombstone`) plus exact table grants for `akhanda_fn_owner`.

## Invariant Verification Script

Once PostgreSQL is running, execute the rolled-back smoke test covering `INV-01`, `INV-03`, `INV-05`, `INV-07`, and `INV-08`:

```powershell
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/db/tests/verify_invariants.sql
```

## Security Note (FastAPI TCB)

Per V2.4.6 `C-16`, FastAPI is the explicit identity-enforcement trusted computing base (TCB). Application transactions must execute `SET LOCAL app.current_org_id = ...` on the same pooled connection/transaction after authentication and fail closed when unset.

## SQLite → PostgreSQL ETL

Run in dry-run mode (default, zero writes, read-only SQLite URI):

```powershell
backend\.venv\Scripts\python.exe backend\scripts\migrate_sqlite_to_pg.py --dry-run --include-annotations
```

Execute against a running PostgreSQL database (requires `psycopg[binary]`):

```powershell
backend\.venv\Scripts\python.exe backend\scripts\migrate_sqlite_to_pg.py --execute --database-url $env:DATABASE_URL --include-annotations
```

## Next Steps (P1.4)

- Verify `0001`–`0007` and `tests/verify_invariants.sql` against a live `pgvector/pgvector:pg16` container.
- Wire FastAPI repository layer (`psycopg`) to call `akhanda_sec.*` procedures and set transaction-local `app.current_org_id`.
- Install `psycopg[binary]` and run `migrate_sqlite_to_pg.py --execute` against a staging database.
