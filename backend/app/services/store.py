"""
Lightweight SQLite store for hackathon Auth (Users/Admin), Scan History,
and Collected Product Dataset (front/back pack images + ground-truth labels).
"""

import hashlib
import json
import os
import secrets
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"
IMAGES_DIR = DATA_DIR / "collected_images"
DB_PATH = Path(os.environ.get("AKHANDA_SQLITE_PATH", str(DATA_DIR / "akhanda.db")))


def _connect():
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA foreign_keys = ON")
    return closing(conn)


def _hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 100_000)
    return f"pbkdf2_sha256${salt_hex}${dk.hex()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    if stored_hash.startswith("pbkdf2_sha256$"):
        parts = stored_hash.split("$")
        if len(parts) != 3:
            return False
        _, salt_hex, _ = parts
        return secrets.compare_digest(_hash_password(password, salt_hex), stored_hash)
    # Legacy SHA-256 fallback
    legacy = hashlib.sha256(password.encode("utf-8")).hexdigest()
    return secrets.compare_digest(legacy, stored_hash)


def init_db() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)

    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS scan_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_email TEXT,
                product_name TEXT NOT NULL,
                brand TEXT,
                source TEXT NOT NULL,
                verdict TEXT NOT NULL,
                health_score INTEGER NOT NULL,
                llm_provider TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS collected_products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                price_inr REAL,
                barcode TEXT,
                front_image_path TEXT,
                back_image_path TEXT,
                is_high_risk INTEGER NOT NULL DEFAULT 1,
                expected_additives_json TEXT NOT NULL DEFAULT '[]',
                notes TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS product_reviews (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_email TEXT,
                product_name TEXT NOT NULL,
                barcode TEXT,
                rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
                report_accurate INTEGER NOT NULL DEFAULT 1,
                flag_wrong_label INTEGER NOT NULL DEFAULT 0,
                comment TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            )
            """
        )

        # Seed default admin & demo user if not present
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            """
            INSERT OR IGNORE INTO users (email, name, password_hash, role, created_at)
            VALUES (?, ?, ?, 'admin', ?)
            """,
            ("admin@akhanda.ai", "Akhanda Admin", _hash_password("admin123"), now),
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO users (email, name, password_hash, role, created_at)
            VALUES (?, ?, ?, 'user', ?)
            """,
            ("user@akhanda.ai", "Demo User", _hash_password("user123"), now),
        )
        conn.commit()


def register_user(email: str, name: str, password: str) -> dict[str, Any]:
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    with _connect() as conn:
        try:
            conn.execute(
                "INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, 'user', ?)",
                (email.strip().lower(), name.strip(), _hash_password(password), now),
            )
            conn.commit()
        except sqlite3.IntegrityError as exc:
            raise ValueError("An account with this email already exists.") from exc
    return authenticate_user(email, password)


def authenticate_user(email: str, password: str) -> dict[str, Any]:
    init_db()
    with _connect() as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT id, email, name, password_hash, role FROM users WHERE email = ?",
            (email.strip().lower(),),
        ).fetchone()
        if not row or not _verify_password(password, row["password_hash"]):
            raise ValueError("Invalid email or password.")

        # Transparently upgrade legacy unsalted SHA-256 hashes on successful login
        if not row["password_hash"].startswith("pbkdf2_sha256$"):
            conn.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (_hash_password(password), row["id"]),
            )

        token = secrets.token_urlsafe(24)
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
            (token, row["id"], now),
        )
        conn.commit()
        return {
            "token": token,
            "user": {"id": row["id"], "email": row["email"], "name": row["name"], "role": row["role"]},
        }


def get_user_by_token(token: str) -> Optional[dict[str, Any]]:
    if not token:
        return None
    init_db()
    with _connect() as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            """
            SELECT u.id, u.email, u.name, u.role
            FROM sessions s JOIN users u ON s.user_id = u.id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
        return dict(row) if row else None


def log_scan(
    user_email: Optional[str],
    product_name: str,
    brand: Optional[str],
    source: str,
    verdict: str,
    health_score: int,
    llm_provider: str,
) -> None:
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    with _connect() as conn:
        conn.execute(
            """
            INSERT INTO scan_history (user_email, product_name, brand, source, verdict, health_score, llm_provider, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (user_email, product_name, brand, source, verdict, health_score, llm_provider, now),
        )
        conn.commit()


def save_collected_product(
    name: str,
    price_inr: Optional[float],
    barcode: Optional[str],
    is_high_risk: bool,
    expected_additives: list[str],
    notes: str,
    front_bytes: Optional[bytes] = None,
    front_ext: str = ".jpg",
    back_bytes: Optional[bytes] = None,
    back_ext: str = ".jpg",
) -> dict[str, Any]:
    init_db()
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S_%f")
    front_rel = None
    back_rel = None

    if front_bytes:
        front_name = f"pack_{stamp}_front{front_ext}"
        (IMAGES_DIR / front_name).write_bytes(front_bytes)
        front_rel = f"data/collected_images/{front_name}"

    if back_bytes:
        back_name = f"pack_{stamp}_back{back_ext}"
        (IMAGES_DIR / back_name).write_bytes(back_bytes)
        back_rel = f"data/collected_images/{back_name}"

    now = datetime.now(timezone.utc).isoformat()
    with _connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO collected_products
            (name, price_inr, barcode, front_image_path, back_image_path, is_high_risk, expected_additives_json, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                name.strip(),
                price_inr,
                barcode.strip() if barcode else None,
                front_rel,
                back_rel,
                1 if is_high_risk else 0,
                json.dumps(expected_additives),
                notes.strip(),
                now,
            ),
        )
        conn.commit()
        return {"id": cur.lastrowid, "name": name, "front_image_path": front_rel, "back_image_path": back_rel}


def save_product_review(
    user_email: Optional[str],
    product_name: str,
    barcode: Optional[str],
    rating: int,
    report_accurate: bool,
    flag_wrong_label: bool,
    comment: str,
) -> dict[str, Any]:
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    with _connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO product_reviews
            (user_email, product_name, barcode, rating, report_accurate, flag_wrong_label, comment, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_email,
                product_name.strip(),
                barcode.strip() if barcode else None,
                int(rating),
                1 if report_accurate else 0,
                1 if flag_wrong_label else 0,
                comment.strip()[:1000],
                now,
            ),
        )
        conn.commit()
        return {
            "id": cur.lastrowid,
            "product_name": product_name.strip(),
            "rating": int(rating),
            "report_accurate": bool(report_accurate),
            "flag_wrong_label": bool(flag_wrong_label),
            "comment": comment.strip()[:1000],
            "created_at": now,
        }


def list_product_reviews(product_name: Optional[str] = None, limit: int = 20) -> list[dict[str, Any]]:
    init_db()
    with _connect() as conn:
        conn.row_factory = sqlite3.Row
        if product_name:
            rows = conn.execute(
                """
                SELECT id, product_name, barcode, rating, report_accurate, flag_wrong_label, comment, created_at
                FROM product_reviews
                WHERE LOWER(product_name) = LOWER(?)
                ORDER BY id DESC LIMIT ?
                """,
                (product_name.strip(), limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT id, product_name, barcode, rating, report_accurate, flag_wrong_label, comment, created_at
                FROM product_reviews
                ORDER BY id DESC LIMIT ?
                """,
                (limit,),
            ).fetchall()
    result = []
    for r in rows:
        item = dict(r)
        item["report_accurate"] = bool(item["report_accurate"])
        item["flag_wrong_label"] = bool(item["flag_wrong_label"])
        result.append(item)
    return result


def get_admin_overview() -> dict[str, Any]:
    init_db()
    with _connect() as conn:
        conn.row_factory = sqlite3.Row
        users = [dict(r) for r in conn.execute("SELECT id, email, name, role, created_at FROM users ORDER BY id DESC").fetchall()]
        scans = [dict(r) for r in conn.execute("SELECT * FROM scan_history ORDER BY id DESC LIMIT 50").fetchall()]
        products = [dict(r) for r in conn.execute("SELECT * FROM collected_products ORDER BY id DESC LIMIT 100").fetchall()]
        reviews_raw = [dict(r) for r in conn.execute("SELECT * FROM product_reviews ORDER BY id DESC LIMIT 50").fetchall()]

    for p in products:
        p["expected_additives"] = json.loads(p.pop("expected_additives_json", "[]"))
        p["is_high_risk"] = bool(p["is_high_risk"])
    for rev in reviews_raw:
        rev["report_accurate"] = bool(rev["report_accurate"])
        rev["flag_wrong_label"] = bool(rev["flag_wrong_label"])

    return {
        "stats": {
            "total_users": len(users),
            "total_scans": len(scans),
            "collected_products": len(products),
            "total_reviews": len(reviews_raw),
            "flagged_reviews": sum(1 for r in reviews_raw if r["flag_wrong_label"]),
        },
        "users": users,
        "recent_scans": scans,
        "collected_products": products,
        "recent_reviews": reviews_raw,
    }
