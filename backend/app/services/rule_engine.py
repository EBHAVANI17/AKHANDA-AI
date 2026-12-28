"""
Versioned Deterministic FSSAI / WHO / INS Additive & Nutrition Rule Engine (v2.4.0).
Grounds LLM reasoning in verifiable thresholds, regulatory sources,
parenthetical Indian INS codes (e.g. '(508, 635)', '(627 & 631)'),
named additive aliases (e.g. 'Citric Acid' -> INS 330, 'Steviol Glycosides' -> INS 960),
sensitivity synonym groups (e.g. 'palm oil' <-> 'palmolein'),
plain-English chemical roles (why added in food + how it affects the body),
balanced diet pros/cons, and deterministic FSSAI origin / shelf-life checks.
"""

from __future__ import annotations

import re
from datetime import date, datetime
from app.schemas import AdditiveFlag, OriginAndFreshness, ProductData, UserProfile

RULE_ENGINE_VERSION = "2.4.0"
RULE_EFFECTIVE_DATE = "2026-12-28"

# Verified FSSAI 14-digit licence state/central prefix mapping (digits 2-3)
FSSAI_LICENSE_PREFIXES: dict[str, str] = {
    "00": "Central License (inter-state / large-scale manufacturer)",
    "07": "Delhi",
    "12": "Karnataka",
    "15": "Maharashtra",
    "24": "Tamil Nadu",
    "27": "Uttar Pradesh",
    "08": "Gujarat",
    "19": "Punjab",
    "21": "Rajasthan",
    "28": "West Bengal",
    "36": "Telangana",
    "37": "Andhra Pradesh",
}

KNOWN_ADDITIVES: dict[str, dict[str, str]] = {
    "211": {
        "name": "Sodium Benzoate",
        "code": "INS 211 / E211",
        "risk": "high",
        "role": "Preservative",
        "why_used": "Stops yeast, mold, and bacteria growth in acidic drinks and sauces so they last months.",
        "source": "FSSAI / EFSA ADI 5 mg/kg bw",
        "effect": "Preservative; can irritate sensitive gut lining and form trace benzene when combined with ascorbic acid (Vitamin C).",
    },
    "202": {
        "name": "Potassium Sorbate",
        "code": "INS 202 / E202",
        "risk": "moderate",
        "role": "Preservative",
        "why_used": "Prevents mold and yeast spoilage in cheeses, baked goods, and packaged sauces.",
        "source": "FSSAI / JECFA",
        "effect": "Generally safe within ADI; occasional mild skin or digestive sensitivity in sensitive individuals.",
    },
    "224": {
        "name": "Potassium Metabisulphite",
        "code": "INS 224 / E224",
        "risk": "high",
        "role": "Preservative & Antioxidant",
        "why_used": "Prevents browning and bacterial spoilage in fruit juices, squashes, and dried fruits.",
        "source": "FSSAI / WHO Sulfite Guidance",
        "effect": "Sulfite preservative; known trigger for asthma flare-ups and sulfite sensitivity.",
    },
    "319": {
        "name": "TBHQ (Tertiary Butylhydroquinone)",
        "code": "INS 319 / E319",
        "risk": "high",
        "role": "Antioxidant (Shelf-Life Stabilizer)",
        "why_used": "Keeps frying oils in chips, noodles, and snacks from going rancid during storage.",
        "source": "FSSAI / EFSA",
        "effect": "Synthetic oil antioxidant; tightly capped by regulators due to immune/gut concerns at high chronic doses.",
    },
    "320": {
        "name": "BHA (Butylated Hydroxyanisole)",
        "code": "INS 320 / E320",
        "risk": "high",
        "role": "Antioxidant (Shelf-Life Stabilizer)",
        "why_used": "Slows fat/oil oxidation and off-flavours in packaged snacks and cereals.",
        "source": "IARC Group 2B / FSSAI",
        "effect": "Synthetic antioxidant flagged in animal studies for possible endocrine/carcinogenic concern at high intake.",
    },
    "322": {
        "name": "Lecithin (Soy/Sunflower)",
        "code": "INS 322 / E322",
        "risk": "low",
        "role": "Emulsifier",
        "why_used": "Helps oil and water mix smoothly for consistent biscuit, chocolate, and sauce texture.",
        "source": "FSSAI GMP",
        "effect": "Plant-derived phospholipid; generally safe for most people unless you have a soy allergy.",
    },
    "330": {
        "name": "Citric Acid",
        "code": "INS 330 / E330",
        "risk": "low",
        "role": "Acidity Regulator",
        "why_used": "Adds tangy taste, balances pH, and helps keep flavours fresh without adding sugar.",
        "source": "FSSAI GMP",
        "effect": "Naturally found in citrus fruits; safe in normal amounts (frequent acidic sipping may wear tooth enamel).",
    },
    "338": {
        "name": "Phosphoric Acid",
        "code": "INS 338 / E338",
        "risk": "moderate",
        "role": "Acidity Regulator",
        "why_used": "Gives cola drinks a sharp, crisp bite and keeps pH acidic enough to inhibit microbial growth.",
        "source": "FSSAI / EFSA Phosphate Guidance",
        "effect": "Strong food acid with zero nutrition; frequent cola consumption is linked to tooth-enamel erosion and high inorganic phosphate load (caution in kidney/bone-health concerns).",
    },
    "412": {
        "name": "Guar Gum",
        "code": "INS 412 / E412",
        "risk": "low",
        "role": "Thickener / Stabilizer",
        "why_used": "Thickens soups, gravies, and dairy desserts so ingredients stay evenly suspended.",
        "source": "FSSAI / EFSA",
        "effect": "Plant-derived soluble fiber; generally safe, though large doses may cause mild bloating.",
    },
    "415": {
        "name": "Xanthan Gum",
        "code": "INS 415 / E415",
        "risk": "low",
        "role": "Thickener / Stabilizer",
        "why_used": "Gives instant soups and dressings smooth body without requiring heavy starch or fat.",
        "source": "FSSAI / EFSA",
        "effect": "Fermentation-derived soluble fiber; safe for most people, mild gas/bloating in sensitive guts.",
    },
    "471": {
        "name": "Mono- and Diglycerides of Fatty Acids",
        "code": "INS 471 / E471",
        "risk": "moderate",
        "role": "Emulsifier",
        "why_used": "Keeps breads soft longer and prevents ice crystals in frozen desserts.",
        "source": "EFSA / Gut Emulsifier Studies",
        "effect": "Often derived from palm or seed oils; frequent intake is studied for possible effects on gut mucus barrier.",
    },
    "476": {
        "name": "Polyglycerol Polyricinoleate (PGPR)",
        "code": "INS 476 / E476",
        "risk": "moderate",
        "role": "Emulsifier",
        "why_used": "Makes melted chocolate flow easily in factories so less cocoa butter is needed.",
        "source": "FSSAI / EFSA ADI 7.5 mg/kg bw",
        "effect": "Synthetic chocolate emulsifier; safe within ADI, though used mostly to lower cost/cocoa butter content.",
    },
    "500": {
        "name": "Sodium Bicarbonate (Baking Soda)",
        "code": "INS 500 / E500",
        "risk": "low",
        "role": "Leavening Agent (Raising Agent)",
        "why_used": "Releases gentle CO2 bubbles when baked so biscuits and cakes rise light and crisp.",
        "source": "FSSAI GMP",
        "effect": "Standard baking soda; safe in normal bakery amounts (contributes minor sodium).",
    },
    "503": {
        "name": "Ammonium Carbonate",
        "code": "INS 503 / E503",
        "risk": "low",
        "role": "Leavening Agent (Raising Agent)",
        "why_used": "Creates airy crunch in thin biscuits and cookies; dissipates as gas during baking.",
        "source": "FSSAI / JECFA GMP",
        "effect": "Traditional bakery raising agent; breaks down during baking and is considered low risk in finished biscuits.",
    },
    "508": {
        "name": "Potassium Chloride",
        "code": "INS 508 / E508",
        "risk": "low",
        "role": "Salt Substitute / Flavour Enhancer",
        "why_used": "Replaces part of regular sodium salt while keeping a salty snack taste.",
        "source": "FSSAI / WHO Salt Substitute",
        "effect": "Helps reduce sodium intake for healthy adults; caution only if you have severe kidney disease.",
    },
    "551": {
        "name": "Silicon Dioxide",
        "code": "INS 551 / E551",
        "risk": "low",
        "role": "Anti-Caking Agent",
        "why_used": "Keeps spice mixes and instant soup powders dry and free-flowing without clumping.",
        "source": "FSSAI / EFSA",
        "effect": "Inert mineral flow agent; regulated within GMP limits and largely passes through unabsorbed.",
    },
    "621": {
        "name": "Monosodium Glutamate (MSG)",
        "code": "INS 621 / E621",
        "risk": "moderate",
        "role": "Flavour Enhancer (Umami)",
        "why_used": "Boosts savory 'umami' taste so snacks feel richer and more appetizing.",
        "source": "FSSAI / JECFA",
        "effect": "Increases palatability and snacking cravings; sensitive people may report headache or flushing at high doses.",
    },
    "627": {
        "name": "Disodium Guanylate",
        "code": "INS 627 / E627",
        "risk": "moderate",
        "role": "Flavour Enhancer (Umami)",
        "why_used": "Works together with salt/MSG to give soups and noodles an intense savory punch.",
        "source": "FSSAI / JECFA",
        "effect": "Purine-based enhancer that boosts snacking drive; caution advised for people managing gout or high uric acid.",
    },
    "631": {
        "name": "Disodium Inosinate",
        "code": "INS 631 / E631",
        "risk": "moderate",
        "role": "Flavour Enhancer (Umami)",
        "why_used": "Amplifies meaty/savory taste in packaged chips, noodles, and instant soups.",
        "source": "FSSAI / JECFA",
        "effect": "Purine-based enhancer that increases hyper-palatability; caution advised for gout/hyperuricemia.",
    },
    "635": {
        "name": "Disodium 5'-Ribonucleotides",
        "code": "INS 635 / E635",
        "risk": "moderate",
        "role": "Flavour Enhancer (Synergistic Umami)",
        "why_used": "A 50/50 blend of INS 627 + 631 that makes masala/tangy seasonings taste punchier at low cost.",
        "source": "FSSAI / JECFA",
        "effect": "Drives strong snack cravings ('can't eat just one'); avoid frequent high intake if sensitive or managing uric acid.",
    },
    "950": {
        "name": "Acesulfame Potassium",
        "code": "INS 950 / E950",
        "risk": "moderate",
        "role": "Non-Sugar Sweetener",
        "why_used": "Provides zero-calorie sweetness without spiking calories or sugar grams on the label.",
        "source": "FSSAI / WHO NSS Guideline",
        "effect": "Artificial sweetener; WHO advises against non-sugar sweeteners for long-term weight control.",
    },
    "951": {
        "name": "Aspartame",
        "code": "INS 951 / E951",
        "risk": "moderate",
        "role": "Non-Sugar Sweetener",
        "why_used": "Delivers intense sugar-like sweetness in diet drinks and sugar-free gums.",
        "source": "WHO/IARC Group 2B / JECFA",
        "effect": "Classified IARC Group 2B (possibly carcinogenic) with safe ADI 40 mg/kg bw; unsafe for PKU patients.",
    },
    "955": {
        "name": "Sucralose",
        "code": "INS 955 / E955",
        "risk": "moderate",
        "role": "Non-Sugar Sweetener",
        "why_used": "Stays sweet even during baking/heating for low-sugar beverages and protein products.",
        "source": "WHO NSS Guideline / EFSA",
        "effect": "Zero-calorie sweetener; some studies suggest frequent high intake may alter gut microbiome balance.",
    },
    "960": {
        "name": "Steviol Glycosides (Stevia)",
        "code": "INS 960 / E960",
        "risk": "low",
        "role": "Plant-Derived Sweetener",
        "why_used": "Adds sweetness naturally with zero calories and no added sugar.",
        "source": "FSSAI / JECFA ADI 4 mg/kg bw",
        "effect": "Extracted from Stevia leaf; does not spike blood glucose and is a better swap than refined sugar in moderation.",
    },
    "102": {
        "name": "Tartrazine (Yellow 5)",
        "code": "INS 102 / E102",
        "risk": "high",
        "role": "Synthetic Food Colour",
        "why_used": "Gives biscuits, custard powders, drinks, and sweets a bright golden-yellow appearance.",
        "source": "FSSAI / UK FSA Southampton Study",
        "effect": "Synthetic azo dye with zero nutritional value; linked to skin sensitivity/hives and hyperactivity concerns in children.",
    },
    "110": {
        "name": "Sunset Yellow FCF",
        "code": "INS 110 / E110",
        "risk": "high",
        "role": "Synthetic Food Colour",
        "why_used": "Creates an attractive orange-gold colour in bakery custard, snacks, and beverages.",
        "source": "FSSAI / EFSA",
        "effect": "Synthetic azo dye with no nutritional benefit; associated with allergic skin reactions and hyperactivity concerns.",
    },
    "124": {
        "name": "Ponceau 4R (Cochineal Red A)",
        "code": "INS 124 / E124",
        "risk": "high",
        "role": "Synthetic Food Colour",
        "why_used": "Adds bright red/warm tint to desserts, custard mixes, biscuits, and soft drinks.",
        "source": "FSSAI / EFSA / UK FSA",
        "effect": "Synthetic azo dye (banned in the US, restricted in EU with hyperactivity warning); avoid frequent intake, especially for children or skin-sensitive users.",
    },
    "129": {
        "name": "Allura Red AC",
        "code": "INS 129 / E129",
        "risk": "high",
        "role": "Synthetic Food Colour",
        "why_used": "Gives candies, drinks, and snacks a vibrant red shade.",
        "source": "FSSAI / EFSA",
        "effect": "Synthetic azo dye; flagged for hyperactivity and potential gut inflammation concerns in frequent consumption.",
    },
    "150": {
        "name": "Caramel Color (Class III/IV)",
        "code": "INS 150c/150d",
        "risk": "moderate",
        "role": "Food Colour",
        "why_used": "Gives dark brown colour to colas, instant soups, and sauces.",
        "source": "FSSAI / EFSA / IARC",
        "effect": "Mostly cosmetic; Class III/IV caramel colors can contain trace 4-MEI monitored by regulators.",
    },
}

ADDITIVE_NAME_ALIASES: list[tuple[str, str]] = [
    ("sodium benzoate", "211"),
    ("potassium sorbate", "202"),
    ("potassium metabisulphite", "224"),
    ("potassium metabisulfite", "224"),
    ("tbhq", "319"),
    ("tertiary butylhydroquinone", "319"),
    ("butylated hydroxyanisole", "320"),
    ("lecithin", "322"),
    ("citric acid", "330"),
    ("phosphoric acid", "338"),
    ("guar gum", "412"),
    ("xanthan gum", "415"),
    ("mono- and diglycerides", "471"),
    ("monoglycerides", "471"),
    ("pgpr", "476"),
    ("polyglycerol polyricinoleate", "476"),
    ("sodium bicarbonate", "500"),
    ("baking soda", "500"),
    ("ammonium carbonate", "503"),
    ("potassium chloride", "508"),
    ("silicon dioxide", "551"),
    ("monosodium glutamate", "621"),
    ("disodium guanylate", "627"),
    ("disodium inosinate", "631"),
    ("disodium 5'-ribonucleotides", "635"),
    ("acesulfame", "950"),
    ("aspartame", "951"),
    ("sucralose", "955"),
    ("steviol glycosides", "960"),
    ("stevia", "960"),
    ("tartrazine", "102"),
    ("sunset yellow", "110"),
    ("ponceau 4r", "124"),
    ("allura red", "129"),
    ("caramel colour", "150"),
    ("caramel color", "150"),
]

SHORT_ADDITIVE_ALIASES: list[tuple[str, str]] = [
    (r"\bmsg\b", "621"),
    (r"\bbha\b", "320"),
]

SENSITIVITY_SYNONYMS: dict[str, tuple[str, ...]] = {
    "palm oil": ("palm oil", "palmolein", "palm kernel", "palm fat"),
    "refined sugar": ("refined sugar", "sugar", "sucrose", "invert sugar", "high fructose corn syrup", "dextrose"),
    "sugar": ("sugar", "sucrose", "invert sugar", "high fructose corn syrup", "dextrose"),
    "maida": ("maida", "refined wheat flour"),
    "msg": ("monosodium glutamate", "621"),
    "milk": ("milk", "whey", "casein", "lactose"),
}

INGREDIENT_KEYWORDS: list[tuple[str, str, str, str]] = [
    ("palm oil", "high", "FSSAI / WHO Saturated Fat", "Refined palm oil is high in palmitic acid; frequent intake raises LDL cholesterol and inflammatory load."),
    ("palmolein", "high", "FSSAI / WHO Saturated Fat", "Refined palmolein oil: high saturated fat; linked to metabolic inflammation with frequent snacking."),
    ("maltodextrin", "high", "Clinical Glycemic Index", "Maltodextrin has a high glycemic index (~85–105), causing rapid blood-glucose and insulin spikes."),
    ("high fructose corn syrup", "high", "WHO Free Sugars Guideline", "HFCS drives hepatic fat accumulation and strong sugar-reward loops."),
    ("invert sugar", "high", "WHO Free Sugars Guideline", "Invert sugar syrup causes rapid glucose spikes."),
    ("invert syrup", "high", "WHO Free Sugars Guideline", "Invert syrup is concentrated simple sugar that spikes blood glucose rapidly."),
    ("refined wheat flour", "moderate", "ICMR-NIN Dietary Guidelines", "Maida (refined flour) lacks fiber and causes fast post-meal glucose spikes."),
    ("maida", "moderate", "ICMR-NIN Dietary Guidelines", "Maida (refined wheat flour) spikes blood glucose quickly."),
    ("hydrogenated", "high", "WHO REPLACE Trans Fat", "Hydrogenated vegetable oil may contain trans fats, increasing cardiovascular risk."),
    ("caffeine", "moderate", "FSSAI / Stimulant Advisory", "Contains caffeine (stimulant); may disrupt sleep, raise anxiety/cortisol, and increase beverage habit loops — avoid late in the day or if sensitive."),
    ("potato", "moderate", "User Sensitivity & High GI", "Contains potato/potato starch (matched against user sensitivity & glycemic load)."),
]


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

_NEGATED_BEFORE_RE = re.compile(
    r"(?:\b(?:no|non|not|without|zero|free\s+(?:from|of)))[\s-]+(?:(?:added|artificial|refined|any)\s+)*$"
)
_NEGATED_AFTER_RE = re.compile(r"^[\s-]*free\b(?![\s-]*flow)")


def _is_negated(text: str, start: int, end: int) -> bool:
    """True for "no palm oil", "non-hydrogenated", "free from MSG", "caffeine-free".

    Only directly attached negations count: a missed negation is a false alarm,
    but an over-eager one would hide a real ingredient.
    """
    return bool(_NEGATED_BEFORE_RE.search(text[max(0, start - 40) : start]) or _NEGATED_AFTER_RE.match(text[end:]))


def _mentions(pattern: str, text: str) -> bool:
    """True when `pattern` occurs at least once without being negated."""
    return any(not _is_negated(text, m.start(), m.end()) for m in re.finditer(pattern, text))


def _find_additive_codes(text: str) -> set[str]:
    codes = {m.group(1) for m in _EXPLICIT_CODE_RE.finditer(text) if not _is_negated(text, m.start(), m.end())}
    # Drop "(ii)" suffixes first so "[503(ii), 500(ii)]" is read as one flat list
    flat = re.sub(r"\(\s*(?:i{1,3}|iv|v)\s*\)", "", text)
    # No closing bracket required: OCR often loses it
    for group in re.findall(r"[(\[]([^()\[\]]+)", flat):
        for token in re.split(r"[,&;/]|\band\b", group):
            m = _BARE_CODE_RE.fullmatch(token.strip())
            if m:
                codes.add(m.group(1))
    return codes


def nutrition_completeness(product: ProductData) -> tuple[int, list[str]]:
    """Returns (percent of core nutrition fields present, missing field names)."""
    missing = [f for f in CORE_NUTRITION_FIELDS if getattr(product.nutrition, f) is None]
    total = len(CORE_NUTRITION_FIELDS)
    return round((total - len(missing)) / total * 100), missing


def is_product_incomplete(product: ProductData) -> bool:
    """True when ingredients are missing or fewer than 4 of 7 core nutrition fields are known."""
    if not product.ingredients_text.strip():
        return True
    _, missing = nutrition_completeness(product)
    return len(CORE_NUTRITION_FIELDS) - len(missing) < MIN_CORE_NUTRITION_FIELDS


def _parse_pack_date(raw: str | None) -> date | None:
    if not raw:
        return None
    s = raw.strip()
    for fmt in ("%d/%m/%Y", "%d-%m-%Y", "%Y-%m-%d", "%d/%m/%y", "%d %b %Y", "%d%b%y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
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
            region = FSSAI_LICENSE_PREFIXES.get(prefix, f"State code {prefix}")
            decoded_fssai = f"{region} · Reg. year ~20{year_2d}"
            origin_parts.append(f"FSSAI {digits} ({decoded_fssai})")
        else:
            origin_parts.append(f"FSSAI: {product.fssai_license}")

    if not origin_parts:
        origin_parts.append("Manufacturing area / FSSAI license not available — scan the back manufacturer panel.")

    exp_dt = _parse_pack_date(product.expiry_date)
    if exp_dt is None:
        freshness_status = "unknown"
        days_remaining = None
        freshness_note = (
            f"Use-by date not printed/extracted"
            + (f" (MFG: {product.mfg_date})." if product.mfg_date else ". Always check the stamped pack date before eating.")
        )
    else:
        days_remaining = (exp_dt - today).days
        if days_remaining < 0:
            freshness_status = "expired"
            freshness_note = f"Expired {abs(days_remaining)} day(s) ago (Use By {product.expiry_date}). Do not consume."
        elif days_remaining <= 14:
            freshness_status = "expiring_soon"
            freshness_note = f"Expiring soon — {days_remaining} day(s) left (Use By {product.expiry_date})."
        else:
            freshness_status = "fresh"
            freshness_note = f"Within shelf life — {days_remaining} day(s) remaining (Use By {product.expiry_date})."

    return OriginAndFreshness(
        origin_summary=" · ".join(origin_parts),
        fssai_license_decoded=decoded_fssai,
        mfg_date=product.mfg_date,
        expiry_date=product.expiry_date,
        freshness_status=freshness_status,
        days_remaining=days_remaining,
        freshness_note=freshness_note,
    )


def build_diet_pros_cons(
    product: ProductData,
    matched_flags: list[AdditiveFlag],
    warnings: list[str],
) -> tuple[str, list[str], list[str]]:
    """Deterministic balanced diet breakdown: how it can help, pros, and cons."""
    pros: list[str] = []
    cons: list[str] = []
    n = product.nutrition
    text = product.ingredients_text.lower()

    if n.protein_g is not None and n.protein_g >= 10.0:
        pros.append(f"Good protein source ({n.protein_g} g/100g) supporting satiety and muscle repair.")
    elif n.protein_g is not None and n.protein_g >= 3.0 and (n.energy_kcal or 0) <= 120:
        pros.append(f"Balanced protein-to-calorie ratio ({n.protein_g} g protein for {n.energy_kcal} kcal).")

    if n.fiber_g is not None and n.fiber_g >= 6.0:
        pros.append(f"High dietary fiber ({n.fiber_g} g/100g) that slows glucose spikes and supports gut health.")

    if n.added_sugars_g is not None and n.added_sugars_g == 0.0:
        pros.append("Zero added sugar (check total naturally occurring sugars and sweeteners).")

    if "whole wheat" in text or "oats" in text or "jowar" in text or "millet" in text:
        pros.append("Contains whole grains rather than relying solely on refined maida.")

    if "rice bran oil" in text and "palm" not in text:
        pros.append("Uses rice bran oil instead of palm oil (better fatty-acid profile than palmolein).")

    incomplete = is_product_incomplete(product)
    if not incomplete and not matched_flags and not warnings and n.added_sugars_g in (None, 0.0):
        pros.append("Clean minimal ingredient label with no flagged chemical additives.")

    # Cons
    if n.added_sugars_g is not None and n.added_sugars_g >= 10.0:
        cons.append(f"High added sugar ({n.added_sugars_g} g/100g) — drives glucose/insulin spikes and acne/metabolic risk.")
    if n.saturated_fat_g is not None and n.saturated_fat_g >= 5.0:
        cons.append(f"High saturated fat ({n.saturated_fat_g} g/100g) — watch daily heart-health limits.")
    if n.sodium_mg is not None and n.sodium_mg >= 600.0:
        cons.append(f"High sodium ({n.sodium_mg} mg/100g) — increases water retention and blood-pressure load.")

    high_risk_adds = [f for f in matched_flags if f.risk_level == "high"]
    if high_risk_adds:
        names = ", ".join(f.code or f.name for f in high_risk_adds[:4])
        cons.append(f"Contains high-concern additive(s): {names} — no nutritional value for your diet.")

    mod_adds = [f for f in matched_flags if f.risk_level == "moderate"]
    if mod_adds:
        names = ", ".join(f.code or f.name for f in mod_adds[:3])
        cons.append(f"Contains moderate-concern additive(s): {names} (taste/stability enhancers).")

    if any("sensitivity match" in w.lower() for w in warnings):
        cons.append("Triggers one or more of your personal diet sensitivities.")

    if incomplete:
        cons.append("Too little label data was read to judge this product. Scan the ingredients and nutrition panel.")

    if not pros and not incomplete:
        pros.append("Convenient packaged option for occasional energy when fresh whole food isn't available.")
    if not cons:
        cons.append("Minimal red flags on the available label — still watch portion size and missing fields.")

    if incomplete:
        helpful = "Cannot tell yet: the ingredients list or most nutrition values are missing."
    elif len(high_risk_adds) == 0 and (n.added_sugars_g or 0) < 10 and (n.sodium_mg or 0) < 600:
        helpful = "Useful as a regular or controlled-portion staple that supports your stated diet profile when paired with whole foods."
    elif (n.protein_g or 0) >= 6 or (n.fiber_g or 0) >= 5:
        helpful = "Helpful mainly as an occasional energy/protein bridge, though sugar, fat, or additives mean you should cap portions."
    else:
        helpful = "Primarily a quick-convenience taste/calorie snack — low daily nutritional value, best kept occasional rather than a diet staple."

    return helpful, pros, cons


def evaluate_deterministic_rules(
    product: ProductData, profile: UserProfile
) -> tuple[list[AdditiveFlag], list[str], int]:
    """
    Returns (matched_additives, rule_warnings, suggested_score_penalty).
    """
    text_blob = f"{product.ingredients_text} {' '.join(product.additives_tags)}".lower()
    matched_flags: list[AdditiveFlag] = []
    seen_codes: set[str] = set()
    warnings: list[str] = []
    penalty = 0

    def _add_flag(num: str) -> None:
        nonlocal penalty
        if num in KNOWN_ADDITIVES and num not in seen_codes:
            info = KNOWN_ADDITIVES[num]
            seen_codes.add(num)
            matched_flags.append(
                AdditiveFlag(
                    name=info["name"],
                    code=info["code"],
                    risk_level=info["risk"],  # type: ignore[arg-type]
                    functional_role=info.get("role"),
                    why_used_in_food=info.get("why_used"),
                    effect_summary=info["effect"],
                    source_rule=f"RuleEngine v{RULE_ENGINE_VERSION} ({info['source']})",
                )
            )
            penalty += 12 if info["risk"] == "high" else (6 if info["risk"] == "moderate" else 1)

    # 1a. Detect INS/E-numbers AND parenthetical Indian additive numbers like "(508, 635)" or "(415 & 412)"
    for num in sorted(_find_additive_codes(text_blob)):
        _add_flag(num)

    # 1b. Detect named additives (e.g. "Citric Acid" -> INS 330, "Steviol Glycosides" -> INS 960)
    for alias, num in ADDITIVE_NAME_ALIASES:
        if _mentions(re.escape(alias), text_blob):
            _add_flag(num)
    for pattern, num in SHORT_ADDITIVE_ALIASES:
        if _mentions(pattern, text_blob):
            _add_flag(num)

    # 2. Detect high-concern ingredients
    for kw, level, source, msg in INGREDIENT_KEYWORDS:
        if _mentions(re.escape(kw), text_blob):
            if kw == "potato" and not any("potato" in s.lower() for s in profile.sensitivities):
                continue
            warnings.append(f"[{source}] {kw.title()}: {msg}")
            penalty += 10 if level == "high" else 5

    # 3. User custom sensitivities match (with ingredient synonym expansion)
    for sens in profile.sensitivities:
        s_clean = sens.strip().lower()
        if not s_clean:
            continue
        candidates = SENSITIVITY_SYNONYMS.get(s_clean, (s_clean,))
        matched_term = next((term for term in candidates if _mentions(re.escape(term), text_blob)), None)
        if matched_term is None and s_clean == "msg" and _mentions(r"\bmsg\b", text_blob):
            matched_term = "msg"
        if matched_term is not None:
            note = f" (via '{matched_term}')" if matched_term != s_clean else ""
            warnings.append(f"[Personal Profile] Sensitivity Match: '{sens}' detected in ingredients{note}.")
            penalty += 15

    # 4. WHO / FSSAI nutrition thresholds (per 100g)
    n = product.nutrition
    if n.sugars_g is not None:
        if n.sugars_g >= 22.5:
            warnings.append(f"[WHO/UK-FSA High Sugar] {n.sugars_g}g sugars/100g (>= 22.5g threshold).")
            penalty += 18
        elif n.sugars_g >= 10.0:
            warnings.append(f"[Moderate-High Sugar] {n.sugars_g}g sugars/100g.")
            penalty += 8

    if n.added_sugars_g is not None and n.added_sugars_g >= 10.0:
        warnings.append(f"[WHO Free Sugars] High Added Sugar: {n.added_sugars_g}g/100g.")
        penalty += 12

    if n.saturated_fat_g is not None and n.saturated_fat_g >= 5.0:
        warnings.append(f"[WHO Saturated Fat] High Saturated Fat: {n.saturated_fat_g}g/100g (>= 5g threshold).")
        penalty += 10

    if n.sodium_mg is not None and n.sodium_mg >= 600.0:
        warnings.append(f"[WHO/FSSAI Sodium] High Sodium: {n.sodium_mg}mg/100g (>= 600mg threshold).")
        penalty += 10

    return matched_flags, warnings, min(penalty, 85)
