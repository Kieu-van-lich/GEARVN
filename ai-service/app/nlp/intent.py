"""
12-intent Vietnamese classifier and single high-value clarifying question generator.
Never re-asks information the user has already provided.
"""
from __future__ import annotations

import re

from app.nlp.budget_parser import ParsedBudget
from app.nlp.vietnamese import ExtractedPreferences

INTENTS = (
    "recommend_product",
    "recommend_similar",
    "recommend_bundle",
    "compare_products",
    "suggest_3d_build",
    "optimize_budget",
    "explain_recommendation",
    "change_preference",
    "ask_product_specifications",
    "ask_compatibility",
    "book_showroom",
    "unknown",
)


def classify_intent(
    prefs: ExtractedPreferences,
    budget: ParsedBudget,
    has_prior_context: bool = False,
) -> str:
    norm = prefs.normalized_text
    if not norm:
        return "unknown"

    # Explicit reset / change preference
    if re.search(r"\b(bat dau lai|xoa het|reset|tu van lai)\b", norm):
        return "change_preference"

    if re.search(r"\b(dat lich|showroom|trai nghiem truc tiep|den cua hang|thu tai cua hang)\b", norm):
        return "book_showroom"

    if re.search(r"\b(tuong thich|xung dot|co gan duoc|co lap duoc|hop voi plate|hop voi case)\b", norm):
        return "ask_compatibility"

    if re.search(r"\b(so sanh|khac nhau|nen chon .* hay|giua .* va)\b", norm):
        return "compare_products"

    if re.search(r"\b(tuong tu|giong mau|thay the cho)\b", norm):
        return "recommend_similar"

    if re.search(r"\b(bo setup|ca bo|combo|full set|trọn bo|tron bo)\b", norm) or len(prefs.explicit_categories) >= 2:
        return "recommend_bundle"

    if re.search(r"\b(studio 3d|custom 3d|phoi linh kien|build 3d|cau hinh 3d|build phim|phoi mau)\b", norm):
        return "suggest_3d_build"

    if re.search(r"\b(tai sao|vi sao|giai thich|ly do)\b", norm) and has_prior_context:
        return "explain_recommendation"

    if re.search(r"\b(thong so|spec|nang bao nhieu|pin bao lau|cam bien|driver|switch gi)\b", norm):
        return "ask_product_specifications"

    if re.search(r"\b(tiet kiem hon|re hon|giam ngan sach|tang ngan sach|toi uu gia)\b", norm):
        return "optimize_budget"

    if has_prior_context and re.search(r"\b(doi sang|chuyen sang|bo tieu chi|xoa tieu chi|them tieu chi|doi mau|khong can)\b", norm):
        return "change_preference"

    if (
        prefs.category_slug
        or prefs.explicit_categories
        or prefs.game_genres
        or prefs.grip_style
        or prefs.sound_preference
        or budget.mode != "none"
        or prefs.product_slug_mentions
        or re.search(r"\b(tu van|goi y|mua|tim|can|chon)\b", norm)
    ):
        return "recommend_product"

    return "unknown"


def generate_clarifying_question(
    category_slug: str | None,
    game_genres: list[str],
    grip_style: str | None,
    sound_preference: str | None,
    budget_vnd: int,
    budget_unlimited: bool = False,
) -> str | None:
    """
    Returns ONE concise, high-information clarifying question for the highest-impact
    missing dimension, NEVER asking about something already provided.
    """
    if not category_slug:
        return "Bạn đang tìm bàn phím, chuột, tai nghe, lót chuột, giá đỡ laptop hay tư vấn cả bộ setup?"

    if category_slug == "chuot-gaming":
        if not grip_style:
            return "Bạn thường ôm trọn chuột bằng lòng bàn tay (Palm), co các ngón tay (Claw) hay chỉ chạm bằng đầu ngón (Fingertip)?"
        if not game_genres:
            return "Bạn dùng chuột chủ yếu cho FPS (Valorant/CS2), MOBA hay làm việc cả ngày?"
        if budget_vnd <= 0 and not budget_unlimited:
            return "Ngân sách tối đa bạn dự kiến cho chuột là khoảng bao nhiêu?"
        return None

    if category_slug == "ban-phim-co":
        if not game_genres:
            return "Bạn chủ yếu dùng bàn phím để chơi game FPS/Esports hay làm việc, lập trình hằng ngày?"
        if not sound_preference:
            return "Bạn thích cảm giác gõ êm yên tĩnh, trầm ấm (Thock), mượt tròn (Creamy) hay đanh sắc nét (Clack)?"
        if budget_vnd <= 0 and not budget_unlimited:
            return "Ngân sách tối đa cho bàn phím (kể cả linh kiện custom nếu có) là bao nhiêu?"
        return None

    if category_slug == "tai-nghe":
        if not game_genres:
            return "Bạn ưu tiên tai nghe để nghe tiếng bước chân FPS, kiểm âm/nghe nhạc hay cách âm học online?"
        if budget_vnd <= 0 and not budget_unlimited:
            return "Bạn dự kiến ngân sách tối đa khoảng bao nhiêu cho tai nghe?"
        return None

    if category_slug == "lot-chuot":
        if not game_genres:
            return "Bạn thích lót chuột thiên kiểm soát điểm dừng (Control) hay lướt nhanh siêu mượt (Speed)?"
        return None

    if category_slug == "gia-do-laptop":
        if not game_genres:
            return "Bạn cần giá đỡ cố định chắc chắn trên bàn làm việc hay loại gấp gọn mang đi học hằng ngày?"
        return None

    if budget_vnd <= 0 and not budget_unlimited:
        return "Bạn dự kiến ngân sách tối đa khoảng bao nhiêu cho sản phẩm này?"
    return None
