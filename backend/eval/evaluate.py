"""
Evaluation script for Dec 29: computes Accuracy, Precision, Recall, and F1
for high-risk / avoid classification and additive extraction across test packs.

Usage:
    cd backend
    # Offline deterministic baseline (zero API calls, uses dataset/annotations/products.json)
    python eval/evaluate.py --dataset eval/real_packs_eval.json --offline --output eval_results.json
    # Live end-to-end (Open Food Facts + Sarvam Vision + LLM router)
    python eval/evaluate.py --dataset eval/real_packs_eval.json --output eval_results.json
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.schemas import NutritionFacts, ProductData, UserProfile
from app.services.open_food_facts import fetch_product_by_barcode
from app.services.risk_analyzer import analyze_product_risk
from app.services.rule_engine import RULE_ENGINE_VERSION, evaluate_deterministic_rules, is_product_incomplete
from app.services.sarvam_vision import parse_label_image

DEFAULT_ANNOTATIONS = Path(__file__).resolve().parent.parent.parent / "dataset" / "annotations" / "products.json"


def _normalize_ins_code(raw: str) -> str:
    m = re.search(r"(\d{3,4})([A-D]?)", raw.upper())
    if not m:
        return raw.strip().upper()
    return f"INS {m.group(1)}{m.group(2)}"


def _expand_flag_codes(raw: str) -> set[str]:
    """Expand combined rule-registry labels like 'INS 150c/150d' -> {'INS 150C', 'INS 150D'}."""
    matches = re.findall(r"(\d{3,4})([A-D]?)", raw.upper())
    if not matches:
        return {raw.strip().upper()}
    return {f"INS {num}{suf}" for num, suf in matches}


def _match_additives(expected: set[str], predicted_sets: list[set[str]]) -> tuple[int, set[str], set[str]]:
    """
    Matches each predicted additive flag (which may carry synonymous codes like
    {'INS 150C', 'INS 150D'}) against expected INS codes without double-counting.
    Returns (hits, matched_expected, canonical_predicted_display).
    """
    matched_expected: set[str] = set()
    display_predicted: set[str] = set()
    for pset in predicted_sets:
        overlap = expected & pset
        if overlap:
            matched_expected.update(overlap)
            display_predicted.add(sorted(overlap)[0])
        else:
            display_predicted.add(sorted(pset)[0])
    return len(matched_expected), matched_expected, display_predicted


def _load_product_from_annotation(ann: dict[str, Any]) -> ProductData:
    vd = ann.get("verified_data") or {}
    nutr_raw = vd.get("nutrition_per_100g") or vd.get("nutrition_per_100ml") or {}
    if not nutr_raw and vd.get("nutrition_per_serve_11g"):
        # Explicit scale-to-100g for instant dry soup powder (11g serve)
        serve = vd["nutrition_per_serve_11g"]
        factor = 100.0 / 11.0
        nutr_raw = {k: round(float(v) * factor, 2) for k, v in serve.items() if v is not None}

    nutrition = NutritionFacts(
        energy_kcal=nutr_raw.get("energy_kcal"),
        protein_g=nutr_raw.get("protein_g"),
        carbohydrates_g=nutr_raw.get("carbohydrates_g"),
        sugars_g=nutr_raw.get("sugars_g"),
        added_sugars_g=nutr_raw.get("added_sugars_g"),
        fat_g=nutr_raw.get("fat_g"),
        saturated_fat_g=nutr_raw.get("saturated_fat_g"),
        sodium_mg=nutr_raw.get("sodium_mg"),
        fiber_g=nutr_raw.get("fiber_g"),
    )
    ingredients_list = vd.get("ingredients") or []
    return ProductData(
        product_name=ann.get("product_name") or ann["product_id"],
        brand=ann.get("brand"),
        barcode=ann.get("barcode"),
        source="sarvam_vision",
        ingredients_text=", ".join(ingredients_list),
        nutrition=nutrition,
        additives_tags=[],
    )


def _offline_verdict(score: int) -> str:
    if score < 40:
        return "high_risk"
    if score < 60:
        return "avoid_regularly"
    if score < 80:
        return "moderate"
    return "good"


async def evaluate(
    dataset_path: Path,
    *,
    offline: bool = False,
    annotations_path: Path = DEFAULT_ANNOTATIONS,
    output_path: Path | None = None,
) -> dict[str, Any]:
    items = json.loads(dataset_path.read_text(encoding="utf-8"))
    ann_by_id: dict[str, dict[str, Any]] = {}
    if offline:
        if not annotations_path.exists():
            raise FileNotFoundError(f"Annotations file not found: {annotations_path}")
        for entry in json.loads(annotations_path.read_text(encoding="utf-8")):
            if entry.get("product_id"):
                ann_by_id[entry["product_id"]] = entry

    tp = fp = tn = fn = 0
    additive_recalls: list[float] = []
    additive_precisions: list[float] = []
    per_item: list[dict[str, Any]] = []
    abstained: list[str] = []

    for item in items:
        profile = UserProfile(**item.get("profile", {}))
        barcode = item.get("barcode")
        image_path = Path(item.get("image_path", ""))

        if offline:
            ann = ann_by_id.get(item["id"])
            if not ann:
                print(f"[SKIP] {item['id']} ({item['name']}): missing in {annotations_path}")
                continue
            product = _load_product_from_annotation(ann)
            matched_flags, warnings, penalty = evaluate_deterministic_rules(product, profile)
            score = max(0, 100 - penalty)
            verdict = _offline_verdict(score)
            source_label = "dataset_annotation"
            provider = f"rule_engine_v{RULE_ENGINE_VERSION}"
            predicted_code_sets = [_expand_flag_codes(f.code) for f in matched_flags]
            detail_warnings = len(warnings)
        else:
            product = await fetch_product_by_barcode(barcode) if barcode else None
            if product is not None and is_product_incomplete(product) and image_path.exists():
                print(
                    f"[FALLBACK] {item['id']}: incomplete OFF record "
                    f"(ingredients_len={len((product.ingredients_text or '').strip())}) -> Sarvam Vision"
                )
                product = await parse_label_image(
                    image_path.read_bytes(),
                    image_path.name,
                    barcode=barcode,
                    llm_provider=profile.llm_provider,
                )
            elif product is None and image_path.exists():
                product = await parse_label_image(
                    image_path.read_bytes(),
                    image_path.name,
                    barcode=barcode,
                    llm_provider=profile.llm_provider,
                )
            if product is None:
                print(f"[SKIP] {item['id']} ({item['name']}): no barcode hit and image not found at {image_path}")
                continue
            report = await analyze_product_risk(product, profile)
            if report.overall_verdict == "insufficient_data":
                # An abstention is neither right nor wrong; count it separately from accuracy.
                abstained.append(item["id"])
                print(f"[ABSTAIN] {item['id']} ({item['name']}): label data too incomplete to score")
                continue
            score = report.health_score
            verdict = report.overall_verdict
            source_label = product.source
            provider = report.llm_provider_used
            predicted_code_sets = [_expand_flag_codes(a) for a in product.additives_tags]
            for flag in report.preservatives_and_additives:
                if flag.code:
                    predicted_code_sets.append(_expand_flag_codes(flag.code))
            detail_warnings = len(report.deterministic_rule_flags)

        pred_positive = verdict in {"avoid_regularly", "high_risk"}
        true_positive = bool(item["ground_truth"]["is_high_risk_or_avoid"])

        if pred_positive and true_positive:
            tp += 1
        elif pred_positive and not true_positive:
            fp += 1
        elif not pred_positive and not true_positive:
            tn += 1
        else:
            fn += 1

        expected_adds = {_normalize_ins_code(a) for a in item["ground_truth"].get("expected_additives", [])}
        hits, matched_expected, predicted_adds = _match_additives(expected_adds, predicted_code_sets)
        missed_adds = sorted(expected_adds - matched_expected)
        if expected_adds:
            item_rec = hits / len(expected_adds)
            item_prec = hits / len(predicted_adds) if predicted_adds else 0.0
            additive_recalls.append(item_rec)
            additive_precisions.append(item_prec)
        else:
            item_rec = None
            item_prec = None

        per_item.append(
            {
                "id": item["id"],
                "name": item["name"],
                "source": source_label,
                "engine": provider,
                "score": score,
                "verdict": verdict,
                "truth_high_risk": true_positive,
                "correct": pred_positive == true_positive,
                "warnings_count": detail_warnings,
                "expected_additives": sorted(expected_adds),
                "predicted_additives": sorted(predicted_adds),
                "missed_additives": missed_adds,
                "additive_precision": round(item_prec, 3) if item_prec is not None else None,
                "additive_recall": round(item_rec, 3) if item_rec is not None else None,
            }
        )
        print(
            f"[DONE] {item['id']} | source={source_label} | engine={provider} | "
            f"verdict={verdict} (score={score}) | truth={true_positive} | missed={missed_adds}"
        )

    total = tp + fp + tn + fn
    if total == 0:
        print("\nNo items evaluated. Add barcodes or photos to your dataset JSON first.")
        return {"evaluated": 0, "abstained": abstained, "items": []}

    accuracy = (tp + tn) / total
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0

    summary: dict[str, Any] = {
        "mode": "offline_deterministic" if offline else "live_end_to_end",
        "rule_engine_version": RULE_ENGINE_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "dataset": str(dataset_path),
        "evaluated": total,
        "abstained": abstained,
        "confusion_matrix": {"tp": tp, "fp": fp, "tn": tn, "fn": fn},
        "classification": {
            "accuracy": round(accuracy, 3),
            "precision": round(precision, 3),
            "recall": round(recall, 3),
            "f1": round(f1, 3),
        },
        "additive_extraction": {
            "avg_precision": round(sum(additive_precisions) / len(additive_precisions), 3) if additive_precisions else None,
            "avg_recall": round(sum(additive_recalls) / len(additive_recalls), 3) if additive_recalls else None,
        },
        "items": per_item,
    }

    print("\n=== Classification Metrics (High Risk / Avoid) ===")
    print(f"Mode            : {summary['mode']}")
    print(f"Evaluated Packs : {total}")
    print(f"Abstained       : {len(abstained)}")
    print(f"Accuracy        : {accuracy:.3f}")
    print(f"Precision       : {precision:.3f}")
    print(f"Recall          : {recall:.3f}")
    print(f"F1 Score        : {f1:.3f}")

    if additive_recalls:
        print("\n=== Additive Extraction ===")
        print(f"Avg Precision   : {summary['additive_extraction']['avg_precision']:.3f}")
        print(f"Avg Recall      : {summary['additive_extraction']['avg_recall']:.3f}")

    if output_path is not None:
        output_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
        print(f"\nSaved JSON report -> {output_path}")

    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", type=Path, default=Path("eval/dataset_template.json"))
    parser.add_argument("--offline", action="store_true", help="Use local verified annotations + deterministic rules (no API calls)")
    parser.add_argument("--annotations", type=Path, default=DEFAULT_ANNOTATIONS, help="Annotations JSON for --offline mode")
    parser.add_argument("--output", type=Path, default=None, help="Optional JSON output path")
    args = parser.parse_args()
    asyncio.run(evaluate(args.dataset, offline=args.offline, annotations_path=args.annotations, output_path=args.output))
