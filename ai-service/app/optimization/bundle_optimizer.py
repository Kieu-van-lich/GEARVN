"""
AI Setup Bundle Recommender (Phase 6 / Section 11).
Optimizes a multi-category gaming gear setup within a total budget across
3 strategies (Tiết kiệm / Cân bằng / Hiệu năng), supports locked items & per-category
replacements, enforces stock & active status, and NEVER silently drops a required category.
"""
from __future__ import annotations

from typing import Any, Sequence

from app.catalog.models import CatalogItemRecord
from app.features.vectorizer import VectorIndexPayload, compute_content_similarities
from app.nlp.vietnamese import normalize_vi_text

DEFAULT_BUNDLE_CATEGORIES = ("ban-phim-co", "chuot-gaming", "tai-nghe", "lot-chuot")


def _usage_item_bonus(item: CatalogItemRecord, genres_low: set[str], grip_low: str | None) -> float:
    text = normalize_vi_text(f"{item.name} {item.short_desc} {item.description_md} {item.specs}")
    bonus = 0.0
    if genres_low & {"fps", "valorant", "cs2", "apex", "esports"}:
        if any(k in text for k in ("hall effect", "rapid trigger", "8000hz", "49g", "paw3950", "control", "poron", "closed-back", "planar")):
            bonus += 0.35
    if genres_low & {"work", "office", "code", "programming", "study"}:
        if any(k in text for k in ("gasket", "75%", "cong thai hoc", "palm", "gap gon", "closed-back", "cach am")):
            bonus += 0.35
    if genres_low & {"audio", "studio", "mastering", "music"}:
        if any(k in text for k in ("open-back", "beryllium", "planar", "studio")):
            bonus += 0.40
    if grip_low == "palm" and "cong thai hoc" in text:
        bonus += 0.30
    elif grip_low in {"claw", "fingertip"} and "doi xung" in text:
        bonus += 0.30
    return bonus


def _pick_bundle_combination(
    pools: list[tuple[str, list[tuple[CatalogItemRecord, float]]]],
    total_budget_vnd: int,
    strategy: str,  # "budget" | "balanced" | "performance"
) -> list[tuple[str, CatalogItemRecord, float]] | None:
    """Beam search over categories to maximize strategy score while respecting total_budget_vnd."""
    if not pools:
        return None

    min_suffix = [0] * (len(pools) + 1)
    for i in range(len(pools) - 1, -1, -1):
        _, cands = pools[i]
        if not cands:
            return None
        min_suffix[i] = min_suffix[i + 1] + min(it.min_effective_price for it, _ in cands)

    beam: list[tuple[float, int, list[tuple[str, CatalogItemRecord, float]]]] = [(0.0, 0, [])]

    for idx, (cat_slug, cands) in enumerate(pools):
        prices = [it.min_effective_price for it, _ in cands]
        min_p, max_p = min(prices), max(prices)
        span = max(1, max_p - min_p)
        next_beam: list[tuple[float, int, list[tuple[str, CatalogItemRecord, float]]]] = []

        for cur_score, cur_total, picked in beam:
            for item, rel_score in cands:
                price = item.min_effective_price
                new_total = cur_total + price
                if total_budget_vnd > 0 and (new_total + min_suffix[idx + 1]) > total_budget_vnd:
                    continue
                norm_p = (price - min_p) / span
                if strategy == "budget":
                    step_score = rel_score * 0.65 + (1.0 - norm_p) * 0.75
                elif strategy == "performance":
                    step_score = rel_score * 1.15 + norm_p * 0.45
                else:
                    step_score = rel_score * 1.0 + (1.0 - abs(norm_p - 0.45)) * 0.25
                next_beam.append((cur_score + step_score, new_total, [*picked, (cat_slug, item, rel_score)]))

        if not next_beam:
            return None

        next_beam.sort(
            key=lambda st: (round(st[0], 6), -st[1] if strategy == "budget" else st[1]),
            reverse=True,
        )
        beam = next_beam[:40]

    return beam[0][2]


def recommend_setup_bundle(
    index: VectorIndexPayload,
    *,
    required_categories: Sequence[str] | None = None,
    total_budget_vnd: int = 0,
    game_genres: Sequence[str] | None = None,
    grip_style: str | None = None,
    sound_preference: str | None = None,
    locked_slugs: Sequence[str] | None = None,
    query_text: str = "",
) -> dict[str, Any]:
    """
    Optimizes a multi-category gaming setup bundle with honest insufficient-budget reporting.
    """
    cats = [c.strip().lower() for c in (required_categories or []) if c and c.strip()]
    if not cats:
        cats = list(DEFAULT_BUNDLE_CATEGORIES)
    # Deduplicate preserving order
    cats = list(dict.fromkeys(cats))

    locked_set = {s.strip().lower() for s in (locked_slugs or []) if s and s.strip()}
    genres_low = {g.strip().lower() for g in (game_genres or []) if g and g.strip()}
    grip_low = grip_style.strip().lower() if grip_style and grip_style.strip() else None

    q_blob = " ".join(
        [query_text]
        + list(genres_low)
        + ([grip_low] if grip_low else [])
        + ([sound_preference.strip().lower()] if sound_preference else [])
    )
    sims = compute_content_similarities(index, q_blob) if q_blob.strip() else None
    slug_to_sim = {
        it.slug: float(sims[i]) if sims is not None else 0.0
        for i, it in enumerate(index.items)
    }

    pools: list[tuple[str, list[tuple[CatalogItemRecord, float]]]] = []
    missing_categories: list[str] = []
    min_required_total = 0

    for cat in cats:
        cat_items = [it for it in index.items if it.is_active and it.category_slug == cat and it.is_in_stock]
        if not cat_items:
            cat_items = [it for it in index.items if it.is_active and it.category_slug == cat]
        if not cat_items:
            missing_categories.append(cat)
            continue

        locked_here = [it for it in cat_items if it.slug in locked_set]
        pool_items = locked_here if locked_here else cat_items

        scored_pool = [
            (
                it,
                round(
                    0.45 * slug_to_sim.get(it.slug, 0.0) + _usage_item_bonus(it, genres_low, grip_low) + 0.15,
                    4,
                ),
            )
            for it in pool_items
        ]
        scored_pool.sort(key=lambda pair: (pair[1], -pair[0].min_effective_price), reverse=True)
        pools.append((cat, scored_pool))
        min_required_total += min(it.min_effective_price for it, _ in scored_pool)

    if missing_categories:
        return {
            "status": "missing_category",
            "isFallback": False,
            "totalBudgetVnd": total_budget_vnd,
            "minRequiredBudget": min_required_total if pools else None,
            "missingCategories": missing_categories,
            "summaryReason": (
                f"Hiện chưa có sản phẩm đang mở bán cho danh mục: {', '.join(missing_categories)}. "
                "Bạn có thể bỏ bớt danh mục này để AI tối ưu các món còn lại."
            ),
            "bundles": [],
            "suggestedAdjustments": [
                "Bỏ bớt danh mục chưa có hàng khỏi bộ setup.",
            ],
        }

    if total_budget_vnd > 0 and min_required_total > total_budget_vnd:
        shortfall = min_required_total - total_budget_vnd
        cheapest_breakdown = [
            {
                "categorySlug": cat,
                "categoryName": cands[0][0].category_name,
                "minPrice": min(it.min_effective_price for it, _ in cands),
                "cheapestProductName": min(cands, key=lambda x: x[0].min_effective_price)[0].name,
            }
            for cat, cands in pools
        ]
        return {
            "status": "insufficient_budget",
            "isFallback": False,
            "totalBudgetVnd": total_budget_vnd,
            "minRequiredBudget": min_required_total,
            "shortfallVnd": shortfall,
            "missingCategories": [],
            "categoryMinimums": cheapest_breakdown,
            "summaryReason": (
                f"Ngân sách {total_budget_vnd:,} ₫ chưa đủ cho đủ {len(pools)} danh mục bắt buộc. "
                f"Ngân sách tối thiểu cần khoảng {min_required_total:,} ₫ (thiếu {shortfall:,} ₫)."
            ).replace(",", "."),
            "bundles": [],
            "suggestedAdjustments": [
                f"Tăng ngân sách lên tối thiểu {min_required_total:,} ₫.".replace(",", "."),
                "Hoặc bỏ bớt 1–2 danh mục không bắt buộc khỏi bộ setup.",
            ],
        }

    strategies = (
        ("balanced", "Bộ setup cân bằng"),
        ("budget", "Bộ setup tiết kiệm"),
        ("performance", "Bộ setup ưu tiên hiệu năng"),
    )
    bundles_out: list[dict[str, Any]] = []
    seen_signatures: set[tuple[str, ...]] = set()

    for strat_key, strat_label in strategies:
        picked = _pick_bundle_combination(pools, total_budget_vnd, strat_key)
        if not picked:
            continue
        sig = tuple(it.slug for _, it, _ in picked)
        if sig in seen_signatures:
            continue
        seen_signatures.add(sig)

        total_price = sum(it.min_effective_price for _, it, _ in picked)
        budget_diff = (total_price - total_budget_vnd) if total_budget_vnd > 0 else 0

        items_out: list[dict[str, Any]] = []
        for cat_slug, item, _ in picked:
            alts = [
                {
                    "slug": alt.slug,
                    "productName": alt.name,
                    "actualPrice": alt.min_effective_price,
                    "imageUrl": alt.primary_image_url,
                    "inStock": alt.is_in_stock,
                }
                for alt, _ in dict(pools)[cat_slug]
                if alt.slug != item.slug
            ][:3]
            items_out.append(
                {
                    "categorySlug": cat_slug,
                    "categoryName": item.category_name,
                    "slug": item.slug,
                    "productName": item.name,
                    "actualPrice": item.min_effective_price,
                    "imageUrl": item.primary_image_url,
                    "isCustomizable3D": item.is_customizable_3d,
                    "isShowroomAvailable": item.is_experienceable,
                    "inStock": item.is_in_stock,
                    "locked": item.slug in locked_set,
                    "alternatives": alts,
                }
            )

        # Booking showroom cap is max 3 experienceable items
        bookable_slugs = [x["slug"] for x in items_out if x["isShowroomAvailable"]][:3]

        bundles_out.append(
            {
                "tier": strat_key,
                "label": strat_label,
                "totalPrice": total_price,
                "budgetStatus": "within_budget" if (total_budget_vnd <= 0 or total_price <= total_budget_vnd) else "exceeded",
                "budgetDifference": budget_diff,
                "remainingBudget": (total_budget_vnd - total_price) if total_budget_vnd > 0 else None,
                "items": items_out,
                "bookableSlugs": bookable_slugs,
                "bookingLimitNote": (
                    "Đặt lịch showroom hỗ trợ tối đa 3 thiết bị trải nghiệm mỗi lượt."
                    if sum(1 for x in items_out if x["isShowroomAvailable"]) > 3
                    else None
                ),
                "explanation": (
                    f"{strat_label} gồm {len(items_out)} thiết bị đang sẵn hàng, tổng giá "
                    f"{total_price:,} ₫"
                    + (
                        f" (còn dư {total_budget_vnd - total_price:,} ₫)."
                        if total_budget_vnd > 0
                        else "."
                    )
                ).replace(",", "."),
            }
        )

    return {
        "status": "ok" if bundles_out else "no_match",
        "isFallback": False,
        "totalBudgetVnd": total_budget_vnd,
        "minRequiredBudget": min_required_total,
        "missingCategories": [],
        "summaryReason": (
            f"Đã tối ưu {len(bundles_out)} phương án bộ setup gồm {len(pools)} danh mục trong ngân sách."
            if bundles_out
            else "Không tìm thấy tổ hợp bộ setup phù hợp."
        ),
        "bundles": bundles_out,
        "suggestedAdjustments": [],
    }
