"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Cpu, Loader2, Sliders, Sparkles, X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import type { CategoryDto, GearRecommendResponse } from "@/lib/types";
import { useDialogFocusTrap } from "@/components/ui/useDialogFocusTrap";

interface AiGearAdvisorModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories?: CategoryDto[];
}

const GENRE_OPTIONS = [
  { id: "FPS", label: "FPS / Valorant / CS2" },
  { id: "MOBA", label: "MOBA / RPG" },
  { id: "Work", label: "Làm việc / Lập trình" },
  { id: "Audio", label: "Kiểm âm / Studio" },
];

const BUDGET_PRESETS = [3_000_000, 5_000_000, 6_000_000, 10_000_000, 25_000_000];

export function AiGearAdvisorModal({
  isOpen,
  onClose,
  categories,
}: AiGearAdvisorModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [categorySlug, setCategorySlug] = useState<string>("");
  const [gameGenres, setGameGenres] = useState<string[]>(["FPS"]);
  const [gripStyle, setGripStyle] = useState<string>("claw");
  const [soundPreference, setSoundPreference] = useState<string>("thock");
  const [budgetVnd, setBudgetVnd] = useState<number>(5_000_000);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GearRecommendResponse | null>(null);
  const [fetchedCategories, setFetchedCategories] = useState<CategoryDto[]>([]);

  const hasPropCategories = Boolean(categories && categories.length > 0);

  useDialogFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (!isOpen || hasPropCategories) {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    void apiFetch<CategoryDto[]>("/api/categories", {
      skipAuth: true,
      trackColdStart: false,
      signal: controller.signal,
    })
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setFetchedCategories(data);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isOpen, hasPropCategories]);

  if (!isOpen) return null;

  const effectiveCategories = hasPropCategories ? categories! : fetchedCategories;

  const toggleGenre = (genre: string) => {
    setGameGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiFetch<GearRecommendResponse>("/api/ai/recommend-gear", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({
          categorySlug: categorySlug || null,
          gameGenres,
          gripStyle: gripStyle || null,
          soundPreference: soundPreference || null,
          budgetVnd,
        }),
      });
      setResult(response);
    } catch {
      setError(
        "Dịch vụ tư vấn AI hiện tạm gián đoạn. Bạn có thể thử lại hoặc tiếp tục duyệt danh mục sản phẩm.",
      );
    } finally {
      setIsLoading(false);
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
        aria-label="Trợ lý AI tư vấn thiết bị"
        data-testid="ai-advisor-modal"
        tabIndex={-1}
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#171719]/15 bg-white text-[#171719] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#171719]/10 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-5 w-5 text-[#C7381E]" />
            <div>
              <h2 className="font-heading text-lg font-bold">
                Tư vấn chọn thiết bị bằng AI
              </h2>
              <p className="text-xs text-[#595962]">
                Gợi ý mẫu phù hợp theo nhu cầu chơi game, kiểu cầm, chất âm và ngân sách
              </p>
            </div>
          </div>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#171719]/15 text-[#595962] hover:border-[#171719] hover:text-[#171719]"
            aria-label="Đóng hộp thoại tư vấn AI"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ai-cat"
                  className="mb-1.5 block text-xs font-semibold text-[#595962]"
                >
                  Danh mục quan tâm
                </label>
                <select
                  id="ai-cat"
                  value={categorySlug}
                  onChange={(e) => setCategorySlug(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#171719]/20 bg-white px-3 py-2 text-sm text-[#171719]"
                >
                  <option value="">Tất cả thiết bị</option>
                  {effectiveCategories.length > 0 ? (
                    effectiveCategories.map((cat) => (
                      <option key={cat.id} value={cat.slug}>
                        {cat.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="ban-phim-co">Bàn phím cơ</option>
                      <option value="chuot-gaming">Chuột Gaming</option>
                      <option value="tai-nghe">Tai nghe</option>
                      <option value="lot-chuot">Lót chuột</option>
                      <option value="gia-do-laptop">Giá đỡ Laptop</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ai-grip"
                  className="mb-1.5 block text-xs font-semibold text-[#595962]"
                >
                  Kiểu cầm chuột
                </label>
                <select
                  id="ai-grip"
                  value={gripStyle}
                  onChange={(e) => setGripStyle(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#171719]/20 bg-white px-3 py-2 text-sm text-[#171719]"
                >
                  <option value="claw">Claw Grip (Vẩy nhanh)</option>
                  <option value="palm">Palm Grip (Ôm lòng bàn tay)</option>
                  <option value="fingertip">Fingertip Grip (Đầu ngón)</option>
                </select>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#595962]">
                Nhu cầu sử dụng chính
              </p>
              <div className="flex flex-wrap gap-2">
                {GENRE_OPTIONS.map((g) => {
                  const active = gameGenres.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleGenre(g.id)}
                      className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? "border-[#C7381E] bg-[#C7381E] text-white"
                          : "border-[#171719]/15 bg-[#F6F5F2] text-[#171719] hover:border-[#171719]/40"
                      }`}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ai-sound"
                  className="mb-1.5 block text-xs font-semibold text-[#595962]"
                >
                  Gu âm thanh bàn phím
                </label>
                <select
                  id="ai-sound"
                  value={soundPreference}
                  onChange={(e) => setSoundPreference(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#171719]/20 bg-white px-3 py-2 text-sm text-[#171719]"
                >
                  <option value="thock">Trầm ấm, sâu (Thock)</option>
                  <option value="clack">Đanh, sắc nét (Clack)</option>
                  <option value="creamy">Mượt, tròn tiếng (Creamy)</option>
                  <option value="silent">Êm, ít tiếng ồn (Silent)</option>
                </select>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#595962]">
                  Ngân sách tối đa:{" "}
                  <span className="tabular-price text-[#171719]">{formatVnd(budgetVnd)}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {BUDGET_PRESETS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={budgetVnd === val}
                      onClick={() => setBudgetVnd(val)}
                      className={`font-mono-tech min-h-[38px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        budgetVnd === val
                          ? "border-[#C7381E] bg-[#FFF1EE] text-[#C7381E]"
                          : "border-[#171719]/15 bg-white text-[#595962] hover:text-[#171719]"
                      }`}
                    >
                      {(val / 1_000_000).toFixed(val % 1_000_000 === 0 ? 0 : 1)}tr
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17] disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang phân tích nhu cầu của bạn…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Gợi ý sản phẩm phù hợp</span>
                </>
              )}
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="mt-4 space-y-3 rounded-xl border border-[#B91C1C]/25 bg-[#FEF2F2] p-4 text-sm text-[#7F1D1D]"
            >
              <p>{error}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[38px] rounded-lg border border-[#171719]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#171719]"
                >
                  Tiếp tục duyệt sản phẩm
                </button>
                <Link
                  href="/products"
                  onClick={onClose}
                  className="inline-flex min-h-[38px] items-center rounded-lg bg-[#171719] px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  Mở danh mục đầy đủ
                </Link>
              </div>
            </div>
          )}

          {result && (
            <div className="mt-6 space-y-4 border-t border-[#171719]/10 pt-5">
              <p className="text-sm font-semibold text-[#171719]">{result.summaryReason}</p>

              <div className="space-y-2.5">
                {result.recommendedProducts.map((item) => (
                  <div
                    key={item.slug}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#171719]/12 bg-[#F6F5F2] p-3.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech rounded-md bg-[#FFF1EE] px-2 py-0.5 text-xs font-semibold text-[#C7381E]">
                          {Math.round(item.matchScore * 100)}% phù hợp
                        </span>
                        <span className="font-mono-tech truncate text-xs text-[#595962]">
                          {item.slug}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-[#171719]">
                        {item.reason}
                      </p>
                    </div>
                    <Link
                      href={`/products/${encodeURIComponent(item.slug)}`}
                      onClick={onClose}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-[#171719]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#171719] hover:border-[#C7381E] hover:text-[#C7381E]"
                    >
                      <span>Xem</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>

              {result.suggestedCustomBuild && (
                <div className="rounded-xl border border-[#C7381E]/30 bg-[#FFF7F5] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#C7381E]">
                        Gợi ý cấu hình Studio 3D
                      </p>
                      <p className="mt-0.5 font-heading text-sm font-bold text-[#171719]">
                        {result.suggestedCustomBuild.productSlug}
                      </p>
                    </div>
                    <Link
                      href={`/studio-3d/${encodeURIComponent(
                        result.suggestedCustomBuild.productSlug,
                      )}?codes=${encodeURIComponent(
                        result.suggestedCustomBuild.componentCodes.join(","),
                      )}`}
                      onClick={onClose}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#C7381E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AE2E17]"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      <span>Mở trong Studio 3D</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
