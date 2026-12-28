import io
import json
from pathlib import Path
from typing import Optional
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel

from app.config import settings
from app.schemas import AnalysisResponse, BarcodeAnalyzeRequest, ManualAnalyzeRequest, TTSRequest, UserProfile
from app.services.open_food_facts import fetch_product_by_barcode
from app.services.risk_analyzer import analyze_product_risk
from app.services.sarvam_vision import parse_label_image
from app.services.store import (
    authenticate_user,
    get_admin_overview,
    get_user_by_token,
    init_db,
    list_product_reviews,
    log_scan,
    register_user,
    save_collected_product,
    save_product_review,
)
from app.services.tts_service import synthesize_speech
from app.services.neon_integration import check_neon_services_status, mirror_scan_to_neon

app = FastAPI(
    title="Akhanda Food Scanner API",
    description="Open Food Facts + Sarvam Vision + Sarvam 105B / Open-Source LLMs + Bulbul TTS + Admin Dataset Collector",
    version="0.3.0",
)

origins = [o.strip() for o in settings.allowed_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


class RegisterRequest(BaseModel):
    email: str
    name: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class ReviewCreateRequest(BaseModel):
    product_name: str
    barcode: Optional[str] = None
    rating: int
    report_accurate: bool = True
    flag_wrong_label: bool = False
    comment: str = ""


ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/jpg"}
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_IMAGE_PIXELS = 16_000_000  # INV-10 pixel cap (post-EXIF)
MAX_IMAGE_EDGE = 4_096  # INV-10 strict upper bound: 4096x4096 rejected


def _validate_image_upload(file: UploadFile, data: bytes) -> None:
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded image exceeds 10 MB limit.")
    if file.content_type and file.content_type.lower() not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=415, detail=f"Unsupported image type: {file.content_type}")
    try:
        with Image.open(io.BytesIO(data)) as img:
            transposed = ImageOps.exif_transpose(img)
            w, h = transposed.size
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="Invalid or corrupt image payload.") from exc
    if w * h > MAX_IMAGE_PIXELS or w >= MAX_IMAGE_EDGE or h >= MAX_IMAGE_EDGE:
        raise HTTPException(
            status_code=413,
            detail=f"Image dimensions ({w}x{h}) exceed safety cap ({MAX_IMAGE_PIXELS:,} px, edge < {MAX_IMAGE_EDGE} px).",
        )


def _extract_user(authorization: Optional[str]) -> Optional[dict]:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.removeprefix("Bearer ").strip()
    return get_user_by_token(token)


def _require_admin(authorization: Optional[str]) -> dict:
    user = _extract_user(authorization)
    if not user or user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required.")
    return user


@app.get("/health")
async def health() -> dict[str, object]:
    return {
        "status": "ok",
        "chat_model": settings.sarvam_chat_model,
        "tts_model": settings.sarvam_tts_model,
        "available_llm_providers": {
            "sarvam": bool(settings.sarvam_api_key and settings.sarvam_api_key != "your_sarvam_api_key_here"),
            "groq": bool(settings.groq_api_key),
            "ollama": True,
            "openrouter": bool(settings.openrouter_api_key),
            "neon_ai_gateway": bool(settings.neon_ai_gateway_base_url and settings.neon_ai_gateway_token),
        },
        "neon_configured": {
            "postgres": bool(settings.database_url),
            "auth": bool(settings.neon_auth_base_url),
            "ai_gateway": bool(settings.neon_ai_gateway_base_url and settings.neon_ai_gateway_token),
            "realtime": bool(settings.neon_realtime_url and settings.neon_realtime_secret),
            "functions": bool(settings.neon_branch_id and settings.neon_function_host_suffix),
        },
    }


@app.get("/api/neon/status")
async def neon_status() -> dict[str, object]:
    return await check_neon_services_status()


@app.post("/api/auth/register")
async def auth_register(req: RegisterRequest) -> dict[str, object]:
    try:
        return register_user(req.email, req.name, req.password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/auth/login")
async def auth_login(req: LoginRequest) -> dict[str, object]:
    try:
        return authenticate_user(req.email, req.password)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc


@app.post("/api/analyze/barcode", response_model=AnalysisResponse)
async def analyze_barcode(
    req: BarcodeAnalyzeRequest,
    authorization: Optional[str] = Header(default=None),
) -> AnalysisResponse:
    product = await fetch_product_by_barcode(req.barcode)
    if not product:
        raise HTTPException(
            status_code=404,
            detail="Barcode not found in Open Food Facts. Please upload a photo of the back label instead.",
        )
    try:
        report = await analyze_product_risk(product, req.profile)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    user = _extract_user(authorization)
    log_scan(
        user_email=user["email"] if user else None,
        product_name=product.product_name,
        brand=product.brand,
        source=product.source,
        verdict=report.overall_verdict,
        health_score=report.health_score,
        llm_provider=report.llm_provider_used,
    )
    mirror_scan_to_neon(
        product_name=product.product_name,
        brand=product.brand,
        source=product.source,
        verdict=report.overall_verdict,
        health_score=report.health_score,
        llm_provider=report.llm_provider_used,
    )
    return AnalysisResponse(product=product, report=report)


@app.post("/api/analyze/label", response_model=AnalysisResponse)
async def analyze_label(
    file: UploadFile = File(...),
    profile_json: str = Form(default="{}"),
    barcode: str | None = Form(default=None),
    authorization: Optional[str] = Header(default=None),
) -> AnalysisResponse:
    image_bytes = await file.read()
    _validate_image_upload(file, image_bytes)

    try:
        profile_data = json.loads(profile_json) if profile_json else {}
        profile = UserProfile(**profile_data)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid profile JSON: {exc}") from exc

    try:
        product = await parse_label_image(
            image_bytes,
            file.filename or "label.jpg",
            barcode=barcode,
            llm_provider=profile.llm_provider,
        )
        report = await analyze_product_risk(product, profile)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    user = _extract_user(authorization)
    log_scan(
        user_email=user["email"] if user else None,
        product_name=product.product_name,
        brand=product.brand,
        source=product.source,
        verdict=report.overall_verdict,
        health_score=report.health_score,
        llm_provider=report.llm_provider_used,
    )
    mirror_scan_to_neon(
        product_name=product.product_name,
        brand=product.brand,
        source=product.source,
        verdict=report.overall_verdict,
        health_score=report.health_score,
        llm_provider=report.llm_provider_used,
    )
    return AnalysisResponse(product=product, report=report)


@app.post("/api/analyze/manual", response_model=AnalysisResponse)
async def analyze_manual(
    req: ManualAnalyzeRequest,
    authorization: Optional[str] = Header(default=None),
) -> AnalysisResponse:
    """Re-runs deterministic rules + LLM synthesis on human-corrected OCR/product data."""
    try:
        report = await analyze_product_risk(req.product, req.profile)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    user = _extract_user(authorization)
    log_scan(
        user_email=user["email"] if user else None,
        product_name=req.product.product_name,
        brand=req.product.brand,
        source=req.product.source,
        verdict=report.overall_verdict,
        health_score=report.health_score,
        llm_provider=report.llm_provider_used,
    )
    mirror_scan_to_neon(
        product_name=req.product.product_name,
        brand=req.product.brand,
        source=req.product.source,
        verdict=report.overall_verdict,
        health_score=report.health_score,
        llm_provider=report.llm_provider_used,
    )
    return AnalysisResponse(product=req.product, report=report)


@app.post("/api/tts")
async def text_to_speech(req: TTSRequest) -> dict[str, str]:
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty.")
    try:
        audio_base64 = await synthesize_speech(req.text, req.language_code, req.pace)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return {"audio_base64": audio_base64, "mime_type": "audio/wav"}


@app.post("/api/voice-qa")
async def voice_food_qa(
    question_text: Optional[str] = Form(default=None),
    product_json: str = Form(...),
    profile_json: str = Form(default="{}"),
    audio: Optional[UploadFile] = File(default=None),
) -> dict[str, object]:
    """
    Multimodal follow-up Q&A on a scanned food:
    - Transcribes audio via Sarvam STT if audio is provided
    - Answers grounded in the scanned ProductData + UserProfile
    - Synthesizes spoken response via Bulbul TTS (when SARVAM_API_KEY is set)
    """
    from app.services.llm_client import call_chat_completion
    from app.services.stt_service import transcribe_audio_bytes

    q = (question_text or "").strip()
    if audio is not None:
        audio_bytes = await audio.read()
        if audio_bytes:
            try:
                q, _ = transcribe_audio_bytes(audio_bytes, audio.filename or "question.webm")
            except RuntimeError as exc:
                raise HTTPException(status_code=500, detail=str(exc)) from exc

    if not q:
        raise HTTPException(status_code=400, detail="Provide a text question or audio recording.")

    profile = UserProfile(**(json.loads(profile_json) if profile_json else {}))
    prompt = (
        f"User Question: {q}\n"
        f"User Profile: goals={profile.goals}, sensitivities={profile.sensitivities}, language={profile.language}\n"
        f"Scanned Product Data: {product_json[:4000]}\n\n"
        "Answer concisely in 2-4 sentences in the user's preferred language. "
        "Base your answer strictly on the product data above; never invent missing nutrition values or diagnose diseases."
    )
    answer_text, provider_used = await call_chat_completion(
        provider=profile.llm_provider,
        system_prompt="You are a concise, evidence-grounded food & nutrition assistant.",
        user_prompt=prompt,
        temperature=0.2,
        max_tokens=400,
    )

    audio_b64 = None
    try:
        audio_b64 = await synthesize_speech(answer_text, profile.language, 1.0)
    except Exception:
        audio_b64 = None

    return {
        "question": q,
        "answer_text": answer_text,
        "llm_provider_used": provider_used,
        "audio_base64": audio_b64,
        "mime_type": "audio/wav" if audio_b64 else None,
    }


@app.post("/api/reviews")
async def create_review(
    req: ReviewCreateRequest,
    authorization: Optional[str] = Header(default=None),
) -> dict[str, object]:
    if not req.product_name.strip():
        raise HTTPException(status_code=400, detail="Product name is required.")
    if req.rating < 1 or req.rating > 5:
        raise HTTPException(status_code=400, detail="Rating must be between 1 and 5.")
    user = _extract_user(authorization)
    saved = save_product_review(
        user_email=user["email"] if user else None,
        product_name=req.product_name,
        barcode=req.barcode,
        rating=req.rating,
        report_accurate=req.report_accurate,
        flag_wrong_label=req.flag_wrong_label,
        comment=req.comment,
    )
    return {"status": "saved", "review": saved}


@app.get("/api/reviews")
async def get_reviews(product_name: Optional[str] = None) -> dict[str, object]:
    return {"reviews": list_product_reviews(product_name=product_name, limit=20)}


@app.get("/api/admin/overview")
async def admin_overview(authorization: Optional[str] = Header(default=None)) -> dict[str, object]:
    _require_admin(authorization)
    overview = get_admin_overview()

    # Attach latest dataset benchmark summary if generated
    processed_dir = Path(__file__).resolve().parent.parent.parent / "dataset" / "processed"
    benchmarks = sorted(processed_dir.glob("*_benchmark.json"), key=lambda p: p.stat().st_mtime, reverse=True)
    if benchmarks:
        try:
            overview["dataset_benchmark"] = json.loads(benchmarks[0].read_text(encoding="utf-8"))
        except Exception:
            overview["dataset_benchmark"] = None
    else:
        overview["dataset_benchmark"] = None

    return overview


@app.post("/api/admin/collect")
async def admin_collect_product(
    name: str = Form(...),
    price_inr: Optional[float] = Form(default=None),
    barcode: Optional[str] = Form(default=None),
    is_high_risk: bool = Form(default=True),
    expected_additives: str = Form(default=""),
    notes: str = Form(default=""),
    front_image: Optional[UploadFile] = File(default=None),
    back_image: Optional[UploadFile] = File(default=None),
    authorization: Optional[str] = Header(default=None),
) -> dict[str, object]:
    _require_admin(authorization)
    front_bytes = await front_image.read() if front_image else None
    back_bytes = await back_image.read() if back_image else None
    if front_image and front_bytes is not None:
        _validate_image_upload(front_image, front_bytes)
    if back_image and back_bytes is not None:
        _validate_image_upload(back_image, back_bytes)
    front_ext = Path(front_image.filename or "front.jpg").suffix or ".jpg" if front_image else ".jpg"
    back_ext = Path(back_image.filename or "back.jpg").suffix or ".jpg" if back_image else ".jpg"

    adds = [a.strip() for a in expected_additives.split(",") if a.strip()]
    saved = save_collected_product(
        name=name,
        price_inr=price_inr,
        barcode=barcode,
        is_high_risk=is_high_risk,
        expected_additives=adds,
        notes=notes,
        front_bytes=front_bytes,
        front_ext=front_ext,
        back_bytes=back_bytes,
        back_ext=back_ext,
    )
    return {"status": "saved", "product": saved}


@app.get("/api/admin/export-eval")
async def admin_export_eval(authorization: Optional[str] = Header(default=None)) -> list[dict[str, object]]:
    _require_admin(authorization)
    overview = get_admin_overview()
    eval_items = []
    for p in overview["collected_products"]:
        eval_items.append(
            {
                "id": f"pack_{p['id']}",
                "name": p["name"],
                "price_inr": p["price_inr"],
                "barcode": p["barcode"],
                "image_path": p["back_image_path"] or p["front_image_path"] or "",
                "profile": {
                    "goals": ["low_sugar", "skin_acne_sensitive"],
                    "sensitivities": ["refined sugar", "palm oil"],
                    "language": "en-IN",
                },
                "ground_truth": {
                    "is_high_risk_or_avoid": p["is_high_risk"],
                    "expected_additives": p["expected_additives"],
                },
            }
        )
    return eval_items
