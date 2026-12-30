from typing import Any
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query

from app import repo
from app.auth import AdminUser, CurrentUser, OptionalUser
from app.limits import SpendOne
from app.schemas import ConsentRequest, ReviewCreateRequest

router = APIRouter(prefix="/api")

POLICY_VERSION = "2026-12-30.2"  # keep in step with frontend/src/app/privacy/page.tsx


@router.get("/me")
def me(user: CurrentUser) -> dict[str, Any]:
    return user.model_dump()


@router.get("/me/scans")
def my_scans(user: CurrentUser) -> dict[str, Any]:
    return {"scans": repo.list_scans(user.id)}


@router.get("/me/scans/{scan_id}")
def my_scan(scan_id: UUID, user: CurrentUser) -> dict[str, Any]:
    result = repo.get_scan(user.id, str(scan_id))
    if result is None:
        raise HTTPException(status_code=404, detail="This scan was not found.")
    return result


@router.delete("/me/scans/{scan_id}", status_code=204)
def delete_my_scan(scan_id: UUID, user: CurrentUser) -> None:
    if not repo.delete_scan(user.id, str(scan_id)):
        raise HTTPException(status_code=404, detail="This scan was not found.")


@router.put("/me/consent", status_code=204)
def set_ai_consent(req: ConsentRequest, user: CurrentUser) -> None:
    repo.record_consent(user.id, "share_health_with_ai", req.granted, POLICY_VERSION)


@router.get("/me/export")
def export_my_data(user: CurrentUser) -> dict[str, Any]:
    return repo.export_user(user.id)


@router.delete("/me", status_code=204)
def delete_my_data(user: CurrentUser) -> None:
    repo.delete_user_data(user.id)


@router.post("/reviews")
def create_review(req: ReviewCreateRequest, user: OptionalUser, _: SpendOne) -> dict[str, Any]:
    return {"review": repo.save_review(user.id if user else None, req.model_dump())}


@router.get("/reviews")
def get_reviews(product_name: str = Query(min_length=1, max_length=300)) -> dict[str, Any]:
    return {"reviews": repo.list_reviews(product_name)}


@router.delete("/admin/reviews/{review_id}", status_code=204)
def delete_review(review_id: int, _: AdminUser) -> None:
    if not repo.delete_review(review_id):
        raise HTTPException(status_code=404, detail="This review was not found.")
