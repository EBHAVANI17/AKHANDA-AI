import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# Isolate tests from the live backend/data/akhanda.db before importing app modules
_TEST_TMPDIR = tempfile.TemporaryDirectory()
os.environ["AKHANDA_SQLITE_PATH"] = str(Path(_TEST_TMPDIR.name) / "test_akhanda.db")

from fastapi.testclient import TestClient
from app.main import app
from datetime import date
from app.schemas import NutritionFacts, ProductData, UserProfile
from app.services.rule_engine import (
    build_diet_pros_cons,
    decode_origin_and_freshness,
    evaluate_deterministic_rules,
)
from app.services.store import _hash_password, _verify_password


class TestAkhandaPipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls) -> None:
        _TEST_TMPDIR.cleanup()

    def test_health(self) -> None:
        resp = self.client.get("/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["status"], "ok")

    def test_auth_and_admin_rbac(self) -> None:
        user_resp = self.client.post("/api/auth/login", json={"email": "user@akhanda.ai", "password": "user123"})
        self.assertEqual(user_resp.status_code, 200)
        user_token = user_resp.json()["token"]

        forbidden = self.client.get("/api/admin/overview", headers={"Authorization": f"Bearer {user_token}"})
        self.assertEqual(forbidden.status_code, 403)

        admin_resp = self.client.post("/api/auth/login", json={"email": "admin@akhanda.ai", "password": "admin123"})
        self.assertEqual(admin_resp.status_code, 200)
        admin_token = admin_resp.json()["token"]

        ok = self.client.get("/api/admin/overview", headers={"Authorization": f"Bearer {admin_token}"})
        self.assertEqual(ok.status_code, 200)
        self.assertIn("stats", ok.json())

    def test_rule_engine_on_real_indian_packs(self) -> None:
        profile = UserProfile(goals=["low_sugar", "skin_acne_sensitive"], sensitivities=["potato", "palm oil"])
        knorr = ProductData(
            source="sarvam_vision",
            product_name="Knorr Manchow Veg Cup a Soup",
            ingredients_text="Potato Starch, Maltodextrin, Hydrogenated Palm Oil, Thickeners (415 & 412), Flavour Enhancers (627 & 631)",
            nutrition=NutritionFacts(energy_kcal=36, carbohydrates_g=7.8, sugars_g=1.9, sodium_mg=589),
        )
        flags, warnings, penalty = evaluate_deterministic_rules(knorr, profile)
        codes = {f.code for f in flags}
        self.assertIn("INS 415 / E415", codes)
        self.assertIn("INS 627 / E627", codes)
        self.assertIn("INS 631 / E631", codes)
        self.assertGreaterEqual(len(warnings), 4)
        self.assertGreaterEqual(penalty, 40)

    def test_manual_reanalyze_with_completeness_and_mock_llm(self) -> None:
        mock_json = json.dumps({
            "overall_verdict": "moderate_caution",
            "health_score": 65,
            "executive_summary": "Moderate snack.",
            "macro_breakdown_notes": "High carbs.",
            "preservatives_and_additives": [],
            "skin_and_hormonal_impact": "Watch refined carbs.",
            "future_health_risks": "Moderate sodium if eaten daily.",
            "addiction_and_gut_microbiome_impact": "Savory enhancers increase snacking.",
            "personalized_recommendations": ["Pair with fiber"],
            "voice_summary_script": "Moderate caution.",
        })

        with patch("app.services.risk_analyzer.call_chat_completion", new=AsyncMock(return_value=(mock_json, "sarvam/sarvam-105b"))):
            payload = {
                "product": {
                    "source": "sarvam_vision",
                    "product_name": "Bingo! Mad Angles",
                    "ingredients_text": "Rice Grits, Edible Vegetable Oil (Palmolein), Flavour Enhancers (508, 635)",
                    "additives_tags": [],
                    "nutrition": {"energy_kcal": 526, "carbohydrates_g": 61.2, "sugars_g": 6.0},
                },
                "profile": {
                    "goals": ["low_sugar"],
                    "sensitivities": ["palm oil"],
                    "language": "en-IN",
                    "llm_provider": "sarvam",
                },
            }
            resp = self.client.post("/api/analyze/manual", json=payload)
            self.assertEqual(resp.status_code, 200)
            body = resp.json()
            self.assertLess(body["report"]["data_completeness_pct"], 100)
            self.assertIn("protein_g", body["report"]["missing_nutrition_fields"])
            self.assertTrue(len(body["report"]["deterministic_rule_flags"]) >= 1)
            self.assertTrue(len(body["report"]["evidence_citations"]) >= 1)

    def test_pbkdf2_password_and_upload_validation(self) -> None:
        hashed = _hash_password("secret123")
        self.assertTrue(hashed.startswith("pbkdf2_sha256$"))
        self.assertTrue(_verify_password("secret123", hashed))
        self.assertFalse(_verify_password("wrong", hashed))

        bad_upload = self.client.post(
            "/api/analyze/label",
            files={"file": ("notes.txt", b"hello", "text/plain")},
        )
        self.assertEqual(bad_upload.status_code, 415)

    def test_voice_qa_text(self) -> None:
        with patch("app.services.llm_client.call_chat_completion", new=AsyncMock(return_value=("Limit portion size due to added sugar.", "sarvam/sarvam-105b (120ms)"))):
            resp = self.client.post(
                "/api/voice-qa",
                data={
                    "question_text": "Can I eat this daily?",
                    "product_json": json.dumps({"product_name": "Bingo! Mad Angles", "nutrition": {"sugars_g": 6.0}}),
                    "profile_json": json.dumps({"goals": ["low_sugar"], "language": "en-IN"}),
                },
            )
            self.assertEqual(resp.status_code, 200)
            self.assertIn("Limit portion size", resp.json()["answer_text"])

    def test_unibic_origin_freshness_and_chemical_decoder(self) -> None:
        unibic = ProductData(
            source="sarvam_vision",
            product_name="Unibic Swaadesi Bakerywala Kaju Biskut",
            origin_area="Bengaluru, Karnataka",
            mfg_date="08/10/2026",
            expiry_date="07/04/2027",
            fssai_license="11222999000012",
            ingredients_text=(
                "Whole Wheat Flour (Atta), Edible Vegetable Oil (Rice Bran), Sugar, "
                "Custard Powder [Food Colours (INS 102, INS 110, INS 124)], "
                "Leavening Agents (INS 503 ii, INS 500 ii), Invert Syrup, Emulsifier (INS 322 from Soy)"
            ),
            nutrition=NutritionFacts(
                energy_kcal=535.9,
                carbohydrates_g=58.39,
                sugars_g=21.31,
                added_sugars_g=19.72,
                protein_g=7.05,
                fat_g=30.98,
                saturated_fat_g=7.23,
                sodium_mg=79.66,
            ),
        )
        profile = UserProfile(goals=["low_sugar", "skin_acne_sensitive"], sensitivities=["refined sugar"])
        flags, warnings, penalty = evaluate_deterministic_rules(unibic, profile)
        codes = {f.code for f in flags}
        self.assertIn("INS 124 / E124", codes)
        self.assertIn("INS 500 / E500", codes)
        self.assertIn("INS 503 / E503", codes)
        self.assertTrue(all(f.functional_role and f.why_used_in_food for f in flags))
        self.assertGreaterEqual(penalty, 60)

        origin = decode_origin_and_freshness(unibic, today=date(2026, 12, 28))
        self.assertIn("Karnataka", origin.fssai_license_decoded or "")
        self.assertEqual(origin.freshness_status, "fresh")
        self.assertEqual(origin.days_remaining, 100)

        helpful, pros, cons = build_diet_pros_cons(unibic, flags, warnings)
        self.assertTrue(bool(helpful))
        self.assertTrue(any("whole grain" in p.lower() or "rice bran" in p.lower() for p in pros))
        self.assertTrue(any("added sugar" in c.lower() or "high-concern" in c.lower() for c in cons))

    def test_inv10_image_dimension_cap_and_legacy_upgrade(self) -> None:
        import io
        from PIL import Image
        import sqlite3
        from app.services.store import DB_PATH, authenticate_user, init_db
        import hashlib

        # INV-10: 4096x4096 exceeds both 16,000,000 px and strict <4096 edge cap -> HTTP 413
        buf = io.BytesIO()
        Image.new("RGB", (4096, 4096), (255, 255, 255)).save(buf, format="PNG")
        resp = self.client.post(
            "/api/analyze/label",
            files={"file": ("huge.png", buf.getvalue(), "image/png")},
        )
        self.assertEqual(resp.status_code, 413)

        # Transparent legacy SHA-256 -> PBKDF2 upgrade on successful login (isolated temp DB)
        init_db()
        legacy_hash = hashlib.sha256(b"pass123").hexdigest()
        conn = sqlite3.connect(DB_PATH)
        conn.execute(
            "INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, 'user', '2026-12-28T00:00:00+00:00')",
            ("legacy@test.local", "Legacy", legacy_hash),
        )
        conn.commit()
        conn.close()

        auth = authenticate_user("legacy@test.local", "pass123")
        self.assertIn("token", auth)
        conn = sqlite3.connect(DB_PATH)
        new_hash = conn.execute("SELECT password_hash FROM users WHERE email = 'legacy@test.local'").fetchone()[0]
        conn.close()
        self.assertTrue(new_hash.startswith("pbkdf2_sha256$"))

    def test_product_reviews_submit_and_fetch(self) -> None:
        bad = self.client.post("/api/reviews", json={"product_name": "Unibic Kaju Biskut", "rating": 9})
        self.assertEqual(bad.status_code, 400)

        created = self.client.post(
            "/api/reviews",
            json={
                "product_name": "Unibic Kaju Biskut",
                "barcode": "8906188960636",
                "rating": 5,
                "report_accurate": True,
                "flag_wrong_label": True,
                "comment": "Caught INS 124 after back-label scan.",
            },
        )
        self.assertEqual(created.status_code, 200)
        fetched = self.client.get("/api/reviews", params={"product_name": "Unibic Kaju Biskut"})
        self.assertEqual(fetched.status_code, 200)
        rows = fetched.json()["reviews"]
        self.assertEqual(len(rows), 1)
        self.assertTrue(rows[0]["flag_wrong_label"])
        self.assertEqual(rows[0]["rating"], 5)


if __name__ == "__main__":
    unittest.main()
