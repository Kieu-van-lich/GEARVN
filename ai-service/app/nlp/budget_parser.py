"""
Vietnamese Budget Parser.
Accurately parses VND expressions (500k, 1tr5, 1 củ, 2,5 triệu, 2.500.000đ,
dưới 3 triệu, từ 1 đến 2 triệu, tầm 800 nghìn, không giới hạn)
WITHOUT EVER confusing technical specs (8K, 8000Hz, 49g, 75%, 65%, 4mm, 30.000 DPI)
as currency amounts.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from app.nlp.vietnamese import strip_diacritics


@dataclass(frozen=True)
class ParsedBudget:
    mode: str  # "none" | "unlimited" | "max" | "min" | "exact" | "approximate" | "range"
    min_vnd: int | None = None
    max_vnd: int | None = None
    target_vnd: int | None = None
    raw_matched: str | None = None

    @property
    def effective_max_vnd(self) -> int:
        if self.mode == "unlimited":
            return 0
        if self.max_vnd is not None and self.max_vnd > 0:
            return self.max_vnd
        if self.target_vnd is not None and self.target_vnd > 0:
            return self.target_vnd
        return 0


# Technical spec patterns masked BEFORE parsing currency so 8K / 8000Hz / 49g / 75% / 4mm / 30.000 DPI are NEVER misread
_TECH_SPEC_MASK_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b\d+(?:[.,]\d+)?\s*(?:hz|khz|mhz|dpi|ips|g|kg|mm|cm|inch|ohm|db|mah|gio|h|%|pin|phim|switch)\b", re.IGNORECASE),
    re.compile(r"\b(?:true\s*)?[1248]k\b(?!\s*(?:vnd|dong|d\b))", re.IGNORECASE),
    re.compile(r"\b(?:k[\s\-]?75|k[\s\-]?65|m[\s\-]?1|m[\s\-]?2|arc[\s\-]?01|paw\s*3950|6063|grade[\s\-]?5)\b", re.IGNORECASE),
    re.compile(r"\b(?:cs2|dota\s*2)\b", re.IGNORECASE),
)

# Single Vietnamese amount expression
_AMOUNT_RE = re.compile(
    r"(?P<num>\d+(?:[.,]\d{1,3})*(?:[.,]\d+)?)\s*"
    r"(?:(?P<unit>trieu\s*ruoi|tr\s*ruoi|cu\s*ruoi|trieu|tr|cu|nghin|ngan|k|vnd|dong|d)\b)"
    r"(?:\s*(?P<tail>\d{1,2})\b)?",
    re.IGNORECASE,
)

# Shorthand like "1tr5", "2tr3", "1cu5"
_COMPACT_MILLION_RE = re.compile(
    r"\b(?P<major>\d{1,2})\s*(?:tr|trieu|cu)\s*(?P<minor>\d{1,2})\b",
    re.IGNORECASE,
)

# Standalone VND formatted number >= 50.000 (e.g. "2.500.000", "800.000", "3000000")
_PLAIN_VND_RE = re.compile(r"\b(?P<plain>\d{1,3}(?:[.,]\d{3})+|\d{5,9})\b")


def _parse_single_amount(text: str) -> tuple[int | None, str | None]:
    # 1. Check compact million form first ("1tr5" -> 1_500_000, "2tr25" -> 2_250_000)
    m_compact = _COMPACT_MILLION_RE.search(text)
    if m_compact:
        major = int(m_compact.group("major"))
        minor_raw = m_compact.group("minor")
        if len(minor_raw) == 1:
            minor = int(minor_raw) * 100_000
        else:
            minor = int(minor_raw) * 10_000
        return major * 1_000_000 + minor, m_compact.group(0)

    # 2. Check explicit unit expressions
    m = _AMOUNT_RE.search(text)
    if m:
        num_str = m.group("num")
        unit = re.sub(r"\s+", " ", m.group("unit").lower().strip())
        tail = m.group("tail")

        # Determine if dot/comma is decimal or thousand separator
        if unit in {"vnd", "dong", "d"}:
            clean_int = re.sub(r"[.,]", "", num_str)
            val = int(clean_int)
            return (val if val >= 10_000 else None), m.group(0)

        if unit in {"trieu ruoi", "tr ruoi", "cu ruoi"}:
            val = int(round((float(num_str.replace(",", ".")) + 0.5) * 1_000_000))
            return val, m.group(0)

        if unit in {"trieu", "tr", "cu"}:
            base_val = float(num_str.replace(",", "."))
            total = int(round(base_val * 1_000_000))
            if tail and "." not in num_str and "," not in num_str:
                total += int(tail) * (100_000 if len(tail) == 1 else 10_000)
            return total, m.group(0)

        if unit in {"nghin", "ngan", "k"}:
            # Guard: 1k/2k/4k/8k alone without budget context was already masked,
            # and "500k" / "800 nghìn" >= 20k is valid VND
            clean_num = num_str.replace(",", ".")
            val = int(round(float(clean_num) * 1_000))
            if val >= 20_000:
                return val, m.group(0)
            return None, None

    # 3. Standalone large number (e.g. "2.500.000", "3000000")
    m_plain = _PLAIN_VND_RE.search(text)
    if m_plain:
        digits = re.sub(r"[.,]", "", m_plain.group("plain"))
        val = int(digits)
        if 50_000 <= val <= 500_000_000:
            return val, m_plain.group(0)

    return None, None


def _mask_technical_specs(text: str) -> str:
    masked = text
    for pat in _TECH_SPEC_MASK_PATTERNS:
        masked = pat.sub(" __SPEC__ ", masked)
    return masked


def parse_vi_budget(text: str) -> ParsedBudget:
    """Parses Vietnamese budget intent and amount(s) safely."""
    if not text or not text.strip():
        return ParsedBudget(mode="none")

    norm = strip_diacritics(text).lower().replace("₫", " vnd ")
    norm = re.sub(r"\s+", " ", norm).strip()

    if re.search(r"\b(khong gioi han|khong quan trong gia|bao nhieu cung duoc|vo han|thoai mai ngan sach)\b", norm):
        return ParsedBudget(mode="unlimited", raw_matched="khong gioi han")

    masked = _mask_technical_specs(norm)

    # 1. Range: "từ X đến Y", "trong khoảng X - Y", "X đến Y"
    range_match = re.search(
        r"(?:tu|khoang|trong khoang)?\s*([^,;]+?)\s*(?:den|toi|\-|~)\s*([^,;]+)",
        masked,
    )
    if range_match:
        left_raw, right_raw = range_match.group(1), range_match.group(2)
        right_val, right_txt = _parse_single_amount(right_raw)
        left_val, left_txt = _parse_single_amount(left_raw)
        # Handle "từ 1 đến 2 triệu" where left lacks the unit "triệu"
        if left_val is None and right_val is not None:
            m_left_num = re.search(r"(\d+(?:[.,]\d+)?)\s*$", left_raw.strip())
            if m_left_num:
                left_num = float(m_left_num.group(1).replace(",", "."))
                if right_val >= 1_000_000 and left_num < 100:
                    left_val = int(round(left_num * 1_000_000))
                elif right_val >= 100_000 and left_num < 1000:
                    left_val = int(round(left_num * 1_000))
        if left_val is not None and right_val is not None and left_val > 0 and right_val > 0:
            lo, hi = min(left_val, right_val), max(left_val, right_val)
            return ParsedBudget(
                mode="range",
                min_vnd=lo,
                max_vnd=hi,
                target_vnd=(lo + hi) // 2,
                raw_matched=f"{left_txt or lo} - {right_txt or hi}",
            )

    # 2. Single amount + qualifier
    amount, raw_amt = _parse_single_amount(masked)
    if amount is None:
        return ParsedBudget(mode="none")

    if re.search(r"\b(duoi|khong qua|toi da|max|<=|tro xuong|khong vuot qua|trong tam duoi)\b", masked):
        return ParsedBudget(mode="max", max_vnd=amount, target_vnd=amount, raw_matched=raw_amt)

    if re.search(r"\b(tren|tu|it nhat|toi thieu|>=|tro len)\b", masked):
        return ParsedBudget(mode="min", min_vnd=amount, target_vnd=amount, raw_matched=raw_amt)

    if re.search(r"\b(tam|khoang|quanh|xap xi|loanh quanh|gan)\b", masked):
        # For approximate budget, keep strict max = amount * 1.05 or exact amount?
        # Prompt requires hard max <= budgetVnd; set max_vnd = amount so customer isn't shocked by over-budget items!
        return ParsedBudget(
            mode="approximate",
            min_vnd=int(amount * 0.65),
            max_vnd=amount,
            target_vnd=amount,
            raw_matched=raw_amt,
        )

    return ParsedBudget(mode="max", max_vnd=amount, target_vnd=amount, raw_matched=raw_amt)
