"""
Rule engine: the only place that decides a product's score and verdict.

Production, eval/evaluate.py, training/benchmark_rules.py and mcp_server.py all call `assess_product`.
The LLM explains the result; it cannot change it. Additive data lives in data/additives.json.
Thresholds and wording have not been reviewed by a nutrition professional.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path

from app.schemas import (
    AdditiveFlag,
    NutritionFacts,
    OriginAndFreshness,
    ProductData,
    UserProfile,
    Verdict,
)
from app.services.allergens import AllergenMatch, allergens_for, match_allergens
from app.services.text_match import is_negated, mentions

RULE_ENGINE_VERSION = "3.2.0"

# Digits 2-3 of a licence number. FSSAI publishes no list we could find and other sources contradict
# each other, so only codes confirmed on a pack we hold are named; others show as the bare code.
FSSAI_REGIONS: dict[str, str] = {
    "00": "Central licence",
    "12": "Karnataka",
}

_ADDITIVE_DATA = json.loads(
    (Path(__file__).resolve().parent.parent / "data" / "additives.json").read_text(encoding="utf-8")
)
KNOWN_ADDITIVES: dict[str, dict[str, str]] = _ADDITIVE_DATA["additives"]
ADDITIVE_NAMES: list[tuple[str, str]] = [(rf"\b(?:{n['pattern']})s?(?!\w)", n["code"]) for n in _ADDITIVE_DATA["names"]]

SENSITIVITY_SYNONYMS: dict[str, tuple[str, ...]] = {
    "palm oil": ("palm oil", "palmolein", "palm kernel", "palm fat"),
    "refined sugar": ("refined sugar", "sugar", "sucrose", "invert sugar", "high fructose corn syrup", "dextrose"),
    "sugar": ("sugar", "sucrose", "invert sugar", "high fructose corn syrup", "dextrose"),
    "maida": ("maida", "refined wheat flour"),
    "msg": ("monosodium glutamate", "621"),
}

INGREDIENT_KEYWORDS: list[tuple[str, str, str]] = [
    ("palm oil", "high", "High in saturated fat, which can raise LDL (bad) cholesterol (WHO)."),
    ("palmolein", "high", "Palm-based oil, high in saturated fat, which can raise LDL (bad) cholesterol (WHO)."),
    ("maltodextrin", "high", "Refined starch that raises blood sugar about as fast as glucose."),
    ("high fructose corn syrup", "high", "Counts as free sugar; WHO advises limiting it."),
    ("invert sugar", "high", "Counts as free sugar; WHO advises limiting it."),
    ("invert syrup", "high", "Counts as free sugar; WHO advises limiting it."),
    ("refined wheat flour", "moderate", "Maida: low in fibre and raises blood sugar quickly (ICMR-NIN)."),
    ("maida", "moderate", "Refined wheat flour: low in fibre and raises blood sugar quickly (ICMR-NIN)."),
    ("hydrogenated", "high", "Hydrogenated oil may contain trans fat, which raises heart risk (WHO)."),
    ("caffeine", "moderate", "A stimulant; can disturb sleep. Limit it for children and in pregnancy."),
]

SUGAR_GOALS = {
    "low_sugar": "low sugar",
    "skin_acne_sensitive": "skin and acne",
    "hormonal_pcos": "hormonal balance / PCOS",
    "diabetes_metabolic": "diabetes / metabolic health",
}
SALT_GOALS = {"high_blood_pressure": "high blood pressure", "heart_cholesterol": "heart health", "kidney_disease": "kidney disease"}

# Colours the EU makes carry a warning about activity and attention in children (Regulation 1333/2008, Annex V)
CHILD_WARNING_COLOURS = {"102", "104", "110", "122", "124", "129"}
# Added phosphates are absorbed easily; KDIGO advises people with kidney disease to consider them
PHOSPHATE_ADDITIVES = {"338", "339", "340", "341", "343", "450", "451", "452", "541"}
ENERGY_DENSE_KCAL = 275  # per 100 g; upper end of the World Cancer Research Fund's "energy-dense" line


@dataclass(frozen=True)
class Limits:
    """Per 100 g or 100 ml. Sugar and saturated fat: UK FSA front-of-pack 'high' lines, half for drinks."""

    unit: str
    sugar_high: float
    sugar_moderate: float
    added_sugar_high: float
    saturated_fat_high: float
    sodium_high_mg: float


SOLID = Limits("100 g", 22.5, 10.0, 10.0, 5.0, 600.0)
LIQUID = Limits("100 ml", 11.25, 5.0, 5.0, 2.5, 300.0)

CORE_NUTRITION_FIELDS: tuple[str, ...] = (
    "energy_kcal",
    "carbohydrates_g",
    "sugars_g",
    "protein_g",
    "fat_g",
    "saturated_fat_g",
    "sodium_mg",
)
MIN_CORE_NUTRITION_FIELDS = 4

_UNIT = r"(?:kcal|cal|kj|mcg|mg|kg|gm|gms|g|ml|l|iu|ppm|%)"
# "INS 330", "E-150d", "ins 503 ii" - but not "serve 150" or "Vitamin E 500 mg"
_EXPLICIT_CODE_RE = re.compile(rf"(?<![a-z0-9])(?:ins|e)\s*[-:.]?\s*(\d{{3,4}})(?!\d)(?!\s*{_UNIT}(?![a-z]))")
# One comma/&-separated token of an Indian-style list, e.g. "508", "150d", "500 ii"
_BARE_CODE_RE = re.compile(r"(\d{3,4})\s*[a-f]?\s*(?:i{1,3}|iv|v)?")


def _find_additive_codes(text: str) -> set[str]:
    codes = {m.group(1) for m in _EXPLICIT_CODE_RE.finditer(text) if not is_negated(text, m.start(), m.end())}
    # Drop "(ii)" suffixes first so "[503(ii), 500(ii)]" is read as one flat list
    flat = re.sub(r"\(\s*(?:i{1,3}|iv|v)\s*\)", "", text)
    # No closing bracket required: OCR often loses it
    for group in re.findall(r"[(\[]([^()\[\]]+)", flat):
        for token in re.split(r"[,&;/]|\band\b", group):
            m = _BARE_CODE_RE.fullmatch(token.strip())
            if m:
                codes.add(m.group(1))
    return codes


_CLASS_CODES_RE = re.compile(
    r"\b(colou?rs?|preservatives?|acidity regulators?|antioxidants?|emulsifiers?|stabili[sz]ers?|thickeners?|"
    r"anti[\s-]?caking agents?|flavou?r enhancers?|raising agents?|leavening agents?|sweeteners?|humectants?)"
    r"\s*[(\[]([^()\[\]]+)"
)


def _unclear_codes(text: str) -> dict[str, str]:
    """Codes that cannot be right for the class printed before them, so the photo was probably misread: number -> class."""
    unclear = {}
    for m in _CLASS_CODES_RE.finditer(text):
        for token in re.split(r"[,&;/]|\band\b", m.group(2)):
            bare = re.sub(r"^\s*(?:ins|e)\s*[-:.]?", "", token)
            code = _BARE_CODE_RE.fullmatch(bare.strip())
            if not code:
                continue
            number = code.group(1)
            wrong_class = m.group(1).startswith("colo") and not 100 <= int(number) < 200  # all colours are 100-199
            if wrong_class or (bare == token and number not in KNOWN_ADDITIVES):  # "INS 999" is listed as unrated
                unclear[number] = m.group(1)
    return unclear


def _serving_amount(n: NutritionFacts) -> float | None:
    if n.serving_size_g:
        return n.serving_size_g
    # "+ 150 ml water" is what the user adds, not what the pack contains
    m = re.search(r"(\d+(?:\.\d+)?)\s*(?:g|gm|gms|ml)\b(?!\s*(?:hot |cold |warm |of )*(?:water|milk))", (n.serving_size or "").lower())
    return float(m.group(1)) if m and float(m.group(1)) > 0 else None


def nutrition_per_100(n: NutritionFacts) -> NutritionFacts | None:
    """Scales a per-serving panel to 100 g. None when the serving size is unknown, so nothing can be judged."""
    if n.basis != "per_serving":
        return n
    amount = _serving_amount(n)
    if amount is None:
        return None
    is_liquid = bool(re.search(r"\d\s*ml\b", (n.serving_size or "").lower()))
    scaled = {
        f: round(value * 100 / amount, 2)
        for f in (*CORE_NUTRITION_FIELDS, "added_sugars_g", "fiber_g")
        if (value := getattr(n, f)) is not None
    }
    return NutritionFacts(**{**n.model_dump(), **scaled, "basis": "per_100ml" if is_liquid else "per_100g"})


def nutrition_completeness(product: ProductData) -> tuple[int, list[str]]:
    """Returns (percent of core nutrition fields present, missing field names)."""
    n = nutrition_per_100(product.nutrition)
    missing = [f for f in CORE_NUTRITION_FIELDS if n is None or getattr(n, f) is None]
    total = len(CORE_NUTRITION_FIELDS)
    return round((total - len(missing)) / total * 100), missing


def is_product_incomplete(product: ProductData) -> bool:
    """True when ingredients are missing or fewer than 4 of 7 core nutrition fields are known."""
    if not product.ingredients_text.strip():
        return True
    _, missing = nutrition_completeness(product)
    return len(CORE_NUTRITION_FIELDS) - len(missing) < MIN_CORE_NUTRITION_FIELDS


def _parse_pack_date(raw: str | None) -> date | None:
    """Reads day-first Indian pack dates. "12/2026" and "DEC 26" mean the last day of that month."""
    if not raw:
        return None
    text = re.sub(r"[\s./-]+", " ", raw.strip()).title()
    for fmt in ("%d %m %Y", "%Y %m %d", "%d %m %y", "%d %b %Y", "%d %B %Y", "%d %b %y", "%d%b%y", "%d%b%Y"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    for fmt in ("%m %Y", "%b %Y", "%B %Y", "%b %y", "%m %y"):
        try:
            first = datetime.strptime(text, fmt).date()
        except ValueError:
            continue
        return (first + timedelta(days=31)).replace(day=1) - timedelta(days=1)
    return None


def decode_origin_and_freshness(product: ProductData, today: date | None = None) -> OriginAndFreshness:
    """Deterministically explain origin/region (never fabricating missing areas) & shelf-life."""
    today = today or date.today()
    decoded_fssai: str | None = None
    origin_parts: list[str] = []

    if product.origin_area:
        origin_parts.append(f"Origin / Area on pack: {product.origin_area}")
    elif product.manufacturer_company:
        origin_parts.append(f"Manufacturer / Marketer: {product.manufacturer_company}")
    elif product.brand:
        origin_parts.append(f"Brand: {product.brand} (exact factory area not printed/extracted)")

    if product.fssai_license:
        digits = re.sub(r"\D", "", product.fssai_license)
        if len(digits) == 14:
            prefix = digits[1:3]
            year_2d = digits[3:5]
            region = FSSAI_REGIONS.get(prefix, f"State code {prefix}")
            decoded_fssai = f"{region} · issued 20{year_2d}"
            origin_parts.append(f"FSSAI {digits} ({decoded_fssai})")
        else:
            origin_parts.append(f"FSSAI: {product.fssai_license}")

    if not origin_parts:
        origin_parts.append("The maker and FSSAI licence were not read. Check the back of the pack.")

    exp_dt = _parse_pack_date(product.expiry_date)
    if exp_dt is None:
        freshness_status = "unknown"
        days_remaining = None
        freshness_note = (
            "The use-by date was not read. Check the date stamped on the pack before eating."
        )
    else:
        days_remaining = (exp_dt - today).days
        if days_remaining < 0:
            freshness_status = "expired"
            freshness_note = f"Expired {abs(days_remaining)} day(s) ago (Use By {product.expiry_date}). Do not consume."
        elif days_remaining <= 14:
            freshness_status = "expiring_soon"
            freshness_note = f"Expiring soon: {days_remaining} day(s) left (Use By {product.expiry_date})."
        else:
            freshness_status = "fresh"
            freshness_note = f"Within shelf life: {days_remaining} day(s) left (Use By {product.expiry_date})."

    return OriginAndFreshness(
        origin_summary=" · ".join(origin_parts),
        fssai_license_decoded=decoded_fssai,
        mfg_date=product.mfg_date,
        expiry_date=product.expiry_date,
        freshness_status=freshness_status,
        days_remaining=days_remaining,
        freshness_note=freshness_note,
    )


def _pros_and_cons(
    product: ProductData,
    n: NutritionFacts,
    limits: Limits,
    additives: list[AdditiveFlag],
    warnings: list[str],
    incomplete: bool,
) -> tuple[str, list[str], list[str]]:
    pros: list[str] = []
    cons: list[str] = []
    text = product.ingredients_text.lower()

    if (n.protein_g or 0) >= 10:
        pros.append(f"Good source of protein ({n.protein_g:g} g per {limits.unit}).")
    if (n.fiber_g or 0) >= 6:
        pros.append(f"High in fibre ({n.fiber_g:g} g per {limits.unit}).")
    if n.added_sugars_g == 0:
        pros.append("No added sugar listed. Check total sugar and sweeteners too.")
    if any(mentions(rf"\b{grain}", text) for grain in ("whole wheat", "oats?", "jowar", "bajra", "ragi", "millets?")):
        pros.append("Contains whole grains.")
    if not incomplete and not additives and not warnings:
        pros.append("No flagged additives or ingredients were found in the text we read.")

    if (n.added_sugars_g or 0) >= limits.added_sugar_high:
        cons.append(f"High in added sugar ({n.added_sugars_g:g} g per {limits.unit}).")
    elif (n.sugars_g or 0) >= limits.sugar_high:
        cons.append(f"High in sugar ({n.sugars_g:g} g per {limits.unit}).")
    if (n.saturated_fat_g or 0) >= limits.saturated_fat_high:
        cons.append(f"High in saturated fat ({n.saturated_fat_g:g} g per {limits.unit}).")
    if (n.sodium_mg or 0) >= limits.sodium_high_mg:
        cons.append(f"High in salt ({n.sodium_mg:g} mg sodium per {limits.unit}).")
    for level, wording in (("high", "high-concern"), ("moderate", "moderate-concern")):
        names = [f.name for f in additives if f.risk_level == level]
        if names:
            cons.append(f"Contains {wording} additives: {', '.join(names[:4])}.")

    if incomplete:
        cons.append("Too little label data was read to judge this product. Scan the ingredients and nutrition panel.")
        helpful = "Cannot tell yet: the ingredients list or most nutrition values are missing."
    elif not cons:
        cons.append("No major concern was found in the text we read. Portion size still matters.")
        helpful = "Can be a regular choice in sensible portions, alongside fresh food."
    elif len(cons) == 1 and not any(f.risk_level == "high" for f in additives):
        helpful = "Fine now and then; keep an eye on the point listed under cons."
    else:
        helpful = "Best kept as an occasional treat rather than an everyday food."
    return helpful, pros, cons


@dataclass(frozen=True)
class Assessment:
    verdict: Verdict
    score: int | None  # None when the label is too incomplete to judge
    additives: list[AdditiveFlag]
    warnings: list[str]
    personal_warnings: list[str]  # kept apart: these reveal the user's health profile
    allergen_matches: list[AllergenMatch]
    not_found: list[str]  # sensitivities we did not see; never proof of absence
    completeness_pct: int
    missing_fields: list[str]
    origin: OriginAndFreshness
    nutrition: NutritionFacts  # per 100 g or 100 ml
    helpful: str
    pros: list[str]
    cons: list[str]


def _verdict_for_score(score: int) -> Verdict:
    if score < 40:
        return "high_risk"
    if score < 60:
        return "avoid_regularly"
    if score < 80:
        return "moderate_caution"
    return "safe"


def _find_additives(text: str) -> list[AdditiveFlag]:
    numbers = _find_additive_codes(text)
    numbers |= {number for pattern, number in ADDITIVE_NAMES if mentions(pattern, text)}
    flags = []
    for number in sorted(numbers, key=int):
        info = KNOWN_ADDITIVES.get(number)
        if info:
            flags.append(AdditiveFlag(
                name=info["name"],
                code=info["code"],
                risk_level=info["risk"],  # type: ignore[arg-type]
                functional_role=info["role"],
                why_used_in_food=info["why_used"],
                effect_summary=info["effect"],
                source_rule=info["source"],
            ))
        elif any(m.group(1) == number for m in _EXPLICIT_CODE_RE.finditer(text)):
            # Only codes printed as "INS 999": a bare unknown number in brackets is probably not an additive
            flags.append(AdditiveFlag(
                name=f"INS {number}",
                code=f"INS {number}",
                risk_level="unrated",
                effect_summary="This additive is printed on the label but is not in our list yet, so it is not scored.",
            ))
    return flags


def _without(additives: list[AdditiveFlag], unclear: dict[str, str]) -> list[AdditiveFlag]:
    return [f for f in additives if not unclear.keys() & set(re.findall(r"\d+", f.code or ""))]


def additive_codes(text: str) -> list[str]:
    """Codes of the additives named or numbered in a printed ingredients list."""
    text = text.lower()
    return [f.code for f in _without(_find_additives(text), _unclear_codes(text)) if f.code]


def _health_warnings(
    profile: UserProfile, n: NutritionFacts, limits: Limits, additives: list[AdditiveFlag], text: str
) -> list[str]:
    """What the label means for this person's age and health conditions. Label facts only, never treatment advice."""
    goals, age = set(profile.goals), profile.age_group
    found: list[str] = []

    def named(codes: set[str]) -> str:
        return ", ".join(f.name for f in additives if codes & set(re.findall(r"\d+", f.code or "")))

    # From half of the "high" line, because these people are advised to eat less salt or saturated fat than others
    salt = [label for goal, label in SALT_GOALS.items() if goal in goals] + (["age 60 or over"] if age == "senior" else [])
    if salt and (n.sodium_mg or 0) >= limits.sodium_high_mg / 2:
        found.append(f"Salt matters for {', '.join(salt)}: {n.sodium_mg:g} mg sodium per {limits.unit}.")
    if "heart_cholesterol" in goals and (n.saturated_fat_g or 0) >= limits.saturated_fat_high / 2:
        found.append(f"Saturated fat matters for heart health: {n.saturated_fat_g:g} g per {limits.unit}.")
    if "kidney_disease" in goals and (phosphates := named(PHOSPHATE_ADDITIVES)):
        found.append(f"Added phosphates matter for kidney disease: {phosphates}. Ask your doctor.")
    if "weight_loss" in goals:
        if limits is SOLID and (n.energy_kcal or 0) >= ENERGY_DENSE_KCAL:
            found.append(f"High in energy for losing weight: {n.energy_kcal:g} kcal per {limits.unit}.")
        elif limits is LIQUID and (n.sugars_g or 0) >= limits.sugar_moderate:
            found.append(f"A sugary drink adds energy without filling you: {n.sugars_g:g} g sugar per {limits.unit}.")
    if age == "child":
        if colours := named(CHILD_WARNING_COLOURS):
            found.append(f"In Europe these colours carry a warning about children's activity and attention: {colours}.")
        if (n.sugars_g or 0) >= limits.sugar_moderate:
            found.append(f"Sugar matters for children: {n.sugars_g:g} g per {limits.unit}.")
    if mentions(r"\bcaffeine", text):
        if age in ("child", "teen"):
            found.append("Contains caffeine, which is not advised for children and teenagers.")
        if "pregnancy" in goals:
            found.append("Contains caffeine. Limit it in pregnancy and while breastfeeding, and ask your doctor.")
    return found


def assess_product(product: ProductData, profile: UserProfile, today: date | None = None) -> Assessment:
    text = f"{product.ingredients_text} {' '.join(product.additives_tags)}".lower()
    warnings: list[str] = []
    personal: list[str] = []
    penalty = 0

    unclear = _unclear_codes(text)
    additives = _without(_find_additives(text), unclear)
    for number, kind in unclear.items():
        warnings.append(f"The code after \"{kind}\" was read as {number}, which does not fit. Check it on the pack.")
    penalty += sum({"high": 12, "moderate": 6, "low": 1}.get(f.risk_level, 0) for f in additives)

    for keyword, level, message in INGREDIENT_KEYWORDS:
        if mentions(re.escape(keyword), text):
            warnings.append(f"{keyword.capitalize()}: {message}")
            penalty += 10 if level == "high" else 5

    # Nutrition, always compared per 100 g or 100 ml
    n = nutrition_per_100(product.nutrition)
    if n is None:
        warnings.append("Nutrition is printed per serving but the serving size was not read, so it cannot be compared.")
        n = NutritionFacts()
    limits = LIQUID if n.basis == "per_100ml" else SOLID
    if n.sugars_g is not None:
        if n.sugars_g >= limits.sugar_high:
            warnings.append(f"High sugar: {n.sugars_g:g} g per {limits.unit}.")
            penalty += 18
        elif n.sugars_g >= limits.sugar_moderate:
            # Milk and whole fruit are not marked down for their own sugar; juice, honey and syrup are free sugars
            natural = n.added_sugars_g == 0 and not re.search(r"\b(?:juice|honey|syrup|concentrate|jaggery)", text)
            if not natural:
                warnings.append(f"Moderate sugar: {n.sugars_g:g} g per {limits.unit}.")
                penalty += 8
    if n.added_sugars_g is not None and n.added_sugars_g >= limits.added_sugar_high:
        warnings.append(f"High added sugar: {n.added_sugars_g:g} g per {limits.unit}.")
        penalty += 12
    if n.saturated_fat_g is not None and n.saturated_fat_g >= limits.saturated_fat_high:
        warnings.append(f"High saturated fat: {n.saturated_fat_g:g} g per {limits.unit}.")
        penalty += 10
    if n.sodium_mg is not None and n.sodium_mg >= limits.sodium_high_mg:
        warnings.append(f"High salt: {n.sodium_mg:g} mg sodium per {limits.unit}.")
        penalty += 10

    # The user's own goals and sensitivities
    goals = [label for goal, label in SUGAR_GOALS.items() if goal in profile.goals]
    if goals and (n.sugars_g or 0) >= limits.sugar_moderate:
        personal.append(f"Sugar matters for your goals: {', '.join(goals)}.")
        penalty += 5
    if "gut_preservative_sensitive" in profile.goals:
        preservatives = [f.name for f in additives if "preservative" in (f.functional_role or "").lower()]
        if preservatives:
            personal.append(f"You asked to avoid preservatives: {', '.join(preservatives)}.")
            penalty += 5

    for warning in _health_warnings(profile, n, limits, additives, text):
        personal.append(warning)
        penalty += 5

    allergen_matches, _ = match_allergens(product, profile)
    penalty += 15 * len(allergen_matches)
    found = {m.sensitivity for m in allergen_matches}
    for match in allergen_matches:
        personal.append(f'Allergen: you listed "{match.sensitivity}" and the label mentions "{match.found_term}".')

    not_found: list[str] = []
    for sensitivity in dict.fromkeys(s.strip() for s in profile.sensitivities if s.strip()):
        if sensitivity in found:
            continue
        term = sensitivity.lower()
        candidates = () if allergens_for(sensitivity) else SENSITIVITY_SYNONYMS.get(term, (term,))
        hit = next((c for c in candidates if mentions(re.escape(c), text)), None)
        if hit is None and term == "msg" and mentions(r"\bmsg\b", text):
            hit = "msg"
        if hit is None:
            not_found.append(sensitivity)
        else:
            personal.append(f'You listed "{sensitivity}" and the ingredients mention "{hit}".')
            penalty += 15

    origin = decode_origin_and_freshness(product, today)
    completeness_pct, missing = nutrition_completeness(product)
    incomplete = is_product_incomplete(product)
    helpful, pros, cons = _pros_and_cons(product, n, limits, additives, warnings, incomplete)

    score: int | None = None if incomplete else max(10, 95 - penalty)
    verdict: Verdict = "insufficient_data" if score is None else _verdict_for_score(score)
    if allergen_matches or origin.freshness_status == "expired":
        verdict = "high_risk"  # overrides even an incomplete label
        score = None if score is None else min(score, 20)  # the number must not contradict the warning

    return Assessment(
        verdict=verdict, score=score, additives=additives, warnings=warnings, personal_warnings=personal,
        allergen_matches=allergen_matches, not_found=not_found, completeness_pct=completeness_pct,
        missing_fields=missing, origin=origin, nutrition=n, helpful=helpful, pros=pros, cons=cons,
    )
