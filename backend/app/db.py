"""Postgres pool and migrations.

The pool is synchronous and every caller runs in a worker thread: psycopg's async mode does not work
with the default Windows event loop, which would break local development.
"""

import logging
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import psycopg
from psycopg import Connection
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool, PoolTimeout

from app.config import settings

logger = logging.getLogger(__name__)

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"
_MIGRATION_LOCK = 7310452

_pool: ConnectionPool[Connection[DictRow]] | None = None
_pool_lock = threading.Lock()


class DatabaseUnavailable(RuntimeError):
    pass


# What a missing, unreachable or failing database can raise
STORAGE_ERRORS = (DatabaseUnavailable, PoolTimeout, psycopg.Error)


def _get_pool() -> ConnectionPool[Connection[DictRow]]:
    global _pool
    if not settings.database_url:
        raise DatabaseUnavailable("DATABASE_URL is not configured")
    with _pool_lock:
        if _pool is None:
            _pool = ConnectionPool(
                settings.database_url,
                min_size=0,  # lets Neon scale to zero when nobody is scanning
                max_size=settings.db_pool_size,
                timeout=8,
                max_idle=120,
                # prepare_threshold=None: Neon's pooled endpoint is PgBouncer in transaction mode
                kwargs={"row_factory": dict_row, "prepare_threshold": None, "connect_timeout": 8},
                check=ConnectionPool.check_connection,
                open=True,
            )
        return _pool


@contextmanager
def connection() -> Iterator[Connection[DictRow]]:
    """Commits on success, rolls back on error."""
    with _get_pool().connection() as conn:
        yield conn


def close_pool() -> None:
    global _pool
    with _pool_lock:
        if _pool is not None:
            _pool.close()
            _pool = None


def migrate() -> list[str]:
    """Applies pending migrations in one transaction. Safe to run from several instances at once."""
    applied: list[str] = []
    with connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(%s)", (_MIGRATION_LOCK,))
        conn.execute("CREATE SCHEMA IF NOT EXISTS scanner")
        conn.execute(
            "CREATE TABLE IF NOT EXISTS scanner.schema_migrations "
            "(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
        )
        done = {r["version"] for r in conn.execute("SELECT version FROM scanner.schema_migrations")}
        for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
            if path.stem in done:
                continue
            conn.execute(path.read_text(encoding="utf-8"))  # type: ignore[arg-type]
            conn.execute("INSERT INTO scanner.schema_migrations (version) VALUES (%s)", (path.stem,))
            applied.append(path.stem)
    if applied:
        logger.info("Applied migrations: %s", ", ".join(applied))
    return applied


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    print("Applied:", migrate() or "nothing new")
    close_pool()
