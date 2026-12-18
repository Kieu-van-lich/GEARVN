"""
Reproducible Machine Learning Evaluation Harness (Phase 8 / Section 17).
Evaluates ground-truth business-labeled queries (based on actual product specs & pricing,
NOT generated from the model itself) across 4 comparators:
  1. Legacy v1 Baseline (reproduces pre-upgrade recommender flaws: slug bias, category expansion, 99% saturation)
  2. Simple Rule-Based Baseline
  3. Pure TF-IDF Cosine Baseline
  4. Upgraded GEARVN Hybrid ML v2.0
Metrics: Precision@K, Recall@K, HitRate@K, NDCG@K, MRR, Catalog Coverage,
         Budget Compliance Rate, Category Compliance Rate, Build Compatibility Rate,
         Score Saturation Rate (>= 0.99).
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from typing import Any

from app.catalog.fixtures import build_default_fixture_catalog
from app.features.vectorizer import build_vector_index, compute_content_similarities
from app.recommender import GearTfidfRecommender


@dataclass(frozen=True)
class EvalCase:
    case_id: str
    description: str
    category_slug: str | None
    game_genres: tuple[str, ...]
    grip_style: str | None
    sound_preference: str | None
    budget_vnd: int
    free_text: str | None
    expected_top_slugs: tuple[str, ...]  # Relevant products from real specs/prices (empty = expect valid no-match)
    expect_no_match: bool = False


EVAL_DATASET: tuple[EvalCase, ...] = (
    EvalCase("T01_FPS_MOUSE", "Chuột FPS Claw dưới 800k", "chuot-gaming", ("FPS", "Valorant"), "claw", None, 800_000, None, ("gearvn-m1-pro",)),
    EvalCase("T02_WORK_MOUSE", "Chuột làm việc Palm dưới 700k", "chuot-gaming", ("Work",), "palm", None, 700_000, None, ("gearvn-m2-ergo",)),
    EvalCase("T03_STUDIO_HP", "Tai nghe kiểm âm dưới 3tr", "tai-nghe", ("Audio", "Studio"), None, None, 3_000_000, None, ("gearvn-arc-01", "gearvn-arc-studio")),
    EvalCase("T04_BUDGET_HP", "Tai nghe cách âm dưới 700k", "tai-nghe", ("Study",), None, None, 700_000, "tai nghe cach am hoc online", ("gearvn-arc-studio",)),
    EvalCase("T05_FPS_KB", "Bàn phím FPS Rapid Trigger dưới 1.5tr", "ban-phim-co", ("FPS", "Valorant", "CS2"), None, None, 1_500_000, "rapid trigger hall effect", ("gearvn-k65-he",)),
    EvalCase("T06_WORK_KB", "Bàn phím văn phòng gõ êm dưới 3tr", "ban-phim-co", ("Work",), None, "silent", 3_000_000, "ban phim go em cho van phong", ("gearvn-k75-pro",)),
    EvalCase("T07_CONTROL_PAD", "Lót chuột Control FPS dưới 200k", "lot-chuot", ("FPS", "Valorant"), None, None, 200_000, "control poron", ("gearvn-pad-obsidian",)),
    EvalCase("T08_SPEED_PAD", "Lót chuột kính Speed dưới 2tr", "lot-chuot", ("FPS", "Apex"), None, None, 2_000_000, "lot chuot kinh speed", ("gearvn-pad-speed",)),
    EvalCase("T09_PORTABLE_STAND", "Giá đỡ laptop mang đi học dưới 100k", "gia-do-laptop", ("Study",), None, None, 100_000, "gap gon mang di hoc", ("gearvn-stand-fold",)),
    EvalCase("T10_CNC_STAND", "Giá đỡ nhôm CNC làm việc dưới 200k", "gia-do-laptop", ("Work",), None, None, 200_000, "nhom cnc 8kg", ("gearvn-stand-cnc",)),
    EvalCase("T11_UNFUNDED_KB", "Bàn phím ngân sách 100k (no-match)", "ban-phim-co", ("Work",), None, None, 100_000, None, (), expect_no_match=True),
    EvalCase("T12_UNFUNDED_MOUSE", "Chuột ngân sách 100k (no-match)", "chuot-gaming", ("FPS",), "claw", None, 100_000, None, (), expect_no_match=True),
    EvalCase("T13_VI_MOUSE_PALM", "Chuột ôm tay dưới 700 nghìn", "chuot-gaming", ("Work",), "palm", None, 700_000, "chuot om tay duoi 700 nghin de lam viec", ("gearvn-m2-ergo",)),
    EvalCase("T14_VI_LIGHT_MOUSE", "Không thích chuột nặng", "chuot-gaming", ("FPS",), None, None, 1_000_000, "khong thich chuot nang choi valorant", ("gearvn-m1-pro",)),
    EvalCase("T15_VI_CREAMY_KB", "Bàn phím creamy 2tr5", "ban-phim-co", (), None, "creamy", 2_500_000, "ban phim creamy khoang 2 trieu ruoi", ("gearvn-k75-pro", "gearvn-k65-he")),
    EvalCase("T16_VI_CS2_HP", "Tai nghe nghe tiếng chân CS2", "tai-nghe", ("FPS", "CS2"), None, None, 1_000_000, "tai nghe nghe tieng chan trong cs2", ("gearvn-arc-studio",)),
)


def _ndcg_at_k(ranked: list[str], relevant: set[str], k: int) -> float:
    if not relevant:
        return 1.0 if not ranked else 0.0
    dcg = 0.0
    for i, slug in enumerate(ranked[:k]):
        if slug in relevant:
            dcg += 1.0 / math.log2(i + 2)
    ideal_hits = min(len(relevant), k)
    idcg = sum(1.0 / math.log2(i + 2) for i in range(ideal_hits))
    return dcg / idcg if idcg > 0 else 0.0


def _evaluate_predictions(
    name: str,
    predictions: list[tuple[EvalCase, dict[str, Any]]],
    catalog_by_slug: dict[str, Any],
    k: int = 3,
) -> dict[str, Any]:
    p_at_k_vals: list[float] = []
    r_at_k_vals: list[float] = []
    hit_vals: list[float] = []
    ndcg_vals: list[float] = []
    mrr_vals: list[float] = []
    recommended_union: set[str] = set()

    budget_checks = 0
    budget_ok = 0
    cat_checks = 0
    cat_ok = 0
    build_checks = 0
    build_ok = 0
    saturated_top = 0

    for case, res in predictions:
        prods = res.get("recommendedProducts") or []
        slugs = [p["slug"] for p in prods[:k]]
        recommended_union.update(slugs)
        relevant = set(case.expected_top_slugs)

        if prods and prods[0].get("matchScore", 0) >= 0.99:
            saturated_top += 1

        if case.expect_no_match:
            hit = 1.0 if len(slugs) == 0 else 0.0
            p_at_k_vals.append(hit)
            r_at_k_vals.append(hit)
            hit_vals.append(hit)
            ndcg_vals.append(hit)
            mrr_vals.append(hit)
        else:
            hits_in_k = sum(1 for s in slugs if s in relevant)
            p_at_k_vals.append(hits_in_k / max(1, min(k, len(slugs) or 1)))
            r_at_k_vals.append(hits_in_k / max(1, len(relevant)))
            hit_vals.append(1.0 if hits_in_k > 0 else 0.0)
            ndcg_vals.append(_ndcg_at_k(slugs, relevant, k))
            rr = 0.0
            for idx, s in enumerate(slugs):
                if s in relevant:
                    rr = 1.0 / (idx + 1)
                    break
            mrr_vals.append(rr)

        # Compliance checks across EVERY returned primary item
        for p in prods:
            item = catalog_by_slug.get(p["slug"])
            if not item:
                continue
            if case.category_slug:
                cat_checks += 1
                if item.category_slug == case.category_slug:
                    cat_ok += 1
            if case.budget_vnd > 0:
                budget_checks += 1
                if item.min_effective_price <= case.budget_vnd:
                    budget_ok += 1

        build = res.get("suggestedCustomBuild")
        if build is not None:
            build_checks += 1
            b_slug = build.get("productSlug")
            b_item = catalog_by_slug.get(b_slug)
            codes_low = {c.lower() for c in (build.get("componentCodes") or [])}
            no_conflict = not (b_slug == "gearvn-k75-pro" and {"case-pc", "plate-brass"}.issubset(codes_low))
            cat_match = (not case.category_slug) or (b_item is not None and b_item.category_slug == case.category_slug)
            # Check total custom build price <= budget_vnd
            build_price_ok = True
            if b_item is not None and case.budget_vnd > 0:
                opt_map = {o.code.lower(): o.price_delta for g in b_item.custom_groups for o in g.options}
                tot = b_item.base_price + sum(opt_map.get(c, 0) for c in codes_low)
                build_price_ok = tot <= case.budget_vnd
            if b_item is not None and b_item.has_active_customizer and no_conflict and cat_match and build_price_ok:
                build_ok += 1

    n = len(predictions)
    return {
        "model": name,
        "cases": n,
        f"precision@{k}": round(sum(p_at_k_vals) / n, 4),
        f"recall@{k}": round(sum(r_at_k_vals) / n, 4),
        f"hitRate@{k}": round(sum(hit_vals) / n, 4),
        f"ndcg@{k}": round(sum(ndcg_vals) / n, 4),
        "mrr": round(sum(mrr_vals) / n, 4),
        "catalogCoverage": round(len(recommended_union) / max(1, len(catalog_by_slug)), 4),
        "categoryComplianceRate": round(cat_ok / cat_checks, 4) if cat_checks else 1.0,
        "budgetComplianceRate": round(budget_ok / budget_checks, 4) if budget_checks else 1.0,
        "buildComplianceRate": round(build_ok / build_checks, 4) if build_checks else 1.0,
        "scoreSaturationRate99": round(saturated_top / n, 4),
    }


def _run_legacy_v1_simulator(case: EvalCase, items: tuple) -> dict[str, Any]:
    """Faithfully simulates the pre-upgrade v1 flaws for before/after comparison."""
    # Reproduces old bugs: expanded_from_category=True, K-75 slug bias, self.docs[0] 3D fallback, 0.99 clamping
    pool = [it for it in items if not case.category_slug or it.category_slug == case.category_slug]
    if case.category_slug and case.budget_vnd > 0 and not any(it.min_effective_price <= case.budget_vnd for it in pool):
        pool = list(items)  # Old BUG 01: expanded across all categories!
    scored = []
    for it in pool:
        s = 0.55
        if case.category_slug and it.category_slug == case.category_slug:
            s += 0.24
        if case.budget_vnd > 0 and it.min_effective_price <= case.budget_vnd:
            s += 0.19
        if case.sound_preference and it.slug == "gearvn-k75-pro":
            s += 0.18
        if it.is_customizable_3d:
            s += 0.03
        scored.append((it, round(min(0.99, s), 2)))
    scored.sort(key=lambda x: (x[1], x[0].is_customizable_3d, -x[0].min_effective_price), reverse=True)
    top = scored[:3]
    build_target = next((it for it, _ in scored if it.has_active_customizer), items[0])  # Old BUG 04: items[0]
    build = {"productSlug": build_target.slug, "componentCodes": ["case-titanium", "plate-brass", "sw-panda", "kc-a-dolch", "kc-m-slate", "kc-ac-brass"] if build_target.slug == "gearvn-k75-pro" else []}
    return {
        "recommendedProducts": [{"slug": it.slug, "matchScore": sc} for it, sc in top],
        "suggestedCustomBuild": build,
    }


def _run_tfidf_only_baseline(case: EvalCase, idx) -> dict[str, Any]:
    q = " ".join(
        ([case.category_slug.replace("-", " ")] if case.category_slug else [])
        + list(case.game_genres)
        + ([case.grip_style] if case.grip_style else [])
        + ([case.sound_preference] if case.sound_preference else [])
        + ([case.free_text] if case.free_text else [])
    )
    sims = compute_content_similarities(idx, q)
    ranked = sorted(
        [(idx.items[i], float(sims[i])) for i in range(len(idx.items))],
        key=lambda x: x[1],
        reverse=True,
    )[:3]
    return {
        "recommendedProducts": [{"slug": it.slug, "matchScore": round(sc, 2)} for it, sc in ranked],
        "suggestedCustomBuild": None,
    }


def _run_rule_based_baseline(case: EvalCase, items: tuple) -> dict[str, Any]:
    pool = [it for it in items if it.is_active]
    if case.category_slug:
        pool = [it for it in pool if it.category_slug == case.category_slug]
    if case.budget_vnd > 0:
        pool = [it for it in pool if it.min_effective_price <= case.budget_vnd]
    pool.sort(key=lambda x: x.min_effective_price)
    return {
        "recommendedProducts": [{"slug": it.slug, "matchScore": 0.65} for it in pool[:3]],
        "suggestedCustomBuild": None,
    }


def run_evaluation_suite() -> dict[str, Any]:
    items = build_default_fixture_catalog()
    by_slug = {it.slug: it for it in items}
    idx = build_vector_index(items)
    hybrid_engine = GearTfidfRecommender(items)

    legacy_preds = [(c, _run_legacy_v1_simulator(c, items)) for c in EVAL_DATASET]
    rule_preds = [(c, _run_rule_based_baseline(c, items)) for c in EVAL_DATASET]
    tfidf_preds = [(c, _run_tfidf_only_baseline(c, idx)) for c in EVAL_DATASET]
    hybrid_preds = [
        (
            c,
            hybrid_engine.recommend_gear(
                game_genres=c.game_genres,
                grip_style=c.grip_style,
                sound_preference=c.sound_preference,
                budget_vnd=c.budget_vnd,
                category_slug=c.category_slug,
                free_text=c.free_text,
                limit=3,
            ),
        )
        for c in EVAL_DATASET
    ]

    return {
        "datasetSize": len(EVAL_DATASET),
        "models": [
            _evaluate_predictions("Legacy v1 (Pre-Upgrade)", legacy_preds, by_slug),
            _evaluate_predictions("Rule-Based Baseline", rule_preds, by_slug),
            _evaluate_predictions("Pure TF-IDF Baseline", tfidf_preds, by_slug),
            _evaluate_predictions("GEARVN Hybrid ML v2.0", hybrid_preds, by_slug),
        ],
    }


if __name__ == "__main__":
    print(json.dumps(run_evaluation_suite(), indent=2, ensure_ascii=False))
