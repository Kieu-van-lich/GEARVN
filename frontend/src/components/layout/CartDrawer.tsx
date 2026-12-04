"use client";

import Link from "next/link";
import { X, Minus, Plus, Trash2, ShoppingBag, Sparkles, ArrowRight } from "lucide-react";
import { CustomBuildDetailsDisclosure } from "@/components/shared/CustomBuildDetailsDisclosure";
import { useCartStore } from "@/stores/cart-store";
import { formatVnd } from "@/lib/format";

export function CartDrawer() {
  const isDrawerOpen = useCartStore((s) => s.isDrawerOpen);
  const closeDrawer = useCartStore((s) => s.closeDrawer);
  const cart = useCartStore((s) => s.cart);
  const isLoading = useCartStore((s) => s.isLoading);
  const error = useCartStore((s) => s.error);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);

  if (!isDrawerOpen) {
    return null;
  }

  const items = cart?.items ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Giỏ hàng GEARVN"
      data-testid="cart-drawer"
    >
      {/* Backdrop */}
      <button
        type="button"
        onClick={closeDrawer}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        aria-label="Đóng giỏ hàng"
      />

      {/* Drawer panel */}
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/15 bg-[#131317] text-[#F4F1EB] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#D84A2E]" />
            <h2 className="font-heading text-lg font-semibold">
              Giỏ hàng ({cart?.totalQuantity ?? 0})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            data-testid="cart-drawer-close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-[#9E9A91] transition-colors hover:border-white/35 hover:text-[#F4F1EB]"
            aria-label="Đóng giỏ hàng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mx-5 mt-3 rounded-lg border border-[#D84A2E]/40 bg-[#D84A2E]/15 px-3 py-2 text-xs text-[#F4F1EB]">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-white/10 bg-[#1B1B21]">
                <ShoppingBag className="h-6 w-6 text-[#9E9A91]" />
              </div>
              <p className="font-heading text-base font-medium text-[#F4F1EB]">
                Giỏ hàng đang trống
              </p>
              <p className="mt-1.5 max-w-xs text-sm text-[#9E9A91]">
                Chọn gear tiêu chuẩn hoặc phối bản build 3D độc bản trong Studio để thêm vào giỏ.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2.5">
                <Link
                  href="/products"
                  prefetch={false}
                  onClick={closeDrawer}
                  className="rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-[#F4F1EB] hover:border-[#D84A2E]"
                >
                  Xem sản phẩm
                </Link>
                <Link
                  href="/studio-3d/gearvn-k75-pro"
                  prefetch={false}
                  onClick={closeDrawer}
                  className="rounded-full bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
                >
                  Mở Studio 3D
                </Link>
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => {
                const isCustom = item.itemType === "CUSTOM_3D";
                return (
                  <li
                    key={item.id}
                    className="rounded-xl border border-white/10 bg-[#1B1B21]/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono-tech inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                              isCustom
                                ? "bg-[#D84A2E]/20 text-[#E46045]"
                                : "bg-white/10 text-[#9E9A91]"
                            }`}
                          >
                            {isCustom && <Sparkles className="h-2.5 w-2.5" />}
                            {isCustom ? "Custom 3D" : "Standard"}
                          </span>
                          <span className="font-mono-tech truncate text-[11px] text-[#9E9A91]">
                            {item.skuOrBuildCode}
                          </span>
                        </div>
                        <Link
                          href={
                            isCustom
                              ? `/studio-3d/${item.productSlug}?build=${encodeURIComponent(item.skuOrBuildCode)}`
                              : `/products/${item.productSlug}`
                          }
                          prefetch={false}
                          onClick={closeDrawer}
                          className="block truncate font-heading text-sm font-semibold text-[#F4F1EB] hover:text-[#D84A2E]"
                        >
                          {item.productName}
                        </Link>
                        {item.variantName && (
                          <p className="text-xs text-[#9E9A91]">{item.variantName}</p>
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
                          />
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => void removeItem(item.id)}
                        className="text-[#9E9A91] transition-colors hover:text-[#D84A2E] disabled:opacity-50"
                        aria-label={`Xóa ${item.productName}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
                      <div className="inline-flex items-center rounded-lg border border-white/15 bg-[#0A0A0C]">
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => void updateQuantity(item.id, item.quantity - 1)}
                          className="px-2 py-1 text-[#9E9A91] hover:text-[#F4F1EB] disabled:opacity-40"
                          aria-label="Giảm số lượng"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="font-mono-tech min-w-[28px] text-center text-xs text-[#F4F1EB]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={isLoading || item.quantity >= item.availableStock}
                          onClick={() => void updateQuantity(item.id, item.quantity + 1)}
                          className="px-2 py-1 text-[#9E9A91] hover:text-[#F4F1EB] disabled:opacity-40"
                          aria-label="Tăng số lượng"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="font-mono-tech text-sm font-semibold text-[#F4F1EB]">
                        {formatVnd(item.lineTotal)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-white/10 bg-[#0A0A0C]/90 px-5 py-4">
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="text-[#9E9A91]">Tạm tính</span>
            <span className="font-mono-tech text-base font-bold text-[#F4F1EB]">
              {formatVnd(cart?.subtotal ?? 0)}
            </span>
          </div>
          <Link
            href="/checkout"
            prefetch={false}
            onClick={closeDrawer}
            className={`flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition-colors ${
              items.length > 0
                ? "bg-[#D84A2E] text-[#F4F1EB] hover:bg-[#EA5A3D]"
                : "border border-white/15 bg-[#131317] text-[#9E9A91] hover:text-[#F4F1EB]"
            }`}
          >
            <span>Thanh toán ngay</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </aside>
    </div>
  );
}
