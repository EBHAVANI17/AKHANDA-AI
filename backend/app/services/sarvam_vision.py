import io
import json
import logging
import re
import time
from typing import Any
from PIL import Image
from pydantic import ValidationError
from sarvamai import SarvamAI

from app.config import settings
from app.schemas import LLMProvider, NutritionFacts, ProductData, VisionSegment
from app.services.llm_client import call_chat_completion

logger = logging.getLogger(__name__)

_SEGMENT_RULES: list[tuple[str, str, str]] = [
    ("ingredients_list", "Ingredients", r"\bingredients?\b"),
    ("nutrition_table", "Nutrition", r"\bnutrition|\benergy\b.*\bprotein\b|\bprotein\b.*\benergy\b"),
    ("fssai_regulatory", "FSSAI / Licence", r"\bfssai\b|\blic(?:ense|ence)?\.?\s*no"),
    ("manufacturer_company", "Manufacturer", r"\b(?:manufactured|marketed|packed|mfd|mktd)\b\.?\s*(?:&|and|by|for)"),
    ("preservatives_additives", "Additives", r"\b(?:ins|e)\s*-?\d{3}|\bpreservative|\bemulsifier|\bpermitted\b"),
]


def _valid_bbox(raw: Any) -> list[float] | None:
    try:
        x1, y1, x2, y2 = (float(v) for v in raw)
    except (TypeError, ValueError):
        return None
    return [x1, y1, x2, y2] if 0 <= x1 < x2 <= 1 and 0 <= y1 < y2 <= 1 else None


def _block_to_segment(block: Any) -> VisionSegment | None:
    """Builds a segment from what OCR measured; only the category is inferred, from the block's text."""
    text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", getattr(block, "text", None) or "")).strip()
    if not text:
        return None
    tag = (getattr(block, "layout_tag", None) or "").lower()
    category, label = next(
        ((cat, lbl) for cat, lbl, pattern in _SEGMENT_RULES if re.search(pattern, text, re.IGNORECASE)),
        ("product_header", "Heading") if "title" in tag or "header" in tag else ("other_text", "Other text"),
    )
    return VisionSegment(
        label=label,
        category=category,  # type: ignore[arg-type]
        extracted_text=text[:600],
        bbox_norm=_valid_bbox(getattr(block, "bbox_norm", None)),
    )


def _printed_additives(tags: Any, ocr_text: str) -> list[str]:
    """Drops additive codes the LLM returned that are not printed on the label."""
    printed = set(re.findall(r"(?<!\d)\d{3,4}(?!\d)", ocr_text))
    kept = []
    for tag in tags if isinstance(tags, list) else []:
        number = re.search(r"\d{3,4}", str(tag))
        if number and number.group(0) in printed:
            kept.append(str(tag))
    return kept


def _clean_nutrition(raw: Any) -> NutritionFacts:
    """Keeps each valid field; one malformed value must not discard the rest."""
    values: dict[str, Any] = {}
    for key in NutritionFacts.model_fields:
        value = raw.get(key) if isinstance(raw, dict) else None
        try:
            NutritionFacts(**{key: value})
        except ValidationError:
            continue
        values[key] = value
    return NutritionFacts(**values)


def _get_sarvam_client() -> SarvamAI:
    if not settings.sarvam_api_key or settings.sarvam_api_key == "your_sarvam_api_key_here":
        raise RuntimeError("SARVAM_API_KEY is not configured in backend/.env")
    return SarvamAI(api_subscription_key=settings.sarvam_api_key)


def _extract_json_block(text: str) -> dict[str, Any]:
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        return {}
    try:
        return json.loads(match.group(0))
    except json.JSONDecodeError:
        return {}


def _image_bytes_to_pdf_bytes(image_bytes: bytes) -> bytes:
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    pdf_buf = io.BytesIO()
    img.save(pdf_buf, format="PDF", resolution=150.0)
    return pdf_buf.getvalue()


async def parse_label_image(
    image_bytes: bytes,
    filename: str,
    barcode: str | None = None,
    llm_provider: LLMProvider = "sarvam",
) -> ProductData:
    """
    1. Uses Sarvam Vision (doc_ai.parse) to OCR the packaged food label image.
       Automatically falls back to in-memory PDF wrapping via Pillow if raw image upload is rejected.
    2. Uses the selected LLM (Sarvam 105B or free open-source Groq/Ollama/OpenRouter)
       to structure NutritionFacts, and manufacturer/FSSAI info.
    Vision AI Studio segments come straight from the OCR blocks, never from the LLM.
    """
    client = _get_sarvam_client()

    ocr_result: Any = None
    vision_segments: list[VisionSegment] = []
    try:
        file_obj = io.BytesIO(image_bytes)
        file_obj.name = filename or "label.jpg"
        ocr_result = client.doc_ai.parse(
            file=file_obj,
            language="en-IN",
            output_format="md",
            content_type="printed",
        )
    except Exception:
        # Fallback: convert image to single-page PDF in memory and retry doc_ai.parse
        pdf_bytes = _image_bytes_to_pdf_bytes(image_bytes)
        pdf_obj = io.BytesIO(pdf_bytes)
        pdf_obj.name = "label.pdf"
        ocr_result = client.doc_ai.parse(
            file=pdf_obj,
            language="en-IN",
            output_format="md",
            content_type="printed",
        )

    if hasattr(ocr_result, "job_id") and getattr(ocr_result, "job_id", None):
        job_id = ocr_result.job_id
        run_id = getattr(ocr_result, "run_id", None)
        deadline = time.monotonic() + 45.0
        while time.monotonic() < deadline:
            st = client.doc_ai.get_status(job_id, run_id=run_id)
            status_val = getattr(st, "status", None)
            if status_val == "completed":
                break
            if status_val in ("failed", "error", "cancelled"):
                raise RuntimeError(f"Sarvam Vision job {job_id} ended with status={status_val}")
            time.sleep(1.0)
        else:
            raise RuntimeError(f"Sarvam Vision job {job_id} timed out after 45s")

        results = client.doc_ai.get_results(job_id, run_id=run_id)
        block_texts: list[str] = []
        for doc in getattr(results, "documents", None) or []:
            for pg in getattr(doc, "pages", None) or []:
                for blk in getattr(pg, "blocks", None) or []:
                    txt = (getattr(blk, "text", None) or "").strip()
                    if txt:
                        block_texts.append(txt)
                    segment = _block_to_segment(blk)
                    if segment:
                        vision_segments.append(segment)
        raw_text = "\n\n".join(block_texts)
    elif isinstance(ocr_result, dict):
        raw_text = ocr_result.get("content") or ocr_result.get("markdown") or json.dumps(ocr_result)
    else:
        raw_text = str(ocr_result)

    extraction_prompt = f"""Extract structured packaged food label data from the OCR text below.
If this is a small ₹1-₹5 pack with only ingredients and no nutrition table, leave nutrition fields as null.

Return ONLY valid JSON matching this schema:
{{
  "product_name": "string",
  "brand": "string or null",
  "manufacturer_company": "string or null (e.g. Mondelez India Foods Pvt Ltd, Nestle India)",
  "origin_area": "string or null (city/state/country of manufacture or marketing printed on pack, e.g. Bengaluru, Karnataka, India)",
  "mfg_date": "string or null (printed MFG/PKD date e.g. 08/10/2026)",
  "expiry_date": "string or null (printed Use By / Best Before date e.g. 07/04/2027)",
  "fssai_license": "string or null (14-digit FSSAI Lic. No. if present)",
  "ingredients_text": "string",
  "additives_tags": ["INS <number>" for each additive code printed in the OCR text, else an empty list],
  "nutrition": {{
    "energy_kcal": number or null,
    "carbohydrates_g": number or null,
    "sugars_g": number or null,
    "added_sugars_g": number or null,
    "protein_g": number or null,
    "fat_g": number or null,
    "saturated_fat_g": number or null,
    "sodium_mg": number or null,
    "fiber_g": number or null,
    "serving_size": "string or null"
  }}
}}

OCR Text:
{raw_text[:6500]}
"""

    try:
        raw_struct, _ = await call_chat_completion(
            provider=llm_provider,
            system_prompt="You are a precise food-label parser. Output only valid JSON.",
            user_prompt=extraction_prompt,
            temperature=0.1,
            max_tokens=3000,
            json_mode=True,
        )
        parsed = _extract_json_block(raw_struct)
    except RuntimeError as exc:
        # The rule engine can still check the raw OCR text for additives.
        logger.warning("Label structuring failed on every LLM provider; using raw OCR text: %s", exc)
        parsed = {}

    return ProductData(
        source="sarvam_vision",
        barcode=barcode,
        product_name=parsed.get("product_name") or "Scanned Packaged Food",
        brand=parsed.get("brand"),
        manufacturer_company=parsed.get("manufacturer_company") or parsed.get("brand"),
        origin_area=parsed.get("origin_area"),
        mfg_date=parsed.get("mfg_date"),
        expiry_date=parsed.get("expiry_date"),
        fssai_license=parsed.get("fssai_license"),
        # No structuring at all -> scan the raw OCR text. Structured but no ingredients -> leave empty,
        # so the report says the ingredients list was not read.
        ingredients_text=(parsed.get("ingredients_text") or "") if parsed else raw_text[:4000],
        additives_tags=_printed_additives(parsed.get("additives_tags"), raw_text),
        nutrition=_clean_nutrition(parsed.get("nutrition")),
        raw_ocr_text=raw_text,
        vision_segments=vision_segments,
    )
