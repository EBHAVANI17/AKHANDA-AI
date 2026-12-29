"""
Runs the deterministic FSSAI/WHO/INS Rule Engine across any ingested
Open Food Facts JSONL dataset (50, 10k, or 50k products) to compute:
- Additive frequency & top INS/E-numbers
- Sugar / Saturated Fat / Sodium threshold violations
- Nutrition data completeness %
- Baseline score distribution
"""

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR / "backend"))

from app.schemas import NutritionFacts, ProductData, UserProfile
from app.services.rule_engine import RULE_ENGINE_VERSION, assess_product


def run_benchmark(input_jsonl: Path) -> None:
    records = [json.loads(line) for line in input_jsonl.read_text(encoding="utf-8").splitlines() if line.strip()]
    profile = UserProfile(goals=["low_sugar", "skin_acne_sensitive"], sensitivities=["palm oil", "refined sugar"])

    additive_counts: Counter[str] = Counter()
    warning_count = 0
    scores: list[int] = []
    completeness_scores: list[float] = []

    key_fields = ["energy_kcal", "carbohydrates_g", "sugars_g", "protein_g", "fat_g", "saturated_fat_g", "sodium_mg"]

    for rec in records:
        nut = rec.get("nutrition_per_100g") or {}
        present = sum(1 for k in key_fields if nut.get(k) is not None)
        completeness_scores.append((present / len(key_fields)) * 100.0)

        product = ProductData(
            source="open_food_facts",
            barcode=rec.get("barcode"),
            product_name=rec.get("product_name", "Unknown"),
            brand=rec.get("brand"),
            ingredients_text=rec.get("ingredients_text", ""),
            additives_tags=rec.get("additives_tags", []),
            nutrition=NutritionFacts(**{k: nut.get(k) for k in NutritionFacts.model_fields if k in nut}),
        )
        result = assess_product(product, profile)
        if result.score is not None:
            scores.append(result.score)
        warning_count += len(result.warnings) + len(result.personal_warnings)
        for f in result.additives:
            if f.code:
                additive_counts[f.code] += 1

    n = len(records)
    summary = {
        "rule_engine_version": RULE_ENGINE_VERSION,
        "total_products_analyzed": n,
        "products_scored": len(scores),  # the rest had too little label data
        "avg_baseline_health_score": round(sum(scores) / len(scores), 2) if scores else 0,
        "avg_nutrition_completeness_pct": round(sum(completeness_scores) / n, 2) if n else 0,
        "total_rule_warnings_triggered": warning_count,
        "top_10_detected_additives": additive_counts.most_common(10),
    }

    out_path = input_jsonl.parent / f"{input_jsonl.stem}_benchmark.json"
    out_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    print(f"Saved benchmark report -> {out_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, default=Path("dataset/processed/openfoodfacts_india_50.jsonl"))
    args = parser.parse_args()
    run_benchmark(args.input)
