"""Spend limits. Every call that costs AI credits charges units before it runs."""

import hashlib
import hmac
import logging
import threading
from collections import Counter
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends, HTTPException, Request

from app import repo
from app.auth import OptionalUser, User
from app.config import settings
from app.db import STORAGE_ERRORS

logger = logging.getLogger(__name__)

HOUR, DAY = 3600, 86400

# Used only when the database is missing or down, so limits still hold within this process
_memory: Counter[tuple[str, int, int]] = Counter()
_memory_lock = threading.Lock()


def client_ip(request: Request) -> str:
    if settings.client_ip_header:
        value = request.headers.get(settings.client_ip_header, "").strip()
        if value:
            return value
    return request.client.host if request.client else "unknown"


def _subject(request: Request, user: User | None) -> str:
    if user:
        return f"user:{user.id}"
    # Keyed hash: stored counters must not reveal visitors' addresses
    key = (settings.database_url or "local").encode()
    return "ip:" + hmac.new(key, client_ip(request).encode(), hashlib.sha256).hexdigest()[:32]


def _add(subject: str, window: int, units: int) -> int:
    start = int(datetime.now(UTC).timestamp()) // window * window
    try:
        return repo.add_usage(subject, start, window, units)
    except STORAGE_ERRORS as exc:
        if settings.database_url:
            logger.error("Usage counters unavailable, counting in memory: %s", type(exc).__name__)
        with _memory_lock:
            for key in [k for k in _memory if k[1] + k[2] < start]:
                del _memory[key]
            _memory[(subject, start, window)] += units
            return _memory[(subject, start, window)]


def charge(request: Request, user: User | None, units: int) -> None:
    subject = _subject(request, user)
    hourly = settings.user_units_per_hour if user else settings.guest_units_per_hour
    daily = settings.user_units_per_day if user else settings.guest_units_per_day
    for window, limit in ((HOUR, hourly), (DAY, daily)):
        if _add(subject, window, units) > limit:
            now = int(datetime.now(UTC).timestamp())
            raise HTTPException(
                status_code=429,
                detail="You have reached the limit for now. Please try again later.",
                headers={"Retry-After": str(window - now % window)},
            )
    if _add("global", DAY, units) > settings.global_units_per_day:
        logger.error("Global daily spend cap reached")
        raise HTTPException(status_code=503, detail="The scanner is at its daily limit. Please try again tomorrow.")


def spend(units: int) -> Callable[..., None]:
    def check(request: Request, user: OptionalUser) -> None:
        charge(request, user, units)

    return check


SpendLabel = Annotated[None, Depends(spend(5))]
SpendQuestion = Annotated[None, Depends(spend(3))]
SpendBarcode = Annotated[None, Depends(spend(2))]
SpendOne = Annotated[None, Depends(spend(1))]
