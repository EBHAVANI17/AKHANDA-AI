"""Sign-in, saved data and admin rights against a real Postgres.

Set TEST_DATABASE_URL to a throwaway database: its scanner schema is dropped at the start.
"""

import io
import time
import unittest
from datetime import UTC, datetime
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock, patch

import jwt
import psycopg
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from PIL import Image

from app import db, metrics, repo
from app.config import settings
from tests.common import FULL_NUTRITION, LLM, TEST_DATABASE_URL, ApiTestCase

KEY = Ed25519PrivateKey.generate()
ORIGIN = "https://auth.example.test"
SCAN = {
    "product": {"source": "sarvam_vision", "product_name": "Chips", "ingredients_text": "Palm oil", "nutrition": FULL_NUTRITION},
    "profile": {"sensitivities": ["palm oil"]},
}


def token(sub: str, key: Ed25519PrivateKey = KEY, **claims) -> dict[str, str]:
    now = int(time.time())
    payload = {"sub": sub, "email": f"{sub}@example.test", "iss": ORIGIN, "aud": ORIGIN, "exp": now + 600, **claims}
    payload = {k: v for k, v in payload.items() if v is not None}
    return {"Authorization": f"Bearer {jwt.encode(payload, key, algorithm='EdDSA')}"}


@unittest.skipUnless(TEST_DATABASE_URL, "TEST_DATABASE_URL is not set")
class TestAccounts(ApiTestCase):
    database_url = TEST_DATABASE_URL

    @classmethod
    def setUpClass(cls) -> None:
        with psycopg.connect(TEST_DATABASE_URL, autocommit=True) as conn:
            conn.execute("DROP SCHEMA IF EXISTS scanner CASCADE")
        super().setUpClass()  # start-up runs the migrations
        cls._more = [
            patch("app.auth._jwks", NS(get_signing_key_from_jwt=lambda _: NS(key=KEY.public_key()))),
            patch(LLM, new=AsyncMock(side_effect=RuntimeError("down"))),
        ]
        for p in cls._more:
            p.start()

    @classmethod
    def tearDownClass(cls) -> None:
        for p in cls._more:
            p.stop()
        super().tearDownClass()

    def sql(self, query: str, *params) -> list[dict]:
        with db.connection() as conn:
            cur = conn.execute(query, params)  # type: ignore[arg-type]
            return cur.fetchall() if cur.description else []

    def scan(self, headers: dict | None = None) -> dict:
        resp = self.client.post("/api/analyze/manual", json=SCAN, headers=headers or {})
        self.assertEqual(resp.status_code, 200, resp.text)
        return resp.json()

    def test_migrations_run_once(self) -> None:
        self.assertEqual(db.migrate(), [])
        self.assertEqual(self.client.get("/ready").status_code, 200)

    def test_only_valid_tokens_are_accepted(self) -> None:
        self.assertEqual(self.client.get("/api/me", headers=token("ann")).json()["role"], "user")
        bad = {
            "expired": token("ann", exp=int(time.time()) - 5),
            "other key": token("ann", key=Ed25519PrivateKey.generate()),
            "other issuer": token("ann", iss="https://evil.test"),
            "other audience": token("ann", aud="https://evil.test"),
            "no expiry": token("ann", exp=None),
            "unsigned": {"Authorization": f"Bearer {jwt.encode({'sub': 'ann'}, None, algorithm='none')}"},
            "shared secret": {"Authorization": f"Bearer {jwt.encode({'sub': 'ann'}, 'x' * 32, algorithm='HS256')}"},
            "rubbish": {"Authorization": "Bearer abc"},
        }
        for name, headers in bad.items():
            self.assertEqual(self.client.get("/api/me", headers=headers).status_code, 401, name)
            self.assertEqual(self.client.post("/api/analyze/manual", json=SCAN, headers=headers).status_code, 401, name)

    def test_role_in_the_token_is_ignored(self) -> None:
        headers = token("mallory", role="admin")
        self.assertEqual(self.client.get("/api/admin/overview", headers=headers).status_code, 403)

    def test_history_is_private(self) -> None:
        ann, ben = token("ann1"), token("ben1")
        scan_id = self.scan(ann)["scan_id"]
        self.assertEqual([s["id"] for s in self.client.get("/api/me/scans", headers=ann).json()["scans"]], [scan_id])
        self.assertIn("days_remaining", self.client.get("/api/me/scans", headers=ann).json()["scans"][0])
        self.assertEqual(self.client.get("/api/me/scans", headers=ben).json()["scans"], [])
        path = f"/api/me/scans/{scan_id}"
        self.assertEqual(self.client.get(path, headers=ann).json()["product"]["product_name"], "Chips")
        self.assertEqual(self.client.get(path, headers=ben).status_code, 404)
        self.assertEqual(self.client.delete(path, headers=ben).status_code, 404)
        self.assertEqual(self.client.delete(path, headers=ann).status_code, 204)
        self.assertEqual(self.client.get(path, headers=ann).status_code, 404)

    def test_guest_scans_store_no_report(self) -> None:
        self.assertIsNone(self.scan()["scan_id"])
        rows = self.sql("SELECT result FROM scanner.scans WHERE user_id IS NULL")
        self.assertTrue(rows and all(r["result"] is None for r in rows))

    def test_export_then_delete_my_data(self) -> None:
        cat = token("cat")
        self.scan(cat)
        self.client.post("/api/reviews", json={"product_name": "Chips", "rating": 2}, headers=cat)
        self.assertEqual(self.client.put("/api/me/consent", json={"granted": True}, headers=cat).status_code, 204)
        export = self.client.get("/api/me/export", headers=cat).json()
        self.assertEqual([len(export[k]) for k in ("profile", "consents", "scans", "reviews")], [1, 1, 1, 1])
        self.assertEqual(self.client.delete("/api/me", headers=cat).status_code, 204)
        for table in ("profiles", "consents", "scans", "reviews"):
            self.assertEqual(self.sql(f"SELECT 1 FROM scanner.{table} WHERE user_id = 'cat'"), [], table)

    def test_admin(self) -> None:
        boss = token("boss")
        self.client.get("/api/me", headers=boss)
        self.sql("UPDATE scanner.profiles SET role = 'admin' WHERE user_id = 'boss'")
        photo = io.BytesIO()
        Image.new("RGB", (8, 8)).save(photo, format="PNG")
        saved = self.client.post(
            "/api/admin/collect", headers=boss,
            data={"name": "Biscuit", "expected_additives": "INS 102, INS 110"},
            files={"back_image": ("b.png", photo.getvalue(), "image/png")},
        )
        self.assertEqual(saved.status_code, 200, saved.text)
        pack = saved.json()["id"]
        image = self.client.get(f"/api/admin/collected/{pack}/back", headers=boss)
        self.assertEqual((image.content, image.headers["content-type"]), (photo.getvalue(), "image/png"))
        self.assertEqual(self.client.get(f"/api/admin/collected/{pack}/back").status_code, 401)
        export = self.client.get("/api/admin/export-eval", headers=boss).json()
        self.assertEqual(export[0]["ground_truth"]["expected_additives"], ["INS 102", "INS 110"])

        review = self.client.post("/api/reviews", json={"product_name": "Spam", "rating": 1, "comment": "x"}).json()["review"]
        overview = self.client.get("/api/admin/overview", headers=boss).json()
        self.assertNotIn("user_id", str(overview))
        self.assertIn(review["id"], [r["id"] for r in overview["recent_reviews"]])
        self.assertEqual(self.client.delete(f"/api/admin/reviews/{review['id']}", headers=token("dan")).status_code, 403)
        self.assertEqual(self.client.delete(f"/api/admin/reviews/{review['id']}", headers=boss).status_code, 204)

        self.client.delete("/api/me", headers=boss)
        self.assertEqual(self.client.get("/api/me", headers=boss).json()["role"], "admin")

    def test_admin_sees_how_many_people_use_the_app(self) -> None:
        before = repo.admin_overview()
        for headers in (token("flo"), token("flo"), token("gus"), {}, {}):  # 2 accounts, and 1 guest scanning twice
            self.scan(headers)
        after = repo.admin_overview()
        self.assertEqual(len(after["daily_people"]), 14)
        today, was = after["daily_people"][0], before["daily_people"][0]
        self.assertEqual(today["accounts"] - was["accounts"], 2)
        self.assertEqual(today["guests"], 1)
        self.assertEqual(today["scans"] - was["scans"], 5)
        for name in ("total_users", "new_users_7d", "active_users_24h", "active_users_7d"):
            self.assertEqual(after["stats"][name] - before["stats"][name], 2, name)
        self.assertNotIn("flo", str(after))

    def test_health_numbers_reach_the_admin_and_hold_no_ids(self) -> None:
        scan_id = self.scan(token("eve1"))["scan_id"]
        self.client.get(f"/api/me/scans/{scan_id}", headers=token("eve1"))
        taken = metrics.take()
        repo.add_metrics(taken)
        repo.add_metrics(taken)  # a second minute in the same hour adds up
        rows = {r["name"]: r for r in repo.admin_overview()["health_24h"]}
        self.assertGreaterEqual(rows["POST /api/analyze/manual"]["total"], 2)
        self.assertIn("GET /api/me/scans/{scan_id}", rows)
        self.assertNotIn(scan_id, str(rows))

    def test_ready_reports_a_failing_ai(self) -> None:
        for _ in range(metrics.AI_ANSWERS_WATCHED):
            metrics.record_ai_answer(False)
        self.assertEqual(self.client.get("/ready").json(), {"status": "ai unavailable"})
        metrics.record_ai_answer(True)
        self.assertEqual(self.client.get("/ready").status_code, 200)

    def test_reviews(self) -> None:
        self.assertEqual(self.client.post("/api/reviews", json={"product_name": "x", "rating": 9}).status_code, 422)
        self.client.post("/api/reviews", json={"product_name": "Unibic", "rating": 5, "flag_wrong_label": True})
        rows = self.client.get("/api/reviews", params={"product_name": "unibic"}).json()["reviews"]
        self.assertEqual([(r["rating"], r["flag_wrong_label"]) for r in rows], [(5, True)])
        self.assertNotIn("user_id", rows[0])

    def test_limits_are_shared_through_the_database(self) -> None:
        start = int(datetime.now(UTC).timestamp()) // 3600 * 3600
        self.assertEqual([repo.add_usage("t", start, 3600, 2) for _ in range(3)], [2, 4, 6])
        with patch.object(settings, "user_units_per_hour", 3):
            codes = [
                self.client.post("/api/analyze/manual", json=SCAN, headers=token("eve")).status_code for _ in range(2)
            ]
        self.assertEqual(codes, [200, 429])
        self.assertEqual(self.sql("SELECT 1 FROM scanner.usage_counters WHERE subject LIKE '%%testclient%%'"), [])

    def test_old_data_is_removed(self) -> None:
        scan_id = self.scan(token("old"))["scan_id"]
        self.sql("UPDATE scanner.scans SET created_at = now() - interval '400 days' WHERE id = %s", scan_id)
        repo.delete_expired(365)
        self.assertEqual(self.sql("SELECT 1 FROM scanner.scans WHERE id = %s", scan_id), [])

    def test_explanations_are_cached_only_without_personal_data(self) -> None:
        from tests.test_api import reply

        for consent, calls in ((False, 1), (True, 2)):
            llm = reply()
            body = {**SCAN, "profile": {**SCAN["profile"], "share_health_with_ai": consent}}
            with patch(LLM, new=llm):
                for _ in range(2):
                    self.assertTrue(self.client.post("/api/analyze/manual", json=body).json()["report"]["ai_explained"])
            self.assertEqual(llm.await_count, calls)

    def test_scan_survives_a_database_outage(self) -> None:
        with patch.object(db, "_get_pool", side_effect=db.DatabaseUnavailable):
            result = self.scan(token("fay"))
            self.assertIsNone(result["scan_id"])
            self.assertEqual(self.client.get("/api/me/scans", headers=token("fay")).status_code, 503)


if __name__ == "__main__":
    unittest.main()
