"""Looks up products by barcode in Open Food Facts, the free public database (ODbL licence)."""

import asyncio
import re
from typing import Any

import httpx

from app.schemas import NutritionFacts, ProductData
from app.services import cache

OFF_API_URL = "https://world.openfoodfacts.org/api/v2/product/{barcode}.json"
OFF_SEARCH_URL = "https://world.openfoodfacts.org/api/v2/search"
USER_AGENT = "AkhandaFoodScanner/1.0"
FIELDS = ",".join((
    "product_name", "product_name_en", "brands", "brand_owner", "manufacturing_places", "ingredients_text",
    "ingredients_text_en", "allergens_tags", "traces_tags", "additives_tags", "nutriments", "serving_size",
    "categories_tags", "quantity",
))


def _to_float(val: object) -> float | None:
    if val is None:
        return None
    try:
        number = round(float(val), 2)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    return number if 0 <= number <= 100_000 else None


async def fetch_product_by_barcode(barcode: str) -> ProductData | None:
    """None when the product is unknown. Raises RuntimeError when Open Food Facts cannot be reached."""
    cached = (await cache.get_many("product", [barcode], max_age_days=14)).get(barcode)
    if cached:
        return ProductData(**cached)
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(
                OFF_API_URL.format(barcode=barcode), params={"fields": FIELDS}, headers={"User-Agent": USER_AGENT}
            )
        if resp.status_code == 404:
            return None
        resp.raise_for_status()
        payload = resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise RuntimeError(f"Open Food Facts lookup failed: {type(exc).__name__}") from exc
    if payload.get("status") != 1 or not payload.get("product"):
        return None
    product = _to_product(barcode, payload["product"])
    await cache.put_many("product", {barcode: product.model_dump(mode="json")})
    return product


async def fetch_category(category: str) -> list[ProductData]:
    """The best-known packs of one kind that are sold in India. Raises RuntimeError when none can be had.

    Open Food Facts allows few searches a minute, so an answer is kept for two weeks, and an old one is used if it is down.
    """
    if fresh := (await cache.get_many("category", [category], max_age_days=14)).get(category):
        return [ProductData(**p) for p in fresh]
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            for wait in (1.5, 0):
                resp = await client.get(
                    OFF_SEARCH_URL,
                    params={
                        "categories_tags": category, "countries_tags": "en:india", "sort_by": "popularity_key",
                        "page_size": "100", "fields": f"code,{FIELDS}",
                    },
                    headers={"User-Agent": USER_AGENT},
                )
                if resp.status_code < 500:
                    break
                await asyncio.sleep(wait)  # it is often busy for a moment
        resp.raise_for_status()
        found = resp.json()["products"]
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        if old := (await cache.get_many("category", [category], max_age_days=365)).get(category):
            return [ProductData(**p) for p in old]
        raise RuntimeError(f"Open Food Facts search failed: {type(exc).__name__}") from exc
    products = []
    for p in found:
        try:
            if re.fullmatch(r"\d{8,14}", str(p.get("code"))):
                products.append(_to_product(p["code"], p))
        except (ValueError, TypeError, AttributeError):
            continue  # anyone can edit the list: one impossible value must not lose the rest
    # A record without ingredients cannot be checked for allergens, so it is never suggested
    products = [p for p in products if p.ingredients_text.strip()]
    if products:
        await cache.put_many("category", {category: [p.model_dump(mode="json", exclude_none=True) for p in products]})
    return products


def _is_drink(p: dict[str, Any]) -> bool:
    quantity = str(p.get("quantity") or "").lower()
    return "en:beverages" in (p.get("categories_tags") or []) or bool(re.search(r"\d\s*(ml|cl|l|ltr|litres?)\b", quantity))


def _to_product(barcode: str, p: dict[str, Any]) -> ProductData:
    n = p.get("nutriments") or {}

    def short(*fields: str) -> str | None:
        return next((str(p[f]).strip()[:300] for f in fields if str(p.get(f) or "").strip()), None)

    sodium_g = _to_float(n.get("sodium_100g"))
    sodium_mg = round(sodium_g * 1000, 1) if sodium_g is not None else None

    nutrition = NutritionFacts(
        basis="per_100ml" if _is_drink(p) else "per_100g",
        energy_kcal=_to_float(n.get("energy-kcal_100g")),
        carbohydrates_g=_to_float(n.get("carbohydrates_100g")),
        sugars_g=_to_float(n.get("sugars_100g")),
        added_sugars_g=_to_float(n.get("added-sugars_100g")),
        protein_g=_to_float(n.get("proteins_100g")),
        fat_g=_to_float(n.get("fat_100g")),
        saturated_fat_g=_to_float(n.get("saturated-fat_100g")),
        sodium_mg=sodium_mg,
        fiber_g=_to_float(n.get("fiber_100g")),
        serving_size=short("serving_size"),
    )

    additives = [
        tag.replace("en:", "").upper()
        for tag in (p.get("additives_tags") or [])
        if isinstance(tag, str)
    ]

    def _tag_names(field: str) -> str:
        return ", ".join(t.split(":")[-1].replace("-", " ") for t in (p.get(field) or []) if isinstance(t, str))

    contains, traces = _tag_names("allergens_tags"), _tag_names("traces_tags")
    allergen_statement = ". ".join(
        part for part in (f"Contains: {contains}" if contains else "", f"May contain: {traces}" if traces else "") if part
    )

    return ProductData(
        source="open_food_facts",
        barcode=barcode,
        product_name=short("product_name", "product_name_en") or "Packaged Food",
        brand=short("brands"),
        manufacturer_company=short("brand_owner", "manufacturing_places", "brands"),
        # The rules read English, so prefer the English list when there is one
        ingredients_text=str(p.get("ingredients_text_en") or p.get("ingredients_text") or "")[:12_000],
        allergen_statement=allergen_statement[:12_000],
        additives_tags=additives[:100],
        nutrition=nutrition,
    )


def merge_with_label(record: ProductData, label: ProductData) -> ProductData:
    """Fills an incomplete database record from the user's photo. The pack in hand wins over the database."""
    if label.kind == "medicine":
        return label  # the database lists foods, so its record is for something else
    def known(p: ProductData) -> int:
        return sum(isinstance(v, float) for v in p.nutrition.model_dump().values())

    # Nutrition is taken whole from one side: mixing could combine per-serving and per-100 g numbers
    nutrition = label.nutrition if known(label) >= known(record) else record.nutrition
    has_ingredients = bool(label.ingredients_text.strip())
    return label.model_copy(update={
        "source": "combined",
        "barcode": record.barcode,
        "product_name": record.product_name if label.product_name == "Scanned Packaged Food" else label.product_name,
        "brand": label.brand or record.brand,
        "manufacturer_company": label.manufacturer_company or record.manufacturer_company,
        "ingredients_text": label.ingredients_text if has_ingredients else record.ingredients_text,
        # Allergen statements are joined, never replaced: missing one could hurt someone
        "allergen_statement": ". ".join(s for s in (label.allergen_statement, record.allergen_statement) if s),
        "additives_tags": label.additives_tags if has_ingredients else record.additives_tags,
        "nutrition": nutrition,
    })
