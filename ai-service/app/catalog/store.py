"""
Thread-safe, atomic CatalogStore with:
- Separation of text-index fingerprint (triggers TF-IDF re-fit only when searchable text changes)
  vs commercial fields (price, stock, status — updated atomically without re-fitting TF-IDF).
- Last-known-good snapshot retention on failed sync.
- Catalog freshness tracking for /health and Admin AI Insights.
"""
from __future__ import annotations

import hashlib
import json
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable, Sequence

from app.catalog.fixtures import build_default_fixture_catalog
from app.catalog.models import (
    CatalogItemRecord,
    CustomGroupRecord,
    CustomOptionRecord,
    VariantRecord,
)


@dataclass(frozen=True)
class CatalogSnapshot:
    items: tuple[CatalogItemRecord, ...]
    by_slug: dict[str, CatalogItemRecord]
    catalog_version: str
    text_hash: str
    source_kind: str  # "fixture" | "synced"
    synced_at_utc: datetime | None
    index_payload: Any  # Built TF-IDF / feature index owned atomically by this snapshot


def _compute_text_hash(items: Sequence[CatalogItemRecord]) -> str:
    active_sorted = sorted(
        (it for it in items if it.is_active),
        key=lambda x: x.slug,
    )
    payload = [it.text_fingerprint_fields() for it in active_sorted]
    raw = json.dumps(payload, ensure_ascii=False, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def _compute_catalog_version(items: Sequence[CatalogItemRecord], explicit_version: str | None = None) -> str:
    if explicit_version and explicit_version.strip():
        return explicit_version.strip()[:64]
    raw = json.dumps(
        [
            (
                it.slug,
                it.status,
                it.base_price,
                it.selling_price,
                it.stock_qty,
                it.text_fingerprint_fields(),
                [(v.variant_code, v.effective_price, v.stock_qty, v.is_active) for v in it.variants],
                [
                    (g.group_key, [(o.code, o.price_delta, o.stock_qty, o.is_active) for o in g.options])
                    for g in it.custom_groups
                ],
            )
            for it in sorted(items, key=lambda x: x.slug)
        ],
        ensure_ascii=False,
        default=str,
    )
    return f"cat-{hashlib.sha256(raw.encode('utf-8')).hexdigest()[:12]}"


def parse_sync_item(raw: dict[str, Any]) -> CatalogItemRecord:
    """Converts a .NET catalog sync DTO (camelCase or snake_case) into CatalogItemRecord."""
    def _get(d: dict[str, Any], *keys: str, default: Any = None) -> Any:
        for k in keys:
            if k in d and d[k] is not None:
                return d[k]
        return default

    specs_raw = _get(raw, "specs", "specsJson", "searchableSpecifications", default={})
    if isinstance(specs_raw, str):
        try:
            parsed = json.loads(specs_raw)
            specs = parsed if isinstance(parsed, dict) else {}
        except Exception:
            specs = {}
    elif isinstance(specs_raw, dict):
        specs = dict(specs_raw)
    else:
        specs = {}

    variants_list: list[VariantRecord] = []
    for vr in _get(raw, "variants", "activeVariants", default=[]) or []:
        if not isinstance(vr, dict):
            continue
        variants_list.append(
            VariantRecord(
                variant_code=str(_get(vr, "variantCode", "variant_code", default="")).strip(),
                name=str(_get(vr, "name", default="")).strip(),
                effective_price=int(_get(vr, "effectivePrice", "effective_price", default=0) or 0),
                stock_qty=int(_get(vr, "stockQty", "stock_qty", default=0) or 0),
                swatch_primary=_get(vr, "swatchPrimary", "swatch_primary"),
                swatch_accent=_get(vr, "swatchAccent", "swatch_accent"),
                is_active=bool(_get(vr, "isActive", "is_active", default=True)),
            )
        )

    groups_list: list[CustomGroupRecord] = []
    for gr in _get(raw, "customGroups", "custom_groups", "customComponentGroups", default=[]) or []:
        if not isinstance(gr, dict):
            continue
        opts_list: list[CustomOptionRecord] = []
        for opt in _get(gr, "options", "components", default=[]) or []:
            if not isinstance(opt, dict):
                continue
            pbr_raw = _get(opt, "pbrMaterial", "pbr_material", "pbrMaterialJson", default={})
            if isinstance(pbr_raw, str):
                try:
                    pbr = json.loads(pbr_raw) if pbr_raw.strip() else {}
                    if not isinstance(pbr, dict):
                        pbr = {}
                except Exception:
                    pbr = {}
            elif isinstance(pbr_raw, dict):
                pbr = dict(pbr_raw)
            else:
                pbr = {}

            compat_raw = _get(opt, "compatibilityRulesJson", "compatibility_rules_json", "compatibilityRules", default=None)
            incompat: list[str] = []
            rec_plates: list[str] = []
            if isinstance(compat_raw, str) and compat_raw.strip():
                try:
                    cobj = json.loads(compat_raw)
                    if isinstance(cobj, dict):
                        incompat = [str(x).strip() for x in (cobj.get("incompatibleWith") or []) if str(x).strip()]
                        rec_plates = [str(x).strip() for x in (cobj.get("recommendedPlates") or []) if str(x).strip()]
                except Exception:
                    pass
            elif isinstance(compat_raw, dict):
                incompat = [str(x).strip() for x in (compat_raw.get("incompatibleWith") or []) if str(x).strip()]
                rec_plates = [str(x).strip() for x in (compat_raw.get("recommendedPlates") or []) if str(x).strip()]

            if not incompat:
                raw_inc = _get(opt, "incompatibleWith", "incompatible_with", default=[]) or []
                incompat = [str(x).strip() for x in raw_inc if str(x).strip()]

            opts_list.append(
                CustomOptionRecord(
                    code=str(_get(opt, "code", default="")).strip(),
                    name=str(_get(opt, "name", default="")).strip(),
                    price_delta=int(_get(opt, "priceDelta", "price_delta", default=0) or 0),
                    stock_qty=int(_get(opt, "stockQty", "stock_qty", default=0) or 0),
                    swatch_hex=_get(opt, "swatchHex", "swatch_hex"),
                    pbr_material=pbr,
                    sound_profile=_get(opt, "soundProfile", "sound_profile"),
                    incompatible_with=tuple(incompat),
                    recommended_plates=tuple(rec_plates),
                    is_active=bool(_get(opt, "isActive", "is_active", default=True)),
                )
            )

        groups_list.append(
            CustomGroupRecord(
                group_key=str(_get(gr, "groupKey", "group_key", default="")).strip(),
                label=str(_get(gr, "label", default="")).strip(),
                selection_type=str(_get(gr, "selectionType", "selection_type", default="SINGLE")).strip().upper(),
                is_required=bool(_get(gr, "isRequired", "is_required", default=False)),
                sort_order=int(_get(gr, "sortOrder", "sort_order", default=0) or 0),
                options=tuple(opts_list),
            )
        )

    base_price = int(_get(raw, "basePrice", "base_price", default=0) or 0)
    selling_price = int(_get(raw, "sellingPrice", "selling_price", "currentSellingPrice", default=base_price) or base_price)
    stock_qty = int(_get(raw, "stockQty", "stock_qty", "totalStockQty", default=0) or 0)
    if stock_qty == 0 and variants_list:
        stock_qty = sum(v.stock_qty for v in variants_list if v.is_active)

    return CatalogItemRecord(
        product_id=str(_get(raw, "productId", "product_id", "id", default="")).strip(),
        slug=str(_get(raw, "slug", "productSlug", "product_slug", default="")).strip().lower(),
        name=str(_get(raw, "name", "productName", "product_name", default="")).strip(),
        brand=str(_get(raw, "brand", default="GEARVN")).strip(),
        category_id=str(_get(raw, "categoryId", "category_id", default="")).strip(),
        category_slug=str(_get(raw, "categorySlug", "category_slug", default="")).strip().lower(),
        category_name=str(_get(raw, "categoryName", "category_name", default="")).strip(),
        base_price=base_price,
        selling_price=selling_price,
        status=str(_get(raw, "status", default="ACTIVE")).strip().upper(),
        stock_qty=stock_qty,
        is_customizable_3d=bool(_get(raw, "isCustomizable3D", "is_customizable_3d", default=False)),
        is_experienceable=bool(_get(raw, "isExperienceable", "is_experienceable", default=False)),
        model_3d_type=str(_get(raw, "model3DType", "model_3d_type", default="NONE")).strip().upper(),
        short_desc=str(_get(raw, "shortDesc", "short_desc", "description", default="") or "").strip(),
        description_md=str(_get(raw, "descriptionMd", "description_md", default="") or "").strip(),
        specs=specs,
        primary_image_url=_get(raw, "primaryImageUrl", "primary_image_url", "imageUrl"),
        variants=tuple(variants_list),
        custom_groups=tuple(sorted(groups_list, key=lambda g: g.sort_order)),
        updated_at=_get(raw, "updatedAt", "updated_at"),
    )


class AtomicCatalogStore:
    """
    Holds an immutable CatalogSnapshot swapped atomically under a write lock.
    Readers grab `self.snapshot` lock-free and always observe a complete, consistent index.
    """

    def __init__(
        self,
        index_builder: Callable[[tuple[CatalogItemRecord, ...]], Any],
        initial_items: Sequence[CatalogItemRecord] | None = None,
    ) -> None:
        self._lock = threading.Lock()
        self._index_builder = index_builder
        items = tuple(initial_items if initial_items is not None else build_default_fixture_catalog())
        active_items = tuple(it for it in items if it.is_active)
        text_hash = _compute_text_hash(active_items)
        version = _compute_catalog_version(items)
        index_payload = self._index_builder(active_items)
        self._snapshot = CatalogSnapshot(
            items=active_items,
            by_slug={it.slug: it for it in active_items},
            catalog_version=version,
            text_hash=text_hash,
            source_kind="fixture" if initial_items is None else "synced",
            synced_at_utc=None if initial_items is None else datetime.now(timezone.utc),
            index_payload=index_payload,
        )
        self._last_sync_error: str | None = None
        self._reindexed_count: int = 1
        self._metadata_only_sync_count: int = 0

    @property
    def snapshot(self) -> CatalogSnapshot:
        return self._snapshot

    def sync_from_records(
        self,
        raw_items: Sequence[dict[str, Any]],
        explicit_version: str | None = None,
    ) -> dict[str, Any]:
        """
        Atomically replaces catalog snapshot.
        - Rejects empty/invalid payloads while preserving last-known-good snapshot.
        - Skips TF-IDF re-fit when only price/stock/commercial metadata changed.
        """
        parsed = [parse_sync_item(r) for r in raw_items]
        valid = [it for it in parsed if it.slug and it.name and it.category_slug]
        active = tuple(it for it in valid if it.is_active)
        if not active:
            self._last_sync_error = "Sync payload contained zero active valid products; kept last-known-good snapshot."
            raise ValueError(self._last_sync_error)

        with self._lock:
            prev = self._snapshot
            new_text_hash = _compute_text_hash(active)
            new_version = _compute_catalog_version(valid, explicit_version)

            if new_text_hash == prev.text_hash and len(active) == len(prev.items):
                # Commercial-only update (price / stock / status) — reuse existing TF-IDF index!
                reindexed = False
                index_payload = prev.index_payload
                self._metadata_only_sync_count += 1
            else:
                reindexed = True
                index_payload = self._index_builder(active)
                self._reindexed_count += 1

            now = datetime.now(timezone.utc)
            self._snapshot = CatalogSnapshot(
                items=active,
                by_slug={it.slug: it for it in active},
                catalog_version=new_version,
                text_hash=new_text_hash,
                source_kind="synced",
                synced_at_utc=now,
                index_payload=index_payload,
            )
            self._last_sync_error = None
            categories = sorted({it.category_slug for it in active})
            return {
                "catalogVersion": new_version,
                "textHash": new_text_hash,
                "indexedItems": len(active),
                "indexedCategories": len(categories),
                "categories": categories,
                "reindexedVectors": reindexed,
                "syncedAtUtc": now.isoformat(),
            }

    def freshness_info(self) -> dict[str, Any]:
        snap = self._snapshot
        categories = sorted({it.category_slug for it in snap.items})
        if snap.synced_at_utc is None:
            freshness = "fixture-fallback"
            age_sec: int | None = None
        else:
            age_sec = int((datetime.now(timezone.utc) - snap.synced_at_utc).total_seconds())
            if age_sec <= 900:
                freshness = "fresh"
            elif age_sec <= 3600:
                freshness = "aging"
            else:
                freshness = "stale"
        return {
            "catalogVersion": snap.catalog_version,
            "sourceKind": snap.source_kind,
            "indexed_items": len(snap.items),
            "indexed_categories": len(categories),
            "categories": categories,
            "lastSuccessfulSync": snap.synced_at_utc.isoformat() if snap.synced_at_utc else None,
            "catalogFreshness": freshness,
            "catalogAgeSeconds": age_sec,
            "degradedMode": snap.source_kind == "fixture" or self._last_sync_error is not None,
            "reindexedCount": self._reindexed_count,
            "metadataOnlySyncCount": self._metadata_only_sync_count,
        }
