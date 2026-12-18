"""
Multi-turn Vietnamese AI Chat Engine (Phase 3 / Section 7.4).
Replays conversation history deterministically per request (zero cross-session leakage),
maintains & merges structured criteria across turns (update, remove, reset, compare,
explain, compatibility, specs, bundle, 3D build, clarifying question).
"""
from __future__ import annotations

import re
from typing import Any, Sequence

from app.catalog.models import CatalogItemRecord
from app.core.config import MAX_HISTORY_TURNS, MODEL_VERSION
from app.features.vectorizer import VectorIndexPayload
from app.nlp.budget_parser import ParsedBudget, parse_vi_budget
from app.nlp.intent import classify_intent, generate_clarifying_question
from app.nlp.vietnamese import ExtractedPreferences, extract_vi_preferences, normalize_vi_text
from app.optimization.build_optimizer import optimize_3d_builds
from app.optimization.bundle_optimizer import recommend_setup_bundle
from app.ranking.hybrid import recommend_gear_hybrid
from app.ranking.related import recommend_similar_products


def _merge_history_state(
    history: Sequence[dict[str, str]],
    current_message: str,
    explicit_budget_vnd: int | None,
    dynamic_categories: dict[str, str],
) -> tuple[dict[str, Any], ExtractedPreferences, ParsedBudget, str]:
    """Replays user turns in history + current_message into a clean merged preference state."""
    state: dict[str, Any] = {
        "category_slug": None,
        "explicit_categories": [],
        "product_slugs": [],
        "game_genres": [],
        "grip_style": None,
        "hand_size": None,
        "weight_preference": None,
        "sound_preference": None,
        "acoustic_type": None,
        "isolation_requested": False,
        "anc_requested": False,
        "pad_surface": None,
        "portability_requested": False,
        "preferred_color": None,
        "rapid_trigger_requested": False,
        "negations": [],
        "budget_vnd": 0,
        "budget_unlimited": False,
        "budget_mode": "none",
        "free_text_parts": [],
    }

    user_turns: list[str] = []
    for turn in list(history)[-MAX_HISTORY_TURNS:]:
        if isinstance(turn, dict) and str(turn.get("role", "")).lower() == "user":
            content = str(turn.get("content", "")).strip()
            if content:
                user_turns.append(content)
    user_turns.append(current_message.strip())

    has_prior = len(user_turns) > 1
    last_prefs = ExtractedPreferences(normalized_text="")
    last_budget = ParsedBudget(mode="none")

    for turn_text in user_turns:
        norm = normalize_vi_text(turn_text)
        # Explicit reset clears accumulated preferences
        if re.search(r"\b(bat dau lai|xoa het|reset|tu van lai)\b", norm):
            for k, v in list(state.items()):
                if isinstance(v, list):
                    state[k] = []
                elif isinstance(v, bool):
                    state[k] = False
                elif isinstance(v, int):
                    state[k] = 0
                else:
                    state[k] = None
            state["budget_mode"] = "none"
            continue

        # Explicit criterion removal
        if re.search(r"\b(bo|xoa)\s+(tieu chi\s+)?ngan sach\b", norm):
            state["budget_vnd"] = 0
            state["budget_unlimited"] = True
            state["budget_mode"] = "unlimited"
        if re.search(r"\b(bo|xoa)\s+(tieu chi\s+)?mau\b", norm):
            state["preferred_color"] = None
        if re.search(r"\b(bo|xoa)\s+(tieu chi\s+)?(chat am|am thanh|gu am)\b", norm):
            state["sound_preference"] = None

        prefs = extract_vi_preferences(turn_text, dynamic_categories)
        budget = parse_vi_budget(turn_text)
        last_prefs = prefs
        last_budget = budget

        # Merge categories (switching category clears incompatible category-specific criteria)
        if len(prefs.explicit_categories) >= 2:
            state["explicit_categories"] = list(prefs.explicit_categories)
            state["category_slug"] = None
        elif prefs.category_slug:
            if state["category_slug"] and state["category_slug"] != prefs.category_slug:
                # Switched category -> drop old category-specific criteria
                state["grip_style"] = None
                state["sound_preference"] = None
                state["acoustic_type"] = None
                state["pad_surface"] = None
                state["portability_requested"] = False
            state["category_slug"] = prefs.category_slug
            state["explicit_categories"] = [prefs.category_slug]

        if prefs.product_slug_mentions:
            state["product_slugs"] = list(prefs.product_slug_mentions)
        for g in prefs.game_genres:
            if g not in state["game_genres"]:
                state["game_genres"].append(g)
        if prefs.grip_style:
            state["grip_style"] = prefs.grip_style
        if prefs.hand_size:
            state["hand_size"] = prefs.hand_size
        if prefs.weight_preference:
            state["weight_preference"] = prefs.weight_preference
        if prefs.sound_preference:
            state["sound_preference"] = prefs.sound_preference
        if prefs.acoustic_type:
            state["acoustic_type"] = prefs.acoustic_type
        if prefs.isolation_requested:
            state["isolation_requested"] = True
        if prefs.anc_requested:
            state["anc_requested"] = True
        if prefs.pad_surface:
            state["pad_surface"] = prefs.pad_surface
        if prefs.portability_requested:
            state["portability_requested"] = True
        if prefs.preferred_color:
            state["preferred_color"] = prefs.preferred_color
        if prefs.rapid_trigger_requested:
            state["rapid_trigger_requested"] = True
        for neg in prefs.negations:
            if neg not in state["negations"]:
                state["negations"].append(neg)

        if budget.mode == "unlimited":
            state["budget_vnd"] = 0
            state["budget_unlimited"] = True
            state["budget_mode"] = "unlimited"
        elif budget.mode != "none" and budget.effective_max_vnd > 0:
            state["budget_vnd"] = budget.effective_max_vnd
            state["budget_unlimited"] = False
            state["budget_mode"] = budget.mode

        state["free_text_parts"].append(turn_text)

    if explicit_budget_vnd is not None and explicit_budget_vnd > 0 and state["budget_vnd"] <= 0 and not state["budget_unlimited"]:
        state["budget_vnd"] = explicit_budget_vnd
        state["budget_mode"] = "max"

    intent = classify_intent(last_prefs, last_budget, has_prior_context=has_prior)
    return state, last_prefs, last_budget, intent


def _state_to_extracted_prefs(state: dict[str, Any]) -> ExtractedPreferences:
    return ExtractedPreferences(
        normalized_text=normalize_vi_text(" ".join(state["free_text_parts"])),
        category_slug=state["category_slug"],
        explicit_categories=list(state["explicit_categories"]),
        product_slug_mentions=list(state["product_slugs"]),
        game_genres=list(state["game_genres"]),
        grip_style=state["grip_style"],
        hand_size=state["hand_size"],
        weight_preference=state["weight_preference"],
        sound_preference=state["sound_preference"],
        acoustic_type=state["acoustic_type"],
        isolation_requested=state["isolation_requested"],
        anc_requested=state["anc_requested"],
        pad_surface=state["pad_surface"],
        portability_requested=state["portability_requested"],
        preferred_color=state["preferred_color"],
        rapid_trigger_requested=state["rapid_trigger_requested"],
        negations=list(state["negations"]),
    )


def _format_product_specs_reply(item: CatalogItemRecord) -> str:
    specs_lines = [f"• {k}: {v}" for k, v in list((item.specs or {}).items())[:6]]
    price_txt = f"{item.min_effective_price:,} ₫".replace(",", ".")
    body = f"**{item.name}** ({item.category_name}) — giá hiện tại từ {price_txt}.\n"
    if specs_lines:
        body += "Thông số thực tế:\n" + "\n".join(specs_lines)
    else:
        body += item.short_desc
    return body


def run_multi_turn_chat(
    index: VectorIndexPayload,
    *,
    catalog_version: str,
    message: str,
    history: Sequence[dict[str, str]] | None = None,
    budget_vnd: int | None = None,
    user_profile: dict[str, Any] | None = None,
) -> dict[str, Any]:
    dynamic_categories = {it.category_slug: it.category_name for it in index.items if it.is_active}
    state, last_prefs, _, intent = _merge_history_state(
        history or [], message, budget_vnd, dynamic_categories
    )
    merged_prefs = _state_to_extracted_prefs(state)

    # 1. Explicit reset
    if intent == "change_preference" and re.search(r"\b(bat dau lai|xoa het|reset|tu van lai)\b", last_prefs.normalized_text):
        return {
            "intent": "change_preference",
            "isFallback": False,
            "modelVersion": MODEL_VERSION,
            "catalogVersion": catalog_version,
            "reply": "Đã xóa toàn bộ tiêu chí trước đó. Bạn đang muốn tìm bàn phím, chuột, tai nghe, lót chuột, giá đỡ hay cả bộ setup?",
            "received_message": message,
            "followUpQuestion": "Bạn đang tìm thiết bị nào và tầm ngân sách bao nhiêu?",
            "extractedCriteria": {},
            "suggested_slugs": [],
            "recommendedProducts": [],
            "alternativeProducts": [],
            "suggested_custom_build": None,
            "bundleResult": None,
        }

    # 2. Showroom booking intent
    if intent == "book_showroom":
        return {
            "intent": "book_showroom",
            "isFallback": False,
            "modelVersion": MODEL_VERSION,
            "catalogVersion": catalog_version,
            "reply": (
                "Bạn có thể đặt lịch trải nghiệm trực tiếp miễn phí (90 phút/lượt, tối đa 3 thiết bị mỗi lượt) "
                "tại GEARVN Atelier TP.HCM (Quận 1) hoặc Hà Nội (Hoàn Kiếm) trong trang Đặt lịch Showroom."
            ),
            "received_message": message,
            "followUpQuestion": "Bạn muốn đặt lịch trải nghiệm mẫu nào để mình gợi ý trước?",
            "extractedCriteria": _clean_criteria_summary(state),
            "suggested_slugs": state["product_slugs"][:3],
            "recommendedProducts": [],
            "alternativeProducts": [],
            "suggested_custom_build": None,
            "bundleResult": None,
        }

    # 3. Compatibility check intent
    if intent == "ask_compatibility":
        norm = last_prefs.normalized_text
        if "case-pc" in norm or ("polycarbonate" in norm and ("brass" in norm or "dong thau" in norm)):
            reply = (
                "Trên GEARVN K-75 CNC Custom, vỏ Polycarbonate (case-pc) KHÔNG tương thích với tấm định vị "
                "Đồng Thau (plate-brass). Bạn nên phối vỏ Polycarbonate cùng plate Polycarbonate (plate-pc) hoặc FR4 (plate-fr4)."
            )
        else:
            reply = (
                "Mọi cấu hình đề xuất trong Studio 3D đều được kiểm tra tương thích hai chiều theo dữ liệu kho linh kiện thực tế. "
                "Bạn có thể nêu rõ tên sản phẩm 3D và 2 linh kiện muốn kiểm tra để mình đối chiếu ngay."
            )
        return {
            "intent": "ask_compatibility",
            "isFallback": False,
            "modelVersion": MODEL_VERSION,
            "catalogVersion": catalog_version,
            "reply": reply,
            "received_message": message,
            "followUpQuestion": None,
            "extractedCriteria": _clean_criteria_summary(state),
            "suggested_slugs": state["product_slugs"][:2],
            "recommendedProducts": [],
            "alternativeProducts": [],
            "suggested_custom_build": None,
            "bundleResult": None,
        }

    # 4. Product specs inquiry
    if intent == "ask_product_specifications" and state["product_slugs"]:
        target_item = next((it for it in index.items if it.slug == state["product_slugs"][0]), None)
        if target_item:
            return {
                "intent": "ask_product_specifications",
                "modelVersion": MODEL_VERSION,
                "catalogVersion": catalog_version,
                "reply": _format_product_specs_reply(target_item),
                "received_message": message,
                "followUpQuestion": "Bạn có muốn mình so sánh mẫu này với lựa chọn cùng nhóm khác không?",
                "extractedCriteria": _clean_criteria_summary(state),
                "suggested_slugs": [target_item.slug],
                "recommendedProducts": [],
                "alternativeProducts": [],
                "suggested_custom_build": None,
                "bundleResult": None,
            }

    # 5. Compare two mentioned products
    if intent == "compare_products" and len(state["product_slugs"]) >= 2:
        items = [it for it in index.items if it.slug in state["product_slugs"][:2]]
        if len(items) == 2:
            a, b = items[0], items[1]
            reply = (
                f"So sánh nhanh **{a.name}** ({a.min_effective_price:,} ₫) và **{b.name}** ({b.min_effective_price:,} ₫):\n"
                f"• {a.name}: {a.short_desc}\n"
                f"• {b.name}: {b.short_desc}"
            ).replace(",", ".")
            return {
                "intent": "compare_products",
                "modelVersion": MODEL_VERSION,
                "catalogVersion": catalog_version,
                "reply": reply,
                "received_message": message,
                "followUpQuestion": "Bạn ưu tiên chơi game tốc độ cao hay làm việc dài giờ để mình chốt lựa chọn phù hợp hơn?",
                "extractedCriteria": _clean_criteria_summary(state),
                "suggested_slugs": [a.slug, b.slug],
                "recommendedProducts": [],
                "alternativeProducts": [],
                "suggested_custom_build": None,
                "bundleResult": None,
            }

    # 6. Similar product request
    if intent == "recommend_similar" and state["product_slugs"]:
        sims = recommend_similar_products(index, product_slug=state["product_slugs"][0], limit=3)
        names = ", ".join(s["productName"] for s in sims)
        reply = (
            f"Các lựa chọn tương tự cùng nhóm để bạn so sánh: {names}."
            if sims
            else "Hiện chưa có thêm mẫu tương tự cùng nhóm đang mở bán."
        )
        return {
            "intent": "recommend_similar",
            "modelVersion": MODEL_VERSION,
            "catalogVersion": catalog_version,
            "reply": reply,
            "received_message": message,
            "followUpQuestion": None,
            "extractedCriteria": _clean_criteria_summary(state),
            "suggested_slugs": [s["slug"] for s in sims],
            "recommendedProducts": sims,
            "alternativeProducts": [],
            "suggested_custom_build": None,
            "bundleResult": None,
        }

    # 7. Setup Bundle request (e.g., "Tư vấn bộ setup 5 triệu gồm phím chuột và tai nghe")
    if intent == "recommend_bundle":
        bundle_res = recommend_setup_bundle(
            index,
            required_categories=state["explicit_categories"] or None,
            total_budget_vnd=state["budget_vnd"],
            game_genres=state["game_genres"],
            grip_style=state["grip_style"],
            sound_preference=state["sound_preference"],
            query_text=message,
        )
        first_bundle_slugs = (
            [it["slug"] for it in bundle_res["bundles"][0]["items"]]
            if bundle_res.get("bundles")
            else []
        )
        return {
            "intent": "recommend_bundle",
            "modelVersion": MODEL_VERSION,
            "catalogVersion": catalog_version,
            "reply": bundle_res["summaryReason"],
            "received_message": message,
            "followUpQuestion": None if bundle_res.get("bundles") else "Bạn muốn tăng ngân sách hay bỏ bớt một món trong bộ setup?",
            "extractedCriteria": _clean_criteria_summary(state),
            "suggested_slugs": first_bundle_slugs,
            "recommendedProducts": [],
            "alternativeProducts": [],
            "suggested_custom_build": None,
            "bundleResult": bundle_res,
        }

    # 8. Direct Studio 3D build request for a mentioned product
    if intent == "suggest_3d_build" and state["product_slugs"]:
        target_slug = state["product_slugs"][0]
        target_item = next((it for it in index.items if it.slug == target_slug), None)
        opt = optimize_3d_builds(
            target_item,
            requested_slug=target_slug,
            sound_preference=state["sound_preference"],
            game_genres=state["game_genres"],
            grip_style=state["grip_style"],
            budget_vnd=state["budget_vnd"],
            preferred_color=state["preferred_color"],
        )
        rb = opt.get("recommendedBuild")
        return {
            "intent": "suggest_3d_build",
            "modelVersion": MODEL_VERSION,
            "catalogVersion": catalog_version,
            "reply": opt["summaryReason"],
            "received_message": message,
            "followUpQuestion": None,
            "extractedCriteria": _clean_criteria_summary(state),
            "suggested_slugs": [target_slug] if target_item else [],
            "recommendedProducts": [],
            "alternativeProducts": [],
            "suggested_custom_build": (
                {"productSlug": rb["productSlug"], "componentCodes": rb["componentCodes"]}
                if rb
                else None
            ),
            "recommendedBuilds": opt.get("builds", []),
            "bundleResult": None,
        }

    # 9. General unknown greeting / zero context
    if intent == "unknown" and not state["category_slug"] and not state["game_genres"] and state["budget_vnd"] <= 0:
        return {
            "intent": "unknown",
            "modelVersion": MODEL_VERSION,
            "catalogVersion": catalog_version,
            "reply": (
                "Chào bạn! Bạn có thể mô tả tự nhiên nhu cầu của mình, ví dụ: "
                "\"Chuột ôm tay dưới 700k để làm việc\", \"Bàn phím gõ êm cho văn phòng\" "
                "hoặc \"Bộ setup 5 triệu chơi Valorant gồm phím, chuột và tai nghe\"."
            ),
            "received_message": message,
            "followUpQuestion": "Bạn đang tìm loại thiết bị nào trước tiên?",
            "extractedCriteria": {},
            "suggested_slugs": [],
            "recommendedProducts": [],
            "alternativeProducts": [],
            "suggested_custom_build": None,
            "bundleResult": None,
        }

    # 10. Product recommendation using full merged multi-turn context
    rec = recommend_gear_hybrid(
        index,
        catalog_version=catalog_version,
        game_genres=state["game_genres"],
        grip_style=state["grip_style"],
        sound_preference=state["sound_preference"],
        budget_vnd=state["budget_vnd"],
        category_slug=state["category_slug"],
        preferred_color=state["preferred_color"],
        free_text=" ".join(state["free_text_parts"]),
        extra_prefs=merged_prefs,
        user_profile=user_profile,
        limit=3,
    )

    follow_up = generate_clarifying_question(
        category_slug=state["category_slug"],
        game_genres=state["game_genres"],
        grip_style=state["grip_style"],
        sound_preference=state["sound_preference"],
        budget_vnd=state["budget_vnd"],
        budget_unlimited=state["budget_unlimited"],
    )

    reply = rec["summaryReason"]
    if follow_up and rec["resultStatus"] == "ok":
        reply = f"{reply} Để lọc sát hơn nữa: {follow_up}"

    return {
        "intent": intent,
        "isFallback": False,
        "modelVersion": MODEL_VERSION,
        "catalogVersion": catalog_version,
        "resultStatus": rec["resultStatus"],
        "recommendationId": rec["recommendationId"],
        "reply": reply,
        "received_message": message,
        "followUpQuestion": follow_up,
        "extractedCriteria": _clean_criteria_summary(state),
        "suggested_slugs": [p["slug"] for p in rec["recommendedProducts"]],
        "recommendedProducts": rec["recommendedProducts"],
        "alternativeProducts": rec["alternativeProducts"],
        "suggested_custom_build": rec["suggestedCustomBuild"],
        "recommendedBuilds": rec.get("recommendedBuilds", []),
        "suggestedAdjustments": rec.get("suggestedAdjustments", []),
        "bundleResult": None,
    }


def _clean_criteria_summary(state: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    if state["category_slug"]:
        out["categorySlug"] = state["category_slug"]
    elif state["explicit_categories"]:
        out["categories"] = state["explicit_categories"]
    if state["game_genres"]:
        out["gameGenres"] = state["game_genres"]
    if state["grip_style"]:
        out["gripStyle"] = state["grip_style"]
    if state["sound_preference"]:
        out["soundPreference"] = state["sound_preference"]
    if state["preferred_color"]:
        out["preferredColor"] = state["preferred_color"]
    if state["budget_unlimited"]:
        out["budgetUnlimited"] = True
    elif state["budget_vnd"] > 0:
        out["budgetVnd"] = state["budget_vnd"]
    if state["negations"]:
        out["negations"] = state["negations"]
    return out
