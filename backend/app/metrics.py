"""Counts requests and AI calls in memory; the app writes the totals to Postgres once a minute."""

import threading
import time
from collections import deque
from dataclasses import dataclass

AI_ANSWERS_WATCHED = 5
AI_MEMORY_SECONDS = 3600


@dataclass
class Totals:
    total: int = 0
    failed: int = 0
    total_ms: int = 0
    max_ms: int = 0


_lock = threading.Lock()
_pending: dict[tuple[int, str], Totals] = {}
_ai_answers: deque[tuple[float, bool]] = deque(maxlen=AI_ANSWERS_WATCHED)


def _add(key: tuple[int, str], new: Totals) -> None:
    with _lock:
        t = _pending.setdefault(key, Totals())
        t.total += new.total
        t.failed += new.failed
        t.total_ms += new.total_ms
        t.max_ms = max(t.max_ms, new.max_ms)


def record(name: str, ok: bool, ms: float) -> None:
    _add((int(time.time() // 3600 * 3600), name), Totals(1, int(not ok), int(ms), int(ms)))


def record_ai_answer(ok: bool) -> None:
    """One question to the AI, after trying every provider."""
    _ai_answers.append((time.time(), ok))


def ai_is_down() -> bool:
    """True when the last few questions all failed. Old failures are forgotten, or a quiet app could never recover."""
    recent = [ok for at, ok in list(_ai_answers) if time.time() - at < AI_MEMORY_SECONDS]
    return len(recent) == AI_ANSWERS_WATCHED and not any(recent)


def take() -> dict[tuple[int, str], Totals]:
    global _pending
    with _lock:
        taken, _pending = _pending, {}
    return taken


def put_back(taken: dict[tuple[int, str], Totals]) -> None:
    for key, totals in taken.items():
        _add(key, totals)
