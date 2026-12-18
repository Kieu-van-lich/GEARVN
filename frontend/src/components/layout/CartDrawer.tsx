"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Sliders,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { CustomBuildDetailsDisclosure } from "@/components/shared/CustomBuildDetailsDisclosure";
import { apiFetch, getOrCreateCartSessionId } from "@/lib/api-client";
import type { OrderQuoteDto } from "@/lib/types";
import { useCartStore } from "@/stores/cart-store";
import { formatVnd } from "@/lib/format";
import { isKitProduct, resolveCartItemImage } from "@/lib/variant-media";
import { useDialogFocusTrap } from "@/components/ui/useDialogFocusTrap";

export function CartDrawer() {
  const isDrawerOpen = useCartStore((s) => s.isDrawerOpen);
  const closeDrawer = useCartStore((s) => s.closeDrawer);
  const cart = useCartStore((s) => s.cart);
  const isLoading = useCartStore((s) => s.isLoading);
  const pendingMessage = useCartStore((s) => s.pendingMessage);
  const mutatingItemId = useCartStore((s) => s.mutatingItemId);
  const error = useCartStore((s) => s.error);
  const lastRemovedItem = useCartStore((s) => s.lastRemovedItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const undoRemove = useCartStore((s) => s.undoRemove);
  const clearLastRemoved = useCartStore((s) => s.clearLastRemoved);

  const [quote, setQuote] = useState<OrderQuoteDto | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  const drawerRef = useRef<HTMLElement>(null);
  useDialogFocusTrap(isDrawerOpen, drawerRef, closeDrawer);

  const items = cart?.items ?? [];
  const hasUnavailable = Boolean(cart?.hasUnavailableItems);
  const warnings = cart?.warnings ?? [];

  useEffect(() => {
    if (!isDrawerOpen || items.length === 0) {
      setQuote(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setQuoteLoading(true);
      try {
        const res = await apiFetch<OrderQuoteDto>("/api/orders/quote", {
          method: "POST",
          trackColdStart: false,
          body: JSON.stringify({
            sessionToken: getOrCreateCartSessionId(),
          }),
        });
        if (!cancelled) setQuote(res);
      } catch {
        if (!cancelled) setQuote(null);
      } finally {
        if (!cancelled) setQuoteLoading(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isDrawerOpen, cart?.subtotal, cart?.totalQuantity, items.length]);

  if (!isDrawerOpen) {
    return null;
  }

  const displaySubtotal = quote?.subtotal ?? cart?.subtotal ?? 0;
  const freeShipProgress = quote
    ? Math.min(100, Math.max(0, quote.freeShippingProgressPercent))
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeDrawer();
      }}
    >
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Giỏ hàng GEARVN Atelier"
        data-testid="cart-drawer"
        tabIndex={-1}
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#171719]/12 bg-white text-[#171719] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#171719]/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#C7381E]" />
            <h2 className="font-heading text-lg font-bold">
              Giỏ hàng ({cart?.totalQuantity ?? 0})
            </h2>
          </div>
          <button
            type="button"
            data-autofocus
            onClick={closeDrawer}
            data-testid="cart-drawer-close"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#171719]/15 text-[#595962] transition-colors hover:border-[#171719] hover:text-[#171719]"
            aria-label="Đóng giỏ hàng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status / Pending / Error Feedback */}
        {pendingMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mx-5 mt-3 flex items-center gap-2 rounded-xl border border-[#171719]/12 bg-[#F6F5F2] px-3.5 py-2.5 text-xs font-medium text-[#171719]"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C7381E]" />
            <span>{pendingMessage}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mx-5 mt-3 rounded-xl border border-[#B91C1C]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#7F1D1D]"
          >
            {error}
          </div>
        )}

        {warnings.length > 0 && (
          <div
            role="status"
            data-testid="cart-warnings-banner"
            className="mx-5 mt-3 space-y-1 rounded-xl border border-[#D97706]/30 bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]"
          >
            {warnings.map((w, idx) => (
              <p key={idx} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{w}</span>
              </p>
            ))}
          </div>
        )}

        {lastRemovedItem && (
          <div
            role="status"
            data-testid="cart-undo-banner"
            className="mx-5 mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#171719]/15 bg-[#171719] px-3.5 py-2.5 text-xs text-white"
          >
            <span className="truncate">Đã xóa {lastRemovedItem.productName}</span>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void undoRemove()}
                data-testid="cart-undo-btn"
                className="inline-flex items-center gap-1 rounded-lg bg-[#C7381E] px-2.5 py-1 font-semibold text-white hover:bg-[#AE2E17]"
              >
                <RotateCcw className="h-3 w-3" />
                Hoàn tác
              </button>
              <button
                type="button"
                onClick={clearLastRemoved}
                aria-label="Đóng thông báo hoàn tác"
                className="text-white/70 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Item List */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F6F5F2] text-[#595962]">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="font-heading text-lg font-bold text-[#171719]">
                Giỏ hàng đang trống
              </p>
              <p className="mt-1.5 max-w-xs text-sm text-[#595962]">
                Chọn sản phẩm từ danh mục hoặc tự phối cấu hình trong Studio 3D để thêm vào giỏ.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2.5">
                <Link
                  href="/products"
                  prefetch={false}
                  onClick={closeDrawer}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#AE2E17]"
                >
                  Xem danh mục sản phẩm
                </Link>
                <Link
                  href="/studio-3d/gearvn-k75-pro"
                  prefetch={false}
                  onClick={closeDrawer}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-[#171719]/20 px-4 py-2.5 text-sm font-semibold text-[#171719] hover:border-[#171719]"
                >
                  Mở Studio 3D
                </Link>
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => {
                const isCustom = item.itemType === "CUSTOM_3D";
                const isKit = !isCustom && isKitProduct(item.productSlug);
                const media = resolveCartItemImage(item);
                const itemBusy = mutatingItemId === item.id;
                const isUnavailable = Boolean(item.isUnavailable);

                return (
                  <li
                    key={item.id}
                    data-testid={`cart-item-${item.skuOrBuildCode}`}
                    className={`rounded-2xl border p-3.5 ${
                      isUnavailable
                        ? "border-[#B91C1C]/30 bg-[#FEF2F2]/70"
                        : "border-[#171719]/10 bg-[#F6F5F2]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={media.imageUrl}
                        alt={media.altText}
                        className={`h-16 w-20 shrink-0 rounded-xl border border-[#171719]/10 bg-white object-cover ${
                          isUnavailable ? "opacity-60 grayscale" : ""
                        }`}
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                isCustom
                                  ? "bg-[#FFF1EE] text-[#C7381E]"
                                  : "bg-white text-[#595962]"
                              }`}
                            >
                              {isCustom && <Sliders className="h-3 w-3" />}
                              {isCustom
                                ? "Cấu hình 3D"
                                : isKit
                                  ? "Bộ kit"
                                  : "Bản tiêu chuẩn"}
                            </span>
                            {isUnavailable && (
                              <span
                                data-testid={`cart-unavailable-${item.skuOrBuildCode}`}
                                className="inline-flex items-center rounded-md bg-[#B91C1C] px-2 py-0.5 text-[11px] font-semibold text-white"
                              >
                                Không khả dụng
                              </span>
                            )}
                            {item.stockAdjusted && !isUnavailable && (
                              <span className="inline-flex items-center rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                                Đã điều chỉnh SL
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={itemBusy}
                            onClick={() => void removeItem(item.id)}
                            data-testid={`cart-remove-${item.skuOrBuildCode}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#595962] transition-colors hover:bg-white hover:text-[#B91C1C] disabled:opacity-45"
                            aria-label={`Xóa ${item.productName}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <Link
                          href={
                            isCustom
                              ? `/studio-3d/${encodeURIComponent(item.productSlug)}?build=${encodeURIComponent(item.skuOrBuildCode)}`
                              : `/products/${encodeURIComponent(item.productSlug)}`
                          }
                          prefetch={false}
                          onClick={closeDrawer}
                          className="block truncate font-heading text-sm font-bold text-[#171719] hover:text-[#C7381E]"
                        >
                          {item.productName}
                        </Link>

                        <p className="text-xs text-[#595962]">
                          {item.variantName ? `${item.variantName} · ` : ""}
                          <span className="font-mono-tech">{item.skuOrBuildCode}</span>
                        </p>

                        <p className="tabular-price text-xs text-[#595962]">
                          Đơn giá: {formatVnd(item.unitPrice)}
                          {item.priceChanged && item.previousUnitPrice != null && (
                            <span className="ml-1.5 text-[#B45309]">
                              <span className="line-through text-[#888]">
                                {formatVnd(item.previousUnitPrice)}
                              </span>{" "}
                              (Giá đã đổi)
                            </span>
                          )}
                        </p>

                        {isUnavailable && item.unavailableReason && (
                          <p className="text-xs font-medium text-[#991B1B]">
                            {item.unavailableReason}
                          </p>
                        )}

                        {isCustom && (
                          <CustomBuildDetailsDisclosure
                            buildCode={item.skuOrBuildCode}
                            productSlug={item.productSlug}
                            customComponents={item.customComponents}
                            snapshotJson={item.customSnapshotJson}
                            engravingText={item.engravingText}
                            onNavigateStudio={closeDrawer}
                            compact
                            surface="light"
                          />
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[#171719]/10 pt-2.5">
                      <div className="inline-flex items-center rounded-xl border border-[#171719]/15 bg-white">
                        <button
                          type="button"
                          disabled={itemBusy}
                          onClick={() => void updateQuantity(item.id, item.quantity - 1)}
                          data-testid={`cart-dec-${item.skuOrBuildCode}`}
                          className="inline-flex h-9 w-9 items-center justify-center text-[#171719] hover:bg-[#F6F5F2] disabled:opacity-40"
                          aria-label={`Giảm số lượng ${item.productName}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span
                          data-testid={`cart-qty-${item.skuOrBuildCode}`}
                          className="font-mono-tech min-w-[28px] text-center text-xs font-semibold text-[#171719]"
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={
                            itemBusy || isUnavailable || item.quantity >= item.availableStock
                          }
                          onClick={() => void updateQuantity(item.id, item.quantity + 1)}
                          data-testid={`cart-inc-${item.skuOrBuildCode}`}
                          className="inline-flex h-9 w-9 items-center justify-center text-[#171719] hover:bg-[#F6F5F2] disabled:opacity-40"
                          aria-label={`Tăng số lượng ${item.productName}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p
                        data-testid={`cart-line-total-${item.skuOrBuildCode}`}
                        className={`tabular-price text-sm font-bold ${
                          isUnavailable ? "text-[#991B1B] line-through" : "text-[#171719]"
                        }`}
                      >
                        {formatVnd(item.lineTotal)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Pinned Footer when items exist */}
        {items.length > 0 && (
          <div className="pb-safe border-t border-[#171719]/12 bg-white px-5 pt-4">
            {/* Free Shipping Progress Bar from Backend Quote API */}
            <div
              data-testid="cart-freeship-bar"
              className="mb-3 rounded-xl border border-[#171719]/10 bg-[#F6F5F2] p-3"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#171719]">
                  <Truck className="h-3.5 w-3.5 text-[#C7381E]" />
                  {quoteLoading && !quote
                    ? "Đang tính phí vận chuyển…"
                    : quote
                      ? quote.isFreeShipping
                        ? "Đủ điều kiện miễn phí giao hàng toàn quốc."
                        : `Mua thêm ${formatVnd(quote.remainingForFreeShipping)} để miễn phí vận chuyển.`
                      : "Phí vận chuyển sẽ được tính tại bước thanh toán."}
                </span>
                {quote && (
                  <span className="font-mono-tech text-[11px] font-semibold text-[#C7381E]">
                    {Math.round(freeShipProgress)}%
                  </span>
                )}
              </div>
              {quote && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#171719]/10">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      quote.isFreeShipping ? "bg-[#15803D]" : "bg-[#C7381E]"
                    }`}
                    style={{ width: `${freeShipProgress}%` }}
                  />
                </div>
              )}
            </div>

            <div className="mb-3 flex items-center justify-between text-sm">
              <span className="text-[#595962]">Tạm tính</span>
              <span
                data-testid="cart-subtotal"
                aria-live="polite"
                className="tabular-price font-heading text-lg font-bold text-[#171719]"
              >
                {formatVnd(displaySubtotal)}
              </span>
            </div>

            {hasUnavailable ? (
              <div className="space-y-1.5">
                <button
                  type="button"
                  disabled
                  data-testid="cart-checkout-disabled"
                  className="flex min-h-[50px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-[#171719]/25 px-5 py-3 text-sm font-semibold text-[#171719]/70"
                >
                  Vui lòng xóa sản phẩm không khả dụng
                </button>
              </div>
            ) : (
              <Link
                href="/checkout"
                prefetch={false}
                onClick={closeDrawer}
                data-testid="cart-checkout-link"
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17]"
              >
                <span>{isLoading ? "Đang đồng bộ…" : "Tiến hành thanh toán"}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
