"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Eye,
  GitCompareArrows,
  Images,
  ShoppingBag,
  Sliders,
} from "lucide-react";
import { formatVnd, parseSpecsRecord } from "@/lib/format";
import {
  getSecondaryCardImage,
  isKitProduct,
  resolveSummaryVariantMedia,
} from "@/lib/variant-media";
import type { ProductSummaryDto } from "@/lib/types";
import { ColorSwatches } from "@/components/ui/ColorSwatches";

interface ProductCardProps {
  product: ProductSummaryDto;
  onQuickAdd?: (variantId: string) => void;
  onQuickView?: (product: ProductSummaryDto, selectedVariantCode?: string) => void;
  isCompared?: boolean;
  compareDisabled?: boolean;
  onToggleCompare?: (product: ProductSummaryDto) => void;
  priorityImage?: boolean;
}

export function ProductCard({
  product,
  onQuickAdd,
  onQuickView,
  isCompared = false,
  compareDisabled = false,
  onToggleCompare,
  priorityImage = false,
}: ProductCardProps) {
  const [selectedVariantCode, setSelectedVariantCode] = useState<string>(
    () => product.variants?.[0]?.variantCode ?? "",
  );
  const [showSecondaryTouch, setShowSecondaryTouch] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const selectedVariant = useMemo(
    () =>
      product.variants?.find((v) => v.variantCode === selectedVariantCode) ??
      product.variants?.[0] ??
      null,
    [product.variants, selectedVariantCode],
  );

  const primaryMedia = useMemo(
    () => resolveSummaryVariantMedia(product, selectedVariant),
    [product, selectedVariant],
  );

  const secondaryImage = useMemo(() => getSecondaryCardImage(product), [product]);
  const hasSecondary = Boolean(secondaryImage && secondaryImage !== primaryMedia.imageUrl);

  const topSpecs = useMemo(() => {
    const rec = parseSpecsRecord(product.specsJson);
    const values = Object.values(rec).filter(Boolean);
    return values.slice(0, 3);
  }, [product.specsJson]);

  const effectivePrice = selectedVariant?.effectivePrice ?? product.basePrice;
  const isKit = isKitProduct(product.slug, product.shortDesc);
  const outOfStock = product.totalStockQty <= 0 || (selectedVariant ? selectedVariant.stockQty <= 0 : false);

  const detailHref = selectedVariant
    ? `/products/${product.slug}?variant=${encodeURIComponent(selectedVariant.variantCode)}`
    : `/products/${product.slug}`;

  const studioHref = selectedVariant
    ? `/studio-3d/${product.slug}?variant=${encodeURIComponent(selectedVariant.variantCode)}`
    : `/studio-3d/${product.slug}`;

  const pricePrefix = isKit
    ? "Giá kit"
    : product.variants && product.variants.length > 1 && !selectedVariant
      ? "Từ"
      : null;

  const activeImgSrc = imgFailed
    ? "/images/products/placeholder-gear.svg"
    : showSecondaryTouch && hasSecondary && secondaryImage
      ? secondaryImage
      : primaryMedia.imageUrl;

  return (
    <article
      data-testid={`product-card-${product.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#171719]/10 bg-white text-[#171719] transition-colors duration-200 hover:border-[#171719]/25"
    >
      {/* Image Frame */}
      <div className="relative aspect-[16/11] w-full overflow-hidden bg-[#ECEAE4]">
        <Link
          href={detailHref}
          className="block h-full w-full focus-visible:outline-none"
          aria-label={`Xem chi tiết ${product.name}`}
        >
          <img
            src={activeImgSrc}
            alt={primaryMedia.altText || product.name}
            loading={priorityImage ? "eager" : "lazy"}
            decoding="async"
            onError={() => setImgFailed(true)}
            className={`h-full w-full object-cover transition-all duration-300 ${
              hasSecondary && !showSecondaryTouch
                ? "group-hover:scale-[1.03] group-hover:opacity-0"
                : "group-hover:scale-[1.03]"
            }`}
          />

          {hasSecondary && secondaryImage && !showSecondaryTouch && !imgFailed && (
            <img
              src={secondaryImage}
              alt={`${product.name} — góc cận cảnh`}
              loading="lazy"
              decoding="async"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            />
          )}
        </Link>

        {/* Top-left subtle tags (max 1–2 concise badges) */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.isCustomizable3D && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#0D0D0F]/88 px-2.5 py-1 text-[11px] font-semibold text-[#F5F5F7]">
              <Sliders className="h-3 w-3 text-[#F05A3E]" />
              <span>Tùy chỉnh 3D</span>
            </span>
          )}
          {outOfStock && (
            <span className="rounded-md bg-[#171719] px-2.5 py-1 text-[11px] font-semibold text-white">
              Tạm hết hàng
            </span>
          )}
        </div>

        {/* Top-right touch image switcher & Quick View */}
        <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
          {hasSecondary && (
            <button
              type="button"
              onClick={() => setShowSecondaryTouch((v) => !v)}
              aria-label={showSecondaryTouch ? "Xem ảnh chính diện" : "Xem ảnh góc thứ hai"}
              title={showSecondaryTouch ? "Xem ảnh chính" : "Xem góc khác"}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                showSecondaryTouch
                  ? "border-[#C7381E] bg-[#C7381E] text-white"
                  : "border-black/10 bg-white/92 text-[#171719] hover:border-[#171719]/35"
              }`}
            >
              <Images className="h-4 w-4" />
            </button>
          )}
          {onQuickView && (
            <button
              type="button"
              data-testid={`quick-view-${product.slug}`}
              onClick={() => onQuickView(product, selectedVariant?.variantCode)}
              aria-label={`Xem nhanh ${product.name}`}
              title="Xem nhanh"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-black/10 bg-white/92 text-[#171719] transition-colors hover:border-[#171719]/35"
            >
              <Eye className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-[#595962]">
          <span>{product.categoryName}</span>
          {onToggleCompare && (
            <button
              type="button"
              data-testid={`compare-toggle-${product.slug}`}
              disabled={compareDisabled && !isCompared}
              onClick={() => onToggleCompare(product)}
              aria-pressed={isCompared}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                isCompared
                  ? "bg-[#FFF1EE] text-[#C7381E]"
                  : "text-[#595962] hover:bg-[#F6F5F2] hover:text-[#171719] disabled:opacity-40"
              }`}
            >
              <GitCompareArrows className="h-3.5 w-3.5" />
              <span>{isCompared ? "Đang so sánh" : "So sánh"}</span>
            </button>
          )}
        </div>

        <Link
          href={detailHref}
          className="mt-1.5 min-h-[3rem] font-heading text-base font-bold leading-snug text-[#171719] transition-colors hover:text-[#C7381E] sm:text-lg"
        >
          {product.name}
        </Link>

        {/* 2-3 distinguishing specs from real data */}
        {topSpecs.length > 0 && (
          <p className="mt-1.5 line-clamp-1 text-xs text-[#595962] sm:text-sm">
            {topSpecs.join(" · ")}
          </p>
        )}

        {/* Color Swatches */}
        {product.variants && product.variants.length > 0 && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <ColorSwatches
              items={product.variants.map((v) => ({
                key: v.variantCode,
                name: v.name,
                primaryHex: v.swatchPrimary ?? "#2B2B30",
                accentHex: v.swatchAccent,
              }))}
              selectedKey={selectedVariant?.variantCode ?? ""}
              onSelect={(code) => {
                setSelectedVariantCode(code);
                setShowSecondaryTouch(false);
                setImgFailed(false);
              }}
              surface="light"
              compact
              ariaLabel={`Chọn màu cho ${product.name}`}
            />
            {selectedVariant && (
              <span className="truncate text-xs text-[#595962]">{selectedVariant.name}</span>
            )}
          </div>
        )}

        {/* Price + Actions aligned to bottom */}
        <div className="mt-auto pt-4">
          <div className="mb-3 flex items-baseline justify-between gap-2 border-t border-[#171719]/8 pt-3">
            <div>
              {pricePrefix && (
                <span className="block text-xs font-medium text-[#595962]">
                  {pricePrefix}
                </span>
              )}
              <p className="tabular-price text-lg font-bold text-[#171719] sm:text-xl">
                {formatVnd(effectivePrice)}
              </p>
            </div>

            {product.isExperienceable && (
              <span className="text-xs font-medium text-[#595962]">
                Có thử showroom
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {product.isCustomizable3D ? (
              <Link
                href={studioHref}
                prefetch={false}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#C7381E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17]"
              >
                Tùy chỉnh 3D
              </Link>
            ) : (
              <Link
                href={detailHref}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#171719] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#C7381E]"
              >
                Xem chi tiết
              </Link>
            )}

            {onQuickAdd && selectedVariant && !outOfStock && (
              <button
                type="button"
                data-testid={`quick-add-${product.slug}`}
                onClick={() => {
                  if (product.variants.length > 1 && onQuickView) {
                    onQuickView(product, selectedVariant.variantCode);
                  } else {
                    onQuickAdd(selectedVariant.id);
                  }
                }}
                aria-label={
                  product.variants.length > 1
                    ? `Chọn phiên bản ${product.name}`
                    : `Thêm ${product.name} vào giỏ`
                }
                title={
                  product.variants.length > 1
                    ? "Chọn phiên bản & thêm giỏ"
                    : "Thêm nhanh vào giỏ"
                }
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#171719]/20 bg-white text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
              >
                <ShoppingBag className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
