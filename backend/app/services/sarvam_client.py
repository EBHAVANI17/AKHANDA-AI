"""One shared Sarvam client. The SDK is synchronous, so calls run in worker threads to keep the server responsive."""

import asyncio
from collections.abc import Callable
from functools import lru_cache
from typing import Any

from sarvamai import SarvamAI

from app.config import settings

# The SDK retries rate limits (429) and server errors itself, honouring Retry-After
REQUEST_OPTIONS: Any = {"timeout_in_seconds": 60, "max_retries": 2}


@lru_cache(maxsize=1)
def _client(api_key: str) -> SarvamAI:
    return SarvamAI(api_subscription_key=api_key, timeout=60)


def get_client() -> SarvamAI:
    if not settings.has_sarvam():
        raise RuntimeError("SARVAM_API_KEY is not configured")
    return _client(settings.sarvam_api_key)


async def call(method: Callable[..., Any], **kwargs: Any) -> Any:
    return await asyncio.to_thread(method, **kwargs, request_options=REQUEST_OPTIONS)
