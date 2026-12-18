"""
Vietnamese text normalization, gaming-gear domain synonyms, negation extraction,
and technical token handling (preserving K-75/K75, 8000Hz, 49g, 75%, 30000 DPI).
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field


def strip_diacritics(text: str) -> str:
    """Strips Vietnamese diacritics including đ/Đ -> d."""
    if not text:
        return ""
    text = text.replace("đ", "d").replace("Đ", "D")
    decomposed = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def normalize_vi_text(text: str) -> str:
    """Lowercase, accent-insensitive, punctuation-cleaned text preserving hyphenated model codes."""
    if not text:
        return ""
    s = unicodedata.normalize("NFC", text).lower()
    s = strip_diacritics(s)
    # Canonicalize known hyphenated model tokens so K75 == K-75, ARC01 == ARC-01, K65 == K-65
    s = re.sub(r"\bk[\s\-]?75\b", "k75", s)
    s = re.sub(r"\bk[\s\-]?65\b", "k65", s)
    s = re.sub(r"\barc[\s\-]?01\b", "arc01", s)
    s = re.sub(r"\bm[\s\-]?1\s*pro\b", "m1pro", s)
    s = re.sub(r"\bm[\s\-]?2\s*ergo\b", "m2ergo", s)
    s = re.sub(r"\b8[\s,.]?000\s*hz\b", "8000hz", s)
    s = re.sub(r"\b4[\s,.]?000\s*hz\b", "4000hz", s)
    s = re.sub(r"\b8k\s*hz\b", "8000hz", s)
    s = re.sub(r"[^a-z0-9%\.\-\+\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


# Domain synonym phrases -> canonical semantic hints
SYNONYM_MAP: tuple[tuple[str, str], ...] = (
    ("chuot om tay", "palm ergonomic cong thai hoc"),
    ("om long ban tay", "palm ergonomic cong thai hoc"),
    ("chuot nhe de vay", "lightweight fps sieu nhe claw fingertip"),
    ("vay chuot nhanh", "lightweight fps sieu nhe 8000hz"),
    ("tay nho", "small_hand lightweight symmetric"),
    ("tay to", "large_hand palm ergonomic"),
    ("go em", "silent low_noise van phong"),
    ("khong lam phien dong nghiep", "silent low_noise van phong work"),
    ("khong on", "silent low_noise"),
    ("yen tinh", "silent low_noise"),
    ("am tram", "thock deep sound"),
    ("go danh", "clack crisp tactile"),
    ("go muot", "creamy smooth linear"),
    ("tron tieng", "creamy smooth"),
    ("nghe tieng chan", "fps imaging footstep"),
    ("tieng buoc chan", "fps imaging footstep"),
    ("thu am", "studio recording monitoring"),
    ("kiem am", "studio monitoring mastering audiophile"),
    ("code ca ngay", "work programming office typing"),
    ("lap trinh", "work programming office typing"),
    ("van phong", "work office typing"),
    ("hoc online", "study work isolation closed_back"),
    ("mang di hoc", "portable travel study lightweight fold"),
    ("di chuyen", "portable travel fold"),
    ("chong on chu dong", "anc_requested"),
    ("cach am", "passive_isolation closed_back"),
    ("tu tinh", "hall effect rapid trigger"),
    ("bat tat nhanh", "rapid trigger hall effect"),
)


@dataclass
class ExtractedPreferences:
    normalized_text: str
    category_slug: str | None = None
    explicit_categories: list[str] = field(default_factory=list)
    product_slug_mentions: list[str] = field(default_factory=list)
    game_genres: list[str] = field(default_factory=list)
    grip_style: str | None = None
    hand_size: str | None = None
    weight_preference: str | None = None  # "lightweight" | "balanced" | None
    sound_preference: str | None = None  # thock | clack | creamy | silent
    acoustic_type: str | None = None  # open-back | closed-back
    isolation_requested: bool = False
    anc_requested: bool = False
    pad_surface: str | None = None  # control | speed | balanced
    portability_requested: bool = False
    preferred_color: str | None = None
    rapid_trigger_requested: bool = False
    negations: list[str] = field(default_factory=list)
    expanded_query_tokens: list[str] = field(default_factory=list)


def extract_vi_preferences(
    text: str,
    dynamic_categories: dict[str, str] | None = None,
) -> ExtractedPreferences:
    """
    Extracts structured Vietnamese user intent/preferences from natural text,
    including negations and dynamic category names from the synced catalog.
    """
    norm = normalize_vi_text(text)
    prefs = ExtractedPreferences(normalized_text=norm)
    if not norm:
        return prefs

    # 1. Expand domain synonyms for TF-IDF query enrichment
    for phrase, expansion in SYNONYM_MAP:
        if phrase in norm:
            prefs.expanded_query_tokens.append(expansion)

    # 2. Negations (checked BEFORE positive triggers to avoid mis-extracting negated attrs)
    if re.search(r"\b(khong thich|tranh|khong muon|dung|ko thich)\s+(chuot\s+)?nang\b", norm):
        prefs.negations.append("avoid_heavyweight")
        prefs.weight_preference = "lightweight"
        prefs.expanded_query_tokens.append("sieu nhe lightweight <50g")
    if re.search(r"\b(khong can|khong thich|khong muon|tat|bo)\s+(den\s+)?rgb\b", norm):
        prefs.negations.append("no_rgb")
    if re.search(r"\b(khong thich|khong muon|tranh)\s+(on|tieng on|keu to|danh)\b", norm):
        prefs.negations.append("avoid_loud")
        prefs.sound_preference = "silent"
    if re.search(r"\b(khong can|khong muon)\s+day\b|\bkhong day\b|\bwireless\b", norm):
        prefs.expanded_query_tokens.append("wireless tri-mode 2.4ghz khong day")

    # 3. Categories (both built-in aliases and any dynamic categories from DB)
    cat_patterns: list[tuple[str, str]] = [
        ("ban-phim-co", r"\b(ban phim|ban phim co|phim co|keyboard|kit phim|\bphim\b(?=\s+(chuot|co|75|65|gaming|van phong|go|em|thock|clack|creamy|silent|choi)))"),
        ("chuot-gaming", r"\b(chuot|mouse|mice)\b"),
        ("tai-nghe", r"\b(tai nghe|headphone|headset|kiem am)\b"),
        ("lot-chuot", r"\b(lot chuot|mousepad|mouse pad|pad chuot|tham lot)\b"),
        ("gia-do-laptop", r"\b(gia do|de laptop|laptop stand|ke laptop|de tan nhiet)\b"),
    ]
    for slug, pattern in cat_patterns:
        if re.search(pattern, norm):
            # Avoid matching "chuot" inside "lot chuot" as chuot-gaming unless "chuot" appears separately
            if slug == "chuot-gaming":
                cleaned_no_pad = re.sub(r"\b(lot chuot|pad chuot|mousepad|mouse pad)\b", "", norm)
                if not re.search(r"\b(chuot|mouse|mice)\b", cleaned_no_pad):
                    continue
            if slug not in prefs.explicit_categories:
                prefs.explicit_categories.append(slug)

    # Dynamic categories from synced DB (e.g. "gang-tay-gaming" / "Găng tay Gaming")
    if dynamic_categories:
        for slug, name in dynamic_categories.items():
            if slug in prefs.explicit_categories:
                continue
            name_norm = normalize_vi_text(name)
            slug_norm = slug.replace("-", " ")
            # Match full category name or meaningful 2+ word phrase
            if (name_norm and name_norm in norm) or (slug_norm and slug_norm in norm):
                prefs.explicit_categories.append(slug)
            else:
                # Match distinctive leading noun (e.g. "gang tay")
                words = [w for w in name_norm.split() if w not in {"gaming", "pro", "gearvn", "phu", "kien"}]
                if words and " ".join(words) in norm:
                    prefs.explicit_categories.append(slug)

    if len(prefs.explicit_categories) == 1:
        prefs.category_slug = prefs.explicit_categories[0]

    # 4. Product slug mentions
    product_aliases = (
        ("gearvn-k75-pro", r"\bk75\b"),
        ("gearvn-k65-he", r"\bk65\b"),
        ("gearvn-m1-pro", r"\bm1pro\b|\bm1\b"),
        ("gearvn-m2-ergo", r"\bm2ergo\b|\bm2\b"),
        ("gearvn-arc-01", r"\barc01\b|\barc 01\b"),
        ("gearvn-arc-studio", r"\bstudio planar\b|\barc studio\b"),
        ("gearvn-pad-obsidian", r"\bobsidian control\b"),
        ("gearvn-pad-speed", r"\bglass speed\b|\blot chuot kinh\b"),
        ("gearvn-stand-cnc", r"\bmonolith\b"),
        ("gearvn-stand-fold", r"\bslim fold\b"),
    )
    for slug, pat in product_aliases:
        if re.search(pat, norm):
            prefs.product_slug_mentions.append(slug)

    # 5. Usage / Genres
    genre_checks = (
        ("FPS", r"\b(fps|valorant|cs2|csgo|apex|overwatch|shooter|ban sung|esports|tieng chan|buoc chan|vay tam|vay chuot)\b"),
        ("MOBA", r"\b(moba|lol|lien minh|dota|rpg|mmorpg|genshin)\b"),
        ("Work", r"\b(work|lam viec|van phong|office|code|lap trinh|programming|go van ban|cong viec)\b"),
        ("Study", r"\b(hoc tap|hoc online|sinh vien|mang di hoc|di hoc)\b"),
        ("Audio", r"\b(audio|kiem am|studio|mastering|thu am|mix|mixing|audiophile|hifi)\b"),
        ("Music", r"\b(nghe nhac|music|nhac)\b"),
        ("Livestream", r"\b(stream|livestream|phong net)\b"),
        ("Creative", r"\b(thiet ke|design|edit|sang tao|do hoa)\b"),
    )
    for label, pat in genre_checks:
        if re.search(pat, norm) and label not in prefs.game_genres:
            prefs.game_genres.append(label)

    # 6. Grip style & Hand size & Weight
    if re.search(r"\b(palm|om tay|om long ban tay|cong thai hoc|ergo)\b", norm):
        prefs.grip_style = "palm"
    elif re.search(r"\bfingertip\b|\bdau ngon\b", norm):
        prefs.grip_style = "fingertip"
    elif re.search(r"\bclaw\b|\bco ngon\b", norm):
        prefs.grip_style = "claw"

    if "tay nho" in norm:
        prefs.hand_size = "small"
    elif "tay to" in norm or "tay lon" in norm:
        prefs.hand_size = "large"

    if re.search(r"\b(sieu nhe|nhe|lightweight|duoi 50g|< ?50g)\b", norm):
        prefs.weight_preference = "lightweight"

    # 7. Keyboard Sound & Hall Effect / Rapid Trigger
    if prefs.sound_preference is None:
        if re.search(r"\b(silent|go em|yen tinh|it tieng on|khong lam phien)\b", norm):
            prefs.sound_preference = "silent"
        elif re.search(r"\b(creamy|go muot|tron tieng)\b", norm):
            prefs.sound_preference = "creamy"
        elif re.search(r"\b(clack|go danh|danh ro)\b", norm):
            prefs.sound_preference = "clack"
        elif re.search(r"\b(thock|am tram|tram am)\b", norm):
            prefs.sound_preference = "thock"

    if re.search(r"\b(rapid trigger|hall effect|socd|tu tinh|0\.1\s*mm)\b", norm):
        prefs.rapid_trigger_requested = True

    # 8. Headphone acoustics (strictly distinguish passive isolation vs active ANC)
    if re.search(r"\b(anc|chong on chu dong|active noise)\b", norm):
        prefs.anc_requested = True
    if re.search(r"\b(cach am|closed[\s\-]?back|dang dong|kin tieng)\b", norm):
        prefs.isolation_requested = True
        prefs.acoustic_type = "closed-back"
    elif re.search(r"\b(open[\s\-]?back|khong gian mo|am truong rong)\b", norm):
        prefs.acoustic_type = "open-back"

    # 9. Mousepad surface & Stand portability
    if re.search(r"\b(control|kiem soat|stopping power|poron|vai)\b", norm):
        prefs.pad_surface = "control"
    elif re.search(r"\b(speed|kinh|glass|luot nhanh|tron muot)\b", norm):
        prefs.pad_surface = "speed"

    if re.search(r"\b(gap gon|di dong|mang di|travel|di hoc|nhe gon)\b", norm):
        prefs.portability_requested = True

    # 10. Color preference
    color_patterns = (
        ("white", r"\b(mau trang|trang|white|ewhite|chalk|alabaster)\b"),
        ("black", r"\b(mau den|den|black|obsidian|carbon|stealth|graphite)\b"),
        ("silver", r"\b(bac|titan|titanium|xam|silver|frost|raw)\b"),
        ("blue", r"\b(xanh duong|cobalt|navy|xanh dem|blue)\b"),
        ("red", r"\b(do|vermilion|chu sa|red)\b"),
        ("green", r"\b(xanh la|sage|ngoc|green)\b"),
    )
    for color, pat in color_patterns:
        if re.search(pat, norm):
            prefs.preferred_color = color
            break

    return prefs
