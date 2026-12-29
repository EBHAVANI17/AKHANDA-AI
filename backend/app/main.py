import asyncio
import logging
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app import db, metrics, repo
from app.config import settings
from app.db import STORAGE_ERRORS
from app.routers import account, admin, scanner

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)  # its lines include full URLs
logger = logging.getLogger("app")

MAX_BODY_BYTES = 25 * 1024 * 1024


async def _daily_cleanup() -> None:
    while True:
        try:
            await asyncio.to_thread(repo.delete_expired, settings.scan_retention_days)
        except STORAGE_ERRORS as exc:
            logger.error("Cleanup failed: %s", type(exc).__name__)
        await asyncio.sleep(24 * 3600)


async def _save_metrics() -> None:
    taken = metrics.take()
    if not taken:
        return  # an idle app must let the database sleep
    try:
        await asyncio.to_thread(repo.add_metrics, taken)
    except STORAGE_ERRORS as exc:
        metrics.put_back(taken)
        logger.error("Saving metrics failed: %s", type(exc).__name__)


async def _save_metrics_every_minute() -> None:
    while True:
        await asyncio.sleep(60)
        await _save_metrics()


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    jobs: list[asyncio.Task[None]] = []
    if settings.database_url:
        try:
            await asyncio.to_thread(db.migrate)
        except STORAGE_ERRORS as exc:
            logger.error("Migrations failed; history and reviews will not work: %s", exc)
        jobs = [asyncio.create_task(_daily_cleanup()), asyncio.create_task(_save_metrics_every_minute())]
    else:
        logger.warning("DATABASE_URL is not set: scanning works, but nothing is saved")
    yield
    for job in jobs:
        job.cancel()
    if settings.database_url:
        await _save_metrics()
    await asyncio.to_thread(db.close_pool)


app = FastAPI(title="Akhanda Food Scanner API", version="1.0.0", lifespan=lifespan)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = uuid.uuid4().hex[:12]
    started = time.perf_counter()
    length = request.headers.get("content-length", "0")
    if length.isdigit() and int(length) > MAX_BODY_BYTES:
        return JSONResponse({"detail": "The upload is too large."}, status_code=413)
    try:
        response = await call_next(request)
    except STORAGE_ERRORS as exc:
        logger.error("request=%s storage error: %s", request_id, type(exc).__name__)
        response = JSONResponse(
            {"detail": "Saved data is unavailable right now. Please try again.", "request_id": request_id}, status_code=503
        )
    except UnicodeEncodeError:  # half of an emoji: it can be read as JSON but not written back
        response = JSONResponse({"detail": "Some details were not valid."}, status_code=422)
    except Exception:
        # Details stay in the server log; the visitor gets an ID to quote
        logger.exception("request=%s unhandled error", request_id)
        response = JSONResponse(
            {"detail": "Something went wrong. Please try again.", "request_id": request_id}, status_code=500
        )
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    if request.url.path != "/health":
        ms = (time.perf_counter() - started) * 1000
        route = getattr(request.scope.get("route"), "path", None)
        if route and route != "/ready":  # the pattern, never the address itself: that can hold IDs
            metrics.record(f"{request.method} {route}", response.status_code < 500, ms)
        logger.info(
            "request=%s %s %s status=%d ms=%d", request_id, request.method, request.url.path, response.status_code, ms
        )
    return response


@app.exception_handler(RequestValidationError)
async def invalid_request(_: Request, exc: RequestValidationError) -> JSONResponse:
    # Without the values that were sent: some, such as NaN, cannot be written as JSON
    return JSONResponse({"detail": [{k: e[k] for k in ("type", "loc", "msg")} for e in exc.errors()]}, status_code=422)


class BodyLimit:
    """Counts the bytes that arrive: a sender may leave out the content-length that request_context checks."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        size = 0

        async def counted() -> Message:
            nonlocal size
            message = await receive()
            size += len(message.get("body", b""))
            if size > MAX_BODY_BYTES:
                raise HTTPException(status_code=413, detail="The upload is too large.")
            return message

        await self.app(scope, counted if scope["type"] == "http" else receive, send)


app.add_middleware(BodyLimit)
# Added last so it wraps everything: error responses also need CORS headers to be readable by the page
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.allowed_origins.split(",") if o.strip()],
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["X-Request-ID", "Retry-After"],
)
app.include_router(scanner.router)
app.include_router(account.router)
app.include_router(admin.router)


@app.get("/health")
async def health() -> dict[str, str]:
    """Liveness only: must stay fast and must not wake the database."""
    return {"status": "ok"}


@app.get("/ready")
async def ready() -> JSONResponse:
    def check() -> None:
        with db.connection() as conn:
            conn.execute("SELECT 1 FROM scanner.schema_migrations LIMIT 1")

    try:
        await run_in_threadpool(check)
    except STORAGE_ERRORS:
        return JSONResponse({"status": "database unavailable"}, status_code=503)
    if metrics.ai_is_down():
        return JSONResponse({"status": "ai unavailable"}, status_code=503)
    return JSONResponse({"status": "ok"})
