"""
Supported languages: English plus the 22 languages of the Eighth Schedule.

Every language has text and voice. Bulbul officially speaks 11 of them; the other 12 are
read by the closest Bulbul voice, chosen by listening back with Sarvam speech-to-text.

Fixed messages in data/fixed_messages.json were machine-translated with sarvam-translate
and checked by back-translation, not by native speakers.
"""

import asyncio
import json
import logging
import re
from collections.abc import Callable
from pathlib import Path
from typing import Literal, NamedTuple

from app.config import settings
from app.schemas import LanguageCode
from app.services import cache, sarvam_client
from app.services.speech_scripts import manipuri_for_speech, santali_for_speech

logger = logging.getLogger(__name__)

TRANSLATE_MODEL = "sarvam-translate:v1"
MAX_TRANSLATE_CHARS = 2000


class Language(NamedTuple):
    english_name: str
    # Malayalam and Odia have no Bulbul v4 voice of their own, so they borrow a neighbouring one
    speaker: str
    voice_code: LanguageCode | None = None  # set when Bulbul must read this as another language
    for_speech: Callable[[str], str] | None = None  # respelling for scripts Bulbul rejects


LANGUAGES: dict[LanguageCode, Language] = {
    "en-IN": Language("English", "aparna_en_edtech"),
    "hi-IN": Language("Hindi", "kavya_hi_conversational"),
    "bn-IN": Language("Bengali", "roopa_bn_conversational"),
    "te-IN": Language("Telugu", "kavitha_te_narration"),
    "mr-IN": Language("Marathi", "ishita_mr_conversational"),
    "ta-IN": Language("Tamil", "vijay_ta_narration"),
    "ur-IN": Language("Urdu", "kavya_hi_conversational", "hi-IN"),
    "gu-IN": Language("Gujarati", "pooja_gu_conversational"),
    "kn-IN": Language("Kannada", "chaitra_kn_conversation"),
    "ml-IN": Language("Malayalam", "kavitha_te_narration"),
    "od-IN": Language("Odia", "roopa_bn_conversational"),
    "pa-IN": Language("Punjabi", "harpreet_pa_narration"),
    "as-IN": Language("Assamese", "roopa_bn_conversational", "bn-IN"),
    "mai-IN": Language("Maithili", "kavya_hi_conversational", "hi-IN"),
    "sat-IN": Language("Santali", "kavya_hi_conversational", "hi-IN", santali_for_speech),
    "ks-IN": Language("Kashmiri", "kavya_hi_conversational", "hi-IN"),
    "ne-IN": Language("Nepali", "kavya_hi_conversational", "hi-IN"),
    "sd-IN": Language("Sindhi", "kavya_hi_conversational", "hi-IN"),
    "kok-IN": Language("Konkani", "ishita_mr_conversational", "mr-IN"),
    "doi-IN": Language("Dogri", "kavya_hi_conversational", "hi-IN"),
    "mni-IN": Language("Manipuri", "kavya_hi_conversational", "hi-IN", manipuri_for_speech),
    "brx-IN": Language("Bodo", "kavya_hi_conversational", "hi-IN"),
    "sa-IN": Language("Sanskrit", "kavya_hi_conversational", "hi-IN"),
}

FixedMessage = Literal["insufficient", "allergen", "degraded", "medicine", "medicine_allergy"]
_FIXED_MESSAGES: dict[str, dict[str, str]] = json.loads(
    (Path(__file__).resolve().parent.parent / "data" / "fixed_messages.json").read_text(encoding="utf-8")
)

# Unicode block -> languages written in it; the first is used unless the user picked another one
_SCRIPTS: list[tuple[str, tuple[LanguageCode, ...]]] = [
    (r"[\u0900-\u097f]", ("hi-IN", "mr-IN", "ne-IN", "mai-IN", "kok-IN", "doi-IN", "brx-IN", "sa-IN", "sd-IN")),
    (r"[\u0980-\u09ff]", ("bn-IN", "as-IN")),
    (r"[\u0a00-\u0a7f]", ("pa-IN",)),
    (r"[\u0a80-\u0aff]", ("gu-IN",)),
    (r"[\u0b00-\u0b7f]", ("od-IN",)),
    (r"[\u0b80-\u0bff]", ("ta-IN",)),
    (r"[\u0c00-\u0c7f]", ("te-IN",)),
    (r"[\u0c80-\u0cff]", ("kn-IN",)),
    (r"[\u0d00-\u0d7f]", ("ml-IN",)),
    (r"[\u0600-\u06ff]", ("ur-IN", "ks-IN", "sd-IN")),
    (r"[\u1c50-\u1c7f]", ("sat-IN",)),
    (r"[\uabc0-\uabff]", ("mni-IN",)),
]


def fixed_message(key: FixedMessage, language: LanguageCode) -> str:
    return _FIXED_MESSAGES[key][language]


def uses_closest_voice(language: LanguageCode) -> bool:
    return LANGUAGES[language].voice_code is not None


def detect_language(text: str, preferred: LanguageCode) -> LanguageCode:
    for pattern, candidates in _SCRIPTS:
        if re.search(pattern, text):
            return preferred if preferred in candidates else candidates[0]
    return "en-IN"


async def translate(text: str, source: LanguageCode, target: LanguageCode) -> str | None:
    """Returns None on failure so that callers choose a safe fallback."""
    if source == target or not text.strip():
        return text
    if not settings.has_sarvam():
        return None
    try:
        response = await sarvam_client.call(
            sarvam_client.get_client().text.translate,
            input=text[:MAX_TRANSLATE_CHARS],
            source_language_code=source,
            target_language_code=target,
            model=TRANSLATE_MODEL,
        )
    except Exception as exc:
        logger.warning("Translation %s -> %s failed: %s", source, target, type(exc).__name__)
        return None
    translated = response.translated_text.replace("**", "").strip()
    if len(translated) > 4 * len(text) + 60:  # the model sometimes repeats one phrase until it runs out of room
        logger.warning("Translation %s -> %s failed: runaway output", source, target)
        return None
    return translated or None


def _batches(texts: list[str]) -> list[list[str]]:
    """Groups texts into newline-joined requests that stay well under the size limit."""
    batches: list[list[str]] = []
    size = 0
    for text in texts:
        if not batches or size + len(text) > MAX_TRANSLATE_CHARS * 0.6:
            batches.append([])
            size = 0
        batches[-1].append(text)
        size += len(text) + 1
    return batches


def _numbered_lines(reply: str, count: int) -> list[str] | None:
    """The text after "1.", "2." and so on, or None unless every number is there once and in order.

    Counting lines is not enough: the model can add a heading and merge two lines, which would
    silently put each translation, even an allergy warning, beside the wrong text.
    """
    found = [m for line in reply.split("\n") if (m := re.match(r"\s*(\d+)\s*[.):\u0964]\s*(\S.*)", line))]
    if [int(m[1]) for m in found] != list(range(1, count + 1)):
        return None
    after_first = reply[reply.index(found[0][0]) :]
    if sum(1 for line in after_first.split("\n") if line.strip()) != count:
        return None  # a line without a number: one text was split in two
    return [m[2].strip() for m in found]


async def translate_many(texts: list[str], target: LanguageCode) -> list[str | None]:
    """Translates English texts, one result per input; None where translation failed."""
    if target == "en-IN":
        return list(texts)
    flat = {t: re.sub(r"\s+", " ", t).strip() for t in texts}
    keys = {t: cache.cache_key(TRANSLATE_MODEL, "numbered", target, f) for t, f in flat.items()}
    done: dict[str, str] = await cache.get_many("translation", list(keys.values()), max_age_days=90)
    todo = list(dict.fromkeys(f for t, f in flat.items() if f and keys[t] not in done))
    limit = asyncio.Semaphore(3)  # Sarvam answers 429 to more parallel requests than this
    fresh: dict[str, str] = {}

    async def run(batch: list[str]) -> None:
        async with limit:
            joined = await translate("\n".join(f"{i}. {b}" for i, b in enumerate(batch, 1)), "en-IN", target)
            lines = _numbered_lines(joined, len(batch)) if joined else None
            if joined and not lines and len(batch) == 1:
                plain = await translate(batch[0], "en-IN", target)
                lines = [plain] if plain and "\n" not in plain else None
        if lines:
            fresh.update(
                {cache.cache_key(TRANSLATE_MODEL, "numbered", target, b): line for b, line in zip(batch, lines, strict=True)}
            )
        elif joined and len(batch) > 1:
            # Lines were merged or split, so we cannot tell which is which: ask again in two halves
            middle = len(batch) // 2
            await asyncio.gather(run(batch[:middle]), run(batch[middle:]))

    await asyncio.gather(*(run(b) for b in _batches(todo)))
    await cache.put_many("translation", fresh)
    done |= fresh
    return [done.get(keys[t]) if flat[t] else t for t in texts]


async def sensitivity_to_english(term: str, preferred: LanguageCode) -> str:
    """Label rules are in English, so "வேர்க்கடலை" must become "peanuts" to be matched."""
    source = detect_language(term, preferred)
    english = await translate(term, source, "en-IN")
    if not english:
        return term  # unmatched terms are reported to the user, never dropped
    # The model sometimes wraps one word in a sentence: The translation of ... is: "Peanuts"
    quoted = re.findall(r'"([^"]+)"', english)
    return (quoted[-1] if quoted else english).strip(" .").lower()
