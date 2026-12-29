"""Medicine packs: shown for knowledge only, never scored and never explained by the AI.

What a medicine is generally used for comes from data/medicines.json, so the AI cannot invent a use or a dose.
"""

import json
import re
from pathlib import Path

from app.schemas import (
    MedicineInfo,
    MedicineIngredient,
    OriginAndFreshness,
    ProductData,
    RiskReport,
    UserProfile,
)
from app.services.allergens import match_allergens
from app.services.languages import fixed_message, translate, uses_closest_voice
from app.services.rule_engine import RULE_ENGINE_VERSION, decode_origin_and_freshness
from app.services.text_match import mentions

ENGINE = f"medicine_list_v{RULE_ENGINE_VERSION}"
CONTACT_DOCTOR = (
    "This is a medicine. This information is only for knowledge. "
    "Please contact a doctor or pharmacist before taking it."
)

_MEDICINES: list[dict] = json.loads(
    (Path(__file__).resolve().parent.parent / "data" / "medicines.json").read_text(encoding="utf-8")
)["medicines"]
_BY_NAME = {name: medicine for medicine in _MEDICINES for name in medicine["names"]}
# Longest first, so that "povidone iodine" is not cut short
_NAME = r"\b(?:" + "|".join(re.escape(n) for n in sorted(_BY_NAME, key=len, reverse=True)) + r")\b"
_STRENGTH = r"\d+(?:\.\d+)?\s*(?:mg|mcg|µg|iu|g|%)(?![a-z])"
_FORM = r"(?:tablets?|capsules?|syrup|suspension|injection|ointment|cream|gel|drops|lotion|inhaler|solution)"

_PRESCRIPTION = (
    r"\bschedule\s*[‘'\"“]?\s*(?:h1?|x)\b\s*[’'\"”]?\s*(?:prescription\s+)?drug|"
    r"prescription\s+of\s+a\s+registered\s+medical\s+practitioner|\bprescription\s+drug\b"
)
_CERTAIN = _PRESCRIPTION + r"|\b(?:ayurvedic|homoeopathic|homeopathic|unani|siddha)\s+(?:proprietary\s+)?medicine\b"
_FOOD = (
    r"\bfssai\b|\bnutrition(?:al)?\s+(?:information|facts|value)|not\s+for\s+medicinal\s+use|not\s+a\s+(?:medicine|drug)|"
    r"\b(?:food|dietary|health)\s+supplement\b"
)
_HINTS = (
    r"\beach\s+(?:[\w-]+[\s-]+){0,4}(?:tablet|capsule|5\s*ml|ml)\s+contains\b",
    rf"\b{_FORM}\s+(?:i\.?\s?p\b|b\.?\s?p\b|u\.?\s?s\.?\s?p\b)",
    r"\b(?:dosage|dose)\s*:?\s*as\s+directed\s+by\b",
    rf"{_NAME}[^.;|]{{0,40}}?(?:{_STRENGTH}|\b{_FORM}\b)",
)


def _plain(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text)).lower()


def is_medicine_text(text: str) -> bool:
    """One certain statement, or two hints on a pack that does not call itself a food."""
    plain = _plain(text)
    if re.search(_CERTAIN, plain):
        return True
    return not re.search(_FOOD, plain) and sum(bool(re.search(hint, plain)) for hint in _HINTS) >= 2


def _known_ingredients(product: ProductData) -> list[MedicineIngredient]:
    """Medicines the pack contains, not ones it only warns about ("do not take with warfarin")."""
    composition = _plain(f"{product.product_name} | {product.ingredients_text}")
    names = re.findall(_NAME, composition)
    names += re.findall(rf"({_NAME})[^.;|]{{0,40}}?{_STRENGTH}", _plain(product.raw_ocr_text or ""))
    return [
        MedicineIngredient(name=name.capitalize(), used_for=_BY_NAME[name]["use"], caution=_BY_NAME[name]["caution"])
        for name in dict.fromkeys(names)
    ]


def _allergies(product: ProductData, profile: UserProfile, known: list[MedicineIngredient]) -> tuple[list[tuple[str, str]], list[str]]:
    """Also catches a family, such as "penicillin" for amoxicillin. Returns ([(typed, found)], not found)."""
    matches, _ = match_allergens(product, profile)
    found = {m.sensitivity: m.found_term for m in matches}
    text = _plain(f"{product.product_name} | {product.ingredients_text} | {product.raw_ocr_text or ''}")
    typed = list(dict.fromkeys(s.strip() for s in profile.sensitivities if s.strip()))
    for term in typed:
        if term in found:
            continue
        word = re.escape(term.lower())
        family = next(
            (i.name for i in known if any(
                w.startswith(f) for w in term.lower().split() for f in _BY_NAME[i.name.lower()]["family"].split()
            )), None
        )
        # "Aspirin" and similar painkillers can cause the same reaction
        same = _BY_NAME.get(term.lower(), {}).get("family")
        family = family or next((i.name for i in known if same and _BY_NAME[i.name.lower()]["family"] == same), None)
        if family or mentions(rf"\b{word}\b", text):
            found[term] = family or term
    return list(found.items()), [s for s in typed if s not in found]


def _dates(product: ProductData) -> OriginAndFreshness:
    origin = decode_origin_and_freshness(product)
    if origin.freshness_status == "unknown":
        note = "The expiry date was not read. Check the date printed on the pack."
    elif origin.freshness_status == "expired":
        note = f"This medicine has expired ({product.expiry_date}). Do not take it."
    else:
        note = f"Expiry date: {product.expiry_date}."
    maker = product.manufacturer_company or product.brand
    return origin.model_copy(update={
        "origin_summary": f"Made by {maker}." if maker else "The maker was not read.", "freshness_note": note,
    })


async def medicine_report(product: ProductData, profile: UserProfile, original: dict[str, str]) -> RiskReport:
    """`original` maps a sensitivity in English back to what the user typed."""
    known = _known_ingredients(product)
    dates = _dates(product)
    expired = dates.freshness_status == "expired"
    allergies, not_found = _allergies(product, profile, known)
    language = profile.language

    facts = [f"{i.name}: {i.used_for}" for i in known]
    if expired:
        facts.insert(0, dates.freshness_note)
    spoken = " ".join(facts)
    if spoken and language != "en-IN":
        spoken = await translate(spoken, "en-IN", language) or ""  # the fixed message is still in their language
    voice = f"{fixed_message('medicine', language)} {spoken}".strip()
    if allergies:
        terms = ", ".join(dict.fromkeys(found for _, found in allergies))
        voice = f"{fixed_message('medicine_allergy', language)} ({terms}) {voice}"

    return RiskReport(
        llm_provider_used=ENGINE,
        ai_explained=False,
        rule_version=RULE_ENGINE_VERSION,
        overall_verdict="high_risk" if expired or allergies else "insufficient_data",
        health_score=None,
        executive_summary=CONTACT_DOCTOR,
        origin_and_freshness=dates,
        macro_breakdown_notes="",
        allergen_alerts=[f'{original.get(typed, typed)}: this pack contains or mentions "{found}"' for typed, found in allergies],
        allergens_not_found=[original.get(s, s) for s in not_found],
        skin_and_hormonal_impact="",
        future_health_risks="",
        addiction_and_gut_microbiome_impact="",
        voice_summary_script=voice,
        language=language,
        closest_voice=uses_closest_voice(language),
        medicine=MedicineInfo(
            ingredients=known,
            prescription_only=bool(re.search(_PRESCRIPTION, _plain(product.raw_ocr_text or ""))),
        ),
    )
