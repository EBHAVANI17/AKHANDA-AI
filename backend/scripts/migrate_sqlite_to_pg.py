"""
Idempotent SQLite -> PostgreSQL ETL for Akhanda AI (V2.4.6 / P1.2).

Safety guarantees:
- Opens SQLite in strict read-only URI mode (`mode=ro`).
- Computes SHA-256 of the source SQLite database file for `migration_batches`.
- Defaults to `--dry-run` (no PostgreSQL driver or network required).
- Never prints emails, password hashes, tokens, or other PII.
- Tags legacy unsalted SHA-256 password hashes as `hash_algo='legacy_sha256'`.
- Skips ephemeral `sessions` (forces clean re-authentication on PostgreSQL).
- Quarantines alpha `scan_history` rows as `IMPORTED_TEST_QUARANTINE` in `migration_row_map`.
- Stages `collected_products` (and optional `dataset/annotations/products.json`) into
  `akhanda_data.import_staging_products` — never auto-promotes into `global_revisions`.
- Uses deterministic UUIDv5 IDs + `ON CONFLICT` for idempotent re-runs in `--execute` mode.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sqlite3
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

NAMESPACE_AKHANDA = uuid.UUID("7f3b0c41-6b4d-4d9a-9a62-0f76c1f1a201")
DEFAULT_SQLITE = Path(__file__).resolve().parent.parent / "data" / "akhanda.db"
DEFAULT_ANNOTATIONS = Path(__file__).resolve().parent.parent.parent / "dataset" / "annotations" / "products.json"


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _det_uuid(kind: str, source_id: str) -> uuid.UUID:
    return uuid.uuid5(NAMESPACE_AKHANDA, f"akhanda:{kind}:{source_id}")


def _detect_hash_algo(stored_hash: str) -> str:
    if stored_hash.startswith("pbkdf2_sha256$"):
        return "pbkdf2_sha256"
    if stored_hash.startswith("$argon2"):
        return "argon2id"
    return "legacy_sha256"


def _map_platform_role(raw_role: str) -> str:
    r = (raw_role or "user").strip().lower()
    if r in ("admin", "ml_engineer", "user"):
        return r
    return "user"


def _connect_sqlite_ro(db_path: Path) -> sqlite3.Connection:
    if not db_path.exists():
        raise FileNotFoundError(f"SQLite source database not found: {db_path}")
    uri = f"file:{db_path.resolve().as_posix()}?mode=ro"
    conn = sqlite3.connect(uri, uri=True)
    conn.row_factory = sqlite3.Row
    return conn


def _inspect_sqlite(conn: sqlite3.Connection) -> dict[str, list[dict[str, Any]]]:
    tables = {
        row["name"]
        for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        ).fetchall()
    }
    data: dict[str, list[dict[str, Any]]] = {}
    for table in ("users", "sessions", "scan_history", "collected_products"):
        if table in tables:
            data[table] = [dict(r) for r in conn.execute(f"SELECT * FROM {table}").fetchall()]
        else:
            data[table] = []
    return data


def _load_annotations(annotations_path: Path) -> list[dict[str, Any]]:
    if not annotations_path.exists():
        return []
    raw = json.loads(annotations_path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        return []
    return raw


def _annotation_trust_state(entry: dict[str, Any]) -> str:
    vd = entry.get("verified_data") or {}
    has_ing = bool(vd.get("ingredients"))
    has_nutr = bool(vd.get("nutrition_per_100g") or vd.get("nutrition_per_100ml") or vd.get("nutrition_per_serve"))
    has_barcode = bool(entry.get("barcode"))
    if has_ing and has_nutr and has_barcode:
        return "NEEDS_REVIEW"
    return "PARTIAL_MISSING_FIELDS"


def build_plan(
    sqlite_path: Path,
    annotations_path: Path | None = None,
) -> dict[str, Any]:
    source_sha = _sha256_file(sqlite_path)
    conn = _connect_sqlite_ro(sqlite_path)
    try:
        rows = _inspect_sqlite(conn)
    finally:
        conn.close()

    algo_counts: dict[str, int] = {"legacy_sha256": 0, "pbkdf2_sha256": 0, "argon2id": 0}
    role_counts: dict[str, int] = {"user": 0, "admin": 0, "ml_engineer": 0}
    user_records: list[dict[str, Any]] = []
    for u in rows["users"]:
        algo = _detect_hash_algo(u.get("password_hash") or "")
        role = _map_platform_role(u.get("role") or "user")
        algo_counts[algo] += 1
        role_counts[role] += 1
        user_records.append(
            {
                "target_uuid": str(_det_uuid("user", str(u["id"]))),
                "legacy_sqlite_id": int(u["id"]),
                "email": u["email"],
                "name": u["name"],
                "password_hash": u["password_hash"],
                "hash_algo": algo,
                "platform_role": role,
                "created_at": u.get("created_at") or datetime.now(timezone.utc).isoformat(),
            }
        )

    staging_records: list[dict[str, Any]] = []
    for p in rows["collected_products"]:
        sid = str(p["id"])
        staging_records.append(
            {
                "target_uuid": str(_det_uuid("staging_sqlite", sid)),
                "source_name": "alpha_sqlite_collected_products",
                "source_record_id": sid,
                "product_name": p["name"],
                "raw_payload_json": p,
                "trust_state": "IMPORTED",
            }
        )

    annotations_loaded: list[dict[str, Any]] = []
    if annotations_path is not None:
        annotations_loaded = _load_annotations(annotations_path)
        for item in annotations_loaded:
            pid = str(item.get("product_id") or "")
            if not pid:
                continue
            staging_records.append(
                {
                    "target_uuid": str(_det_uuid("staging_ann", pid)),
                    "source_name": "dataset_annotations_products_json",
                    "source_record_id": pid,
                    "product_name": item.get("product_name") or pid,
                    "raw_payload_json": item,
                    "trust_state": _annotation_trust_state(item),
                }
            )

    summary = {
        "mode": "dry-run",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source_sqlite_path": str(sqlite_path.resolve()),
        "source_sqlite_sha256": source_sha,
        "counts": {
            "users_total": len(rows["users"]),
            "users_by_hash_algo": algo_counts,
            "users_by_platform_role": role_counts,
            "sessions_skipped": len(rows["sessions"]),
            "scan_history_quarantined": len(rows["scan_history"]),
            "collected_products_staged": len(rows["collected_products"]),
            "annotations_staged": len(annotations_loaded),
        },
        "actions": {
            "users": "INSERT INTO akhanda_data.users (ON CONFLICT legacy_sqlite_id DO NOTHING)",
            "sessions": "SKIP — ephemeral plaintext tokens not migrated",
            "scan_history": "QUARANTINE — logged in migration_row_map as IMPORTED_TEST_QUARANTINE",
            "collected_products": "STAGE INTO akhanda_data.import_staging_products (trust_state=IMPORTED)",
            "dataset_annotations": (
                "STAGE INTO akhanda_data.import_staging_products (NEEDS_REVIEW / PARTIAL_MISSING_FIELDS)"
                if annotations_path is not None
                else "NOT_INCLUDED (pass --include-annotations to stage)"
            ),
        },
    }

    return {
        "summary": summary,
        "users": user_records,
        "sessions_ids": [hashlib.sha256(str(s["token"]).encode("utf-8")).hexdigest()[:16] for s in rows["sessions"]],
        "scan_history_ids": [str(r["id"]) for r in rows["scan_history"]],
        "staging": staging_records,
    }


def _import_psycopg() -> Any:
    try:
        import psycopg  # type: ignore[import-not-found]
        return psycopg
    except ImportError as exc:
        raise RuntimeError(
            "PostgreSQL driver 'psycopg' is not installed in this environment. "
            "Install it (e.g. `pip install psycopg[binary]`) before running with --execute."
        ) from exc


def execute_migration(plan: dict[str, Any], database_url: str) -> dict[str, Any]:
    psycopg = _import_psycopg()
    summary = plan["summary"]
    batch_id = uuid.uuid4()
    results = {
        "batch_id": str(batch_id),
        "users_inserted": 0,
        "users_existing": 0,
        "sessions_skipped": 0,
        "scan_history_quarantined": 0,
        "staging_inserted": 0,
        "staging_existing": 0,
    }

    with psycopg.connect(database_url, autocommit=False) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO akhanda_data.migration_batches (batch_id, source_db_sha256, status)
                VALUES (%s, %s, 'running')
                """,
                (batch_id, summary["source_sqlite_sha256"]),
            )

            for u in plan["users"]:
                cur.execute(
                    """
                    INSERT INTO akhanda_data.users
                        (id, legacy_sqlite_id, email, name, password_hash, hash_algo, platform_role, is_active, created_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, TRUE, %s)
                    ON CONFLICT (legacy_sqlite_id) DO NOTHING
                    """,
                    (
                        uuid.UUID(u["target_uuid"]),
                        u["legacy_sqlite_id"],
                        u["email"],
                        u["name"],
                        u["password_hash"],
                        u["hash_algo"],
                        u["platform_role"],
                        u["created_at"],
                    ),
                )
                if cur.rowcount == 1:
                    results["users_inserted"] += 1
                    row_status = "migrated"
                else:
                    results["users_existing"] += 1
                    row_status = "skipped_already_exists"

                cur.execute(
                    """
                    INSERT INTO akhanda_data.migration_row_map
                        (batch_id, source_table, source_id, target_table, target_uuid, status)
                    VALUES (%s, 'users', %s, 'akhanda_data.users', %s, %s)
                    ON CONFLICT (source_table, source_id) DO NOTHING
                    """,
                    (batch_id, str(u["legacy_sqlite_id"]), uuid.UUID(u["target_uuid"]), row_status),
                )

            for sid_hash in plan["sessions_ids"]:
                cur.execute(
                    """
                    INSERT INTO akhanda_data.migration_row_map
                        (batch_id, source_table, source_id, target_table, target_uuid, status, error_reason)
                    VALUES (%s, 'sessions', %s, 'none_skipped', NULL, 'SKIPPED_EPHEMERAL_SESSION', 'plaintext token; forced re-auth')
                    ON CONFLICT (source_table, source_id) DO NOTHING
                    """,
                    (batch_id, sid_hash),
                )
                results["sessions_skipped"] += 1

            for sh_id in plan["scan_history_ids"]:
                cur.execute(
                    """
                    INSERT INTO akhanda_data.migration_row_map
                        (batch_id, source_table, source_id, target_table, target_uuid, status, error_reason)
                    VALUES (%s, 'scan_history', %s, 'none_quarantined', NULL, 'IMPORTED_TEST_QUARANTINE', 'unverified alpha scan row')
                    ON CONFLICT (source_table, source_id) DO NOTHING
                    """,
                    (batch_id, sh_id),
                )
                results["scan_history_quarantined"] += 1

            for st in plan["staging"]:
                cur.execute(
                    """
                    INSERT INTO akhanda_data.import_staging_products
                        (id, source_name, source_record_id, product_name, raw_payload_json, trust_state)
                    VALUES (%s, %s, %s, %s, %s::jsonb, %s)
                    ON CONFLICT (source_name, source_record_id) DO NOTHING
                    """,
                    (
                        uuid.UUID(st["target_uuid"]),
                        st["source_name"],
                        st["source_record_id"],
                        st["product_name"],
                        json.dumps(st["raw_payload_json"]),
                        st["trust_state"],
                    ),
                )
                if cur.rowcount == 1:
                    results["staging_inserted"] += 1
                    row_status = "staged"
                else:
                    results["staging_existing"] += 1
                    row_status = "skipped_already_exists"

                cur.execute(
                    """
                    INSERT INTO akhanda_data.migration_row_map
                        (batch_id, source_table, source_id, target_table, target_uuid, status)
                    VALUES (%s, %s, %s, 'akhanda_data.import_staging_products', %s, %s)
                    ON CONFLICT (source_table, source_id) DO NOTHING
                    """,
                    (
                        batch_id,
                        st["source_name"],
                        st["source_record_id"],
                        uuid.UUID(st["target_uuid"]),
                        row_status,
                    ),
                )

            cur.execute(
                """
                UPDATE akhanda_data.migration_batches
                SET status = 'completed', completed_at = clock_timestamp()
                WHERE batch_id = %s
                """,
                (batch_id,),
            )
        conn.commit()

    return results


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Idempotent SQLite -> PostgreSQL ETL (Akhanda AI P1.2)")
    parser.add_argument("--sqlite-path", type=Path, default=DEFAULT_SQLITE, help="Path to source SQLite DB")
    parser.add_argument(
        "--include-annotations",
        action="store_true",
        help="Also stage dataset/annotations/products.json into import_staging_products",
    )
    parser.add_argument(
        "--annotations-path",
        type=Path,
        default=DEFAULT_ANNOTATIONS,
        help="Path to local annotations JSON (used with --include-annotations)",
    )
    parser.add_argument("--database-url", type=str, default=os.environ.get("DATABASE_URL"), help="Target PostgreSQL DSN")
    parser.add_argument("--execute", action="store_true", help="Write to PostgreSQL (default is --dry-run)")
    parser.add_argument("--dry-run", action="store_true", help="Print reconciliation plan without writing (default)")
    args = parser.parse_args(argv)

    ann_path = args.annotations_path if args.include_annotations else None
    plan = build_plan(args.sqlite_path, ann_path)

    if not args.execute:
        print(json.dumps(plan["summary"], indent=2))
        return 0

    if not args.database_url:
        print("ERROR: --execute requires --database-url or DATABASE_URL environment variable.", file=sys.stderr)
        return 2

    plan["summary"]["mode"] = "execute"
    results = execute_migration(plan, args.database_url)
    output = {**plan["summary"], "execution_results": results}
    print(json.dumps(output, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
