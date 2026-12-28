"""
Scalable 10k–50k Packaged Food Dataset Ingestor (Open Food Facts Open Data).
Streams real packaged food products (prioritizing India) with:
- Barcode, Product Name, Brand, Categories
- Ingredients text, Additives/INS tags, Nutrition per 100g
- Image URLs (front, ingredients, nutrition)
- Optional local image downloading for Vision/CLIP training

Usage:
    cd backend
    .\.venv\Scripts\python.exe ..\training\ingest_openfoodfacts.py --target 10000 --country india
    .\.venv\Scripts\python.exe ..\training\ingest_openfoodfacts.py --target 50000 --country world --download-images 500
"""

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Any
import httpx

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT_DIR / "dataset" / "processed"
IMG_OUT_DIR = ROOT_DIR / "dataset" / "external_images"

SEARCH_API = "https://world.openfoodfacts.org/api/v2/search"
USER_AGENT = "AkhandaFoodScanner-DatasetBuilder/1.0 (SarvamAI-Hackathon)"
FIELDS = (
    "code,product_name,brands,brand_owner,countries_tags,categories_tags,"
    "ingredients_text,additives_tags,nutriments,image_front_url,"
    "image_ingredients_url,image_nutrition_url"
)


def _normalize_record(raw: dict[str, Any]) -> dict[str, Any] | None:
    code = str(raw.get("code") or "").strip()
    name = str(raw.get("product_name") or "").strip()
    if not code or not name:
        return None

    n = raw.get("nutriments") or {}
    return {
        "product_id": f"OFF_{code}",
        "barcode": code,
        "product_name": name,
        "brand": raw.get("brands"),
        "manufacturer": raw.get("brand_owner") or raw.get("brands"),
        "countries": raw.get("countries_tags") or [],
        "categories": raw.get("categories_tags") or [],
        "ingredients_text": raw.get("ingredients_text") or "",
        "additives_tags": [t.replace("en:", "").upper() for t in (raw.get("additives_tags") or []) if isinstance(t, str)],
        "nutrition_per_100g": {
            "energy_kcal": n.get("energy-kcal_100g"),
            "carbohydrates_g": n.get("carbohydrates_100g"),
            "sugars_g": n.get("sugars_100g"),
            "added_sugars_g": n.get("added-sugars_100g"),
            "protein_g": n.get("proteins_100g"),
            "fat_g": n.get("fat_100g"),
            "saturated_fat_g": n.get("saturated-fat_100g"),
            "sodium_mg": round(float(n["sodium_100g"]) * 1000, 1) if n.get("sodium_100g") is not None else None,
            "fiber_g": n.get("fiber_100g"),
        },
        "images": {
            "front_url": raw.get("image_front_url"),
            "ingredients_url": raw.get("image_ingredients_url"),
            "nutrition_url": raw.get("image_nutrition_url"),
        },
    }


def ingest(target_count: int, country: str, download_images: int, page_size: int = 100) -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if download_images > 0:
        IMG_OUT_DIR.mkdir(parents=True, exist_ok=True)

    out_file = OUT_DIR / f"openfoodfacts_{country}_{target_count}.jsonl"
    collected = 0
    downloaded_imgs = 0
    page = 1

    with httpx.Client(timeout=25.0, headers={"User-Agent": USER_AGENT}) as client, out_file.open("w", encoding="utf-8") as f:
        while collected < target_count:
            params: dict[str, Any] = {
                "page": page,
                "page_size": page_size,
                "fields": FIELDS,
                "sort_by": "unique_scans_n",
            }
            if country.lower() != "world":
                params["countries_tags_en"] = country.lower()

            try:
                resp = client.get(SEARCH_API, params=params)
                resp.raise_for_status()
                data = resp.json()
            except Exception as exc:
                print(f"[WARN] Page {page} failed ({exc}); retrying in 2s...")
                time.sleep(2.0)
                continue

            products = data.get("products") or []
            if not products:
                print(f"[INFO] No more products returned at page {page}.")
                break

            for raw in products:
                rec = _normalize_record(raw)
                if not rec:
                    continue

                if downloaded_imgs < download_images:
                    img_dir = IMG_OUT_DIR / rec["product_id"]
                    for key, fname in [("front_url", "front.jpg"), ("ingredients_url", "ingredients.jpg"), ("nutrition_url", "nutrition.jpg")]:
                        url = rec["images"].get(key)
                        if url and downloaded_imgs < download_images:
                            try:
                                r_img = client.get(url, timeout=10.0)
                                if r_img.status_code == 200 and r_img.content:
                                    img_dir.mkdir(parents=True, exist_ok=True)
                                    (img_dir / fname).write_bytes(r_img.content)
                                    downloaded_imgs += 1
                            except Exception:
                                pass

                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
                collected += 1
                if collected >= target_count:
                    break

            print(f"[PROGRESS] Page {page} | Collected: {collected}/{target_count} | Images downloaded: {downloaded_imgs}")
            page += 1
            time.sleep(0.4)  # polite rate-limiting

    print(f"[DONE] Saved {collected} products to {out_file}")
    return out_file


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", type=int, default=10000, help="Number of products to collect (e.g. 10000 or 50000)")
    parser.add_argument("--country", type=str, default="india", help="Country tag (e.g. india, world)")
    parser.add_argument("--download-images", type=int, default=0, help="Max product images to download locally")
    args = parser.parse_args()
    ingest(args.target, args.country, args.download_images)
