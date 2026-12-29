import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.config import settings
from app.main import app

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "")

if (
    settings.has_sarvam() or settings.groq_api_key or settings.openrouter_api_key or settings.neon_ai_gateway_token
    or settings.database_url != TEST_DATABASE_URL or "example.test" not in settings.neon_auth_base_url
):
    raise RuntimeError("Tests would reach live services. Run them with `python -m unittest` from the backend folder.")

FULL_NUTRITION = {
    "energy_kcal": 400, "carbohydrates_g": 60, "sugars_g": 2, "protein_g": 8,
    "fat_g": 5, "saturated_fat_g": 1, "sodium_mg": 100,
}

LLM = "app.services.risk_analyzer.call_chat_completion"


class ApiTestCase(unittest.TestCase):
    """Runs without a database and without spend limits getting in the way."""

    database_url = ""

    @classmethod
    def setUpClass(cls) -> None:
        cls._patches = [
            patch.object(settings, "database_url", cls.database_url),
            patch.object(settings, "guest_units_per_hour", 10_000),
            patch.object(settings, "guest_units_per_day", 10_000),
        ]
        for p in cls._patches:
            p.start()
        cls._context = TestClient(app)
        cls.client = cls._context.__enter__()

    @classmethod
    def tearDownClass(cls) -> None:
        cls._context.__exit__(None, None, None)
        for p in cls._patches:
            p.stop()
