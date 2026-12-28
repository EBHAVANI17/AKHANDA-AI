-- 0001: Extensions, isolated schemas & least-privilege roles (V2.4.6 / P1.2)
-- Run as akhanda_migrator / superuser during initial DB bootstrap ONLY.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- Optional pgvector (enable once embedding dimensionality is finalized):
-- CREATE EXTENSION IF NOT EXISTS vector;

CREATE SCHEMA IF NOT EXISTS akhanda_data;
CREATE SCHEMA IF NOT EXISTS akhanda_sec;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA akhanda_sec FROM PUBLIC;
REVOKE CREATE ON SCHEMA akhanda_data FROM PUBLIC;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'akhanda_fn_owner') THEN
        CREATE ROLE akhanda_fn_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'akhanda_app') THEN
        CREATE ROLE akhanda_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'akhanda_worker') THEN
        CREATE ROLE akhanda_worker NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    END IF;
END $$;

GRANT USAGE ON SCHEMA akhanda_data TO akhanda_fn_owner, akhanda_app, akhanda_worker;
GRANT USAGE ON SCHEMA akhanda_sec TO akhanda_app, akhanda_worker;
