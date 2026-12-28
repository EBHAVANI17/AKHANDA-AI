from typing import Optional
import httpx

from app.schemas import NutritionFacts, ProductData

OFF_API_URL = "https://world.openfoodfacts.org/api/v2/product/{barcode}.json"
USER_AGENT = "AkhandaFoodScanner/0.1 (SarvamAI-Hackathon)"


def _to_float(val: object) -> Optional[float]:
    if val is None:
        return None
    try:
        return round(float(val), 2)
    except (TypeError, ValueError):
        return None


async def fetch_product_by_barcode(barcode: str) -> Optional[ProductData]:
    clean_barcode = barcode.strip()
    if not clean_barcode:
        return None

    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.get(
            OFF_API_URL.format(barcode=clean_barcode),
            headers={"User-Agent": USER_AGENT},
        )
        if resp.status_code == 404:
            return None
        resp.raise_for_status()
        payload = resp.json()

    if payload.get("status") != 1 or not payload.get("product"):
        return None

    p = payload["product"]
    n = p.get("nutriments", {})

    sodium_g = _to_float(n.get("sodium_100g"))
    sodium_mg = round(sodium_g * 1000, 1) if sodium_g is not None else None

    nutrition = NutritionFacts(
        energy_kcal=_to_float(n.get("energy-kcal_100g") or n.get("energy-kcal")),
        carbohydrates_g=_to_float(n.get("carbohydrates_100g")),
        sugars_g=_to_float(n.get("sugars_100g")),
        added_sugars_g=_to_float(n.get("added-sugars_100g")),
        protein_g=_to_float(n.get("proteins_100g")),
        fat_g=_to_float(n.get("fat_100g")),
        saturated_fat_g=_to_float(n.get("saturated-fat_100g")),
        sodium_mg=sodium_mg,
        fiber_g=_to_float(n.get("fiber_100g")),
        serving_size=p.get("serving_size"),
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
        barcode=clean_barcode,
        product_name=p.get("product_name") or p.get("product_name_en") or "Packaged Food",
        brand=p.get("brands"),
        manufacturer_company=p.get("brand_owner") or p.get("manufacturing_places") or p.get("brands"),
        ingredients_text=p.get("ingredients_text") or p.get("ingredients_text_en") or "",
        allergen_statement=allergen_statement,
        additives_tags=additives,
        nutrition=nutrition,
    )
