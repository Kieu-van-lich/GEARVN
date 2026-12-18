"""
Constraint-based Studio 3D Build Optimizer (Beam Search with bidirectional compatibility
pruning, locked component preservation, exact pricing = basePrice + sum(priceDelta),
stock validation, 6 optimization modes, and up to 3 distinct valid builds).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Sequence

from app.catalog.models import CatalogItemRecord, CustomGroupRecord, CustomOptionRecord
from app.nlp.vietnamese import normalize_vi_text

VALID_MODES = {"balanced", "budget", "performance", "sound", "aesthetic", "preserve"}

COLOR_KEYWORDS: dict[str, tuple[str, ...]] = {
    "white": ("white", "trang", "ewhite", "chalk", "alabaster"),
    "black": ("black", "den", "obsidian", "carbon", "stealth", "graphite", "dark"),
    "silver": ("silver", "bac", "titan", "titanium", "raw", "frost", "slate"),
    "blue": ("blue", "cobalt", "navy", "xanh"),
    "red": ("red", "vermilion", "do", "chu sa"),
    "green": ("green", "sage", "ngoc"),
    "gold": ("gold", "brass", "dong", "champagne", "vang"),
}


@dataclass(frozen=True)
class BuildCandidate:
    tier: str  # "budget" | "recommended" | "upgrade"
    label: str
    product_slug: str
    component_codes: tuple[str, ...]
    changed_codes: tuple[str, ...]
    base_price: int
    components_total: int
    total_price: int
    price_delta_from_current: int | None
    budget_status: str  # "within_budget" | "exceeded" | "no_budget"
    budget_difference: int
    compatible: bool
    in_stock: bool
    score: float
    reasons: tuple[str, ...]
    tradeoffs: tuple[str, ...]
    bom_summary: tuple[dict[str, Any], ...]


def _build_incompat_map(product: CatalogItemRecord) -> dict[str, set[str]]:
    """Builds bidirectional incompatibility lookup from real component metadata."""
    incompat: dict[str, set[str]] = {}
    for grp in product.custom_groups:
        for opt in grp.options:
            c_low = opt.code.lower()
            for other in opt.incompatible_with:
                o_low = other.lower()
                incompat.setdefault(c_low, set()).add(o_low)
                incompat.setdefault(o_low, set()).add(c_low)
    return incompat


def _is_compatible(code: str, chosen_low: set[str], incompat_map: dict[str, set[str]]) -> bool:
    conflicts = incompat_map.get(code.lower())
    if not conflicts:
        return True
    return not bool(conflicts & chosen_low)


def _color_matches(opt: CustomOptionRecord, preferred_color: str | None) -> bool:
    if not preferred_color:
        return False
    kws = COLOR_KEYWORDS.get(preferred_color.strip().lower(), (preferred_color.strip().lower(),))
    name_norm = normalize_vi_text(opt.name)
    code_norm = opt.code.lower()
    return any(kw in name_norm or kw in code_norm for kw in kws)


def _score_option(
    group: CustomGroupRecord,
    opt: CustomOptionRecord,
    mode: str,
    sound_pref: str | None,
    genres_low: set[str],
    grip_low: str | None,
    preferred_color: str | None,
    current_codes_low: set[str],
    min_delta_in_group: int,
    max_delta_in_group: int,
) -> float:
    score = 0.0
    name_norm = normalize_vi_text(opt.name)
    opt_sound = (opt.sound_profile or "").strip().lower()
    delta_span = max(1, max_delta_in_group - min_delta_in_group)
    norm_cost = (opt.price_delta - min_delta_in_group) / delta_span  # 0 = cheapest, 1 = priciest

    # 1. Sound profile alignment (keyboard switch/plate & headphone earpad)
    if sound_pref:
        sp = sound_pref.strip().lower()
        if opt_sound == sp:
            score += 4.2 if mode == "sound" else 3.0
        elif sp == "silent" and opt_sound in {"creamy", "balanced"} and group.group_key in {"plate", "switchType"}:
            # Closest damped alternative when product has no dedicated silent option (e.g. K-65 HE)
            score += 1.4
        elif sp == "thock" and opt_sound in {"balanced", "warm"}:
            score += 0.7
        elif sp == "creamy" and opt_sound in {"balanced", "thock"}:
            score += 0.6

    # 2. Usage / Performance alignment
    is_fps = bool(genres_low & {"fps", "valorant", "cs2", "apex", "esports", "shooter"})
    is_audio = bool(genres_low & {"audio", "mastering", "studio", "music", "hifi"})
    is_work = bool(genres_low & {"work", "office", "code", "programming", "study"})

    perf_w = 1.6 if mode == "performance" else 1.0
    if is_fps:
        if opt.pbr_material.get("pollingRate") == 8000 or "8000" in name_norm or "8k" in name_norm:
            score += 2.6 * perf_w
        if "jade" in name_norm or "carbon fiber" in name_norm or "rapid trigger" in name_norm:
            score += 2.0 * perf_w
        if "glass" in name_norm or opt.pbr_material.get("feet") == "glass":
            score += 1.2 * perf_w
        if grip_low in {"claw", "fingertip"} and ("magie" in name_norm or "carbon" in name_norm):
            score += 0.8
    if is_audio:
        if "xlr" in name_norm or "balanced" in name_norm:
            score += 2.4 * perf_w
        if opt_sound in {"analytical", "neutral"}:
            score += 2.2 * perf_w
        if "raw" in name_norm or "satin" in name_norm or "champagne" in name_norm:
            score += 0.8
    if is_work:
        if opt_sound in {"silent", "creamy", "balanced"}:
            score += 1.4
        if "fr4" in name_norm or "polycarbonate" in name_norm:
            score += 0.8

    # 3. Color / Aesthetic preference
    if preferred_color and _color_matches(opt, preferred_color):
        score += 3.0 if mode == "aesthetic" else 1.5

    # 4. Preserve user's current selections when requested
    if opt.code.lower() in current_codes_low:
        score += 3.2 if mode == "preserve" else 0.35

    # 5. Cost curve per optimization mode
    if mode == "budget":
        score += (1.0 - norm_cost) * 3.0
    elif mode == "performance":
        score += norm_cost * 0.8
    else:  # balanced / sound / aesthetic / preserve
        score += (1.0 - norm_cost) * 0.65

    return score


def _beam_search_build(
    product: CatalogItemRecord,
    required_groups: list[CustomGroupRecord],
    incompat_map: dict[str, set[str]],
    locked_by_group: dict[str, CustomOptionRecord],
    mode: str,
    budget_vnd: int,
    sound_pref: str | None,
    genres_low: set[str],
    grip_low: str | None,
    preferred_color: str | None,
    current_codes_low: set[str],
    enforce_budget: bool,
    beam_width: int = 128,
) -> tuple[list[tuple[CustomGroupRecord, CustomOptionRecord]], float, int] | None:
    """
    Beam search with exact lower-bound price pruning across required component groups.
    Guarantees bidirectional compatibility, stock > 0 (when available), and total_price <= budget_vnd.
    """
    # Precompute minimum remaining price from each group onward for exact branch-and-bound pruning
    group_candidates: list[tuple[CustomGroupRecord, list[CustomOptionRecord]]] = []
    for grp in required_groups:
        if grp.group_key in locked_by_group:
            opts = [locked_by_group[grp.group_key]]
        else:
            opts = [o for o in grp.options if o.is_active and o.stock_qty > 0]
            if not opts:
                opts = [o for o in grp.options if o.is_active]
        if not opts:
            return None
        group_candidates.append((grp, opts))

    min_suffix = [0] * (len(group_candidates) + 1)
    for i in range(len(group_candidates) - 1, -1, -1):
        _, opts = group_candidates[i]
        min_suffix[i] = min_suffix[i + 1] + min(o.price_delta for o in opts)

    # Beam state: (score, total_price, chosen_pairs)
    beam: list[tuple[float, int, list[tuple[CustomGroupRecord, CustomOptionRecord]]]] = [
        (0.0, product.base_price, [])
    ]

    for idx, (grp, opts) in enumerate(group_candidates):
        min_d = min(o.price_delta for o in opts)
        max_d = max(o.price_delta for o in opts)
        next_beam: list[tuple[float, int, list[tuple[CustomGroupRecord, CustomOptionRecord]]]] = []

        for cur_score, cur_price, chosen in beam:
            chosen_low = {c.code.lower() for _, c in chosen}
            for opt in opts:
                if not _is_compatible(opt.code, chosen_low, incompat_map):
                    continue
                new_price = cur_price + opt.price_delta
                if enforce_budget and budget_vnd > 0 and (new_price + min_suffix[idx + 1]) > budget_vnd:
                    continue
                opt_score = _score_option(
                    grp,
                    opt,
                    mode,
                    sound_pref,
                    genres_low,
                    grip_low,
                    preferred_color,
                    current_codes_low,
                    min_d,
                    max_d,
                )
                next_beam.append((cur_score + opt_score, new_price, [*chosen, (grp, opt)]))

        if not next_beam:
            return None

        # Keep top `beam_width` states; deterministic tie-break by lower price then codes
        next_beam.sort(
            key=lambda st: (
                round(st[0], 6),
                -st[1] if mode == "budget" else 0,
                tuple(c.code for _, c in st[2]),
            ),
            reverse=True,
        )
        beam = next_beam[:beam_width]

    best_score, best_price, best_pairs = beam[0]
    return best_pairs, best_score, best_price


def _summarize_build(
    product: CatalogItemRecord,
    pairs: list[tuple[CustomGroupRecord, CustomOptionRecord]],
    tier: str,
    label: str,
    score: float,
    budget_vnd: int,
    sound_pref: str | None,
    genres_low: set[str],
    current_codes_low: set[str],
    current_total_price: int | None,
    locked_codes_low: set[str],
) -> BuildCandidate:
    codes = tuple(opt.code for _, opt in pairs)
    changed = tuple(opt.code for _, opt in pairs if current_codes_low and opt.code.lower() not in current_codes_low)
    components_total = sum(opt.price_delta for _, opt in pairs)
    total_price = product.base_price + components_total
    in_stock = all(opt.stock_qty > 0 for _, opt in pairs)

    if budget_vnd > 0:
        diff = total_price - budget_vnd
        budget_status = "within_budget" if diff <= 0 else "exceeded"
    else:
        diff = 0
        budget_status = "no_budget"

    reasons: list[str] = []
    tradeoffs: list[str] = []

    matched_sound_opts = [
        opt for _, opt in pairs if sound_pref and (opt.sound_profile or "").lower() == sound_pref.lower()
    ]
    if sound_pref:
        if matched_sound_opts:
            names = ", ".join(o.name for o in matched_sound_opts[:2])
            reasons.append(f"Chọn {names} khớp trực tiếp chất âm {sound_pref}.")
        else:
            # Transparently explain physical catalog limitation (e.g. K-65 HE has no dedicated silent switch)
            tradeoffs.append(
                f"{product.name} hiện không có switch chuyên biệt cho chất âm '{sound_pref}' trong kho linh kiện; "
                f"cấu hình chọn tổ hợp êm và cân bằng nhất hiện có."
            )

    if genres_low & {"fps", "valorant", "cs2", "apex", "esports"}:
        perf_opts = [
            opt.name for _, opt in pairs
            if "8000" in opt.name.lower() or "8k" in opt.name.lower() or "rapid trigger" in opt.name.lower() or "carbon" in opt.name.lower()
        ]
        if perf_opts:
            reasons.append(f"Ưu tiên phản hồi thi đấu FPS với {perf_opts[0]}.")

    if genres_low & {"audio", "mastering", "studio"}:
        aud_opts = [opt.name for _, opt in pairs if "xlr" in opt.name.lower() or "trung lập" in opt.name.lower() or "alcantara" in opt.name.lower()]
        if aud_opts:
            reasons.append(f"Tối ưu độ chi tiết kiểm âm với {aud_opts[0]}.")

    if locked_codes_low:
        reasons.append(f"Giữ nguyên {len(locked_codes_low)} linh kiện bạn đã khóa.")

    if budget_status == "within_budget" and budget_vnd > 0:
        remain = budget_vnd - total_price
        reasons.append(
            f"Tổng giá {total_price:,} ₫ nằm gọn trong ngân sách (còn dư {remain:,} ₫).".replace(",", ".")
        )
    elif budget_status == "exceeded":
        tradeoffs.append(
            f"Tổng giá vượt ngân sách {diff:,} ₫ (tổng {total_price:,} ₫).".replace(",", ".")
        )

    if not in_stock:
        tradeoffs.append("Một số linh kiện trong phương án này hiện tạm hết hàng.")

    if not reasons:
        reasons.append(f"Tổ hợp linh kiện tương thích hoàn chỉnh cho {product.name}.")

    bom_summary = tuple(
        {
            "groupKey": grp.group_key,
            "groupLabel": grp.label,
            "componentCode": opt.code,
            "componentName": opt.name,
            "priceDelta": opt.price_delta,
            "stockQty": opt.stock_qty,
            "soundProfile": opt.sound_profile,
        }
        for grp, opt in pairs
    )

    delta_from_cur = (total_price - current_total_price) if current_total_price is not None else None

    return BuildCandidate(
        tier=tier,
        label=label,
        product_slug=product.slug,
        component_codes=codes,
        changed_codes=changed,
        base_price=product.base_price,
        components_total=components_total,
        total_price=total_price,
        price_delta_from_current=delta_from_cur,
        budget_status=budget_status,
        budget_difference=diff,
        compatible=True,
        in_stock=in_stock,
        score=round(score, 3),
        reasons=tuple(reasons[:4]),
        tradeoffs=tuple(tradeoffs[:3]),
        bom_summary=bom_summary,
    )


def optimize_3d_builds(
    product: CatalogItemRecord | None,
    *,
    requested_slug: str,
    sound_preference: str | None = None,
    game_genres: Sequence[str] | None = None,
    grip_style: str | None = None,
    budget_vnd: int = 0,
    preferred_color: str | None = None,
    selected_component_codes: Sequence[str] | None = None,
    locked_component_codes: Sequence[str] | None = None,
    optimization_mode: str = "balanced",
    preserve_selected_components: bool = False,
) -> dict[str, Any]:
    """
    Runs constraint-based 3D build optimization strictly scoped to `product`.
    NEVER substitutes a different product when `product` is missing or non-customizable.
    """
    if product is None or not product.is_active:
        return {
            "status": "unsupported",
            "isFallback": False,
            "productSlug": requested_slug,
            "compatible": False,
            "summaryReason": f"Không tìm thấy sản phẩm '{requested_slug}' đang mở bán trong hệ thống.",
            "recommendedBuild": None,
            "builds": [],
            "upgradeBuild": None,
            "minRequiredBudget": None,
            "conflictingComponentCodes": [],
        }

    if not product.has_active_customizer:
        return {
            "status": "unsupported",
            "isFallback": False,
            "productSlug": product.slug,
            "productName": product.name,
            "compatible": False,
            "summaryReason": f"{product.name} hiện không hỗ trợ tùy chỉnh linh kiện trong Studio 3D.",
            "recommendedBuild": None,
            "builds": [],
            "upgradeBuild": None,
            "minRequiredBudget": None,
            "conflictingComponentCodes": [],
        }

    mode = (optimization_mode or "balanced").strip().lower()
    if mode not in VALID_MODES:
        mode = "balanced"
    if preserve_selected_components and mode == "balanced" and selected_component_codes:
        mode = "preserve"

    incompat_map = _build_incompat_map(product)
    required_groups = [g for g in sorted(product.custom_groups, key=lambda x: x.sort_order) if g.is_required]

    # Map all valid active options belonging strictly to THIS product
    code_to_pair: dict[str, tuple[CustomGroupRecord, CustomOptionRecord]] = {}
    for grp in product.custom_groups:
        for opt in grp.options:
            if opt.is_active:
                code_to_pair[opt.code.lower()] = (grp, opt)

    # Validate locked component codes belong to THIS product and do not conflict with each other
    locked_by_group: dict[str, CustomOptionRecord] = {}
    locked_low: set[str] = set()
    invalid_locked: list[str] = []
    for raw_code in (locked_component_codes or []):
        low = raw_code.strip().lower()
        if not low:
            continue
        pair = code_to_pair.get(low)
        if pair is None:
            invalid_locked.append(raw_code)
            continue
        grp, opt = pair
        if grp.group_key in locked_by_group and locked_by_group[grp.group_key].code.lower() != low:
            prev_opt = locked_by_group[grp.group_key]
            return {
                "status": "incompatible_locks",
                "isFallback": False,
                "productSlug": product.slug,
                "productName": product.name,
                "compatible": False,
                "summaryReason": (
                    f"Bạn đang khóa 2 linh kiện trong cùng nhóm '{grp.label}': "
                    f"'{prev_opt.name}' và '{opt.name}'. Vui lòng mở khóa một trong hai."
                ),
                "recommendedBuild": None,
                "builds": [],
                "upgradeBuild": None,
                "minRequiredBudget": product.min_required_custom_build_price(),
                "conflictingComponentCodes": [prev_opt.code, opt.code],
            }
        if not _is_compatible(opt.code, locked_low, incompat_map):
            conflicts_with = sorted(incompat_map.get(low, set()) & locked_low)
            conflict_names = [code_to_pair[c][1].name for c in conflicts_with if c in code_to_pair]
            return {
                "status": "incompatible_locks",
                "isFallback": False,
                "productSlug": product.slug,
                "productName": product.name,
                "compatible": False,
                "summaryReason": (
                    f"Linh kiện bạn đã khóa '{opt.name}' xung đột với "
                    f"{', '.join(conflict_names) if conflict_names else 'linh kiện khóa khác'}. "
                    "Vui lòng mở khóa một trong các linh kiện này."
                ),
                "recommendedBuild": None,
                "builds": [],
                "upgradeBuild": None,
                "minRequiredBudget": product.min_required_custom_build_price(),
                "conflictingComponentCodes": [*conflicts_with, opt.code],
            }
        locked_by_group[grp.group_key] = opt
        locked_low.add(low)

    if invalid_locked:
        return {
            "status": "invalid_component",
            "productSlug": product.slug,
            "productName": product.name,
            "compatible": False,
            "summaryReason": f"Linh kiện đã khóa không thuộc {product.name}: {', '.join(invalid_locked)}.",
            "recommendedBuild": None,
            "builds": [],
            "upgradeBuild": None,
            "minRequiredBudget": product.min_required_custom_build_price(),
        }

    # Compute current user total price for diff comparison
    current_low: set[str] = set()
    current_total: int | None = None
    if selected_component_codes:
        cur_sum = product.base_price
        valid_cur = 0
        for rc in selected_component_codes:
            p = code_to_pair.get(rc.strip().lower())
            if p:
                current_low.add(p[1].code.lower())
                cur_sum += p[1].price_delta
                valid_cur += 1
        if valid_cur > 0:
            current_total = cur_sum

    is_keyboard_product = (
        product.category_slug == "ban-phim-co"
        or "KEYBOARD" in (product.model_3d_type or "").upper()
    )
    genres_low = {g.strip().lower() for g in (game_genres or []) if g and g.strip()}
    grip_low = grip_style.strip().lower() if (grip_style and grip_style.strip() and not is_keyboard_product) else None
    # Never apply keyboard switch sound preference to headphones or mice (BUG 11 fix!)
    sound_low = sound_preference.strip().lower() if (sound_preference and sound_preference.strip() and is_keyboard_product) else None

    # First find absolute minimum valid build (respecting locked components & compatibility)
    min_valid_res = _beam_search_build(
        product, required_groups, incompat_map, locked_by_group,
        mode="budget", budget_vnd=0, sound_pref=None, genres_low=set(),
        grip_low=None, preferred_color=None, current_codes_low=set(),
        enforce_budget=False,
    )
    if min_valid_res is None:
        return {
            "status": "no_valid_build",
            "productSlug": product.slug,
            "productName": product.name,
            "compatible": False,
            "summaryReason": f"Không tìm thấy tổ hợp linh kiện tương thích hợp lệ cho {product.name} với các linh kiện đang khóa.",
            "recommendedBuild": None,
            "builds": [],
            "upgradeBuild": None,
            "minRequiredBudget": None,
        }

    min_pairs, min_score, min_price = min_valid_res

    # Check if budget is strictly below minimum valid custom build price
    if budget_vnd > 0 and min_price > budget_vnd:
        upgrade_cand = _summarize_build(
            product, min_pairs, "upgrade", "Phương án tối thiểu hợp lệ (vượt ngân sách)",
            min_score, budget_vnd, sound_low, genres_low, current_low, current_total, locked_low,
        )
        return {
            "status": "budget_exceeded",
            "isFallback": False,
            "productSlug": product.slug,
            "productName": product.name,
            "compatible": True,
            "summaryReason": (
                f"Ngân sách {budget_vnd:,} ₫ chưa đủ cho cấu hình hoàn chỉnh của {product.name}. "
                f"Tổng giá tối thiểu gồm đủ linh kiện bắt buộc là {min_price:,} ₫ "
                f"(vượt {min_price - budget_vnd:,} ₫)."
            ).replace(",", "."),
            "recommendedBuild": None,
            "builds": [],
            "upgradeBuild": _candidate_to_dict(upgrade_cand),
            "minRequiredBudget": min_price,
            "conflictingComponentCodes": [],
        }

    # Build up to 3 distinct valid options:
    # 1. Recommended (requested mode, strictly <= budget_vnd)
    # 2. Budget-saving (mode="budget", strictly <= budget_vnd)
    # 3. Upgrade (mode="performance"/"sound" — within budget if possible, or optional clearly-marked upgrade)
    builds: list[BuildCandidate] = []
    seen_code_sets: set[tuple[str, ...]] = set()

    primary_res = _beam_search_build(
        product, required_groups, incompat_map, locked_by_group,
        mode=mode, budget_vnd=budget_vnd, sound_pref=sound_low, genres_low=genres_low,
        grip_low=grip_low, preferred_color=preferred_color, current_codes_low=current_low,
        enforce_budget=True,
    )
    if primary_res is not None:
        p_pairs, p_score, _ = primary_res
        cand = _summarize_build(
            product, p_pairs, "recommended", "Phương án phù hợp nhất",
            p_score, budget_vnd, sound_low, genres_low, current_low, current_total, locked_low,
        )
        builds.append(cand)
        seen_code_sets.add(cand.component_codes)

    budget_res = _beam_search_build(
        product, required_groups, incompat_map, locked_by_group,
        mode="budget", budget_vnd=budget_vnd, sound_pref=sound_low, genres_low=genres_low,
        grip_low=grip_low, preferred_color=preferred_color, current_codes_low=current_low,
        enforce_budget=True,
    )
    if budget_res is not None:
        b_pairs, b_score, _ = budget_res
        b_cand = _summarize_build(
            product, b_pairs, "budget", "Phương án tiết kiệm",
            b_score, budget_vnd, sound_low, genres_low, current_low, current_total, locked_low,
        )
        if b_cand.component_codes not in seen_code_sets:
            builds.append(b_cand)
            seen_code_sets.add(b_cand.component_codes)

    # Upgrade option: try performance/sound unconstrained to offer a clear premium alternative
    upgrade_mode = "sound" if (sound_low and mode != "sound") else "performance"
    upg_res = _beam_search_build(
        product, required_groups, incompat_map, locked_by_group,
        mode=upgrade_mode, budget_vnd=0, sound_pref=sound_low, genres_low=genres_low,
        grip_low=grip_low, preferred_color=preferred_color, current_codes_low=current_low,
        enforce_budget=False,
    )
    upgrade_outside_budget: BuildCandidate | None = None
    if upg_res is not None:
        u_pairs, u_score, u_price = upg_res
        u_label = (
            "Phương án nâng cấp (tùy chọn vượt ngân sách)"
            if (budget_vnd > 0 and u_price > budget_vnd)
            else "Phương án nâng cấp"
        )
        u_cand = _summarize_build(
            product, u_pairs, "upgrade", u_label,
            u_score, budget_vnd, sound_low, genres_low, current_low, current_total, locked_low,
        )
        if u_cand.component_codes not in seen_code_sets:
            if budget_vnd > 0 and u_price > budget_vnd:
                upgrade_outside_budget = u_cand
            else:
                builds.append(u_cand)
                seen_code_sets.add(u_cand.component_codes)

    primary = builds[0] if builds else None
    summary = (
        f"Đã tối ưu cấu hình {product.name} ({primary.total_price:,} ₫, tương thích 100%).".replace(",", ".")
        if primary
        else f"Không tìm thấy cấu hình hợp lệ cho {product.name}."
    )
    if primary and primary.tradeoffs:
        summary += " " + primary.tradeoffs[0]

    return {
        "status": "ok" if primary else "no_valid_build",
        "isFallback": False,
        "productSlug": product.slug,
        "productName": product.name,
        "compatible": True,
        "summaryReason": summary,
        "recommendedBuild": _candidate_to_dict(primary) if primary else None,
        "builds": [_candidate_to_dict(b) for b in builds],
        "upgradeBuild": _candidate_to_dict(upgrade_outside_budget) if upgrade_outside_budget else None,
        "minRequiredBudget": min_price,
        "conflictingComponentCodes": [],
    }


def _candidate_to_dict(c: BuildCandidate) -> dict[str, Any]:
    return {
        "tier": c.tier,
        "label": c.label,
        "productSlug": c.product_slug,
        "componentCodes": list(c.component_codes),
        "changedComponentCodes": list(c.changed_codes),
        "basePrice": c.base_price,
        "componentsTotal": c.components_total,
        "configurationTotal": c.total_price,
        "priceDeltaFromCurrent": c.price_delta_from_current,
        "budgetStatus": c.budget_status,
        "budgetDifference": c.budget_difference,
        "compatible": c.compatible,
        "inStock": c.in_stock,
        "reasons": list(c.reasons),
        "tradeoffs": list(c.tradeoffs),
        "bomItems": list(c.bom_summary),
    }
