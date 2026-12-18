"""
Comprehensive ML Upgrade Regression Suite covering:
- BUG 01..08 fixes
- Security fail-closed authentication (AI_API_KEY / AI_ALLOW_INSECURE_DEV / RENDER=true)
- Dynamic Catalog Sync (new category "Găng tay Gaming", price-only update skipping TF-IDF refit, last-known-good retention)
- Vietnamese NLP, negations, passive isolation vs ANC, Vietnamese Budget Parser (no confusion with 8K/8000Hz/49g/75%/30.000 DPI)
- Multi-turn Chat history merging, criteria update/removal/reset
- Studio 3D Build Optimizer (K-75, K-65, ARC-01, M1 Pro, locked components, case-pc + plate-brass ban, total price <= budget)
- Similar vs Complementary separation
- AI Setup Bundle Recommender (budget compliance & insufficient budget honesty)
- ML Evaluation suite sanity gate
"""
from __future__ import annotations

import os
import unittest

from fastapi.testclient import TestClient

from app.evaluation.evaluate import run_evaluation_suite
from app.main import app, reset_recommender_for_tests
from app.nlp.budget_parser import parse_vi_budget
from app.nlp.vietnamese import extract_vi_preferences


class MlUpgradeRegressionTests(unittest.TestCase):
    def setUp(self) -> None:
        reset_recommender_for_tests(None)
        os.environ["AI_API_KEY"] = "test-internal-key-2026"
        os.environ.pop("AI_ALLOW_INSECURE_DEV", None)
        os.environ.pop("AI_ENV", None)
        os.environ.pop("RENDER", None)
        self.headers = {"X-API-Key": "test-internal-key-2026"}

    def tearDown(self) -> None:
        os.environ.pop("AI_API_KEY", None)
        os.environ.pop("AI_ALLOW_INSECURE_DEV", None)
        os.environ.pop("AI_ENV", None)
        os.environ.pop("RENDER", None)
        reset_recommender_for_tests(None)

    # ---- Security: fail-closed on missing API key & production ----
    def test_security_fail_closed_when_api_key_missing(self) -> None:
        os.environ.pop("AI_API_KEY", None)
        with TestClient(app) as client:
            res = client.post("/internal/recommend-gear", json={"budgetVnd": 3_000_000})
            self.assertEqual(res.status_code, 503)

            # Even if AI_ALLOW_INSECURE_DEV=true, RENDER=true MUST still fail closed
            os.environ["AI_ALLOW_INSECURE_DEV"] = "true"
            os.environ["RENDER"] = "true"
            res_prod = client.post("/internal/recommend-gear", json={"budgetVnd": 3_000_000})
            self.assertEqual(res_prod.status_code, 503)

    # ---- Health check upgraded fields ----
    def test_health_includes_version_and_freshness_without_secrets(self) -> None:
        with TestClient(app) as client:
            res = client.get("/health")
            self.assertEqual(res.status_code, 200)
            body = res.json()
            for key in (
                "status", "service", "modelVersion", "catalogVersion",
                "indexed_items", "indexed_categories", "tfidf_ready",
                "catalogFreshness", "modelReady", "degradedMode", "embeddingReady",
            ):
                self.assertIn(key, body)
            self.assertNotIn("test-internal-key-2026", str(body))

    # ---- BUG 01 & TEST 03 / TEST 04 / TEST 14: Never expand across categories ----
    def test_bug01_strict_category_and_budget_exceeded_no_cross_category(self) -> None:
        with TestClient(app) as client:
            # TEST 03: Headphone Studio 3M with irrelevant Claw/Thock passed -> still ONLY headphones
            res = client.post(
                "/internal/recommend-gear",
                headers=self.headers,
                json={
                    "categorySlug": "tai-nghe",
                    "gameGenres": ["Audio", "Studio"],
                    "gripStyle": "claw",
                    "soundPreference": "thock",
                    "budgetVnd": 3_000_000,
                },
            )
            self.assertEqual(res.status_code, 200)
            data = res.json()
            self.assertEqual(data["resultStatus"], "ok")
            self.assertTrue(len(data["recommendedProducts"]) >= 1)
            for p in data["recommendedProducts"]:
                self.assertEqual(p["categorySlug"], "tai-nghe")
                self.assertLessEqual(p["actualPrice"], 3_000_000)

            # TEST 04: Low-budget headphone 700k -> Studio Planar Closed only, NOT ARC-01 in primary
            res_low = client.post(
                "/internal/recommend-gear",
                headers=self.headers,
                json={"categorySlug": "tai-nghe", "budgetVnd": 700_000, "freeText": "tai nghe cach am"},
            )
            d_low = res_low.json()
            self.assertEqual([p["slug"] for p in d_low["recommendedProducts"]], ["gearvn-arc-studio"])

            # TEST 14: Unfunded keyboard 100k -> valid budget_exceeded empty list, NEVER returns mouse/stand
            res_100k = client.post(
                "/internal/recommend-gear",
                headers=self.headers,
                json={"categorySlug": "ban-phim-co", "budgetVnd": 100_000},
            )
            d_100k = res_100k.json()
            self.assertEqual(d_100k["resultStatus"], "budget_exceeded")
            self.assertEqual(d_100k["recommendedProducts"], [])
            self.assertIsNone(d_100k["suggestedCustomBuild"])
            self.assertGreaterEqual(d_100k["minCategoryPrice"], 872_500)

    # ---- BUG 02 & TEST 06: Total 3D Build price (basePrice + sum(priceDelta)) <= budgetVnd ----
    def test_bug02_k75_clack_under_3m_never_exceeds_budget(self) -> None:
        with TestClient(app) as client:
            res = client.post(
                "/internal/suggest-3d-build",
                headers=self.headers,
                json={
                    "productSlug": "gearvn-k75-pro",
                    "gameGenres": ["Work"],
                    "soundPreference": "clack",
                    "budgetVnd": 3_000_000,
                },
            )
            self.assertEqual(res.status_code, 200)
            data = res.json()
            self.assertEqual(data["status"], "ok")
            rb = data["recommendedBuild"]
            self.assertIsNotNone(rb)
            self.assertEqual(rb["productSlug"], "gearvn-k75-pro")
            self.assertLessEqual(rb["configurationTotal"], 3_000_000)
            self.assertEqual(rb["budgetStatus"], "within_budget")
            # Ensure bidirectional incompatibility rule case-pc + plate-brass never violated
            codes_low = {c.lower() for c in rb["componentCodes"]}
            self.assertFalse({"case-pc", "plate-brass"}.issubset(codes_low))

    # ---- BUG 03 & TEST 07..10: Product-specific 3D optimizer + locked components + K-65 honesty ----
    def test_bug03_k65_returns_only_k65_codes_and_respects_locks(self) -> None:
        with TestClient(app) as client:
            seen_by_sound = {}
            for sound in ("thock", "clack", "creamy", "silent"):
                res = client.post(
                    "/internal/suggest-3d-build",
                    headers=self.headers,
                    json={
                        "productSlug": "gearvn-k65-he",
                        "soundPreference": sound,
                        "lockedComponentCodes": ["k65-case-frost"],
                        "budgetVnd": 3_000_000,
                    },
                )
                self.assertEqual(res.status_code, 200)
                data = res.json()
                rb = data["recommendedBuild"]
                self.assertIsNotNone(rb)
                self.assertEqual(rb["productSlug"], "gearvn-k65-he")
                self.assertIn("k65-case-frost", rb["componentCodes"])
                for code in rb["componentCodes"]:
                    self.assertTrue(code.startswith("k65-"), f"Foreign code leaked into K-65: {code}")
                seen_by_sound[sound] = rb

            # Distinct real K-65 switch profiles must produce distinct switches
            self.assertIn("k65-sw-amber", seen_by_sound["thock"]["componentCodes"])
            self.assertIn("k65-sw-jade", seen_by_sound["clack"]["componentCodes"])
            self.assertIn("k65-sw-lekker", seen_by_sound["creamy"]["componentCodes"])
            # Silent on K-65 must honestly disclose limitation in tradeoffs
            self.assertTrue(any("silent" in t.lower() for t in seen_by_sound["silent"]["tradeoffs"]))

            # Locking case-pc on K-75 MUST NEVER pick plate-brass even for clack
            res_lock = client.post(
                "/internal/suggest-3d-build",
                headers=self.headers,
                json={
                    "productSlug": "gearvn-k75-pro",
                    "soundPreference": "clack",
                    "lockedComponentCodes": ["case-pc"],
                    "budgetVnd": 5_000_000,
                },
            )
            rb_lock = res_lock.json()["recommendedBuild"]
            self.assertIn("case-pc", rb_lock["componentCodes"])
            self.assertNotIn("plate-brass", rb_lock["componentCodes"])

    # ---- BUG 04 & TEST 02 / 11 / 12: No unrelated 3D build fallback ----
    def test_bug04_no_unrelated_3d_build_for_non_3d_products(self) -> None:
        with TestClient(app) as client:
            for payload in (
                {"categorySlug": "gia-do-laptop", "budgetVnd": 500_000},
                {"categorySlug": "lot-chuot", "budgetVnd": 500_000},
                {"categorySlug": "chuot-gaming", "gameGenres": ["Work"], "gripStyle": "palm", "budgetVnd": 700_000},
            ):
                res = client.post("/internal/recommend-gear", headers=self.headers, json=payload)
                self.assertEqual(res.status_code, 200)
                data = res.json()
                self.assertTrue(len(data["recommendedProducts"]) >= 1)
                self.assertIsNone(
                    data["suggestedCustomBuild"],
                    f"Unexpected unrelated 3D build for {payload}: {data['suggestedCustomBuild']}",
                )

    # ---- BUG 05 & TEST 13 / 18: Dynamic Catalog Sync (new category + price-only fast sync + last-known-good) ----
    def test_bug05_dynamic_catalog_sync_new_category_and_fast_price_sync(self) -> None:
        with TestClient(app) as client:
            products = [
                {
                    "productId": "p-glove-1",
                    "slug": "gearvn-esports-sleeve",
                    "name": "Găng tay Gaming GEARVN Pro Sleeve",
                    "brand": "GEARVN Esports",
                    "categoryId": "cat-6",
                    "categorySlug": "gang-tay-gaming",
                    "categoryName": "Găng tay Gaming",
                    "basePrice": 249_000,
                    "sellingPrice": 249_000,
                    "status": "ACTIVE",
                    "stockQty": 30,
                    "isCustomizable3D": False,
                    "isExperienceable": False,
                    "model3DType": "NONE",
                    "shortDesc": "Găng tay chống mồ hôi giảm ma sát cho FPS.",
                    "specs": {"material": "Spandex thoáng khí"},
                },
                {
                    "productId": "p-draft-1",
                    "slug": "hidden-draft-item",
                    "name": "Draft Hidden",
                    "brand": "GEARVN",
                    "categoryId": "cat-6",
                    "categorySlug": "gang-tay-gaming",
                    "categoryName": "Găng tay Gaming",
                    "basePrice": 100_000,
                    "sellingPrice": 100_000,
                    "status": "DRAFT",
                    "stockQty": 10,
                },
            ]
            sync1 = client.post("/internal/catalog/sync", headers=self.headers, json={"products": products})
            self.assertEqual(sync1.status_code, 200)
            s1_data = sync1.json()
            self.assertTrue(s1_data["reindexedVectors"])
            self.assertEqual(s1_data["indexedItems"], 1)  # DRAFT excluded

            # Query new dynamic category -> recognized immediately without Python hardcoding, NO K-75 3D build
            rec = client.post(
                "/internal/recommend-gear",
                headers=self.headers,
                json={"categorySlug": "gang-tay-gaming", "budgetVnd": 300_000},
            )
            d = rec.json()
            self.assertEqual([p["slug"] for p in d["recommendedProducts"]], ["gearvn-esports-sleeve"])
            self.assertIsNone(d["suggestedCustomBuild"])

            # Price-only update MUST NOT refit TF-IDF
            products[0]["basePrice"] = 279_000
            products[0]["sellingPrice"] = 279_000
            sync2 = client.post("/internal/catalog/sync", headers=self.headers, json={"products": products})
            self.assertEqual(sync2.status_code, 200)
            self.assertFalse(sync2.json()["reindexedVectors"])

            # Empty/bad sync preserves last-known-good snapshot
            bad_sync = client.post("/internal/catalog/sync", headers=self.headers, json={"products": []})
            self.assertEqual(bad_sync.status_code, 400)
            self.assertEqual(client.get("/health").json()["indexed_items"], 1)

    # ---- BUG 07 & TEST 05: No 99% saturation & K-65 wins FPS Rapid Trigger ----
    def test_bug07_and_test05_fps_rapid_trigger_and_no_99_saturation(self) -> None:
        with TestClient(app) as client:
            res = client.post(
                "/internal/recommend-gear",
                headers=self.headers,
                json={
                    "categorySlug": "ban-phim-co",
                    "gameGenres": ["FPS", "Valorant", "CS2"],
                    "freeText": "Rapid Trigger",
                    "budgetVnd": 1_500_000,
                },
            )
            data = res.json()
            self.assertEqual(data["recommendedProducts"][0]["slug"], "gearvn-k65-he")
            for p in data["recommendedProducts"]:
                self.assertLess(p["matchScore"], 0.99)
                self.assertNotIn("TF-IDF", p["reason"])

    # ---- Vietnamese Budget Parser & NLP (TEST 16) ----
    def test_vietnamese_budget_parser_never_confuses_tech_specs(self) -> None:
        self.assertEqual(parse_vi_budget("Chuột 8K 8000Hz nặng 49g 30.000 DPI").effective_max_vnd, 0)
        self.assertEqual(parse_vi_budget("Bàn phím 75% lót chuột 4mm").effective_max_vnd, 0)
        self.assertEqual(parse_vi_budget("Chuột dưới 800k").effective_max_vnd, 800_000)
        self.assertEqual(parse_vi_budget("Phím tầm 1tr5").effective_max_vnd, 1_500_000)
        self.assertEqual(parse_vi_budget("Chuột dưới 1 củ").effective_max_vnd, 1_000_000)
        self.assertEqual(parse_vi_budget("Bàn phím 2,5 triệu").effective_max_vnd, 2_500_000)
        self.assertEqual(parse_vi_budget("Bàn phím 2 triệu rưỡi").effective_max_vnd, 2_500_000)
        r = parse_vi_budget("Từ 1 đến 2 triệu")
        self.assertEqual((r.mode, r.min_vnd, r.max_vnd), ("range", 1_000_000, 2_000_000))
        self.assertEqual(parse_vi_budget("Không giới hạn ngân sách").mode, "unlimited")

        # Negation & passive isolation vs ANC
        p_neg = extract_vi_preferences("Mình không thích chuột nặng")
        self.assertIn("avoid_heavyweight", p_neg.negations)
        self.assertEqual(p_neg.weight_preference, "lightweight")

        p_anc = extract_vi_preferences("Tai nghe chống ồn chủ động ANC")
        self.assertTrue(p_anc.anc_requested)
        p_iso = extract_vi_preferences("Tai nghe cách âm để học online")
        self.assertTrue(p_iso.isolation_requested)
        self.assertFalse(p_iso.anc_requested)

    # ---- Multi-turn Chat (Phase 3) ----
    def test_multi_turn_chat_remembers_history_and_updates_criteria(self) -> None:
        with TestClient(app) as client:
            t1 = client.post(
                "/internal/chat",
                headers=self.headers,
                json={"message": "Mình muốn mua bàn phím dưới 3 triệu", "history": []},
            ).json()
            self.assertEqual(t1["extractedCriteria"].get("categorySlug"), "ban-phim-co")
            self.assertEqual(t1["extractedCriteria"].get("budgetVnd"), 3_000_000)

            history = [
                {"role": "user", "content": "Mình muốn mua bàn phím dưới 3 triệu"},
                {"role": "assistant", "content": t1["reply"]},
            ]
            t2 = client.post(
                "/internal/chat",
                headers=self.headers,
                json={"message": "Mình làm việc văn phòng, thích gõ êm", "history": history},
            ).json()
            self.assertEqual(t2["extractedCriteria"].get("categorySlug"), "ban-phim-co")
            self.assertEqual(t2["extractedCriteria"].get("budgetVnd"), 3_000_000)
            self.assertEqual(t2["extractedCriteria"].get("soundPreference"), "silent")
            self.assertEqual(t2["suggested_slugs"][0], "gearvn-k75-pro")

            history.extend([
                {"role": "user", "content": "Mình làm việc văn phòng, thích gõ êm"},
                {"role": "assistant", "content": t2["reply"]},
            ])
            t3 = client.post(
                "/internal/chat",
                headers=self.headers,
                json={"message": "Đổi sang màu trắng", "history": history},
            ).json()
            self.assertEqual(t3["extractedCriteria"].get("preferredColor"), "white")
            self.assertEqual(t3["extractedCriteria"].get("budgetVnd"), 3_000_000)

    # ---- Similar & Complementary (TEST 17) ----
    def test_similar_same_category_and_complementary_practical(self) -> None:
        with TestClient(app) as client:
            sim = client.post(
                "/internal/recommend-similar",
                headers=self.headers,
                json={"productSlug": "gearvn-k75-pro", "limit": 4},
            ).json()
            self.assertEqual([i["slug"] for i in sim["items"]], ["gearvn-k65-he"])

            comp = client.post(
                "/internal/recommend-complementary",
                headers=self.headers,
                json={"productSlug": "gearvn-m1-pro", "limit": 4},
            ).json()
            self.assertEqual(comp["sectionLabel"], "Có thể dùng cùng")
            self.assertTrue(any(i["categorySlug"] == "lot-chuot" for i in comp["items"]))

    # ---- Setup Bundle Recommender ----
    def test_setup_bundle_within_budget_and_insufficient_budget(self) -> None:
        with TestClient(app) as client:
            ok = client.post(
                "/internal/recommend-bundle",
                headers=self.headers,
                json={
                    "requiredCategories": ["ban-phim-co", "chuot-gaming", "tai-nghe", "lot-chuot"],
                    "totalBudgetVnd": 5_000_000,
                    "gameGenres": ["FPS"],
                },
            ).json()
            self.assertEqual(ok["status"], "ok")
            self.assertTrue(len(ok["bundles"]) >= 1)
            for b in ok["bundles"]:
                self.assertLessEqual(b["totalPrice"], 5_000_000)
                self.assertEqual(len(b["items"]), 4)
                self.assertLessEqual(len(b["bookableSlugs"]), 3)  # Booking 3-item limit respected

            low = client.post(
                "/internal/recommend-bundle",
                headers=self.headers,
                json={
                    "requiredCategories": ["ban-phim-co", "chuot-gaming", "tai-nghe"],
                    "totalBudgetVnd": 500_000,
                },
            ).json()
            self.assertEqual(low["status"], "insufficient_budget")
            self.assertEqual(low["bundles"], [])
            self.assertGreater(low["minRequiredBudget"], 500_000)

    # ---- Evaluation benchmark proves Hybrid v2.0 outperforms legacy baseline ----
    def test_evaluation_suite_shows_100pct_compliance_for_hybrid_v2(self) -> None:
        report = run_evaluation_suite()
        models = {m["model"]: m for m in report["models"]}
        hybrid = models["GEARVN Hybrid ML v2.0"]
        legacy = models["Legacy v1 (Pre-Upgrade)"]
        self.assertEqual(hybrid["categoryComplianceRate"], 1.0)
        self.assertEqual(hybrid["budgetComplianceRate"], 1.0)
        self.assertEqual(hybrid["buildComplianceRate"], 1.0)
        self.assertEqual(hybrid["scoreSaturationRate99"], 0.0)
        self.assertGreater(hybrid["ndcg@3"], legacy["ndcg@3"])

    # ---- Additional TC02 / TC07 / TC10-12 / TC16-28 / TC39-50 / TC69 checks ----
    def test_tc02_headphone_closed_back_study_no_raw_enum_leakage(self) -> None:
        with TestClient(app) as client:
            res = client.post(
                "/internal/recommend-gear",
                headers=self.headers,
                json={
                    "categorySlug": "tai-nghe",
                    "gameGenres": ["Study"],
                    "freeText": "Closed-back",
                    "budgetVnd": 700_000,
                },
            ).json()
            self.assertEqual(res["resultStatus"], "ok")
            self.assertEqual(res.get("isFallback"), False)
            slugs = [item["slug"] for item in res["recommendedProducts"]]
            self.assertIn("gearvn-arc-studio", slugs)
            self.assertNotIn("gearvn-arc-01", slugs)
            summary = res.get("summaryReason", "")
            self.assertNotIn("Study", summary)
            self.assertNotIn("Audio", summary)
            self.assertNotIn("Gaming", summary)

    def test_tc07_tc10_budget_boundaries_and_unlimited_zero_distinction(self) -> None:
        with TestClient(app) as client:
            pad = client.post(
                "/internal/recommend-gear",
                headers=self.headers,
                json={"categorySlug": "lot-chuot", "budgetVnd": 1_500_000},
            ).json()
            self.assertEqual(pad["resultStatus"], "ok")
            for item in pad["recommendedProducts"]:
                self.assertLessEqual(item["actualPrice"], 1_500_000)

            unlimited = client.post(
                "/internal/recommend-gear",
                headers=self.headers,
                json={"categorySlug": "ban-phim-co", "budgetVnd": 0},
            ).json()
            self.assertEqual(unlimited["resultStatus"], "ok")
            self.assertGreaterEqual(len(unlimited["recommendedProducts"]), 1)

    def test_tc17_tc25_build_3d_incompatible_locks_and_non_keyboard_sound(self) -> None:
        with TestClient(app) as client:
            conflict = client.post(
                "/internal/suggest-3d-build",
                headers=self.headers,
                json={
                    "productSlug": "gearvn-k75-pro",
                    "budgetVnd": 6_000_000,
                    "optimizationMode": "balanced",
                    "lockedComponentCodes": ["case-pc", "plate-brass"],
                },
            ).json()
            self.assertEqual(conflict["status"], "incompatible_locks")
            self.assertEqual(conflict.get("isFallback"), False)
            self.assertEqual(conflict["builds"], [])
            self.assertIsNone(conflict["recommendedBuild"])
            self.assertTrue(
                set(conflict.get("conflictingComponentCodes", [])) >= {"case-pc", "plate-brass"}
            )

            arc01 = client.post(
                "/internal/suggest-3d-build",
                headers=self.headers,
                json={
                    "productSlug": "gearvn-arc-01",
                    "budgetVnd": 6_000_000,
                    "optimizationMode": "balanced",
                    "soundPreference": "Clack",
                },
            ).json()
            self.assertEqual(arc01["status"], "ok")
            self.assertTrue(len(arc01["builds"]) >= 1)
            for b in arc01["builds"]:
                self.assertLessEqual(b["configurationTotal"], 6_000_000)

            non_3d = client.post(
                "/internal/suggest-3d-build",
                headers=self.headers,
                json={"productSlug": "gearvn-arc-studio", "budgetVnd": 2_000_000},
            ).json()
            self.assertIn(non_3d["status"], ("unsupported", "unsupported_product", "no_valid_build"))

    def test_tc39_tc41_vietnamese_nlp_and_8k_49g_false_budget_trap(self) -> None:
        with TestClient(app) as client:
            res = client.post(
                "/internal/chat",
                headers=self.headers,
                json={"message": "Chuột không dây 8K 49g dưới 1 triệu", "history": []},
            ).json()
            self.assertEqual(res.get("isFallback"), False)
            self.assertEqual(res["extractedCriteria"].get("categorySlug"), "chuot-gaming")
            self.assertEqual(res["extractedCriteria"].get("budgetVnd"), 1_000_000)

            q = client.post(
                "/internal/chat",
                headers=self.headers,
                json={"message": "Chuot nhe choi Valorant duoi 1 cu", "history": []},
            ).json()
            self.assertEqual(q["extractedCriteria"].get("categorySlug"), "chuot-gaming")
            self.assertEqual(q["extractedCriteria"].get("budgetVnd"), 1_000_000)


if __name__ == "__main__":
    unittest.main()
