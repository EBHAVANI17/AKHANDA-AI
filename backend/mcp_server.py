"""
Akhanda Food Scanner — Model Context Protocol (MCP) Server.
Exposes deterministic food-intelligence tools over MCP stdio (via FastMCP if installed,
or a clean JSON-RPC 2.0 stdio fallback) so agents like Claude, Cursor, or Antigravity
can inspect barcodes and INS/WHO nutrition rules directly.

Usage:
    pip install mcp
    python mcp_server.py
"""

import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.schemas import NutritionFacts, ProductData, UserProfile
from app.services.open_food_facts import fetch_product_by_barcode
from app.services.rule_engine import assess_product


async def _lookup_barcode_impl(barcode: str) -> dict:
    product = await fetch_product_by_barcode(barcode)
    if not product:
        return {"found": False, "barcode": barcode}
    return {"found": True, "product": product.model_dump()}


def _check_food_rules_impl(
    product_name: str,
    ingredients_text: str,
    nutrition_per_100g: dict[str, float] | None = None,
    sensitivities: list[str] | None = None,
) -> dict:
    product = ProductData(
        source="sarvam_vision",
        product_name=product_name,
        ingredients_text=ingredients_text,
        nutrition=NutritionFacts(**(nutrition_per_100g or {})),
    )
    profile = UserProfile(sensitivities=sensitivities or [])
    result = assess_product(product, profile)
    return {
        "verdict": result.verdict,
        "health_score": result.score,  # null when too little label data was given
        "missing_nutrition_fields": result.missing_fields,
        "matched_additives": [f.model_dump() for f in result.additives],
        "rule_warnings": [*result.personal_warnings, *result.warnings],
    }


def main() -> None:
    try:
        from mcp.server.fastmcp import FastMCP  # type: ignore

        mcp = FastMCP("akhanda-food-scanner")

        @mcp.tool()
        async def lookup_barcode(barcode: str) -> str:
            """Look up a packaged food product by barcode in Open Food Facts."""
            return json.dumps(await _lookup_barcode_impl(barcode), indent=2)

        @mcp.tool()
        def check_food_rules(
            product_name: str,
            ingredients_text: str,
            nutrition_per_100g: dict[str, float] | None = None,
            sensitivities: list[str] | None = None,
        ) -> str:
            """Score a food label with the additive and nutrition rules.

            nutrition_per_100g keys: energy_kcal, carbohydrates_g, sugars_g, added_sugars_g, protein_g, fat_g,
            saturated_fat_g, sodium_mg, fiber_g. At least 4 of the main 7 are needed for a score.
            """
            return json.dumps(
                _check_food_rules_impl(product_name, ingredients_text, nutrition_per_100g, sensitivities),
                indent=2,
            )

        mcp.run()
    except ImportError:
        # Lightweight stdio JSON-RPC fallback when `mcp` package isn't installed
        for line in sys.stdin:
            if not line.strip():
                continue
            req = json.loads(line)
            method = req.get("method")
            params = req.get("params") or {}
            if method == "lookup_barcode":
                res = asyncio.run(_lookup_barcode_impl(params.get("barcode", "")))
            elif method == "check_food_rules":
                res = _check_food_rules_impl(**params)
            else:
                res = {"error": f"Unknown method: {method}"}
            sys.stdout.write(json.dumps({"jsonrpc": "2.0", "id": req.get("id"), "result": res}) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
