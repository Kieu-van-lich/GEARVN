"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { X, Cpu, Sparkles, Loader2, ArrowRight, Sliders } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import type { CategoryDto, GearRecommendResponse } from "@/lib/types";

interface AiGearAdvisorModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories?: CategoryDto[];
}

const GENRE_OPTIONS = [
  { id: "FPS", label: "FPS / Valorant / CS2" },
  { id: "MOBA", label: "MOBA / RPG" },
  { id: "Work", label: "Làm việc / Coding" },
  { id: "Audio", label: "Kiểm âm / Studio" },
];

const BUDGET_PRESETS = [3_000_000, 5_000_000, 6_000_000, 10_000_000, 25_000_000];

export function AiGearAdvisorModal({
  isOpen,
  onClose,
  categories,
}: AiGearAdvisorModalProps) {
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
      .catch(() => {
        // Giữ fallback 5 danh mục mặc định nếu API lỗi hoặc request bị hủy
      });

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
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Máy chủ AI Advisor chưa sẵn sàng. Hãy đảm bảo Backend đang chạy.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Trợ lý AI tư vấn Gaming Gear"
      data-testid="ai-advisor-modal"
    >
      <button
        type="button"
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-sm"
        aria-label="Đóng hộp thoại AI"
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#131317] text-[#F4F1EB] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-5 w-5 text-[#D84A2E]" />
            <div>
              <h2 className="font-heading text-lg font-bold">
                Trợ lý AI Tư vấn Gaming Gear
              </h2>
              <p className="text-xs text-[#9E9A91]">
                Phân tích nhu cầu game, kiểu cầm, chất âm &amp; ngân sách VNĐ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-[#9E9A91] hover:text-[#F4F1EB]"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#9E9A91]">
                  Danh mục quan tâm
                </label>
                <select
                  value={categorySlug}
                  onChange={(e) => setCategorySlug(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3 py-2 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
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
                      <option value="tai-nghe">Tai nghe kiểm âm</option>
                      <option value="lot-chuot">Lót chuột</option>
                      <option value="gia-do-laptop">Giá đỡ Laptop</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#9E9A91]">
                  Kiểu cầm chuột (Grip Style)
                </label>
                <select
                  value={gripStyle}
                  onChange={(e) => setGripStyle(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3 py-2 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                >
                  <option value="claw">Claw Grip (Vẩy nhanh)</option>
                  <option value="palm">Palm Grip (Ôm tay)</option>
                  <option value="fingertip">Fingertip Grip (Đầu ngón)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#9E9A91]">
                Thể loại &amp; Tác vụ chính
              </label>
              <div className="flex flex-wrap gap-2">
                {GENRE_OPTIONS.map((g) => {
                  const active = gameGenres.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => toggleGenre(g.id)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "border-[#D84A2E] bg-[#D84A2E] text-[#F4F1EB]"
                          : "border-white/15 bg-[#0A0A0C] text-[#9E9A91] hover:text-[#F4F1EB]"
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
                <label className="mb-1.5 block text-xs font-medium text-[#9E9A91]">
                  Gu âm thanh bàn phím (Sound Profile)
                </label>
                <select
                  value={soundPreference}
                  onChange={(e) => setSoundPreference(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3 py-2 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                >
                  <option value="thock">Thock (Trầm ấm, sâu)</option>
                  <option value="clack">Clack (Đanh, sắc nét)</option>
                  <option value="creamy">Creamy (Mượt, tròn tiếng)</option>
                  <option value="silent">Silent (Êm văn phòng)</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#9E9A91]">
                  Ngân sách tối đa: <span className="font-mono-tech text-[#F4F1EB]">{formatVnd(budgetVnd)}</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {BUDGET_PRESETS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBudgetVnd(val)}
                      className={`font-mono-tech rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                        budgetVnd === val
                          ? "border-[#D84A2E] bg-[#D84A2E]/20 text-[#F4F1EB]"
                          : "border-white/15 bg-[#0A0A0C] text-[#9E9A91] hover:text-[#F4F1EB]"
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
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#D84A2E] px-5 py-2.5 text-sm font-semibold text-[#F4F1EB] transition-colors hover:bg-[#EA5A3D] disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>Phân tích &amp; Đề xuất cấu hình</span>
            </button>
          </form>

          {error && (
            <div className="mt-4 rounded-xl border border-[#D84A2E]/40 bg-[#D84A2E]/15 p-3 text-xs text-[#F4F1EB]">
              {error}
            </div>
          )}

          {result && (
            <div className="mt-6 space-y-4 border-t border-white/10 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[#F4F1EB]">{result.summaryReason}</p>
                <span className="font-mono-tech rounded border border-white/15 px-2 py-0.5 text-[10px] text-[#9E9A91]">
                  {result.source}
                </span>
              </div>

              <div className="space-y-2.5">
                {result.recommendedProducts.map((item) => (
                  <div
                    key={item.slug}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0A0A0C] p-3.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech rounded-full bg-[#D84A2E]/20 px-2 py-0.5 text-[11px] font-semibold text-[#E46045]">
                          {Math.round(item.matchScore * 100)}% phù hợp
                        </span>
                        <span className="font-mono-tech truncate text-xs text-[#9E9A91]">
                          {item.slug}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#F4F1EB]/90">
                        {item.reason}
                      </p>
                    </div>
                    <Link
                      href={`/products/${item.slug}`}
                      onClick={onClose}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-[#F4F1EB] hover:border-[#D84A2E]"
                    >
                      <span>Xem</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>

              {result.suggestedCustomBuild && (
                <div className="rounded-xl border border-[#D84A2E]/40 bg-[#D84A2E]/10 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono-tech text-[11px] uppercase tracking-wider text-[#E46045]">
                        Gợi ý phối màu &amp; linh kiện Studio 3D
                      </p>
                      <p className="mt-1 font-heading text-sm font-semibold text-[#F4F1EB]">
                        {result.suggestedCustomBuild.productSlug}
                      </p>
                    </div>
                    <Link
                      href={`/studio-3d/${result.suggestedCustomBuild.productSlug}?codes=${encodeURIComponent(
                        result.suggestedCustomBuild.componentCodes.join(","),
                      )}`}
                      onClick={onClose}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      <span>Mở trong Studio 3D</span>
                    </Link>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {result.suggestedCustomBuild.componentCodes.map((code) => (
                      <span
                        key={code}
                        className="font-mono-tech rounded border border-white/15 bg-[#0A0A0C] px-2 py-0.5 text-[11px] text-[#F4F1EB]"
                      >
                        {code}
                      </span>
                    ))}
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
