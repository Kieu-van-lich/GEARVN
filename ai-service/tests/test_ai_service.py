import os
import unittest

from fastapi.testclient import TestClient

from app.main import app


class AiServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        os.environ["AI_ALLOW_INSECURE_DEV"] = "true"
        os.environ.pop("AI_API_KEY", None)

    def tearDown(self) -> None:
        os.environ.pop("AI_API_KEY", None)
        os.environ.pop("AI_ALLOW_INSECURE_DEV", None)

    def test_health_reports_phase5_ml_ready(self) -> None:
        with TestClient(app) as client:
            res = client.get("/health")
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertEqual(body["status"], "ok")
            self.assertEqual(body["phase"], "phase-5-ml-ready")
            self.assertTrue(body["tfidf_ready"])
            self.assertGreaterEqual(body["indexed_items"], 10)

    def test_api_key_authentication(self) -> None:
        os.environ["AI_API_KEY"] = "secret-gearvn-key"
        payload = {"gameGenres": ["FPS"], "budgetVnd": 5_000_000}

        with TestClient(app) as client:
            unauth = client.post("/internal/recommend-gear", json=payload)
            self.assertEqual(unauth.status_code, 401)

            wrong = client.post(
                "/internal/recommend-gear",
                json=payload,
                headers={"X-API-Key": "wrong-key"},
            )
            self.assertEqual(wrong.status_code, 401)

            ok = client.post(
                "/internal/recommend-gear",
                json=payload,
                headers={"X-API-Key": "secret-gearvn-key"},
            )
            self.assertEqual(ok.status_code, 200)

    def test_recommend_keyboard_thock_and_no_conflict_pair(self) -> None:
        with TestClient(app) as client:
            for sound in ("thock", "clack", "creamy", "silent"):
                res = client.post(
                    "/internal/recommend-gear",
                    json={
                        "gameGenres": ["MOBA", "Work"],
                        "soundPreference": sound,
                        "budgetVnd": 7_000_000,
                        "categorySlug": "ban-phim-co",
                    },
                )
                self.assertEqual(res.status_code, 200)
                data = res.json()
                self.assertEqual(data["source"], "gearvn-ai-tfidf-v1")
                self.assertTrue(len(data["recommendedProducts"]) >= 1)
                for item in data["recommendedProducts"]:
                    self.assertGreaterEqual(item["matchScore"], 0.0)
                    self.assertLessEqual(item["matchScore"], 1.0)

                build = data["suggestedCustomBuild"]
                self.assertIsNotNone(build)
                codes_lower = {c.lower() for c in build["componentCodes"]}
                # Critical seeded compatibility rule: never emit case-pc + plate-brass together
                self.assertFalse({"case-pc", "plate-brass"}.issubset(codes_lower))

    def test_recommend_fps_claw_and_audio_endpoints(self) -> None:
        with TestClient(app) as client:
            fps_res = client.post(
                "/internal/recommend-gear",
                json={
                    "gameGenres": ["FPS", "Valorant"],
                    "gripStyle": "Claw",
                    "budgetVnd": 4_000_000,
                    "categorySlug": "chuot-gaming",
                },
            )
            self.assertEqual(fps_res.status_code, 200)
            fps_data = fps_res.json()
            self.assertEqual(fps_data["recommendedProducts"][0]["slug"], "gearvn-m1-pro")
            self.assertEqual(fps_data["suggestedCustomBuild"]["productSlug"], "gearvn-m1-pro")

            audio_res = client.post(
                "/internal/recommend-gear",
                json={
                    "gameGenres": ["Audio", "Mastering"],
                    "budgetVnd": 25_000_000,
                    "categorySlug": "tai-nghe",
                },
            )
            self.assertEqual(audio_res.status_code, 200)
            audio_data = audio_res.json()
            self.assertEqual(audio_data["recommendedProducts"][0]["slug"], "gearvn-arc-01")
            self.assertEqual(audio_data["suggestedCustomBuild"]["productSlug"], "gearvn-arc-01")

            chat_res = client.post(
                "/internal/chat",
                json={"message": "Tư vấn bàn phím thock cho làm việc", "budget_vnd": 6_000_000},
            )
            self.assertEqual(chat_res.status_code, 200)
            self.assertNotIn("Giai đoạn 0", chat_res.json()["reply"])

            sim_res = client.post(
                "/internal/recommend",
                json={"product_slug": "gearvn-k75-pro", "limit": 3},
            )
            self.assertEqual(sim_res.status_code, 200)
            self.assertEqual(sim_res.json()["model"], "tfidf-cosine-v1")


if __name__ == "__main__":
    unittest.main()
