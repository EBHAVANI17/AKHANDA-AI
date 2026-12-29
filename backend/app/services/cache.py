"""Best-effort cache in Postgres. Every failure is a miss: the app works without it, only slower."""

import asyncio
import hashlib
import logging
from typing import Any

from app import repo
from app.config import settings
from app.db import STORAGE_ERRORS

logger = logging.getLogger(__name__)


def cache_key(*parts: str) -> str:
    return hashlib.sha256("\x1f".join(parts).encode()).hexdigest()


async def get_many(kind: str, keys: list[str], max_age_days: int) -> dict[str, Any]:
    if not settings.database_url or not keys:
        return {}
    try:
        return await asyncio.to_thread(repo.cache_get, kind, keys, max_age_days)
    except STORAGE_ERRORS as exc:
        logger.warning("Cache read failed: %s", type(exc).__name__)
        return {}


async def put_many(kind: str, values: dict[str, Any]) -> None:
    if not settings.database_url or not values:
        return
    try:
        await asyncio.to_thread(repo.cache_put, kind, values)
    except STORAGE_ERRORS as exc:
        logger.warning("Cache write failed: %s", type(exc).__name__)
