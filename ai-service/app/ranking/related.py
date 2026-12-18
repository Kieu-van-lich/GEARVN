"""
Similar Products & Complementary Products ("Có thể dùng cùng") — Phase 6 / Section 10.
- Similar Products: STRICTLY same category by default, excludes source product & inactive items,
  ranks by spec/content/price similarity, NEVER pads with unrelated categories.
- Complementary Products: practical cross-category accessories actually present in catalog
  (Mouse -> Mousepad, Keyboard -> Mousepad / Mouse / Stand, Headphone -> Stand / Keyboard, etc.).
"""
from __future__ import annotations

from typing import Any

from sklearn.metrics.pairwise import cosine_similarity

from app.catalog.models import CatalogItemRecord
from app.features.vectorizer import VectorIndexPayload

# Practical complementary pairings (source_category -> ordered complementary categories with Vietnamese rationale)
COMPLEMENTARY_RULES: dict[str, tuple[tuple[str, str], ...]] = {
    "chuot-gaming": (
        ("lot-chuot", "Tối ưu độ mượt tracking và điểm dừng khi di chuột."),
        ("ban-phim-co", "Hoàn thiện bộ đôi thao tác đồng bộ trên bàn làm việc."),
    ),
    "ban-phim-co": (
        ("chuot-gaming", "Kết hợp đồng bộ cho góc chơi game và làm việc."),
        ("lot-chuot", "Giữ không gian kê cổ tay và di chuột gọn gàng, êm ái."),
        ("gia-do-laptop", "Nâng tầm màn hình chuẩn công thái học khi dùng bàn phím rời."),
    ),
    "tai-nghe": (
        ("ban-phim-co", "Hoàn thiện góc giải trí và làm việc tập trung."),
        ("chuot-gaming", "Đồng bộ trải nghiệm thi đấu FPS cùng âm thanh định vị."),
    ),
    "lot-chuot": (
        ("chuot-gaming", "Phát huy tối đa cảm biến và độ lướt trên bề mặt lót chuột."),
        ("ban-phim-co", "Hoàn thiện góc setup đồng bộ cùng lót chuột."),
    ),
    "gia-do-laptop": (
        ("ban-phim-co", "Cần thiết để gõ thoải mái khi nâng cao màn hình laptop."),
        ("chuot-gaming", "Thao tác linh hoạt hơn so với trackpad khi làm việc dài giờ."),
        ("lot-chuot", "Bổ sung bề mặt di chuột êm và ổn định."),
    ),
}


def recommend_similar_products(
    index: VectorIndexPayload,
    *,
    product_slug: str,
    category: str | None = None,
    limit: int = 4,
) -> list[dict[str, Any]]:
    """
    Returns same-category alternatives/comparisons for `product_slug`.
    Excludes the source product and inactive items; never fills with unrelated categories.
    """
    norm_slug = product_slug.strip().lower()
    src_idx = next((i for i, it in enumerate(index.items) if it.slug == norm_slug), None)
    if src_idx is None:
        if category:
            target_cat = category.strip().lower()
            fallback_items = [
                it for it in index.items
                if it.is_active and it.category_slug == target_cat and it.slug != norm_slug
            ][:limit]
            return [_format_related(it, 0.5, f"Lựa chọn khác cùng nhóm {it.category_name}.") for it in fallback_items]
        return []

    src_item = index.items[src_idx]
    target_cat = category.strip().lower() if (category and category.strip()) else src_item.category_slug

    w_sims = cosine_similarity(index.word_matrix[src_idx], index.word_matrix).ravel()
    c_sims = cosine_similarity(index.char_matrix[src_idx], index.char_matrix).ravel()

    scored: list[tuple[float, CatalogItemRecord, str]] = []
    for i, cand in enumerate(index.items):
        if not cand.is_active or cand.slug == src_item.slug:
            continue
        if cand.category_slug != target_cat:
            continue
        content_sim = float(0.72 * w_sims[i] + 0.28 * c_sims[i])
        max_p = max(src_item.min_effective_price, cand.min_effective_price, 1)
        price_prox = 1.0 - min(1.0, abs(src_item.min_effective_price - cand.min_effective_price) / max_p)
        score = round(min(0.95, 0.65 * content_sim + 0.35 * price_prox + (0.05 if cand.is_in_stock else 0.0)), 2)

        if cand.min_effective_price < src_item.min_effective_price:
            diff = src_item.min_effective_price - cand.min_effective_price
            reason = f"Cùng nhóm {cand.category_name}, tiết kiệm hơn {diff:,} ₫.".replace(",", ".")
        elif cand.min_effective_price > src_item.min_effective_price:
            diff = cand.min_effective_price - src_item.min_effective_price
            reason = f"Lựa chọn nâng cấp cùng nhóm {cand.category_name} (+{diff:,} ₫).".replace(",", ".")
        else:
            reason = f"Cùng nhóm {cand.category_name} và tầm giá tương đương để so sánh."

        scored.append((score, cand, reason))

    scored.sort(key=lambda x: (x[0], 1 if x[1].is_in_stock else 0, -x[1].min_effective_price), reverse=True)
    return [_format_related(cand, score, reason) for score, cand, reason in scored[:limit]]


def recommend_complementary_products(
    index: VectorIndexPayload,
    *,
    product_slug: str,
    limit: int = 4,
) -> list[dict[str, Any]]:
    """
    Returns practical complementary accessories ("Có thể dùng cùng") actually present in catalog.
    Never uses "Thường được mua cùng" without real co-purchase transaction data.
    """
    norm_slug = product_slug.strip().lower()
    src_item = next((it for it in index.items if it.slug == norm_slug), None)
    if src_item is None:
        return []

    rules = COMPLEMENTARY_RULES.get(
        src_item.category_slug,
        (("lot-chuot", "Phụ kiện dễ kết hợp cho góc bàn làm việc."), ("gia-do-laptop", "Hỗ trợ sắp xếp góc làm việc gọn gàng.")),
    )

    results: list[dict[str, Any]] = []
    seen: set[str] = {src_item.slug}
    for comp_cat, rationale in rules:
        if len(results) >= limit:
            break
        candidates = [
            it for it in index.items
            if it.is_active and it.category_slug == comp_cat and it.slug not in seen and it.is_in_stock
        ]
        if not candidates:
            continue
        # Pick the most balanced / affordable-practical companion first, plus one distinct option if room remains
        candidates.sort(key=lambda x: x.min_effective_price)
        for pick in candidates[:2]:
            if len(results) >= limit:
                break
            seen.add(pick.slug)
            results.append(_format_related(pick, 0.80, rationale))

    return results


def _format_related(item: CatalogItemRecord, score: float, reason: str) -> dict[str, Any]:
    return {
        "slug": item.slug,
        "productName": item.name,
        "categoryName": item.category_name,
        "categorySlug": item.category_slug,
        "actualPrice": item.min_effective_price,
        "imageUrl": item.primary_image_url,
        "matchScore": score,
        "reason": reason,
        "isCustomizable3D": item.is_customizable_3d,
        "isShowroomAvailable": item.is_experienceable,
        "stockStatus": "in_stock" if item.is_in_stock else "out_of_stock",
    }
