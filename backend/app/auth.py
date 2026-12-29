"""Verifies Neon Auth sessions. Identity comes from Neon; the admin role comes from our own table."""

import logging
import threading
from typing import Annotated
from urllib.parse import urlsplit

import jwt
from fastapi import Depends, Header, HTTPException
from jwt import PyJWKClient
from pydantic import BaseModel

from app import repo
from app.config import settings
from app.db import STORAGE_ERRORS

logger = logging.getLogger(__name__)

_jwks: PyJWKClient | None = None
_jwks_lock = threading.Lock()


class User(BaseModel):
    id: str
    email: str | None = None
    role: str = "user"


def _signing_key(token: str):
    global _jwks
    with _jwks_lock:
        if _jwks is None:
            url = settings.neon_auth_jwks_url or f"{settings.neon_auth_base_url.rstrip('/')}/.well-known/jwks.json"
            _jwks = PyJWKClient(url, cache_keys=True, lifespan=3600, timeout=8)
    return _jwks.get_signing_key_from_jwt(token).key


def _verify(token: str) -> dict:
    parts = urlsplit(settings.neon_auth_base_url)
    origin = f"{parts.scheme}://{parts.netloc}"
    return jwt.decode(
        token,
        _signing_key(token),
        algorithms=["EdDSA"],
        issuer=origin,
        audience=origin,
        options={"require": ["exp", "sub", "iss", "aud"]},
    )


def optional_user(authorization: Annotated[str | None, Header()] = None) -> User | None:
    """None for guests. A bad or expired token is an error, not a silent downgrade to guest."""
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip() or not settings.neon_auth_base_url:
        raise HTTPException(status_code=401, detail="Please sign in again.")
    try:
        claims = _verify(token.strip())
    except jwt.PyJWKClientConnectionError as exc:
        logger.error("Could not reach the login service: %s", exc)
        raise HTTPException(status_code=503, detail="Sign-in is unavailable right now. Please try again.") from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Please sign in again.") from exc
    user = User(id=claims["sub"], email=claims.get("email"))
    try:
        user.role = repo.touch_profile(user.id, user.email)
    except STORAGE_ERRORS as exc:
        logger.error("Profile lookup failed: %s", type(exc).__name__)
        # scanning still works without a database; everything that stores data checks for itself
    return user


OptionalUser = Annotated[User | None, Depends(optional_user)]


def required_user(user: OptionalUser) -> User:
    if user is None:
        raise HTTPException(status_code=401, detail="Please sign in.")
    return user


CurrentUser = Annotated[User, Depends(required_user)]


def admin_user(user: CurrentUser) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required.")
    return user


AdminUser = Annotated[User, Depends(admin_user)]
