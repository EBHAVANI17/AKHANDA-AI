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

# Tests must never reach live services, even when backend/.env or .env.local hold real keys
for _key in (
    "DATABASE_URL",
    "SARVAM_API_KEY",
    "GROQ_API_KEY",
    "OPENROUTER_API_KEY",
    "NEON_AI_GATEWAY_TOKEN",
    "LANGFUSE_PUBLIC_KEY",
    "LANGFUSE_SECRET_KEY",
):
    os.environ[_key] = ""

from fastapi.testclient import TestClient
from app.main import app
from datetime import date
from app.schemas import NutritionFacts, ProductData, UserProfile
from app.services.rule_engine import (
    build_diet_pros_cons,
    decode_origin_and_freshness,
    evaluate_deterministic_rules,
)
from app.services.languages import LANGUAGES, detect_language, fixed_message, uses_closest_voice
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

    # --- Phase 0 regressions -------------------------------------------------

    FULL_NUTRITION = {
        "energy_kcal": 400, "carbohydrates_g": 60, "sugars_g": 2, "protein_g": 8,
        "fat_g": 5, "saturated_fat_g": 1, "sodium_mg": 100,
    }

    def _codes(self, text: str) -> set[str]:
        product = ProductData(source="sarvam_vision", ingredients_text=text)
        flags, _, _ = evaluate_deterministic_rules(product, UserProfile())
        return {(f.code or "").split(" / ")[0] for f in flags}

    def _analyze(self, product: dict, llm: AsyncMock, language: str = "en-IN") -> dict:
        with patch("app.services.risk_analyzer.call_chat_completion", new=llm):
            resp = self.client.post(
                "/api/analyze/manual",
                json={"product": {"source": "sarvam_vision", **product}, "profile": {"language": language}},
            )
        self.assertEqual(resp.status_code, 200, resp.text)
        return resp.json()["report"]

    def test_additive_codes_ignore_weights_but_keep_real_lists(self) -> None:
        for text in (
            "Oats (500 g), Almonds (150 g)", "Per serve 150 ml, whole 500 g", "Vitamin E 500 mg",
            "Caffeine-free drink (8.1 mg/100 g)", "Nuts (150g, 330 ml)",
        ):
            self.assertEqual(self._codes(text), set(), text)
        self.assertEqual(self._codes("Emulsifiers (Soy Lecithin, 476)"), {"INS 322", "INS 476"})
        self.assertEqual(self._codes("Colours (122,110, 133&102)"), {"INS 110", "INS 102"})
        self.assertEqual(self._codes("Raising agents [503(ii), 500 ii]"), {"INS 503", "INS 500"})
        self.assertEqual(self._codes("RAISING AGENTS (503&5000TH 100ISED SALT AND EMULSIFIERS (322,471)"), {"INS 503", "INS 322", "INS 471"})
        self.assertEqual(self._codes("Colour (150 d), E-330, INS 412"), {"INS 150c/150d", "INS 330", "INS 412"})

    def test_negated_ingredients_are_not_flagged(self) -> None:
        profile = UserProfile(sensitivities=["sugar", "msg", "palm oil"])

        def warnings_for(text: str) -> list[str]:
            flags, warnings, _ = evaluate_deterministic_rules(
                ProductData(source="sarvam_vision", ingredients_text=text), profile
            )
            return [f.name for f in flags] + warnings

        self.assertEqual(
            warnings_for("Non-hydrogenated oil, no added sugar, caffeine free, no palm oil, no MSG, free from aspartame"), []
        )
        # A claim on the front must not hide the real ingredient later in the text
        self.assertTrue(any("palm oil" in w.lower() for w in warnings_for("No palm oil claim. Ingredients: palm oil")))
        self.assertTrue(any("sugar" in w.lower() for w in warnings_for("No preservatives, sugar, salt")))

    def test_unread_label_is_not_scored_and_skips_llm(self) -> None:
        llm = AsyncMock()
        for language in LANGUAGES:
            report = self._analyze({"ingredients_text": ""}, llm, language)
            self.assertEqual(report["overall_verdict"], "insufficient_data")
            self.assertIsNone(report["health_score"])
            self.assertNotIn("Clean minimal", " ".join(report["diet_pros"]))
        llm.assert_not_called()

    def test_llm_cannot_call_an_incomplete_label_safe(self) -> None:
        reply = json.dumps({
            "overall_verdict": "safe", "health_score": 95, "executive_summary": "Fine.",
            "diet_pros": ["Clean label"], "macro_breakdown_notes": "", "skin_and_hormonal_impact": "",
            "future_health_risks": "", "addiction_and_gut_microbiome_impact": "", "voice_summary_script": "Fine.",
        })
        report = self._analyze({"ingredients_text": "Sugar, Colour (102)"}, AsyncMock(return_value=(reply, "x")))
        self.assertEqual(report["overall_verdict"], "insufficient_data")
        self.assertIsNone(report["health_score"])
        self.assertNotIn("Clean label", report["diet_pros"])
        self.assertEqual(report["preservatives_and_additives"][0]["code"], "INS 102 / E102")

    def test_llm_failures_return_rules_only_report(self) -> None:
        product = {"ingredients_text": "Oats, Colour (102)", "nutrition": self.FULL_NUTRITION}
        bad_shape = json.dumps({"overall_verdict": "great", "health_score": 900, "preservatives_and_additives": ["x"]})
        for llm in (
            AsyncMock(side_effect=RuntimeError("all providers failed")),
            AsyncMock(return_value=("not json", "x")),
            AsyncMock(return_value=(bad_shape, "x")),
        ):
            report = self._analyze(product, llm)
            self.assertTrue(report["llm_provider_used"].startswith("rule_engine_v"))
            self.assertEqual(report["health_score"], 83)
            self.assertEqual(len(report["preservatives_and_additives"]), 1)

        expired = self._analyze({**product, "expiry_date": "01/01/2020"}, AsyncMock(side_effect=RuntimeError("down")))
        self.assertEqual(expired["overall_verdict"], "high_risk")

    def test_additives_are_printed_on_label_and_deduplicated(self) -> None:
        from app.services.sarvam_vision import _printed_additives

        self.assertEqual(_printed_additives(["INS 211", "INS 102", None], "Colour (INS 102)"), ["INS 102"])
        reply = json.dumps({
            "overall_verdict": "safe", "health_score": 80, "executive_summary": "", "macro_breakdown_notes": "",
            "skin_and_hormonal_impact": "", "future_health_risks": "", "addiction_and_gut_microbiome_impact": "",
            "voice_summary_script": "",
            "preservatives_and_additives": [{"name": "Tartrazine", "code": "INS 102", "risk_level": "high", "effect_summary": ""}],
        })
        report = self._analyze(
            {"ingredients_text": "Oats, Colour (102)", "nutrition": self.FULL_NUTRITION}, AsyncMock(return_value=(reply, "x"))
        )
        self.assertEqual(len(report["preservatives_and_additives"]), 1)

    def _allergens(self, sensitivity: str, text: str, **fields: str) -> list[str]:
        from app.services.allergens import match_allergens

        product = ProductData(source="sarvam_vision", product_name="x", ingredients_text=text, **fields)
        return [m.found_term for m in match_allergens(product, UserProfile(sensitivities=[sensitivity]))[0]]

    def test_allergen_synonyms(self) -> None:
        for sensitivity, text in (
            ("peanut", "Groundnut, salt"), ("Peanuts", "roasted ground nut"), ("groundnut", "peanut butter"),
            ("peanut allergy", "moongphali"), ("peanut", "May contain nuts"), ("nuts", "Kaju"), ("nuts", "Groundnut"),
            ("dairy", "Paneer"), ("milk", "Ghee"), ("lactose intolerant", "whey powder"), ("milk", "Milk Solids"),
            ("gluten", "Maida"), ("gluten", "barley malt extract"), ("wheat", "Suji"), ("soy", "Emulsifier (INS 322 from Soya)"),
            ("eggs", "egg albumen"), ("shellfish", "prawn powder"), ("sesame", "Til"), ("मूंगफली", "Groundnut"),
            ("cashews", "Cashew Bits (6%)"), ("mustard", "Mustard, Celery"),
            ("peanut", "Contains no peanuts. Made in a facility that also handles peanuts"),
        ):
            self.assertTrue(self._allergens(sensitivity, text), (sensitivity, text))
        for sensitivity, text in (
            ("peanut", "Cashew nuts, coconut, nutmeg"), ("milk", "Coconut milk, cocoa butter"), ("gluten", "Buckwheat, maltodextrin"),
            ("egg", "Eggless, eggplant"), ("fish", "Salt"), ("peanut", "Free from peanuts"), ("milk", "Cream of tartar"),
            ("palm oil", "Palm oil"),  # a preference, handled by the ingredient rules
        ):
            self.assertEqual(self._allergens(sensitivity, text), [], (sensitivity, text))

    def test_allergen_advice_outside_ingredients_is_read(self) -> None:
        self.assertEqual(self._allergens("peanut", "Sugar", raw_ocr_text="Allergen advice: may contain Peanut"), ["peanut"])
        self.assertEqual(self._allergens("milk", "Sugar", allergen_statement="May contain: milk"), ["milk"])

    def test_allergen_match_overrides_llm_and_miss_is_not_safe(self) -> None:
        reply = json.dumps({
            "overall_verdict": "safe", "health_score": 95, "executive_summary": "Fine.", "macro_breakdown_notes": "",
            "skin_and_hormonal_impact": "", "future_health_risks": "", "addiction_and_gut_microbiome_impact": "",
            "voice_summary_script": "Fine.", "allergen_alerts": [],
        })
        for llm in (AsyncMock(return_value=(reply, "x")), AsyncMock(side_effect=RuntimeError("down"))):
            for nutrition in (self.FULL_NUTRITION, {}):
                with patch("app.services.risk_analyzer.call_chat_completion", new=llm):
                    resp = self.client.post("/api/analyze/manual", json={
                        "product": {"source": "sarvam_vision", "ingredients_text": "Groundnut, salt", "nutrition": nutrition},
                        "profile": {"sensitivities": ["peanut", "egg"]},
                    })
                report = resp.json()["report"]
                self.assertEqual(report["overall_verdict"], "high_risk")
                self.assertIn("groundnut", report["allergen_alerts"][0])
                self.assertTrue(report["voice_summary_script"].startswith("Allergy warning"))
                self.assertEqual(report["allergens_not_found"], ["egg"])

    def test_open_food_facts_allergen_tags_are_kept(self) -> None:
        import asyncio
        import httpx
        from app.services.open_food_facts import fetch_product_by_barcode

        payload = {"status": 1, "product": {"allergens_tags": ["en:milk"], "traces_tags": ["en:sesame-seeds"]}}
        reply = httpx.Response(200, json=payload, request=httpx.Request("GET", "https://example.test"))
        with patch("httpx.AsyncClient.get", new=AsyncMock(return_value=reply)):
            product = asyncio.run(fetch_product_by_barcode("1"))
        self.assertEqual(product.allergen_statement, "Contains: milk. May contain: sesame seeds")

    def test_every_language_is_complete(self) -> None:
        from typing import get_args
        from app.schemas import LanguageCode

        self.assertEqual(list(LANGUAGES), list(get_args(LanguageCode)))
        self.assertEqual(len(LANGUAGES), 23)
        self.assertEqual(sum(uses_closest_voice(code) for code in LANGUAGES), 12)
        for code in LANGUAGES:
            for key in ("insufficient", "allergen", "degraded"):
                self.assertTrue(fixed_message(key, code).strip(), (key, code))
        api_ts = (Path(__file__).resolve().parents[2] / "frontend/src/lib/api.ts").read_text(encoding="utf-8")
        for code in LANGUAGES:
            self.assertIn(f'code: "{code}"', api_ts)

    def test_smaller_language_is_translated_and_spoken(self) -> None:
        reply = json.dumps({
            "overall_verdict": "safe", "health_score": 90, "executive_summary": "", "macro_breakdown_notes": "",
            "skin_and_hormonal_impact": "", "future_health_risks": "", "addiction_and_gut_microbiome_impact": "",
            "voice_summary_script": "Good choice.",
        })
        product = {"ingredients_text": "Oats", "nutrition": self.FULL_NUTRITION}
        for translated, expected in (("SANTALI", "SANTALI"), (None, "Good choice.")):
            llm = AsyncMock(return_value=(reply, "x"))
            with patch("app.services.risk_analyzer.translate", new=AsyncMock(return_value=translated)):
                report = self._analyze(product, llm, "sat-IN")
            self.assertIn("written in English", llm.call_args.kwargs["user_prompt"])
            self.assertEqual(report["voice_summary_script"], expected)
            self.assertTrue(report["closest_voice"])

    def test_every_language_is_spoken_in_a_script_bulbul_accepts(self) -> None:
        from unittest.mock import MagicMock

        bulbul_codes = {code for code in LANGUAGES if not uses_closest_voice(code)}
        client = MagicMock()
        client.text_to_speech.convert.return_value = MagicMock(audios=["UklGRg=="])
        with patch("app.services.tts_service._get_client", return_value=client):
            for code in LANGUAGES:
                resp = self.client.post("/api/tts", json={"text": fixed_message("allergen", code), "language_code": code})
                self.assertEqual(resp.status_code, 200, code)
                sent = client.text_to_speech.convert.call_args.kwargs
                self.assertIn(sent["language_code"], bulbul_codes)
                self.assertNotRegex(sent["text"], r"[\u1c50-\u1c7f\uabc0-\uabff]")

    def test_allergen_typed_in_another_script(self) -> None:
        self.assertEqual(detect_language("வேர்க்கடலை", "en-IN"), "ta-IN")
        self.assertEqual(detect_language("शेंगदाणे", "mr-IN"), "mr-IN")
        noisy = 'The translation of the given Tamil text to English is:\n\n"Peanuts"'
        for translated, verdict, missing in ((noisy, "high_risk", []), (None, "insufficient_data", ["வேர்க்கடலை"])):
            with patch("app.services.languages.translate", new=AsyncMock(return_value=translated)):
                with patch("app.services.risk_analyzer.call_chat_completion", new=AsyncMock(side_effect=RuntimeError("down"))):
                    resp = self.client.post("/api/analyze/manual", json={
                        "product": {"source": "sarvam_vision", "ingredients_text": "Groundnut"},
                        "profile": {"sensitivities": ["வேர்க்கடலை"]},
                    })
            report = resp.json()["report"]
            self.assertEqual(report["overall_verdict"], verdict)
            self.assertEqual(report["allergens_not_found"], missing)

    def test_malformed_company_section_does_not_discard_report(self) -> None:
        reply = json.dumps({
            "overall_verdict": "safe", "health_score": 90, "executive_summary": "Kept.", "macro_breakdown_notes": "",
            "skin_and_hormonal_impact": "", "future_health_risks": "", "addiction_and_gut_microbiome_impact": "",
            "voice_summary_script": "", "company_intelligence": {"company_name": "X", "notable_health_reports_and_cases": None},
        })
        report = self._analyze({"ingredients_text": "Oats", "nutrition": self.FULL_NUTRITION}, AsyncMock(return_value=(reply, "x")))
        self.assertEqual(report["executive_summary"], "Kept.")
        self.assertIsNone(report["company_intelligence"])

    def test_empty_llm_answer_is_an_error_not_a_blank_reply(self) -> None:
        with (
            patch("app.services.llm_client._call_single_provider", new=AsyncMock(return_value=("", "x"))),
            patch("app.services.llm_client.record_llm_trace"),
        ):
            resp = self.client.post("/api/voice-qa", data={"question_text": "Daily?", "product_json": "{}"})
        self.assertEqual(resp.status_code, 503)

    def test_vision_segments_use_ocr_boxes_and_survive_llm_failure(self) -> None:
        import asyncio
        from types import SimpleNamespace as NS
        from unittest.mock import MagicMock
        from app.services.sarvam_vision import parse_label_image

        blocks = [
            NS(text="Ingredients: Sugar, Colour (102)", layout_tag="paragraph", bbox_norm=[0.1, 0.2, 0.6, 0.4]),
            NS(text="<table><tr><td>Energy</td><td>Protein</td></tr></table>", layout_tag="table", bbox_norm=[0, 0, 5, 5]),
        ]
        client = MagicMock()
        client.doc_ai.parse.return_value = NS(job_id="j", run_id="r")
        client.doc_ai.get_status.return_value = NS(status="completed")
        client.doc_ai.get_results.return_value = NS(documents=[NS(pages=[NS(blocks=blocks)])])
        with (
            patch("app.services.sarvam_vision._get_sarvam_client", return_value=client),
            patch("app.services.sarvam_vision.call_chat_completion", new=AsyncMock(side_effect=RuntimeError("down"))),
        ):
            product = asyncio.run(parse_label_image(b"img", "label.jpg"))
        self.assertEqual([s.category for s in product.vision_segments], ["ingredients_list", "nutrition_table"])
        self.assertEqual(product.vision_segments[0].bbox_norm, [0.1, 0.2, 0.6, 0.4])
        self.assertIsNone(product.vision_segments[1].bbox_norm)
        self.assertIn("Colour (102)", product.ingredients_text)


if __name__ == "__main__":
    unittest.main()
