"""
Build a read-only, licence-tracked provenance manifest for the Open Food Facts
India sample (dataset/processed/openfoodfacts_india_50.jsonl) and local images
(dataset/external_images/).

Closes P1.1 audit gap: keeps metadata licence (ODbL) separate from image licence
(CC BY-SA 3.0), normalizes barcodes to GTIN-14, records SHA-256 checksums for
local downloaded images, and checks barcode overlap against local verified packs
(dataset/annotations/products.json).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DEFAULT_JSONL = ROOT_DIR / "dataset" / "processed" / "openfoodfacts_india_50.jsonl"
DEFAULT_EXT_IMAGES = ROOT_DIR / "dataset" / "external_images"
DEFAULT_ANNOTATIONS = ROOT_DIR / "dataset" / "annotations" / "products.json"
DEFAULT_OUT = ROOT_DIR / "dataset" / "processed" / "off_india_50_license_manifest.json"


def _normalize_gtin14(raw: str | None) -> tuple[str | None, str]:
    if not raw:
        return None, "MISSING"
    digits = re.sub(r"\D", "", str(raw))
    if not digits:
        return None, "INVALID"
    if len(digits) == 13:
        sym = "EAN13"
    elif len(digits) == 8:
        sym = "EAN8"
    elif len(digits) == 12:
        sym = "UPC12"
    else:
        sym = "OTHER"
    return digits.zfill(14), sym


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def build_manifest(
    jsonl_path: Path = DEFAULT_JSONL,
    ext_images_dir: Path = DEFAULT_EXT_IMAGES,
    annotations_path: Path = DEFAULT_ANNOTATIONS,
    out_path: Path = DEFAULT_OUT,
) -> dict[str, Any]:
    records = [json.loads(line) for line in jsonl_path.read_text(encoding="utf-8").splitlines() if line.strip()]

    local_images_by_barcode: dict[str, dict[str, Any]] = {}
    if ext_images_dir.exists():
        for img_path in sorted(ext_images_dir.rglob("*")):
            if not img_path.is_file():
                continue
            digits = re.sub(r"\D", "", img_path.parent.name) or re.sub(r"\D", "", img_path.stem)
            if digits:
                gtin14, _ = _normalize_gtin14(digits)
                if gtin14:
                    local_images_by_barcode[gtin14] = {
                        "local_path": str(img_path.relative_to(ROOT_DIR)).replace("\\", "/"),
                        "bytes": img_path.stat().st_size,
                        "sha256": _sha256_file(img_path),
                    }

    local_pack_gtins: set[str] = set()
    if annotations_path.exists():
        for item in json.loads(annotations_path.read_text(encoding="utf-8")):
            g, _ = _normalize_gtin14(item.get("barcode"))
            if g:
                local_pack_gtins.add(g)

    entries: list[dict[str, Any]] = []
    seen_gtins: set[str] = set()
    dup_gtins: list[str] = []
    overlap_gtins: list[str] = []
    symbology_counts: dict[str, int] = {}
    front_url_count = 0
    ing_url_count = 0
    nutr_url_count = 0
    local_img_matched = 0

    for rec in records:
        raw_bc = rec.get("barcode")
        gtin14, sym = _normalize_gtin14(raw_bc)
        symbology_counts[sym] = symbology_counts.get(sym, 0) + 1
        if gtin14:
            if gtin14 in seen_gtins:
                dup_gtins.append(gtin14)
            seen_gtins.add(gtin14)
            if gtin14 in local_pack_gtins:
                overlap_gtins.append(gtin14)

        images_obj = rec.get("images") or {}
        front_url = images_obj.get("front_url") or rec.get("image_front_url")
        ing_url = images_obj.get("ingredients_url") or rec.get("image_ingredients_url")
        nutr_url = images_obj.get("nutrition_url") or rec.get("image_nutrition_url")
        if front_url:
            front_url_count += 1
        if ing_url:
            ing_url_count += 1
        if nutr_url:
            nutr_url_count += 1

        local_img = local_images_by_barcode.get(gtin14) if gtin14 else None
        if local_img:
            local_img_matched += 1

        entries.append(
            {
                "raw_barcode": raw_bc,
                "normalized_gtin14": gtin14,
                "symbology": sym,
                "product_name": rec.get("product_name"),
                "brand": rec.get("brand"),
                "metadata_source": "Open Food Facts",
                "metadata_licence": "ODbL-1.0",
                "image_licence": "CC-BY-SA-3.0",
                "requires_attribution": True,
                "share_alike_images": True,
                "image_front_url": front_url,
                "image_ingredients_url": ing_url,
                "image_nutrition_url": nutr_url,
                "local_front_image": local_img,
                "overlap_with_local_verified_packs": bool(gtin14 and gtin14 in local_pack_gtins),
                "ingestion_trust_state": "IMPORTED_NEEDS_REVIEW",
            }
        )

    manifest = {
        "schema_version": "1.0",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source_jsonl": str(jsonl_path.relative_to(ROOT_DIR)).replace("\\", "/"),
        "source_jsonl_sha256": _sha256_file(jsonl_path),
        "summary": {
            "total_records": len(records),
            "symbology_counts": symbology_counts,
            "duplicate_gtin14_count": len(dup_gtins),
            "overlap_with_local_packs": overlap_gtins,
            "front_image_urls_in_jsonl": front_url_count,
            "ingredients_image_urls_in_jsonl": ing_url_count,
            "nutrition_image_urls_in_jsonl": nutr_url_count,
            "local_external_images_matched": local_img_matched,
            "local_external_images_total_files": len(local_images_by_barcode),
        },
        "entries": entries,
    }

    out_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description="Build licence-tracked OFF provenance manifest")
    parser.add_argument("--jsonl", type=Path, default=DEFAULT_JSONL)
    parser.add_argument("--ext-images", type=Path, default=DEFAULT_EXT_IMAGES)
    parser.add_argument("--annotations", type=Path, default=DEFAULT_ANNOTATIONS)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()

    manifest = build_manifest(args.jsonl, args.ext_images, args.annotations, args.output)
    print(json.dumps(manifest["summary"], indent=2))
    print(f"Saved manifest -> {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
