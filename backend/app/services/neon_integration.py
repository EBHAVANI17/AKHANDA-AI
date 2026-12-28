"""
Neon Lakebase Postgres + AI Gateway + Auth + Functions integration helpers.
Uses pooled DATABASE_URL for runtime queries and keeps offline SQLite tests isolated.
"""

from __future__ import annotations

from typing import Any, Optional
import httpx

from app.config import settings


def mirror_scan_to_neon(
    product_name: str,
    brand: Optional[str],
    source: str,
    verdict: str,
    health_score: int,
    llm_provider: str,
) -> Optional[str]:
    """Best-effort insert into Neon akhanda_live_scans returning txid, or None when unconfigured."""
    if not settings.database_url:
        return None
    try:
        import psycopg
        with psycopg.connect(settings.database_url, autocommit=True) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO akhanda_live_scans
                        (product_name, brand, source, verdict, health_score, llm_provider)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    RETURNING pg_current_xact_id()::text
                    """,
                    (product_name, brand, source, verdict, health_score, llm_provider),
                )
                row = cur.fetchone()
                return str(row[0]) if row else None
    except Exception:
        return None


async def check_neon_services_status() -> dict[str, Any]:
    """Read-only live connectivity probe for Postgres, Auth, AI Gateway, and Realtime."""
    status: dict[str, Any] = {
        "branch": settings.neon_branch or None,
        "postgres": {"configured": bool(settings.database_url), "connected": False},
        "auth": {"configured": bool(settings.neon_auth_base_url), "jwks_ok": False},
        "ai_gateway": {"configured": bool(settings.neon_ai_gateway_base_url and settings.neon_ai_gateway_token)},
        "realtime": {"configured": bool(settings.neon_realtime_url and settings.neon_realtime_secret)},
        "functions": {"configured": bool(settings.neon_branch_id and settings.neon_function_host_suffix)},
    }

    if settings.database_url:
        try:
            import psycopg
            with psycopg.connect(settings.database_url, autocommit=True, connect_timeout=5) as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT current_database(), (SELECT COUNT(*) FROM akhanda_live_scans)")
                    db_name, count = cur.fetchone()
                    status["postgres"].update({"connected": True, "database": db_name, "live_scans_count": count})
        except Exception as exc:
            status["postgres"]["error"] = str(exc)[:180]

    async with httpx.AsyncClient(timeout=8.0) as client:
        if settings.neon_auth_jwks_url:
            try:
                r = await client.get(settings.neon_auth_jwks_url)
                status["auth"]["jwks_ok"] = r.status_code == 200
                status["auth"]["http_status"] = r.status_code
            except Exception as exc:
                status["auth"]["error"] = str(exc)[:180]

        if settings.neon_ai_gateway_base_url and settings.neon_ai_gateway_token:
            try:
                gw_url = f"{settings.neon_ai_gateway_base_url.rstrip('/')}/v1/models"
                r = await client.get(gw_url, headers={"Authorization": f"Bearer {settings.neon_ai_gateway_token}"})
                payload = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
                models = payload.get("data") or []
                enabled = [m for m in models if m.get("enabled")]
                status["ai_gateway"].update(
                    {
                        "http_status": r.status_code,
                        "total_models": len(models),
                        "enabled_models": len(enabled),
                        "unavailable_reason": None if enabled else (models[0].get("unavailable_reason") if models else None),
                    }
                )
            except Exception as exc:
                status["ai_gateway"]["error"] = str(exc)[:180]

    return status
