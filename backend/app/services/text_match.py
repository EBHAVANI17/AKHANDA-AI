"""Negation-aware text matching shared by the additive, ingredient, and allergen rules."""

import re
from collections.abc import Iterator

_NEGATED_BEFORE_RE = re.compile(
    r"(?:\b(?:no|non|not|without|zero|free\s+(?:from|of)))[\s-]+(?:(?:added|artificial|refined|any)\s+)*$"
)
_NEGATED_AFTER_RE = re.compile(r"^[\s-]*free\b(?![\s-]*flow)")


def is_negated(text: str, start: int, end: int) -> bool:
    """True for "no palm oil", "non-hydrogenated", "free from MSG", "caffeine-free".

    Only directly attached negations count: a missed negation is a false alarm,
    but an over-eager one would hide a real ingredient.
    """
    return bool(_NEGATED_BEFORE_RE.search(text[max(0, start - 40) : start]) or _NEGATED_AFTER_RE.match(text[end:]))


def find_mentions(pattern: str, text: str) -> Iterator[re.Match[str]]:
    """Yields occurrences of `pattern` that are not negated."""
    return (m for m in re.finditer(pattern, text) if not is_negated(text, m.start(), m.end()))


def mentions(pattern: str, text: str) -> bool:
    return next(find_mentions(pattern, text), None) is not None
