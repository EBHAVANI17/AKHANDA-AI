"""Healthier packs of the same kind, from Open Food Facts, scored by the same rules as the user's own pack. No AI is used."""

import re

from app.schemas import Alternative, ProductData, UserProfile
from app.services.open_food_facts import fetch_category
from app.services.rule_engine import assess_product

MOST = 3
CLEARLY_BETTER = 10  # points; a smaller gap may only come from a gap in the data
DRINK_SUGAR_MOST_G = 5  # in 100 ml: plain milk and coconut water pass, soft drinks do not
WORTH_SUGGESTING = 60  # below this the verdict is "do not eat regularly" or worse

# The first match in the product name wins, so the narrower words come first
_KINDS: tuple[tuple[str, str], ...] = (
    (r"peanut butter", "en:peanut-butters"),
    (r"energy drink", "en:energy-drinks"),
    (r"ice ?cream|kulfi", "en:ice-creams"),
    (r"(?:protein|energy|cereal|granola|muesli) bars?", "en:cereal-bars"),
    (r"cream ?crackers?|crackers?|biscuits?|biskuts?|biscottis?|cookies?|bourbon|marie", "en:biscuits"),
    (r"rusks?", "en:rusks"),
    (r"noodles?|maggi|ramen", "en:instant-noodles"),
    (r"pasta|macaroni|spaghetti|vermicelli", "en:pastas"),
    (r"soups?", "en:soups"),
    (r"oats?|oatmeal", "en:oat-flakes"),
    (r"muesli|granola|corn ?flakes|cereals?|chocos", "en:breakfast-cereals"),
    (r"chips|crisps|wafers?|nachos", "en:crisps"),
    (r"namkeen|bhujia|sev|mixture|chivda|murukku|kurkure|puffs?|popcorn", "en:salty-snacks"),
    (r"ketchup|tomato sauce", "en:ketchup"),
    (r"mayonnaise|mayo", "en:mayonnaises"),
    (r"jams?|marmalades?", "en:jams"),
    (r"pickles?|achaa?r", "en:pickles"),
    (r"colas?|sodas?|soft drinks?|lemonade", "en:sodas"),
    (r"juices?|nectar|(?:mango|fruit) drinks?|frooti|maaza", "en:fruit-based-beverages"),
    (r"chocolates?", "en:chocolates"),
    (r"cand(?:y|ies)|toffees?|lollipops?|gummies", "en:candies"),
    (r"cakes?|muffins?|brownies?", "en:cakes"),
    (r"breads?|buns?|pav", "en:breads"),
    (r"yogh?urts?|curd|dahi|lassi", "en:yogurts"),
    (r"cheese|paneer", "en:cheeses"),
)
_PATTERNS = [(re.compile(rf"\b(?:{words})\b"), category) for words, category in _KINDS]


def category_of(product: ProductData) -> str | None:
    """None when the name does not say what kind of food it is: a wrong kind would give silly advice."""
    name = product.product_name.lower()
    return next((category for pattern, category in _PATTERNS if pattern.search(name)), None)


async def healthier_packs(product: ProductData, profile: UserProfile) -> list[Alternative]:
    """At most three packs that score clearly better for this person. Raises RuntimeError when the list cannot be read."""
    category = category_of(product)
    if product.kind == "medicine" or not category:
        return []
    if not all(s.isascii() for s in profile.sensitivities):
        return []  # an allergy typed in another script cannot be checked here
    mine = assess_product(product, profile)
    least = max(WORTH_SUGGESTING, (mine.score or 0) + CLEARLY_BETTER)
    found: dict[str, Alternative] = {}
    for other in await fetch_category(category):
        if other.barcode == product.barcode:
            continue
        result = assess_product(other, profile)
        if result.score is None or result.score < least or result.missing_fields or result.allergen_matches:
            continue
        # Still high in sugar, fat or salt is not a healthier pack. No energy at all is water or an unfinished record.
        if any(w.startswith("High ") for w in result.warnings) or not result.nutrition.energy_kcal:
            continue
        if result.nutrition.basis == "per_100ml" and (result.nutrition.sugars_g or 0) > DRINK_SUGAR_MOST_G:
            continue
        name = " ".join(other.product_name.lower().split())
        if name == product.product_name.lower() or (name in found and found[name].health_score >= result.score):
            continue
        found[name] = Alternative(
            product_name=other.product_name,
            brand=other.brand,
            barcode=other.barcode,
            health_score=result.score,
            verdict=result.verdict,
            additives=len(result.additives),
            nutrition=result.nutrition,
        )
    return sorted(found.values(), key=lambda a: -a.health_score)[:MOST]
