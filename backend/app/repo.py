"""All SQL the app runs. Functions are synchronous; async code calls them through asyncio.to_thread."""

from typing import Any

from psycopg.types.json import Jsonb

from app.db import connection
from app.metrics import Totals


def touch_profile(user_id: str, email: str | None) -> str:
    """Creates the profile on first sight and returns the user's role."""
    with connection() as conn:
        row = conn.execute(
            """
            INSERT INTO scanner.profiles (user_id, email) VALUES (%s, %s)
            ON CONFLICT (user_id) DO UPDATE
                SET last_seen_at = now(), email = coalesce(excluded.email, scanner.profiles.email)
            RETURNING role
            """,
            (user_id, email),
        ).fetchone()
        return row["role"] if row else "user"


def add_usage(subject: str, window_start: int, window_secs: int, units: int) -> int:
    with connection() as conn:
        row = conn.execute(
            """
            INSERT INTO scanner.usage_counters (subject, window_start, window_secs, units)
            VALUES (%s, to_timestamp(%s), %s, %s)
            ON CONFLICT (subject, window_secs, window_start)
                DO UPDATE SET units = scanner.usage_counters.units + excluded.units
            RETURNING units
            """,
            (subject, window_start, window_secs, units),
        ).fetchone()
        return row["units"] if row else units


# --- caches ---------------------------------------------------------------


def cache_get(kind: str, keys: list[str], max_age_days: int) -> dict[str, Any]:
    with connection() as conn:
        rows = conn.execute(
            "SELECT key, value FROM scanner.cache "
            "WHERE kind = %s AND key = ANY(%s) AND created_at > now() - make_interval(days => %s)",
            (kind, keys, max_age_days),
        ).fetchall()
        return {r["key"]: r["value"] for r in rows}


def cache_put(kind: str, values: dict[str, Any]) -> None:
    if not values:
        return
    with connection() as conn, conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO scanner.cache (kind, key, value) VALUES (%s, %s, %s) "
            "ON CONFLICT (kind, key) DO UPDATE SET value = excluded.value, created_at = now()",
            # Sorted so that two writers never lock the same rows in opposite orders
            [(kind, key, Jsonb(value)) for key, value in sorted(values.items())],
        )


# --- scans ----------------------------------------------------------------


def save_scan(user_id: str | None, scan: dict[str, Any], result: dict[str, Any] | None) -> str:
    with connection() as conn:
        row = conn.execute(
            """
            INSERT INTO scanner.scans
                (user_id, product_name, brand, barcode, source, verdict, health_score, rule_version, engine, result)
            VALUES (%(user_id)s, %(product_name)s, %(brand)s, %(barcode)s, %(source)s, %(verdict)s,
                    %(health_score)s, %(rule_version)s, %(engine)s, %(result)s)
            RETURNING id::text AS id
            """,
            {**scan, "user_id": user_id, "result": Jsonb(result) if user_id and result else None},
        ).fetchone()
        assert row
        return row["id"]


def list_scans(user_id: str, limit: int = 100) -> list[dict[str, Any]]:
    with connection() as conn:
        return conn.execute(
            "SELECT id::text AS id, product_name, brand, barcode, source, verdict, health_score, created_at, "
            # On the day of the scan; the app counts on from there
            "(result #>> '{report,origin_and_freshness,days_remaining}')::int AS days_remaining "
            "FROM scanner.scans WHERE user_id = %s ORDER BY created_at DESC LIMIT %s",
            (user_id, limit),
        ).fetchall()


def get_scan(user_id: str, scan_id: str) -> dict[str, Any] | None:
    with connection() as conn:
        row = conn.execute(
            "SELECT result FROM scanner.scans WHERE user_id = %s AND id = %s", (user_id, scan_id)
        ).fetchone()
        return row["result"] if row else None


def delete_scan(user_id: str, scan_id: str) -> bool:
    with connection() as conn:
        return conn.execute(
            "DELETE FROM scanner.scans WHERE user_id = %s AND id = %s", (user_id, scan_id)
        ).rowcount > 0


# --- the user's own data --------------------------------------------------


def record_consent(user_id: str, kind: str, granted: bool, policy_version: str) -> None:
    with connection() as conn:
        conn.execute(
            "INSERT INTO scanner.consents (user_id, kind, granted, policy_version) VALUES (%s, %s, %s, %s)",
            (user_id, kind, granted, policy_version),
        )


def export_user(user_id: str) -> dict[str, Any]:
    with connection() as conn:
        def rows(sql: str) -> list[dict[str, Any]]:
            return conn.execute(sql, (user_id,)).fetchall()  # type: ignore[arg-type]

        return {
            "profile": rows("SELECT email, role, created_at, last_seen_at FROM scanner.profiles WHERE user_id = %s"),
            "consents": rows(
                "SELECT kind, granted, policy_version, created_at FROM scanner.consents WHERE user_id = %s ORDER BY id"
            ),
            "scans": rows(
                "SELECT product_name, verdict, health_score, created_at, result FROM scanner.scans "
                "WHERE user_id = %s ORDER BY created_at"
            ),
            "reviews": rows(
                "SELECT product_name, rating, report_accurate, flag_wrong_label, comment, created_at "
                "FROM scanner.reviews WHERE user_id = %s ORDER BY id"
            ),
        }


def delete_user_data(user_id: str) -> None:
    """Scans, reviews and consents go with the profile (ON DELETE CASCADE).

    An admin keeps the bare profile row, so that deleting their data does not lock them out.
    """
    with connection() as conn:
        for table in ("scans", "reviews", "consents"):
            conn.execute(f"DELETE FROM scanner.{table} WHERE user_id = %s", (user_id,))  # type: ignore[arg-type]
        conn.execute("DELETE FROM scanner.usage_counters WHERE subject = %s AND window_secs < 86400", (f"user:{user_id}",))
        conn.execute("DELETE FROM scanner.profiles WHERE user_id = %s AND role <> 'admin'", (user_id,))


def delete_expired(scan_days: int) -> None:
    with connection() as conn:
        conn.execute("DELETE FROM scanner.scans WHERE created_at < now() - make_interval(days => %s)", (scan_days,))
        conn.execute("DELETE FROM scanner.cache WHERE created_at < now() - interval '90 days'")
        conn.execute("DELETE FROM scanner.usage_counters WHERE window_start < now() - interval '14 days'")
        conn.execute("DELETE FROM scanner.metrics WHERE hour < now() - interval '30 days'")


# --- reviews --------------------------------------------------------------

_REVIEW_COLUMNS = "id, product_name, rating, report_accurate, flag_wrong_label, comment, created_at"


def save_review(user_id: str | None, review: dict[str, Any]) -> dict[str, Any]:
    with connection() as conn:
        row = conn.execute(
            f"""
            INSERT INTO scanner.reviews
                (user_id, product_name, barcode, rating, report_accurate, flag_wrong_label, comment)
            VALUES (%(user_id)s, %(product_name)s, %(barcode)s, %(rating)s, %(report_accurate)s,
                    %(flag_wrong_label)s, %(comment)s)
            RETURNING {_REVIEW_COLUMNS}
            """,  # type: ignore[arg-type]
            {**review, "user_id": user_id},
        ).fetchone()
        assert row
        return row


def list_reviews(product_name: str, limit: int = 20) -> list[dict[str, Any]]:
    with connection() as conn:
        return conn.execute(
            f"SELECT {_REVIEW_COLUMNS} FROM scanner.reviews "  # type: ignore[arg-type]
            "WHERE lower(product_name) = lower(%s) ORDER BY id DESC LIMIT %s",
            (product_name, limit),
        ).fetchall()


def delete_review(review_id: int) -> bool:
    with connection() as conn:
        return conn.execute("DELETE FROM scanner.reviews WHERE id = %s", (review_id,)).rowcount > 0


# --- admin ----------------------------------------------------------------


def add_metrics(totals: dict[tuple[int, str], Totals]) -> None:
    with connection() as conn, conn.cursor() as cur:
        cur.executemany(
            """
            INSERT INTO scanner.metrics (hour, name, total, failed, total_ms, max_ms)
            VALUES (to_timestamp(%s), %s, %s, %s, %s, %s)
            ON CONFLICT (hour, name) DO UPDATE
                SET total = scanner.metrics.total + excluded.total, failed = scanner.metrics.failed + excluded.failed,
                    total_ms = scanner.metrics.total_ms + excluded.total_ms,
                    max_ms = greatest(scanner.metrics.max_ms, excluded.max_ms)
            """,
            [(hour, name, t.total, t.failed, t.total_ms, t.max_ms) for (hour, name), t in sorted(totals.items())],
        )


def save_collected_product(product: dict[str, Any], images: dict[str, tuple[str, bytes]]) -> int:
    with connection() as conn:
        row = conn.execute(
            """
            INSERT INTO scanner.collected_products (name, price_inr, barcode, is_high_risk, expected_additives, notes)
            VALUES (%(name)s, %(price_inr)s, %(barcode)s, %(is_high_risk)s, %(expected_additives)s, %(notes)s)
            RETURNING id
            """,
            {**product, "expected_additives": Jsonb(product["expected_additives"])},
        ).fetchone()
        assert row
        for side, (content_type, data) in images.items():
            conn.execute(
                "INSERT INTO scanner.collected_images (product_id, side, content_type, data) VALUES (%s, %s, %s, %s)",
                (row["id"], side, content_type, data),
            )
        return row["id"]


def get_collected_image(product_id: int, side: str) -> dict[str, Any] | None:
    with connection() as conn:
        return conn.execute(
            "SELECT content_type, data FROM scanner.collected_images WHERE product_id = %s AND side = %s",
            (product_id, side),
        ).fetchone()


def admin_overview() -> dict[str, Any]:
    with connection() as conn:
        stats = conn.execute(
            """
            SELECT (SELECT count(*) FROM scanner.profiles) AS total_users,
                   (SELECT count(*) FROM scanner.profiles WHERE created_at > now() - interval '7 days') AS new_users_7d,
                   (SELECT count(*) FROM scanner.profiles WHERE last_seen_at > now() - interval '24 hours')
                       AS active_users_24h,
                   (SELECT count(*) FROM scanner.profiles WHERE last_seen_at > now() - interval '7 days')
                       AS active_users_7d,
                   (SELECT count(*) FROM scanner.scans) AS total_scans,
                   (SELECT count(*) FROM scanner.scans WHERE created_at > now() - interval '24 hours') AS scans_24h,
                   (SELECT count(*) FROM scanner.collected_products) AS collected_products,
                   (SELECT count(*) FROM scanner.reviews) AS total_reviews,
                   (SELECT count(*) FROM scanner.reviews WHERE flag_wrong_label) AS flagged_reviews
            """
        ).fetchone()
        # People are counted from the daily spend counters, where a guest is only a hashed address.
        # Guests on one shared network count once. Counters are kept for 14 days; days are in UTC.
        daily_people = conn.execute(
            """
            WITH days AS (
                SELECT generate_series(0, 13) AS ago, date_trunc('day', now() AT TIME ZONE 'UTC')::date AS today
            ), people AS (
                SELECT (window_start AT TIME ZONE 'UTC')::date AS day,
                       count(*) FILTER (WHERE subject LIKE 'user:%') AS accounts,
                       count(*) FILTER (WHERE subject LIKE 'ip:%') AS guests
                FROM scanner.usage_counters WHERE window_secs = 86400 GROUP BY 1
            ), scans AS (
                SELECT (created_at AT TIME ZONE 'UTC')::date AS day, count(*) AS scans
                FROM scanner.scans WHERE created_at > now() - interval '15 days' GROUP BY 1
            )
            SELECT today - ago AS day, coalesce(accounts, 0) AS accounts, coalesce(guests, 0) AS guests,
                   coalesce(scans, 0) AS scans
            FROM days LEFT JOIN people ON people.day = today - ago LEFT JOIN scans ON scans.day = today - ago
            ORDER BY ago
            """
        ).fetchall()
        usage = conn.execute(
            "SELECT window_start::date AS day, units FROM scanner.usage_counters "
            "WHERE subject = 'global' ORDER BY window_start DESC LIMIT 14"
        ).fetchall()
        health = conn.execute(
            "SELECT name, sum(total)::int AS total, sum(failed)::int AS failed, "
            "(sum(total_ms) / sum(total))::int AS average_ms, max(max_ms) AS slowest_ms FROM scanner.metrics "
            "WHERE hour > now() - interval '24 hours' GROUP BY name ORDER BY failed DESC, total DESC LIMIT 40"
        ).fetchall()
        # Scans are listed without the person: an admin has no need to see who scanned what
        scans = conn.execute(
            "SELECT id::text AS id, product_name, brand, source, verdict, health_score, engine, created_at "
            "FROM scanner.scans ORDER BY created_at DESC LIMIT 50"
        ).fetchall()
        reviews = conn.execute(
            f"SELECT {_REVIEW_COLUMNS} FROM scanner.reviews ORDER BY id DESC LIMIT 50"  # type: ignore[arg-type]
        ).fetchall()
        products = conn.execute(
            """
            SELECT p.id, p.name, p.price_inr::float AS price_inr, p.barcode, p.is_high_risk, p.expected_additives,
                   p.notes, p.created_at,
                   coalesce(array_agg(i.side ORDER BY i.side) FILTER (WHERE i.side IS NOT NULL), '{}') AS images
            FROM scanner.collected_products p LEFT JOIN scanner.collected_images i ON i.product_id = p.id
            GROUP BY p.id ORDER BY p.id DESC LIMIT 500
            """
        ).fetchall()
    return {
        "stats": stats,
        "daily_people": daily_people,
        "daily_units": usage,
        "health_24h": health,
        "recent_scans": scans,
        "recent_reviews": reviews,
        "collected_products": products,
    }
