"""
Real-data Feature Engineering across categories.
Strictly extracts ONLY attributes actually present in verified catalog data;
missing fields stay None ("unknown") — NEVER fabricates product specs.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from app.catalog.models import CatalogItemRecord
from app.nlp.vietnamese import normalize_vi_text


@dataclass(frozen=True)
class ProductFeatures:
    slug: str
    category_slug: str
    weight_g: float | None = None
    polling_rate_hz: int | None = None
    # Keyboard
    layout: str | None = None
    switch_type: str | None = None
    mount_style: str | None = None
    has_rapid_trigger: bool | None = None
    has_hotswap: bool | None = None
    is_wireless: bool | None = None
    supported_sound_profiles: tuple[str, ...] = ()
    # Mouse
    grip_shape: str | None = None  # "symmetric" | "ergonomic" | None
    battery_hours: int | None = None
    # Headphone
    acoustic_type: str | None = None  # "open-back" | "closed-back" | None
    driver_type: str | None = None
    has_passive_isolation: bool | None = None
    has_anc: bool | None = None  # Strictly False/None unless explicitly stated as ANC
    # Mousepad
    pad_surface: str | None = None  # "control" | "speed" | "balanced" | None
    # Laptop stand
    is_portable: bool | None = None
    # Generic / Colors
    available_colors: tuple[str, ...] = ()
    raw_spec_highlights: tuple[str, ...] = ()


def _parse_number(raw: Any) -> float | None:
    if raw is None:
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    m = re.search(r"(\d+(?:[.,]\d+)?)", str(raw))
    if not m:
        return None
    val_str = m.group(1).replace(",", ".")
    try:
        return float(val_str)
    except ValueError:
        return None


def _extract_hz(specs: dict[str, Any], text_norm: str) -> int | None:
    for key in ("pollingRate", "connection", "polling_rate"):
        raw = specs.get(key)
        if raw:
            s = str(raw).lower().replace(".", "").replace(",", "").replace(" ", "")
            m = re.search(r"(\d{3,5})hz", s)
            if m:
                return int(m.group(1))
    m2 = re.search(r"\b(8000|4000|2000|1000)hz\b", text_norm)
    return int(m2.group(1)) if m2 else None


def _extract_colors(item: CatalogItemRecord) -> tuple[str, ...]:
    blob = " ".join(
        [v.name for v in item.variants if v.is_active]
        + [o.name for g in item.custom_groups for o in g.options if o.is_active]
    )
    norm = normalize_vi_text(blob)
    found: list[str] = []
    checks = (
        ("white", r"\b(white|trang|ewhite|chalk|alabaster)\b"),
        ("black", r"\b(black|den|obsidian|carbon|stealth|graphite)\b"),
        ("silver", r"\b(silver|bac|titan|titanium|frost|raw|slate)\b"),
        ("blue", r"\b(blue|cobalt|navy|xanh)\b"),
        ("red", r"\b(red|vermilion|do|chu sa)\b"),
        ("green", r"\b(sage|green|ngoc)\b"),
    )
    for cname, pat in checks:
        if re.search(pat, norm):
            found.append(cname)
    return tuple(found)


def extract_product_features(item: CatalogItemRecord) -> ProductFeatures:
    specs = item.specs or {}
    text_norm = normalize_vi_text(
        f"{item.name} {item.short_desc} {item.description_md} "
        + " ".join(f"{k} {v}" for k, v in specs.items())
    )

    weight_g = _parse_number(specs.get("weightG") or specs.get("weight_g"))
    polling_hz = _extract_hz(specs, text_norm)

    # Keyboard features
    layout = str(specs.get("layout")).strip() if specs.get("layout") else None
    switch_type = str(specs.get("switchType")).strip() if specs.get("switchType") else None
    mount_style = str(specs.get("mount")).strip() if specs.get("mount") else None

    has_rapid_trigger: bool | None = None
    if item.category_slug == "ban-phim-co":
        if specs.get("rapidTrigger") or "hall effect" in text_norm or "rapid trigger" in text_norm:
            has_rapid_trigger = True
        elif switch_type:
            has_rapid_trigger = False

    has_hotswap: bool | None = None
    if specs.get("hotSwap") or "hot-swap" in text_norm or "hotswap" in text_norm:
        has_hotswap = True

    is_wireless: bool | None = None
    conn_text = normalize_vi_text(str(specs.get("connection", "")))
    if "tri-mode" in conn_text or "2.4ghz" in conn_text or "khong day" in text_norm or "wireless" in text_norm:
        is_wireless = True
    elif "co day" in conn_text or "wired" in conn_text:
        is_wireless = False

    # Sound profiles strictly from real active customizer components
    sound_profiles: list[str] = []
    for grp in item.custom_groups:
        for opt in grp.options:
            if opt.is_active and opt.sound_profile:
                sp = opt.sound_profile.strip().lower()
                if sp and sp not in sound_profiles:
                    sound_profiles.append(sp)

    # Mouse features
    grip_shape: str | None = None
    raw_grip = normalize_vi_text(str(specs.get("gripShape", "")))
    if "doi xung" in raw_grip or "symmetric" in raw_grip:
        grip_shape = "symmetric"
    elif "cong thai hoc" in raw_grip or "ergonomic" in raw_grip:
        grip_shape = "ergonomic"

    battery_hours: int | None = None
    if specs.get("battery"):
        m_bat = re.search(r"(\d+)\s*(?:gio|h\b)", normalize_vi_text(str(specs["battery"])))
        if m_bat:
            battery_hours = int(m_bat.group(1))

    # Headphone features
    acoustic_type: str | None = None
    raw_acoustic = normalize_vi_text(str(specs.get("acousticType", "")))
    if "open-back" in raw_acoustic or "open back" in raw_acoustic:
        acoustic_type = "open-back"
    elif "closed-back" in raw_acoustic or "closed back" in raw_acoustic:
        acoustic_type = "closed-back"

    driver_type = str(specs.get("driverType")).strip() if specs.get("driverType") else None

    has_passive_isolation: bool | None = None
    if specs.get("isolation") or acoustic_type == "closed-back" or "cach am" in text_norm:
        has_passive_isolation = True
    elif acoustic_type == "open-back":
        has_passive_isolation = False

    # Strictly NEVER assume ANC unless explicitly stated as active noise cancellation
    has_anc: bool | None = None
    if item.category_slug == "tai-nghe":
        has_anc = bool(re.search(r"\b(active noise|chong on chu dong)\b", text_norm) and "khong dung anc" not in text_norm)

    # Mousepad features
    pad_surface: str | None = None
    raw_surf = normalize_vi_text(str(specs.get("surface", "")))
    if "control" in raw_surf or "poron" in raw_surf:
        pad_surface = "control"
    elif "speed" in raw_surf or "kinh" in raw_surf or "glass" in raw_surf:
        pad_surface = "speed"
    elif "balanced" in raw_surf:
        pad_surface = "balanced"

    # Laptop stand portability
    is_portable: bool | None = None
    if item.category_slug == "gia-do-laptop":
        raw_mat = normalize_vi_text(str(specs.get("material", "")))
        if "gap gon" in raw_mat or "gap phang" in text_norm or (weight_g is not None and weight_g <= 280):
            is_portable = True
        else:
            is_portable = False

    # Build clean human-readable spec highlights strictly from actual specs
    highlights: list[str] = []
    if layout:
        highlights.append(f"Layout {layout}")
    if switch_type:
        highlights.append(f"Switch {switch_type}")
    if mount_style:
        highlights.append(mount_style)
    if weight_g is not None and item.category_slug in {"chuot-gaming", "gia-do-laptop"}:
        highlights.append(f"Trọng lượng {int(weight_g)}g")
    if polling_hz is not None:
        highlights.append(f"Polling rate {polling_hz:,} Hz".replace(",", "."))
    if specs.get("gripShape"):
        highlights.append(f"Dáng {specs['gripShape']}")
    if acoustic_type:
        highlights.append("Open-back" if acoustic_type == "open-back" else "Closed-back")
    if driver_type:
        highlights.append(f"Driver {driver_type}")
    if specs.get("isolation"):
        highlights.append(f"Cách âm {specs['isolation']}")
    if specs.get("surface"):
        highlights.append(f"Bề mặt {specs['surface']}")
    if specs.get("size"):
        highlights.append(f"Kích thước {specs['size']}")
    if specs.get("angle"):
        highlights.append(f"Chỉnh {specs['angle']}")
    if specs.get("maxLoad"):
        highlights.append(f"Tải trọng {specs['maxLoad']}")
    # For arbitrary dynamic categories, surface first 3 real specs directly
    if not highlights and specs:
        for k, v in list(specs.items())[:3]:
            if v is not None and str(v).strip():
                highlights.append(f"{k}: {v}")

    return ProductFeatures(
        slug=item.slug,
        category_slug=item.category_slug,
        weight_g=weight_g,
        polling_rate_hz=polling_hz,
        layout=layout,
        switch_type=switch_type,
        mount_style=mount_style,
        has_rapid_trigger=has_rapid_trigger,
        has_hotswap=has_hotswap,
        is_wireless=is_wireless,
        supported_sound_profiles=tuple(sound_profiles),
        grip_shape=grip_shape,
        battery_hours=battery_hours,
        acoustic_type=acoustic_type,
        driver_type=driver_type,
        has_passive_isolation=has_passive_isolation,
        has_anc=has_anc,
        pad_surface=pad_surface,
        is_portable=is_portable,
        available_colors=_extract_colors(item),
        raw_spec_highlights=tuple(highlights[:4]),
    )
