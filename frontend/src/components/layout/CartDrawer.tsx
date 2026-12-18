"use client";

import { useRef } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Sliders,
  Trash2,
  X,
} from "lucide-react";
import { CustomBuildDetailsDisclosure } from "@/components/shared/CustomBuildDetailsDisclosure";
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
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);

  const drawerRef = useRef<HTMLElement>(null);
  useDialogFocusTrap(isDrawerOpen, drawerRef, closeDrawer);

  if (!isDrawerOpen) {
    return null;
  }

  const items = cart?.items ?? [];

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
                const itemBusy = isLoading || mutatingItemId === item.id;

                return (
                  <li
                    key={item.id}
                    data-testid={`cart-item-${item.skuOrBuildCode}`}
                    className="rounded-2xl border border-[#171719]/10 bg-[#F6F5F2] p-3.5"
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={media.imageUrl}
                        alt={media.altText}
                        className="h-16 w-20 shrink-0 rounded-xl border border-[#171719]/10 bg-white object-cover"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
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
                        </p>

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
                          disabled={itemBusy || item.quantity >= item.availableStock}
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
                        className="tabular-price text-sm font-bold text-[#171719]"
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
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="text-[#595962]">Tạm tính</span>
              <span
                data-testid="cart-subtotal"
                aria-live="polite"
                className="tabular-price font-heading text-lg font-bold text-[#171719]"
              >
                {formatVnd(cart?.subtotal ?? 0)}
              </span>
            </div>
            <p className="mb-3 text-xs text-[#595962]">
              {(cart?.subtotal ?? 0) >= 1_000_000
                ? "Đủ điều kiện miễn phí giao hàng toàn quốc."
                : `Mua thêm ${formatVnd(Math.max(0, 1_000_000 - (cart?.subtotal ?? 0)))} để được miễn phí vận chuyển.`}
            </p>
            <Link
              href="/checkout"
              prefetch={false}
              onClick={closeDrawer}
              data-testid="cart-checkout-link"
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17]"
            >
              <span>Tiến hành thanh toán</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
