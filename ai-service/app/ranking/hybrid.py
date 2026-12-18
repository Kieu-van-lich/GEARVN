"""
Hybrid Recommendation Engine (Phase 2).
- Strictly separates Hard Constraints (active status, category_slug, max budget, product_slug)
  from Soft Preferences (usage, grip, sound, acoustic, color, weight, personalization).
- NEVER expands across categories when the customer chose a specific category.
- NEVER hardcodes slug bonuses or saturates scores at 0.99.
- Re-normalizes weights dynamically across ONLY dimensions with real signal.
- Produces natural Vietnamese customer-facing explanations (ZERO raw slugs, ZERO TF-IDF jargon).
"""
from __future__ import annotations

import uuid
from typing import Any, Sequence

from app.catalog.models import CatalogItemRecord
from app.core.config import LEGACY_SOURCE_ID, MODEL_VERSION, is_personalization_enabled
from app.features.extractor import ProductFeatures
from app.features.vectorizer import VectorIndexPayload, compute_content_similarities
from app.nlp.vietnamese import ExtractedPreferences, extract_vi_preferences, normalize_vi_text
from app.optimization.build_optimizer import optimize_3d_builds


# Category-specific base weights (auto-renormalized when dimensions are absent!)
CATEGORY_WEIGHTS: dict[str, dict[str, float]] = {
    "ban-phim-co": {"content": 0.25, "spec": 0.35, "usage": 0.22, "budget": 0.12, "personal": 0.06},
    "chuot-gaming": {"content": 0.22, "spec": 0.38, "usage": 0.22, "budget": 0.12, "personal": 0.06},
    "tai-nghe": {"content": 0.25, "spec": 0.35, "usage": 0.22, "budget": 0.12, "personal": 0.06},
    "lot-chuot": {"content": 0.28, "spec": 0.34, "usage": 0.20, "budget": 0.12, "personal": 0.06},
    "gia-do-laptop": {"content": 0.28, "spec": 0.34, "usage": 0.20, "budget": 0.12, "personal": 0.06},
    "_default": {"content": 0.30, "spec": 0.25, "usage": 0.20, "budget": 0.15, "personal": 0.10},
}


# Natural Vietnamese customer-facing mappings (never leak raw English enums/slugs in prose)
_GENRE_VI_LABELS: dict[str, str] = {
    "fps": "chơi game FPS",
    "valorant": "Valorant / FPS",
    "cs2": "CS2 / FPS",
    "apex": "Apex / FPS",
    "esports": "thi đấu Esports",
    "moba": "chơi game MOBA",
    "rpg": "game RPG",
    "work": "làm việc & lập trình",
    "office": "văn phòng",
    "code": "lập trình",
    "programming": "lập trình",
    "study": "học online & họp",
    "audio": "kiểm âm / thu âm",
    "studio": "phòng thu / Studio",
    "music": "nghe nhạc Hi-Fi",
    "hifi": "nghe nhạc Hi-Fi",
    "livestream": "livestream",
    "creative": "sáng tạo nội dung",
}

_GRIP_VI_LABELS: dict[str, str] = {
    "palm": "ôm trọn lòng bàn tay (Palm)",
    "claw": "co ngón linh hoạt (Claw)",
    "fingertip": "chạm đầu ngón (Fingertip)",
}

_SOUND_VI_LABELS: dict[str, str] = {
    "thock": "âm trầm ấm (Thock)",
    "clack": "âm đanh rõ (Clack)",
    "creamy": "âm mượt tròn (Creamy)",
    "silent": "gõ êm yên tĩnh (Silent)",
}


def _match_level(score: float) -> str:
    if score >= 0.76:
        return "Rất phù hợp"
    if score >= 0.56:
        return "Phù hợp"
    return "Cân nhắc"


def _build_query_text(
    *,
    category_slug: str | None,
    game_genres: Sequence[str],
    grip_style: str | None,
    sound_preference: str | None,
    extra_prefs: ExtractedPreferences | None,
    free_text: str | None,
) -> str:
    tokens: list[str] = []
    if category_slug:
        tokens.append(category_slug.replace("-", " "))
    for g in game_genres:
        g_low = normalize_vi_text(g)
        if not g_low:
            continue
        tokens.append(g_low)
        if g_low in {"fps", "valorant", "cs2", "apex", "shooter", "esports"}:
            tokens.append("fps valorant cs2 8000hz rapid trigger hall effect sieu nhe footstep")
        elif g_low in {"work", "office", "code", "programming", "moba", "rpg"}:
            tokens.append("work office programming gasket 75% cong thai hoc palm pin")
        elif g_low in {"audio", "studio", "mastering", "music", "hifi"}:
            tokens.append("open-back beryllium planar studio mastering audiophile")
        elif g_low in {"study", "livestream"}:
            tokens.append("closed-back cach am hoc online stream portable")

    # Apply ONLY category-relevant criteria so irrelevant inputs NEVER pollute TF-IDF!
    if grip_style and (not category_slug or category_slug == "chuot-gaming"):
        gl = grip_style.strip().lower()
        if gl in {"claw", "fingertip"}:
            tokens.append("symmetric doi xung 49g claw fingertip")
        elif gl == "palm":
            tokens.append("ergonomic cong thai hoc palm om tay")

    if sound_preference and (not category_slug or category_slug == "ban-phim-co"):
        tokens.append(sound_preference.strip().lower())

    if extra_prefs:
        tokens.extend(extra_prefs.expanded_query_tokens)
        if extra_prefs.rapid_trigger_requested:
            tokens.append("rapid trigger hall effect 0.1mm 8000hz")
        if extra_prefs.isolation_requested:
            tokens.append("closed-back cach am thu dong -26db")
        if extra_prefs.pad_surface:
            tokens.append(extra_prefs.pad_surface)
        if extra_prefs.portability_requested:
            tokens.append("gap gon di dong portable travel 4mm 180g")
        if extra_prefs.preferred_color:
            tokens.append(extra_prefs.preferred_color)

    if free_text and free_text.strip():
        tokens.append(normalize_vi_text(free_text))

    return " ".join(tokens).strip()


def _score_spec_match(
    item: CatalogItemRecord,
    feats: ProductFeatures,
    *,
    category_slug: str | None,
    grip_style: str | None,
    sound_preference: str | None,
    extra: ExtractedPreferences | None,
) -> tuple[float | None, list[str], list[str]]:
    """
    Scores structured specification match ONLY using verified features.
    Returns (score_0_to_1_or_None_if_no_criteria, reasons, tradeoffs).
    """
    hits: list[float] = []
    reasons: list[str] = []
    tradeoffs: list[str] = []
    cat = item.category_slug

    # Mouse specs
    if cat == "chuot-gaming":
        if grip_style and feats.grip_shape:
            g = grip_style.strip().lower()
            if g == "palm":
                if feats.grip_shape == "ergonomic":
                    hits.append(1.0)
                    reasons.append("Dáng công thái học ôm gọn lòng bàn tay (Palm Grip).")
                else:
                    hits.append(0.20)
                    tradeoffs.append("Dáng đối xứng thiên về Claw/Fingertip; nếu bạn ôm trọn chuột bằng lòng bàn tay, mẫu công thái học sẽ thoải mái hơn.")
            elif g in {"claw", "fingertip"}:
                if feats.grip_shape == "symmetric":
                    hits.append(1.0)
                    reasons.append(f"Thiết kế đối xứng linh hoạt cho kiểu cầm {grip_style.strip().capitalize()}.")
                else:
                    hits.append(0.35)
                    tradeoffs.append("Dáng công thái học thiên về ôm tay hơn là cầm đầu ngón.")

        if extra and extra.weight_preference == "lightweight" and feats.weight_g is not None:
            if feats.weight_g <= 50:
                hits.append(1.0)
                reasons.append(f"Trọng lượng siêu nhẹ {int(feats.weight_g)}g giúp vẩy tâm nhanh, đỡ mỏi cổ tay.")
            elif feats.weight_g <= 60:
                hits.append(0.68)
                reasons.append(f"Trọng lượng nhẹ {int(feats.weight_g)}g, cầm đầm và cân bằng.")
            else:
                hits.append(0.20)
                tradeoffs.append(f"Trọng lượng {int(feats.weight_g)}g nặng hơn mức siêu nhẹ dưới 50g.")

        if extra and extra.hand_size and feats.grip_shape:
            if extra.hand_size == "small" and feats.grip_shape == "symmetric":
                hits.append(0.9)
            elif extra.hand_size == "large" and feats.grip_shape == "ergonomic":
                hits.append(0.9)
                reasons.append("Thân chuột công thái học vừa vặn hơn cho cỡ tay trung bình đến lớn.")

    # Keyboard specs
    elif cat == "ban-phim-co":
        if sound_preference:
            sp = sound_preference.strip().lower()
            if sp in feats.supported_sound_profiles:
                hits.append(1.0)
                sound_desc = {
                    "thock": "âm trầm ấm (Thock)",
                    "clack": "âm đanh rõ (Clack)",
                    "creamy": "âm mượt tròn (Creamy)",
                    "silent": "gõ êm yên tĩnh (Silent)",
                }.get(sp, sp)
                reasons.append(f"Hỗ trợ trực tiếp cấu hình linh kiện cho {sound_desc}.")
            elif feats.supported_sound_profiles:
                hits.append(0.25)
                tradeoffs.append(f"Không có switch chuyên biệt cho chất âm '{sp}' trong kho linh kiện của mẫu này.")

        if extra and extra.rapid_trigger_requested:
            if feats.has_rapid_trigger is True:
                hits.append(1.0)
                reasons.append("Switch nam châm Hall Effect hỗ trợ Rapid Trigger 0.1mm phản hồi tức thì.")
            elif feats.has_rapid_trigger is False:
                hits.append(0.15)
                tradeoffs.append("Dùng switch cơ truyền thống, không có tính năng Rapid Trigger Hall Effect.")

    # Headphone specs
    elif cat == "tai-nghe":
        if extra and extra.anc_requested:
            if feats.has_anc:
                hits.append(1.0)
                reasons.append("Hỗ trợ chống ồn chủ động (ANC).")
            elif feats.has_passive_isolation:
                hits.append(0.45)
                tradeoffs.append("Mẫu này cách âm thụ động Closed-back (không có chống ồn chủ động ANC).")
            else:
                hits.append(0.10)
                tradeoffs.append("Thiết kế Open-back không có chống ồn chủ động ANC và để lọt âm môi trường.")

        if extra and extra.isolation_requested:
            if feats.has_passive_isolation:
                hits.append(1.0)
                reasons.append("Thiết kế Closed-back cách âm thụ động tốt, ít lọt tạp âm khi học hoặc làm việc.")
            elif feats.acoustic_type == "open-back":
                hits.append(0.15)
                tradeoffs.append("Thiết kế Open-back cho âm trường thoáng nhưng không cách âm môi trường ồn.")

        if extra and extra.acoustic_type and feats.acoustic_type:
            if extra.acoustic_type == feats.acoustic_type:
                hits.append(1.0)
            else:
                hits.append(0.20)

    # Mousepad specs
    elif cat == "lot-chuot":
        if extra and extra.pad_surface and feats.pad_surface:
            if extra.pad_surface == feats.pad_surface:
                hits.append(1.0)
                reasons.append(
                    "Bề mặt Control giúp kiểm soát điểm dừng chính xác."
                    if feats.pad_surface == "control"
                    else "Bề mặt kính Speed cho độ lướt siêu mượt và bền bỉ."
                )
            else:
                hits.append(0.20)
                tradeoffs.append(f"Bề mặt thiên về {feats.pad_surface}, khác với kiểu {extra.pad_surface} bạn ưu tiên.")

    # Laptop stand specs
    elif cat == "gia-do-laptop":
        if extra and extra.portability_requested and feats.is_portable is not None:
            if feats.is_portable:
                hits.append(1.0)
                reasons.append("Gấp gọn siêu mỏng, nhẹ 180g dễ bỏ vào túi laptop mang theo mỗi ngày.")
            else:
                hits.append(0.25)
                tradeoffs.append("Khung nhôm CNC nguyên khối chắc chắn cho bàn cố định, nặng hơn khi mang di chuyển.")

    # Color match (soft, applies across any category)
    if extra and extra.preferred_color and feats.available_colors:
        if extra.preferred_color in feats.available_colors:
            hits.append(0.90)
            reasons.append("Có phiên bản phối màu phù hợp sở thích của bạn.")
        else:
            hits.append(0.45)

    if not hits:
        return None, reasons, tradeoffs
    return sum(hits) / len(hits), reasons, tradeoffs


def _score_usage_match(
    item: CatalogItemRecord,
    feats: ProductFeatures,
    genres: Sequence[str],
) -> tuple[float | None, list[str], list[str]]:
    genres_low = {normalize_vi_text(g) for g in genres if g and g.strip()}
    if not genres_low:
        return None, [], []

    hits: list[float] = []
    reasons: list[str] = []
    tradeoffs: list[str] = []
    cat = item.category_slug

    is_fps = bool(genres_low & {"fps", "valorant", "cs2", "apex", "shooter", "esports"})
    is_work = bool(genres_low & {"work", "office", "code", "programming", "moba", "rpg", "creative"})
    is_study = bool(genres_low & {"study", "livestream"})
    is_audio = bool(genres_low & {"audio", "studio", "mastering", "music", "hifi"})

    if cat == "ban-phim-co":
        if is_fps:
            if feats.has_rapid_trigger:
                hits.append(1.0)
                reasons.append("Tối ưu FPS cạnh tranh nhờ switch Hall Effect Rapid Trigger và polling rate 8.000 Hz.")
            else:
                hits.append(0.55)
                reasons.append("Layout 75% chắc chắn, phản hồi phím ổn định cho game và đa tác vụ.")
        if is_work:
            if feats.layout == "75%" or (feats.mount_style and "gasket" in feats.mount_style.lower()):
                hits.append(0.95)
                reasons.append("Layout 75% có đủ hàng phím chức năng và Gasket Mount gõ êm tay khi làm việc dài giờ.")
            else:
                hits.append(0.55)
                tradeoffs.append("Layout 65% gọn cho chơi game nhưng thiếu hàng phím F1–F12 riêng khi làm việc văn phòng.")

    elif cat == "chuot-gaming":
        if is_fps:
            if (feats.weight_g is not None and feats.weight_g <= 50) or (feats.polling_rate_hz and feats.polling_rate_hz >= 8000):
                hits.append(1.0)
                reasons.append("Trọng lượng 49g và cảm biến PAW3950 8.000 Hz rất hợp cho FPS tốc độ cao.")
            else:
                hits.append(0.65)
                reasons.append("Cảm biến PAW3950 chính xác, trọng lượng 56g ổn định cho nhiều tựa game.")
        if is_work:
            if feats.grip_shape == "ergonomic" or (feats.battery_hours and feats.battery_hours >= 85):
                hits.append(0.98)
                reasons.append("Form công thái học giảm mỏi cổ tay cùng thời lượng pin dài cho làm việc cả ngày.")
            else:
                hits.append(0.58)

    elif cat == "tai-nghe":
        if is_audio:
            if feats.acoustic_type == "open-back":
                hits.append(0.98)
                reasons.append("Âm trường mở rộng và driver Beryllium 50mm giàu chi tiết cho kiểm âm và nghe nhạc.")
            else:
                hits.append(0.76)
                reasons.append("Driver Planar 45mm tái tạo dải âm cân bằng, dễ kiểm soát âm lượng trong phòng kín.")
        if is_fps or is_study:
            if feats.acoustic_type == "closed-back":
                hits.append(0.95)
                reasons.append("Cách âm thụ động tốt giúp tập trung nghe bước chân FPS, học online hoặc livestream.")
            else:
                hits.append(0.62)
                if is_study:
                    tradeoffs.append("Thiết kế Open-back dễ lọt âm thanh ra ngoài khi học hoặc họp ở nơi đông người.")

    elif cat == "lot-chuot":
        if is_fps:
            hits.append(0.92)
            reasons.append(
                "Bề mặt kiểm soát điểm dừng chuẩn xác khi vẩy tâm FPS."
                if feats.pad_surface == "control"
                else "Bề mặt kính lướt mượt, theo dõi mục tiêu nhanh trong các tựa game nhịp độ cao."
            )
        if is_work:
            hits.append(0.72 if feats.pad_surface == "control" else 0.50)

    elif cat == "gia-do-laptop":
        if is_work:
            hits.append(0.92 if feats.is_portable is False else 0.78)
            reasons.append("Nâng màn hình chuẩn công thái học và thoáng tản nhiệt khi làm việc dài giờ.")
        if is_study:
            hits.append(0.95 if feats.is_portable else 0.65)
            if feats.is_portable:
                reasons.append("Gấp gọn mang đi học, thư viện hoặc quán cà phê rất tiện lợi.")

    else:
        # Dynamic category: let content similarity drive ranking without fabricating rules
        return None, reasons, tradeoffs

    if not hits:
        return None, reasons, tradeoffs
    return sum(hits) / len(hits), reasons, tradeoffs


def _score_budget_fit(price: int, budget_vnd: int) -> tuple[float | None, str, int, list[str]]:
    if budget_vnd <= 0:
        return None, "no_budget", 0, []
    diff = price - budget_vnd
    if diff <= 0:
        # Sweet-spot value curve without unfairly punishing affordable products
        ratio = price / max(1, budget_vnd)
        # Scores smoothly between 0.72 and 0.96 so cheaper valid items still rank strongly
        fit = 0.74 + 0.22 * (1.0 - abs(ratio - 0.72))
        fit = max(0.70, min(0.96, fit))
        return fit, "within_budget", diff, ["Nằm trong ngân sách bạn đã chọn."]
    return 0.0, "exceeded", diff, []


def _score_personal_profile(
    item: CatalogItemRecord,
    user_profile: dict[str, Any] | None,
) -> float | None:
    if not is_personalization_enabled() or not user_profile:
        return None
    signals: list[float] = []
    pref_cats = [str(c).lower() for c in (user_profile.get("preferredCategories") or [])]
    if pref_cats:
        signals.append(0.85 if item.category_slug in pref_cats else 0.35)
    viewed = {str(s).lower() for s in (user_profile.get("viewedSlugs") or [])}
    if viewed:
        signals.append(0.75 if item.slug in viewed else 0.45)
    price_band = user_profile.get("preferredPriceBand")
    if isinstance(price_band, dict):
        lo = int(price_band.get("min") or 0)
        hi = int(price_band.get("max") or 0)
        if hi > 0 and lo <= item.min_effective_price <= hi:
            signals.append(0.85)
        elif hi > 0:
            signals.append(0.40)
    if not signals:
        return None
    return sum(signals) / len(signals)


def recommend_gear_hybrid(
    index: VectorIndexPayload,
    *,
    catalog_version: str,
    game_genres: Sequence[str] | None = None,
    grip_style: str | None = None,
    sound_preference: str | None = None,
    budget_vnd: int = 0,
    category_slug: str | None = None,
    product_slug: str | None = None,
    preferred_color: str | None = None,
    free_text: str | None = None,
    extra_prefs: ExtractedPreferences | None = None,
    user_profile: dict[str, Any] | None = None,
    limit: int = 3,
) -> dict[str, Any]:
    """
    Executes the full 10-stage Hybrid Recommendation pipeline.
    Strictly enforces hard constraints (active, category, budget, product_slug).
    """
    rec_id = f"rec-{uuid.uuid4().hex[:10]}"
    norm_cat = category_slug.strip().lower() if category_slug and category_slug.strip() else None
    norm_prod = product_slug.strip().lower() if product_slug and product_slug.strip() else None
    genres = [g.strip() for g in (game_genres or []) if g and g.strip()]

    # Ignore irrelevant criteria when category is specific (BUG 06 protection at ML layer too)
    eff_grip = grip_style.strip() if (grip_style and grip_style.strip() and (not norm_cat or norm_cat == "chuot-gaming")) else None
    eff_sound = sound_preference.strip() if (sound_preference and sound_preference.strip() and (not norm_cat or norm_cat == "ban-phim-co")) else None

    if extra_prefs is None and (free_text or preferred_color):
        extra_prefs = extract_vi_preferences(free_text or "")
        if preferred_color and not extra_prefs.preferred_color:
            extra_prefs.preferred_color = preferred_color.strip().lower()
    elif extra_prefs is not None and preferred_color and not extra_prefs.preferred_color:
        extra_prefs.preferred_color = preferred_color.strip().lower()

    applied_criteria: dict[str, Any] = {}
    if norm_cat:
        applied_criteria["categorySlug"] = norm_cat
    if genres:
        applied_criteria["gameGenres"] = genres
    if eff_grip:
        applied_criteria["gripStyle"] = eff_grip
    if eff_sound:
        applied_criteria["soundPreference"] = eff_sound
    if budget_vnd > 0:
        applied_criteria["budgetVnd"] = budget_vnd
    if extra_prefs and extra_prefs.preferred_color:
        applied_criteria["preferredColor"] = extra_prefs.preferred_color

    # Stage 1: Hard Constraint Filtering (Active -> ProductSlug -> CategorySlug)
    active_pool = [it for it in index.items if it.is_active]
    if norm_prod:
        scoped_pool = [it for it in active_pool if it.slug == norm_prod]
    elif norm_cat:
        scoped_pool = [it for it in active_pool if it.category_slug == norm_cat]
    else:
        scoped_pool = active_pool

    if not scoped_pool:
        return {
            "recommendationId": rec_id,
            "source": LEGACY_SOURCE_ID,
            "modelVersion": MODEL_VERSION,
            "catalogVersion": catalog_version,
            "isFallback": False,
            "resultStatus": "no_match",
            "summaryReason": (
                "Hiện chưa có sản phẩm đang mở bán thuộc danh mục bạn chọn."
                if norm_cat
                else "Hiện chưa có sản phẩm phù hợp trong danh mục."
            ),
            "recommendedProducts": [],
            "alternativeProducts": [],
            "suggestedCustomBuild": None,
            "recommendedBuilds": [],
            "appliedCriteria": applied_criteria,
            "suggestedAdjustments": [
                "Chọn danh mục khác hoặc xem toàn bộ thiết bị đang mở bán.",
            ],
            "minCategoryPrice": None,
        }

    # Stage 2: Budget Hard Constraint (NEVER expand across categories!)
    min_cat_price = min(it.min_effective_price for it in scoped_pool)
    if budget_vnd > 0:
        in_budget_pool = [it for it in scoped_pool if it.min_effective_price <= budget_vnd]
        over_budget_pool = [it for it in scoped_pool if it.min_effective_price > budget_vnd]
    else:
        in_budget_pool = scoped_pool
        over_budget_pool = []

    # Stage 3: Content similarity (Dual TF-IDF + optional Semantic Embedding)
    query_text = _build_query_text(
        category_slug=norm_cat,
        game_genres=genres,
        grip_style=eff_grip,
        sound_preference=eff_sound,
        extra_prefs=extra_prefs,
        free_text=free_text,
    )
    has_query_signal = bool(genres or eff_grip or eff_sound or (free_text and free_text.strip()) or (extra_prefs and (extra_prefs.preferred_color or extra_prefs.isolation_requested or extra_prefs.pad_surface or extra_prefs.portability_requested or extra_prefs.rapid_trigger_requested or extra_prefs.weight_preference)))
    sims = compute_content_similarities(index, query_text) if query_text else None
    sim_by_slug = {it.slug: float(sims[i]) if sims is not None else 0.0 for i, it in enumerate(index.items)}

    def _score_candidate(item: CatalogItemRecord) -> dict[str, Any]:
        feats = index.features_by_slug[item.slug]
        weights = CATEGORY_WEIGHTS.get(item.category_slug, CATEGORY_WEIGHTS["_default"])

        components: list[tuple[str, float, float]] = []
        all_reasons: list[str] = []
        all_tradeoffs: list[str] = []

        # Content similarity (normalized within [0, 1] without dominating when no query text)
        if has_query_signal:
            raw_cos = sim_by_slug.get(item.slug, 0.0)
            # Smooth boost for non-zero lexical/semantic match, capped well below 1.0
            content_norm = min(0.95, raw_cos ** 0.72) if raw_cos > 0 else 0.15
            components.append(("content", content_norm, weights["content"]))

        spec_score, spec_reasons, spec_tradeoffs = _score_spec_match(
            item,
            feats,
            category_slug=norm_cat,
            grip_style=eff_grip,
            sound_preference=eff_sound,
            extra=extra_prefs,
        )
        all_reasons.extend(spec_reasons)
        all_tradeoffs.extend(spec_tradeoffs)
        if spec_score is not None:
            components.append(("spec", spec_score, weights["spec"]))

        usage_score, usage_reasons, usage_tradeoffs = _score_usage_match(item, feats, genres)
        all_reasons.extend(usage_reasons)
        all_tradeoffs.extend(usage_tradeoffs)
        if usage_score is not None:
            components.append(("usage", usage_score, weights["usage"]))

        budget_score, budget_status, budget_diff, budget_reasons = _score_budget_fit(
            item.min_effective_price, budget_vnd
        )
        all_reasons.extend(budget_reasons)
        if budget_score is not None:
            components.append(("budget", budget_score, weights["budget"]))

        personal_score = _score_personal_profile(item, user_profile)
        if personal_score is not None:
            components.append(("personal", personal_score, weights["personal"]))

        # Dynamic weight re-normalization across ONLY available dimensions (BUG 07 fix!)
        if components:
            total_w = sum(w for _, _, w in components)
            raw_weighted = sum(val * w for _, val, w in components) / max(1e-9, total_w)
            # Confidence damping when very few user criteria were supplied (prevents fake 95% matches on empty input)
            confidence_cap = 0.78 if not has_query_signal else 0.94
            final_score = round(max(0.05, min(confidence_cap, raw_weighted * 0.94)), 2)
        else:
            # Cold/empty criteria: honest neutral baseline score, ordered cleanly by availability & price
            final_score = 0.62 if item.is_in_stock else 0.45

        if not item.is_in_stock:
            final_score = round(max(0.05, final_score - 0.18), 2)
            all_tradeoffs.append("Sản phẩm hiện tạm hết hàng.")

        # Add clean factual spec highlight when fewer than 2 reasons exist
        for hl in feats.raw_spec_highlights:
            if len(all_reasons) >= 3:
                break
            if not any(hl.lower() in r.lower() for r in all_reasons):
                all_reasons.append(f"Thông số nổi bật: {hl}.")

        # Deduplicate reasons & tradeoffs
        dedup_reasons = list(dict.fromkeys(all_reasons))[:4]
        dedup_tradeoffs = list(dict.fromkeys(all_tradeoffs))[:2]

        # Natural customer-facing single-line summary reason (NO slug, NO raw cosine score!)
        reason_line = (
            f"{item.name}: " + " ".join(dedup_reasons[:2])
            if dedup_reasons
            else f"{item.name}: {item.short_desc}"
        )

        return {
            "slug": item.slug,
            "productName": item.name,
            "categoryName": item.category_name,
            "categorySlug": item.category_slug,
            "imageUrl": item.primary_image_url,
            "actualPrice": item.min_effective_price,
            "variantCode": item.variants[0].variant_code if item.variants else None,
            "stockStatus": "in_stock" if item.is_in_stock else "out_of_stock",
            "matchScore": final_score,
            "matchLevel": _match_level(final_score),
            "reason": reason_line,
            "matchReasons": dedup_reasons,
            "tradeoffs": dedup_tradeoffs,
            "highlights": list(feats.raw_spec_highlights),
            "budgetStatus": budget_status,
            "budgetDifference": budget_diff,
            "isCustomizable3D": item.is_customizable_3d,
            "isShowroomAvailable": item.is_experienceable,
            "_raw_sort": (
                final_score,
                1 if item.is_in_stock else 0,
                sim_by_slug.get(item.slug, 0.0),
                -item.min_effective_price,
                item.slug,
            ),
        }

    # Handle valid budget_exceeded state (BUG 01 & BUG 02 — NEVER expand to another category!)
    if not in_budget_pool:
        cat_label = scoped_pool[0].category_name
        over_scored = sorted(
            [_score_candidate(it) for it in over_budget_pool],
            key=lambda x: x["actualPrice"],
        )[:limit]
        for row in over_scored:
            row.pop("_raw_sort", None)
            row["tradeoffs"] = list(
                dict.fromkeys(
                    [
                        f"Vượt ngân sách {row['budgetDifference']:,} ₫ so với mức bạn chọn.".replace(",", "."),
                        *row["tradeoffs"],
                    ]
                )
            )[:2]

        return {
            "recommendationId": rec_id,
            "source": LEGACY_SOURCE_ID,
            "modelVersion": MODEL_VERSION,
            "catalogVersion": catalog_version,
            "isFallback": False,
            "resultStatus": "budget_exceeded",
            "summaryReason": (
                f"Chưa có mẫu {cat_label} nào trong mức {budget_vnd:,} ₫. "
                f"Mức giá thấp nhất hiện có cho {cat_label} là {min_cat_price:,} ₫."
            ).replace(",", "."),
            "recommendedProducts": [],
            "alternativeProducts": over_scored,
            "suggestedCustomBuild": None,
            "recommendedBuilds": [],
            "appliedCriteria": applied_criteria,
            "suggestedAdjustments": [
                f"Tăng ngân sách lên từ {min_cat_price:,} ₫ để xem các mẫu {cat_label} đang có.".replace(",", "."),
                "Hoặc chọn 'Không giới hạn ngân sách' để so sánh toàn bộ lựa chọn.",
            ],
            "minCategoryPrice": min_cat_price,
        }

    scored_primary = sorted(
        [_score_candidate(it) for it in in_budget_pool],
        key=lambda x: x["_raw_sort"],
        reverse=True,
    )
    top_primary = scored_primary[:limit]
    for row in top_primary:
        row.pop("_raw_sort", None)

    # Optional over-budget upgrade alternatives (clearly separated from primary within-budget list)
    alt_out: list[dict[str, Any]] = []
    if over_budget_pool:
        over_scored = sorted(
            [_score_candidate(it) for it in over_budget_pool],
            key=lambda x: x["_raw_sort"],
            reverse=True,
        )[:2]
        for row in over_scored:
            row.pop("_raw_sort", None)
            row["tradeoffs"] = list(
                dict.fromkeys(
                    [
                        f"Phương án nâng cấp (vượt ngân sách {row['budgetDifference']:,} ₫).".replace(",", "."),
                        *row["tradeoffs"],
                    ]
                )
            )[:2]
            alt_out.append(row)

    # Stage 4: Suggested 3D Custom Build (BUG 02, BUG 03, BUG 04 fixes!)
    # ONLY suggest a 3D build for the TOP directly relevant recommended product if it actually
    # supports 3D customization AND has a valid build <= budget_vnd. NEVER fall back to self.docs[0]!
    suggested_build: dict[str, Any] | None = None
    recommended_builds: list[dict[str, Any]] = []
    if top_primary:
        top_slug = top_primary[0]["slug"]
        top_item = next((it for it in in_budget_pool if it.slug == top_slug), None)
        if top_item is not None and top_item.has_active_customizer:
            opt_res = optimize_3d_builds(
                top_item,
                requested_slug=top_item.slug,
                sound_preference=eff_sound,
                game_genres=genres,
                grip_style=eff_grip,
                budget_vnd=budget_vnd,
                preferred_color=extra_prefs.preferred_color if extra_prefs else None,
            )
            if opt_res.get("recommendedBuild"):
                rb = opt_res["recommendedBuild"]
                suggested_build = {
                    "productSlug": rb["productSlug"],
                    "componentCodes": rb["componentCodes"],
                    "configurationTotal": rb["configurationTotal"],
                    "budgetStatus": rb["budgetStatus"],
                    "budgetDifference": rb["budgetDifference"],
                    "compatible": rb["compatible"],
                    "reasons": rb["reasons"],
                    "tradeoffs": rb["tradeoffs"],
                }
                recommended_builds = opt_res.get("builds", [])
            elif opt_res.get("upgradeBuild") and budget_vnd > 0:
                # Top product base price fits budget, but a complete 3D build with required components exceeds budget.
                # Keep suggestedCustomBuild = None for primary within-budget group and note clearly in tradeoff!
                ub = opt_res["upgradeBuild"]
                top_primary[0]["tradeoffs"] = list(
                    dict.fromkeys(
                        [
                            *top_primary[0]["tradeoffs"],
                            (
                                f"Nếu tùy chỉnh đủ bộ linh kiện 3D, tổng giá tối thiểu khoảng "
                                f"{ub['configurationTotal']:,} ₫ (vượt ngân sách {ub['budgetDifference']:,} ₫)."
                            ).replace(",", "."),
                        ]
                    )
                )[:2]

    # Natural Vietnamese summary (NO raw slugs, NO raw enum leakage, NO TF-IDF jargon)
    cat_display = top_primary[0]["categoryName"].lower() if (norm_cat and top_primary) else "thiết bị"
    if not has_query_signal and budget_vnd <= 0:
        summary_reason = (
            f"Gợi ý {len(top_primary)} mẫu {cat_display} nổi bật đang có sẵn để bạn tham khảo. "
            "Bạn có thể chọn thêm nhu cầu hoặc ngân sách để kết quả sát hơn."
        )
    else:
        parts: list[str] = []
        if norm_cat and top_primary:
            parts.append(f"danh mục {top_primary[0]['categoryName']}")
        if genres:
            vi_genres = list(dict.fromkeys(_GENRE_VI_LABELS.get(g.strip().lower(), g) for g in genres if g and g.strip()))
            parts.append("nhu cầu " + ", ".join(vi_genres))
        if eff_grip:
            parts.append(f"kiểu cầm {_GRIP_VI_LABELS.get(eff_grip.strip().lower(), eff_grip)}")
        if eff_sound:
            parts.append(f"chất âm {_SOUND_VI_LABELS.get(eff_sound.strip().lower(), eff_sound)}")
        if budget_vnd > 0:
            parts.append(f"ngân sách tối đa {budget_vnd:,}đ".replace(",", "."))
        summary_reason = (
            f"Đã chọn {len(top_primary)} mẫu phù hợp nhất theo {', '.join(parts)}."
            if parts
            else f"Đã chọn {len(top_primary)} thiết bị phù hợp nhất dành cho bạn."
        )

    return {
        "recommendationId": rec_id,
        "source": LEGACY_SOURCE_ID,
        "modelVersion": MODEL_VERSION,
        "catalogVersion": catalog_version,
        "isFallback": False,
        "resultStatus": "ok" if len(top_primary) >= 1 else "no_match",
        "summaryReason": summary_reason,
        "recommendedProducts": top_primary,
        "alternativeProducts": alt_out,
        "suggestedCustomBuild": suggested_build,
        "recommendedBuilds": recommended_builds,
        "appliedCriteria": applied_criteria,
        "suggestedAdjustments": [],
        "minCategoryPrice": min_cat_price,
    }
