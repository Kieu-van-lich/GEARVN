"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, ShoppingBag, Sliders, X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd, parseSpecsRecord, getSpecLabel } from "@/lib/format";
import {
  isKitProduct,
  resolveProductDetailMedia,
  resolveSummaryVariantMedia,
  resolveVariantFromParam,
} from "@/lib/variant-media";
import type { ProductDetailDto, ProductSummaryDto } from "@/lib/types";
import { useCartStore } from "@/stores/cart-store";
import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { useDialogFocusTrap } from "@/components/ui/useDialogFocusTrap";

interface QuickViewModalProps {
  product: ProductSummaryDto | null;
  initialVariantCode?: string;
  onClose: () => void;
}

export function QuickViewModal({
  product,
  initialVariantCode,
  onClose,
}: QuickViewModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const addItem = useCartStore((s) => s.addItem);
  const isCartLoading = useCartStore((s) => s.isLoading);

  const [detail, setDetail] = useState<ProductDetailDto | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [isAdding, setIsAdding] = useState(false);

  useDialogFocusTrap(Boolean(product), dialogRef, onClose);

  useEffect(() => {
    if (!product) {
      setDetail(null);
      return;
    }

    const initialVar =
      resolveVariantFromParam(product.variants ?? [], initialVariantCode) ??
      product.variants?.[0] ??
      null;
    setSelectedVariantId(initialVar?.id ?? "");

    let active = true;
    void apiFetch<ProductDetailDto>(
      `/api/products/${encodeURIComponent(product.slug)}`,
      { skipAuth: true, trackColdStart: false },
    )
      .then((d) => {
        if (!active) return;
        setDetail(d);
        const match =
          resolveVariantFromParam(d.variants, initialVariantCode) ??
          d.variants[0] ??
          null;
        if (match) setSelectedVariantId(match.id);
      })
      .catch(() => {
        // Keep summary fallback smoothly
      });

    return () => {
      active = false;
    };
  }, [product, initialVariantCode]);

  const activeVariants = useMemo(
    () => detail?.variants ?? product?.variants ?? [],
    [detail, product],
  );

  const selectedVariant = useMemo(
    () =>
      activeVariants.find((v) => v.id === selectedVariantId) ??
      activeVariants[0] ??
      null,
    [activeVariants, selectedVariantId],
  );

  const media = useMemo(() => {
    if (!product) return null;
    if (detail) {
      const fullVar =
        detail.variants.find((v) => v.id === selectedVariant?.id) ??
        detail.variants[0] ??
        null;
      return resolveProductDetailMedia(detail, fullVar);
    }
    return resolveSummaryVariantMedia(product, selectedVariant);
  }, [detail, product, selectedVariant]);

  const specs = useMemo(
    () => Object.entries(parseSpecsRecord(detail?.specsJson ?? product?.specsJson)).slice(0, 4),
    [detail?.specsJson, product?.specsJson],
  );

  if (!product) return null;

  const effectivePrice = selectedVariant?.effectivePrice ?? product.basePrice;
  const stockQty = selectedVariant?.stockQty ?? product.totalStockQty;
  const outOfStock = stockQty <= 0;
  const isKit = isKitProduct(product.slug, product.shortDesc);

  const detailHref = selectedVariant
    ? `/products/${encodeURIComponent(product.slug)}?variant=${encodeURIComponent(selectedVariant.variantCode)}`
    : `/products/${encodeURIComponent(product.slug)}`;

  const handleAdd = async () => {
    if (!selectedVariant || outOfStock || isAdding || isCartLoading) return;
    setIsAdding(true);
    try {
      const ok = await addItem({ variantId: selectedVariant.id, quantity: 1 }, true);
      if (ok) onClose();
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Xem nhanh ${product.name}`}
        data-testid="quick-view-modal"
        tabIndex={-1}
        className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#171719]/15 bg-white text-[#171719] shadow-2xl"
      >
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          aria-label="Đóng xem nhanh"
          className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#171719]/15 bg-white text-[#171719] hover:border-[#C7381E] hover:text-[#C7381E]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-12">
          <div className="md:col-span-6">
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#ECEAE4]">
              <img
                src={media?.imageUrl || "/images/products/placeholder-gear.svg"}
                alt={media?.altText || product.name}
                className="h-full w-full object-cover"
              />
              {media && !media.isExactColorMatch && selectedVariant && (
                <span className="absolute left-2.5 top-2.5 rounded-md bg-[#0D0D0F]/85 px-2.5 py-1 text-xs text-white">
                  Ảnh minh họa · {selectedVariant.name}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col space-y-4 md:col-span-6">
            <div className="pr-8">
              <p className="text-xs font-semibold text-[#C7381E]">
                {product.brand} · {product.categoryName}
              </p>
              <h2 className="mt-1 font-heading text-xl font-bold text-[#171719]">
                {product.name}
              </h2>
              {product.shortDesc && (
                <p className="mt-1.5 text-sm leading-relaxed text-[#595962]">
                  {product.shortDesc}
                </p>
              )}
            </div>

            <div className="border-y border-[#171719]/10 py-3">
              <p className="text-xs text-[#595962]">
                {isKit ? "Giá bộ kit" : "Giá phiên bản"}
                {selectedVariant ? ` · ${selectedVariant.name}` : ""}
              </p>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <p className="tabular-price text-2xl font-bold text-[#171719]">
                  {formatVnd(effectivePrice)}
                </p>
                <span
                  className={`text-xs font-semibold ${
                    outOfStock ? "text-[#B91C1C]" : "text-[#0F6E4A]"
                  }`}
                >
                  {outOfStock ? "Tạm hết hàng" : `Còn ${stockQty} sản phẩm`}
                </span>
              </div>
            </div>

            {activeVariants.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#595962]">Chọn phiên bản</p>
                <ColorSwatches
                  items={activeVariants.map((v) => ({
                    key: v.id,
                    name: v.name,
                    primaryHex: v.swatchPrimary ?? "#2B2B30",
                    accentHex: v.swatchAccent,
                  }))}
                  selectedKey={selectedVariant?.id ?? ""}
                  onSelect={setSelectedVariantId}
                  surface="light"
                  showNames
                />
              </div>
            )}

            {specs.length > 0 && (
              <dl className="grid grid-cols-2 gap-2 rounded-xl bg-[#F6F5F2] p-3 text-xs">
                {specs.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[#595962]">{getSpecLabel(k)}</dt>
                    <dd className="font-mono-tech font-medium text-[#171719]">{v}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="mt-auto space-y-2.5 pt-2">
              <button
                type="button"
                disabled={!selectedVariant || outOfStock || isAdding || isCartLoading}
                onClick={() => void handleAdd()}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17] disabled:opacity-50"
              >
                {isAdding || isCartLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang thêm sản phẩm vào giỏ…</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="h-4 w-4" />
                    <span>{outOfStock ? "Tạm hết hàng" : "Thêm vào giỏ hàng"}</span>
                  </>
                )}
              </button>

              <div className="flex flex-wrap gap-2">
                <Link
                  href={detailHref}
                  onClick={onClose}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#171719]/20 px-4 py-2 text-xs font-semibold text-[#171719] hover:border-[#171719]"
                >
                  <span>Xem chi tiết</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {product.isCustomizable3D && (
                  <Link
                    href={`/studio-3d/${encodeURIComponent(product.slug)}${
                      selectedVariant
                        ? `?variant=${encodeURIComponent(selectedVariant.variantCode)}`
                        : ""
                    }`}
                    prefetch={false}
                    onClick={onClose}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#C7381E]/40 bg-[#FFF7F5] px-4 py-2 text-xs font-semibold text-[#C7381E] hover:bg-[#FFF1EE]"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Tùy chỉnh 3D</span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
