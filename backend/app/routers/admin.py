import asyncio
from typing import Annotated, Any, Literal

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile

from app import repo
from app.auth import AdminUser
from app.config import settings
from app.routers.uploads import read_image
from app.schemas import Barcode

router = APIRouter(prefix="/api/admin")


@router.get("/overview")
def overview(_: AdminUser) -> dict[str, Any]:
    return {**repo.admin_overview(), "daily_unit_cap": settings.global_units_per_day}


@router.post("/collect")
async def collect_product(
    _: AdminUser,
    name: Annotated[str, Form(min_length=1, max_length=300)],
    price_inr: Annotated[float | None, Form(ge=0, le=1_000_000)] = None,
    barcode: Annotated[Barcode | None, Form()] = None,
    is_high_risk: Annotated[bool, Form()] = True,
    expected_additives: Annotated[str, Form(max_length=1000)] = "",
    notes: Annotated[str, Form(max_length=2000)] = "",
    front_image: Annotated[UploadFile | None, File()] = None,
    back_image: Annotated[UploadFile | None, File()] = None,
) -> dict[str, int]:
    images = {
        side: (file.content_type or "image/jpeg", await read_image(file))
        for side, file in (("front", front_image), ("back", back_image))
        if file is not None
    }
    product = {
        "name": name.strip(),
        "price_inr": price_inr,
        "barcode": barcode,
        "is_high_risk": is_high_risk,
        "expected_additives": [a.strip() for a in expected_additives.split(",") if a.strip()],
        "notes": notes.strip(),
    }
    return {"id": await asyncio.to_thread(repo.save_collected_product, product, images)}


@router.get("/collected/{product_id}/{side}")
def collected_image(product_id: int, side: Literal["front", "back"], _: AdminUser) -> Response:
    image = repo.get_collected_image(product_id, side)
    if image is None:
        raise HTTPException(status_code=404, detail="No photo was saved for this side.")
    return Response(bytes(image["data"]), media_type=image["content_type"])


@router.get("/export-eval")
def export_eval(_: AdminUser) -> list[dict[str, Any]]:
    """Collected packs in the shape eval/evaluate.py reads."""
    return [
        {
            "id": f"pack_{p['id']}",
            "name": p["name"],
            "price_inr": p["price_inr"],
            "barcode": p["barcode"],
            "image_path": f"collected/{p['id']}/back" if "back" in p["images"] else "",
            "profile": {"goals": ["low_sugar"], "sensitivities": [], "language": "en-IN"},
            "ground_truth": {"is_high_risk_or_avoid": p["is_high_risk"], "expected_additives": p["expected_additives"]},
        }
        for p in repo.admin_overview()["collected_products"]
    ]
