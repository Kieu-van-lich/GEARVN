"""Typed catalog data structures synchronized from .NET Backend."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class VariantRecord:
    variant_code: str
    name: str
    effective_price: int
    stock_qty: int = 0
    swatch_primary: str | None = None
    swatch_accent: str | None = None
    is_active: bool = True


@dataclass(frozen=True)
class CustomOptionRecord:
    code: str
    name: str
    price_delta: int
    stock_qty: int = 0
    swatch_hex: str | None = None
    pbr_material: dict[str, Any] = field(default_factory=dict)
    sound_profile: str | None = None
    incompatible_with: tuple[str, ...] = ()
    recommended_plates: tuple[str, ...] = ()
    is_active: bool = True


@dataclass(frozen=True)
class CustomGroupRecord:
    group_key: str
    label: str
    selection_type: str  # SINGLE | MULTI | TEXT_INPUT
    is_required: bool
    sort_order: int
    options: tuple[CustomOptionRecord, ...] = ()


@dataclass(frozen=True)
class CatalogItemRecord:
    product_id: str
    slug: str
    name: str
    brand: str
    category_id: str
    category_slug: str
    category_name: str
    base_price: int
    selling_price: int
    status: str  # ACTIVE | DRAFT | ARCHIVED
    stock_qty: int
    is_customizable_3d: bool
    is_experienceable: bool
    model_3d_type: str
    short_desc: str = ""
    description_md: str = ""
    specs: dict[str, Any] = field(default_factory=dict)
    primary_image_url: str | None = None
    variants: tuple[VariantRecord, ...] = ()
    custom_groups: tuple[CustomGroupRecord, ...] = ()
    updated_at: str | None = None

    @property
    def is_active(self) -> bool:
        return self.status.upper() == "ACTIVE"

    @property
    def has_active_customizer(self) -> bool:
        return self.is_customizable_3d and any(
            any(o.is_active for o in g.options) for g in self.custom_groups
        )

    @property
    def min_effective_price(self) -> int:
        active_prices = [v.effective_price for v in self.variants if v.is_active and v.effective_price > 0]
        if active_prices:
            return min(active_prices)
        return self.selling_price if self.selling_price > 0 else self.base_price

    @property
    def is_in_stock(self) -> bool:
        if self.variants:
            return any(v.is_active and v.stock_qty > 0 for v in self.variants)
        return self.stock_qty > 0

    def min_required_custom_build_price(self) -> int | None:
        """Minimum total price for a valid required 3D build (basePrice + min required deltas)."""
        if not self.has_active_customizer:
            return None
        total = self.base_price
        for grp in self.custom_groups:
            if not grp.is_required:
                continue
            opts = [o for o in grp.options if o.is_active and o.stock_qty > 0]
            if not opts:
                opts = [o for o in grp.options if o.is_active]
            if not opts:
                return None
            total += min(o.price_delta for o in opts)
        return total

    def text_fingerprint_fields(self) -> tuple[Any, ...]:
        """Text-only fields used for TF-IDF indexing (excludes price/stock so price updates skip re-fit)."""
        return (
            self.slug,
            self.name,
            self.brand,
            self.category_slug,
            self.category_name,
            self.short_desc,
            self.description_md,
            tuple(sorted((str(k), str(v)) for k, v in self.specs.items())),
            tuple((g.group_key, tuple((o.code, o.name, o.sound_profile) for o in g.options if o.is_active)) for g in self.custom_groups),
        )
