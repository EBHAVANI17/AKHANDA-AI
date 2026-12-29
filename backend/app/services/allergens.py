"""
Allergen matching for user-declared sensitivities.

Reads every piece of label text we have, not just the ingredients: "Allergen advice" and
"may contain" lines are usually printed (and OCR'd) as a separate block.

A miss is never proof of absence, so callers must show `not_found` as "check the pack".
Term lists cover common Indian label wording and are not medically reviewed.
"""

import re
from typing import NamedTuple

from app.schemas import ProductData, UserProfile
from app.services.text_match import find_mentions


class Allergen(NamedTuple):
    trigger: str  # what a user may type to mean this allergen
    label: str  # what a pack may print


def _words(*terms: str) -> str:
    return r"\b(?:" + "|".join(terms) + r")\b"


_PEANUT = _words(
    "peanuts?", r"ground[\s-]?nuts?", "arachis", "m[ou]+ng?ph?f?ali", "verkadalai", "nilakkadalai", "palli(?:lu)?",
    "sh?engdana", "sing?dana", "kappalandi", "kadalekai", r"chh?ee?na\s?badam"
) + "|मूंगफली|मूँगफली|వేరుశనగ|వేరుశెనగ"
# "Nuts" on its own is ambiguous on Indian packs, so it alerts for peanut and tree-nut users alike
_GENERIC_NUT = r"(?<!ground )(?<!ground-)(?<!cashew )(?<!pine )(?<!brazil )(?<!tree )(?<!betel )\bnuts?\b"
_CASHEW = _words("cashews?", "cashewnuts?", "kaju")
_ALMOND = _words("almonds?", "badam")
_WHEAT = _words(
    "wheat", "atta", "maida", "semolina", "suji", "sooji", "rava", "dalia", "bulgur", "spelt", "durum",
    "vermicelli", "seviyan", "gluten",
) + "|गेहूं|गेहूँ|मैदा|గోధుమ|మైదా"

ALLERGENS: dict[str, Allergen] = {
    "peanut": Allergen(_PEANUT + r"|^nuts?\b", _PEANUT + "|" + _GENERIC_NUT),
    "tree nut": Allergen(
        r"\btree[\s-]?nuts?\b|^nuts?\b",
        "|".join([
            _CASHEW, _ALMOND, _GENERIC_NUT,
            _words(r"tree[\s-]?nuts?", "pista(?:chios?)?", "walnuts?", "akhrot", "hazelnuts?", "pecans?", "macadamias?",
                   r"brazil nuts?", r"pine nuts?"),
            "काजू|बादाम|జీడిపప్పు|బాదం",
        ]),
    ),
    "cashew": Allergen(_CASHEW + "|काजू|జీడిపప్పు", "|".join([_CASHEW, _GENERIC_NUT, r"\btree nuts?\b", "काजू|జీడిపప్పు"])),
    "almond": Allergen(_ALMOND + "|बादाम|బాదం", "|".join([_ALMOND, _GENERIC_NUT, r"\btree nuts?\b", "बादाम|బాదం"])),
    "milk": Allergen(
        r"(?<!coconut )(?<!soy )(?<!almond )" + _words("milk", "dairy", "lactose", "casein", "whey") + "|दूध|పాలు",
        r"(?<!coconut )(?<!soy )(?<!soya )(?<!almond )(?<!oat )(?<!rice )(?<!cashew )\bmilk\b|"
        r"(?<!cocoa )(?<!peanut )(?<!shea )(?<!nut )(?<!almond )(?<!cashew )(?<!kokum )\bbutter\b|"
        r"\bcream\b(?! of tartar)|"
        + _words("whey", "casein(?:ates?)?", "caseinates?", "lactose", "dairy", "paneer", "ghee", "curd", "dahi", "cheese",
                 "kho[yv]?a", "mawa", "malai", "chh?ena", "buttermilk", "butterfat", "yogh?urt", "lassi")
        + "|दूध|పాలు",
    ),
    "gluten": Allergen(
        _words("gluten", "c(?:o)?eliac") + "|ग्लूटेन|గ్లూటెన్", _WHEAT + "|" + _words("barley", "jau", "rye", "malt", "malted")
    ),
    "wheat": Allergen(r"\bwheat\b|गेहूं|गेहूँ|గోధుమ", _WHEAT),
    "soy": Allergen(_words("soya?", r"soya?[\s-]?beans?") + "|सोया|సోయా", _words("soya?", r"soya?[\s-]?beans?", "tofu", "edamame") + "|सोया|సోయా"),
    "egg": Allergen(r"\beggs?\b|अंडा|గుడ్డు", _words("eggs?", "albumen", "albumin", "ovalbumin", "mayonnaise") + "|अंडा|గుడ్డు"),
    "fish": Allergen(r"\bfish\b", _words("fish", "anchov(?:y|ies)", "tuna", "salmon", "sardines?", "mackerel", "surimi")),
    "shellfish": Allergen(
        _words("shell[\\s-]?fish", "crustaceans?", "molluscs?", "prawns?", "shrimps?", "crabs?"),
        _words("shell[\\s-]?fish", "crustaceans?", "molluscs?", "prawns?", "shrimps?", "crabs?", "lobsters?", "squids?",
               "oysters?", "clams?", "mussels?"),
    ),
    "sesame": Allergen(_words("sesame", "til", "gingelly") + "|तिल|నువ్వులు", _words("sesame", "til", "tahini", "gingelly", "nuvvulu") + "|तिल|నువ్వులు"),
    "mustard": Allergen(r"\bmustard\b", _words("mustard", "sarson", "rai")),
}


class AllergenMatch(NamedTuple):
    sensitivity: str  # as the user typed it
    found_term: str
    context: str


def allergens_for(sensitivity: str) -> list[str]:
    text = sensitivity.strip().lower()
    return [name for name, allergen in ALLERGENS.items() if re.search(allergen.trigger, text)]


def _label_text(product: ProductData) -> str:
    parts = (product.ingredients_text, product.allergen_statement, product.raw_ocr_text, product.product_name)
    # OCR tables arrive as HTML; the separator stops text from different parts reading as one phrase
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", " | ".join(p for p in parts if p))).lower()


def match_allergens(product: ProductData, profile: UserProfile) -> tuple[list[AllergenMatch], list[str]]:
    """Returns (matches, sensitivities that are allergens but were not found in the text we read)."""
    text = _label_text(product)
    matches: list[AllergenMatch] = []
    not_found: list[str] = []
    for sensitivity in dict.fromkeys(s.strip() for s in profile.sensitivities if s.strip()):
        names = allergens_for(sensitivity)
        if not names:
            continue
        hit = next((m for name in names for m in find_mentions(ALLERGENS[name].label, text)), None)
        if hit is None:
            not_found.append(sensitivity)
        else:
            before = text[max(0, hit.start() - 30) : hit.start()]
            after = text[hit.end() : hit.end() + 30]
            if hit.start() > 30:  # drop words that were cut in half
                before = before.partition(" ")[2]
            if hit.end() + 30 < len(text):
                after = after.rpartition(" ")[0]
            context = f"{before}{hit.group(0)}{after}".strip()
            matches.append(AllergenMatch(sensitivity, hit.group(0), context))
    return matches, not_found
