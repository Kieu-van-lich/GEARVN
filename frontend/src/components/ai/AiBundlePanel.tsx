"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarClock,
  Check,
  Loader2,
  Lock,
  ShoppingBag,
  Sparkles,
  Unlock,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd, getFallbackProductImage } from "@/lib/format";
import type {
  AiBundleOptionDto,
  AiSetupBundleResponse,
  CategoryDto,
} from "@/lib/types";
import { useCartStore } from "@/stores/cart-store";
import { sendAiSignalNonBlocking } from "@/components/ai/user-profile";

interface AiBundlePanelProps {
  categories: CategoryDto[];
  initialResult?: AiSetupBundleResponse | null;
  onCloseModal?: () => void;
}

const DEFAULT_BUNDLE_CATS = ["ban-phim-co", "chuot-gaming", "tai-nghe", "lot-chuot"];
const BUNDLE_BUDGET_PRESETS = [2_000_000, 3_500_000, 5_000_000, 8_000_000];
const BUNDLE_USAGES = [
  { id: "FPS", label: "FPS / Valorant / CS2" },
  { id: "Work", label: "Làm việc / Lập trình" },
  { id: "Audio", label: "Kiểm âm / Nghe nhạc" },
  { id: "Study", label: "Học tập / Di động" },
];

export function AiBundlePanel({
  categories,
  initialResult = null,
  onCloseModal,
}: AiBundlePanelProps) {
  const addCartItem = useCartStore((s) => s.addItem);

  const [selectedCats, setSelectedCats] = useState<string[]>(DEFAULT_BUNDLE_CATS);
  const [totalBudget, setTotalBudget] = useState<number>(5_000_000);
  const [unlimitedBudget, setUnlimitedBudget] = useState(false);
  const [usages, setUsages] = useState<string[]>([]);
  const [lockedSlugs, setLockedSlugs] = useState<string[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiSetupBundleResponse | null>(initialResult);
  const [activeTierIndex, setActiveTierIndex] = useState(0);
  const [swappedByCat, setSwappedByCat] = useState<Record<string, { slug: string; name: string; price: number; imageUrl?: string | null; variantId?: string | null }>>({});
  const [confirmCartOpen, setConfirmCartOpen] = useState(false);
  const [cartAdding, setCartAdding] = useState(false);
  const [cartNotice, setCartNotice] = useState<string | null>(null);

  const catOptions =
    categories.length > 0
      ? categories
      : [
          { id: "c1", slug: "ban-phim-co", name: "Bàn phím cơ", sortOrder: 1, productCount: 2 },
          { id: "c2", slug: "chuot-gaming", name: "Chuột Gaming", sortOrder: 2, productCount: 2 },
          { id: "c3", slug: "tai-nghe", name: "Tai nghe", sortOrder: 3, productCount: 2 },
          { id: "c4", slug: "lot-chuot", name: "Lót chuột", sortOrder: 4, productCount: 2 },
          { id: "c5", slug: "gia-do-laptop", name: "Giá đỡ Laptop", sortOrder: 5, productCount: 2 },
        ];

  const toggleCat = (slug: string) => {
    setSelectedCats((prev) =>
      prev.includes(slug) ? (prev.length > 1 ? prev.filter((c) => c !== slug) : prev) : [...prev, slug],
    );
  };

  const toggleUsage = (id: string) => {
    setUsages((prev) => (prev.includes(id) ? prev.filter((u) => u !== id) : [...prev, id]));
  };

  const runOptimize = async (overrideLocks?: string[]) => {
    setIsLoading(true);
    setError(null);
    setCartNotice(null);
    setConfirmCartOpen(false);
    setSwappedByCat({});
    try {
      const data = await apiFetch<AiSetupBundleResponse>("/api/ai/recommend-bundle", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({
          requiredCategories: selectedCats,
          totalBudgetVnd: unlimitedBudget ? 0 : totalBudget,
          gameGenres: usages,
          lockedSlugs: overrideLocks ?? lockedSlugs,
        }),
      });
      setResult(data);
      setActiveTierIndex(0);
    } catch {
      setError("Không thể tối ưu bộ setup lúc này. Bạn vui lòng thử lại sau giây lát.");
    } finally {
      setIsLoading(false);
    }
  };

  const activeBundle: AiBundleOptionDto | null =
    result && result.bundles.length > 0
      ? result.bundles[Math.min(activeTierIndex, result.bundles.length - 1)]
      : null;

  const effectiveBundleItems = activeBundle
    ? activeBundle.items.map((item) => {
        const swap = swappedByCat[item.categorySlug];
        if (!swap) return item;
        return {
          ...item,
          slug: swap.slug,
          productName: swap.name,
          actualPrice: swap.price,
          imageUrl: swap.imageUrl ?? item.imageUrl,
          defaultVariantId: swap.variantId ?? item.defaultVariantId,
        };
      })
    : [];

  const effectiveTotalPrice = effectiveBundleItems.reduce((sum, it) => sum + it.actualPrice, 0);

  const handleToggleLock = (slug: string) => {
    setLockedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  };

  const handleConfirmAddBundleToCart = async () => {
    if (!activeBundle || cartAdding) return;
    setCartAdding(true);
    setCartNotice(null);
    let addedCount = 0;
    try {
      for (const item of effectiveBundleItems) {
        if (item.defaultVariantId) {
          const ok = await addCartItem({ variantId: item.defaultVariantId, quantity: 1 }, false);
          if (ok) {
            addedCount++;
            sendAiSignalNonBlocking({
              productSlug: item.slug,
              feedbackType: "",
              signalType: "add_to_cart",
            });
          }
        }
      }
      setConfirmCartOpen(false);
      setCartNotice(
        addedCount > 0
          ? `Đã thêm ${addedCount}/${effectiveBundleItems.length} thiết bị trong bộ setup vào giỏ hàng.`
          : "Không thể thêm trực tiếp (một số mẫu cần chọn phiên bản tại trang chi tiết).",
      );
    } finally {
      setCartAdding(false);
    }
  };

  const bookableFirstSlug = activeBundle?.bookableSlugs[0];

  return (
    <div className="space-y-4" data-testid="ai-bundle-panel">
      <div className="space-y-3 rounded-2xl border border-[#DEDBD5] bg-[#F7F6F3] p-4">
        <div>
          <p className="mb-1.5 text-xs font-semibold text-[#1A1917]">
            1. Chọn các danh mục muốn có trong bộ setup
          </p>
          <div className="flex flex-wrap gap-1.5">
            {catOptions.map((cat) => {
              const active = selectedCats.includes(cat.slug);
              return (
                <button
                  key={cat.slug}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleCat(cat.slug)}
                  className={`min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                      : "border-[#DEDBD5] bg-white text-[#1A1917] hover:border-[#BB4024]/50"
                  }`}
                >
                  {active ? "✓ " : ""}
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-[#1A1917]">2. Nhu cầu chính (tùy chọn)</p>
          <div className="flex flex-wrap gap-1.5">
            {BUNDLE_USAGES.map((u) => {
              const active = usages.includes(u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleUsage(u.id)}
                  className={`min-h-[34px] rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-[#1A1917] bg-[#1A1917] text-white"
                      : "border-[#DEDBD5] bg-white text-[#69655F] hover:text-[#1A1917]"
                  }`}
                >
                  {u.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="bundle-budget-range" className="text-xs font-semibold text-[#1A1917]">
              3. Tổng ngân sách bộ setup:{" "}
              <span className="font-mono-tech text-[#BB4024]">
                {unlimitedBudget ? "Không giới hạn" : formatVnd(totalBudget)}
              </span>
            </label>
            <button
              type="button"
              onClick={() => setUnlimitedBudget((v) => !v)}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                unlimitedBudget
                  ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                  : "border-[#DEDBD5] bg-white text-[#69655F]"
              }`}
            >
              Không giới hạn
            </button>
          </div>
          {!unlimitedBudget && (
            <div className="space-y-2">
              <input
                id="bundle-budget-range"
                type="range"
                min={500_000}
                max={12_000_000}
                step={250_000}
                value={totalBudget}
                onChange={(e) => setTotalBudget(Number(e.target.value))}
                className="w-full accent-[#BB4024]"
              />
              <div className="flex flex-wrap gap-1.5">
                {BUNDLE_BUDGET_PRESETS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTotalBudget(val)}
                    className={`font-mono-tech rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      totalBudget === val
                        ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                        : "border-[#DEDBD5] bg-white text-[#69655F]"
                    }`}
                  >
                    {(val / 1_000_000).toFixed(val % 1_000_000 === 0 ? 0 : 1)}tr
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          data-testid="ai-bundle-submit-btn"
          disabled={isLoading}
          onClick={() => void runOptimize()}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#BB4024] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9E341C] disabled:opacity-60"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang tối ưu bộ setup theo ngân sách…</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Tối ưu bộ setup ({selectedCats.length} danh mục)</span>
            </>
          )}
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#B91C1C]/25 bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
          {error}
        </div>
      )}

      {result && result.status === "insufficient_budget" && (
        <div
          data-testid="ai-bundle-insufficient"
          className="space-y-2.5 rounded-2xl border border-[#BB4024]/30 bg-[#FFF5EF] p-4"
        >
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[#BB4024]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Ngân sách hiện chưa đủ cho toàn bộ danh mục đã chọn</span>
          </p>
          <p className="text-xs leading-relaxed text-[#1A1917]">{result.summaryReason}</p>
          {result.minRequiredBudget && (
            <button
              type="button"
              onClick={() => {
                setUnlimitedBudget(false);
                setTotalBudget(result.minRequiredBudget!);
              }}
              className="rounded-xl bg-[#BB4024] px-3.5 py-2 text-xs font-semibold text-white"
            >
              Đặt ngân sách tối thiểu {formatVnd(result.minRequiredBudget)}
            </button>
          )}
        </div>
      )}

      {activeBundle && (
        <div className="space-y-3 rounded-2xl border border-[#DEDBD5] bg-white p-4" data-testid="ai-bundle-results">
          {(result?.isFallback || result?.source === "mock-rule-v1") && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Hệ thống đang sử dụng gợi ý dự phòng dựa trên thông tin sản phẩm hiện có.
            </div>
          )}
          {result && result.bundles.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {result.bundles.map((b, idx) => (
                <button
                  key={b.tier}
                  type="button"
                  onClick={() => {
                    setActiveTierIndex(idx);
                    setSwappedByCat({});
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    idx === activeTierIndex
                      ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                      : "border-[#DEDBD5] bg-[#F7F6F3] text-[#69655F]"
                  }`}
                >
                  {b.label} · {formatVnd(b.totalPrice)}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DEDBD5] pb-2.5">
            <div>
              <h4 className="font-heading text-base font-bold text-[#1A1917]">{activeBundle.label}</h4>
              <p className="text-xs text-[#69655F]">{activeBundle.explanation}</p>
            </div>
            <div className="text-right">
              <p className="font-mono-tech tabular-price text-lg font-bold text-[#BB4024]">
                {formatVnd(effectiveTotalPrice)}
              </p>
              {!unlimitedBudget && totalBudget > 0 && (
                <p
                  className={`text-[11px] font-medium ${
                    effectiveTotalPrice <= totalBudget ? "text-[#186244]" : "text-[#BB4024]"
                  }`}
                >
                  {effectiveTotalPrice <= totalBudget
                    ? `Còn dư ${formatVnd(totalBudget - effectiveTotalPrice)}`
                    : `Vượt ${formatVnd(effectiveTotalPrice - totalBudget)}`}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            {effectiveBundleItems.map((item) => {
              const isLocked = lockedSlugs.includes(item.slug);
              return (
                <div
                  key={`${item.categorySlug}-${item.slug}`}
                  className="flex flex-col gap-2 rounded-xl border border-[#DEDBD5] bg-[#F7F6F3] p-3 sm:flex-row sm:items-center"
                >
                  <img
                    src={getFallbackProductImage(item.slug, item.imageUrl)}
                    alt={item.productName}
                    className="h-14 w-16 shrink-0 rounded-lg border border-[#DEDBD5] bg-white object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#69655F]">
                      {item.categoryName}
                    </p>
                    <Link
                      href={`/products/${encodeURIComponent(item.slug)}`}
                      onClick={onCloseModal}
                      className="font-heading text-sm font-bold text-[#1A1917] hover:text-[#BB4024]"
                    >
                      {item.productName}
                    </Link>
                    {item.alternatives.length > 0 && (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span className="text-[11px] text-[#69655F]">Đổi mẫu:</span>
                        {item.alternatives.slice(0, 2).map((alt) => (
                          <button
                            key={alt.slug}
                            type="button"
                            onClick={() =>
                              setSwappedByCat((prev) => ({
                                ...prev,
                                [item.categorySlug]: {
                                  slug: alt.slug,
                                  name: alt.productName,
                                  price: alt.actualPrice,
                                  imageUrl: alt.imageUrl,
                                  variantId: alt.defaultVariantId,
                                },
                              }))
                            }
                            className="rounded-md border border-[#DEDBD5] bg-white px-2 py-0.5 text-[11px] text-[#1A1917] hover:border-[#BB4024] hover:text-[#BB4024]"
                          >
                            {alt.productName} ({formatVnd(alt.actualPrice)})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end">
                    <span className="font-mono-tech tabular-price text-sm font-bold text-[#1A1917]">
                      {formatVnd(item.actualPrice)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleLock(item.slug)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                        isLocked
                          ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                          : "border-[#DEDBD5] bg-white text-[#69655F]"
                      }`}
                    >
                      {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                      <span>{isLocked ? "Đã khóa" : "Giữ mẫu"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {activeBundle.bookingLimitNote && (
            <p className="text-xs text-[#69655F]">{activeBundle.bookingLimitNote}</p>
          )}

          {cartNotice && (
            <div className="flex items-center gap-1.5 rounded-xl border border-[#186244]/30 bg-[#E8F5EE] px-3 py-2 text-xs font-medium text-[#186244]">
              <Check className="h-4 w-4 shrink-0" />
              <span>{cartNotice}</span>
            </div>
          )}

          {!confirmCartOpen ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmCartOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#BB4024] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E341C]"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Thêm cả bộ vào giỏ</span>
              </button>
              {bookableFirstSlug && (
                <Link
                  href={`/booking?product=${encodeURIComponent(bookableFirstSlug)}`}
                  onClick={onCloseModal}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DEDBD5] bg-white px-4 py-2 text-xs font-semibold text-[#1A1917] hover:border-[#BB4024] hover:text-[#BB4024]"
                >
                  <CalendarClock className="h-4 w-4" />
                  <span>Đặt lịch thử tại Showroom (tối đa 3 món)</span>
                </Link>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BB4024]/30 bg-[#FFF5EF] p-3">
              <p className="text-xs font-medium text-[#1A1917]">
                Xác nhận thêm {effectiveBundleItems.length} sản phẩm ({formatVnd(effectiveTotalPrice)}) vào giỏ hàng?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmCartOpen(false)}
                  className="rounded-lg border border-[#DEDBD5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1917]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={cartAdding}
                  onClick={() => void handleConfirmAddBundleToCart()}
                  className="rounded-lg bg-[#BB4024] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {cartAdding ? "Đang thêm…" : "Xác nhận thêm"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
