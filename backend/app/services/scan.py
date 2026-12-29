"""The one path every scan takes: analyse, then record it."""

import asyncio
import logging

from app import repo
from app.auth import User
from app.config import settings
from app.db import STORAGE_ERRORS
from app.schemas import AnalysisResponse, ProductData, UserProfile
from app.services.risk_analyzer import analyze_product_risk

logger = logging.getLogger(__name__)


async def run_scan(product: ProductData, profile: UserProfile, user: User | None) -> AnalysisResponse:
    report = await analyze_product_risk(product, profile)
    response = AnalysisResponse(product=product, report=report)
    if not settings.database_url:
        return response
    scan = {
        "product_name": product.product_name,
        "brand": product.brand,
        "barcode": product.barcode,
        "source": product.source,
        "verdict": report.overall_verdict,
        "health_score": report.health_score,
        "rule_version": report.rule_version,
        "engine": report.llm_provider_used,
    }
    try:
        scan_id = await asyncio.to_thread(
            repo.save_scan, user.id if user else None, scan, response.model_dump(mode="json") if user else None
        )
        if user:
            response.scan_id = scan_id
    except STORAGE_ERRORS as exc:
        # The person still gets their report; it is just missing from their history
        logger.error("Could not save scan: %s", type(exc).__name__)
    return response
