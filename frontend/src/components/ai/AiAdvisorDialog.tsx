"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Cpu,
  Headphones,
  Keyboard,
  Laptop,
  Layers,
  Loader2,
  MessageSquare,
  Mouse,
  Package,
  RefreshCw,
  Sliders,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import type { CategoryDto, GearRecommendResponse } from "@/lib/types";
import { useDialogFocusTrap } from "@/components/ui/useDialogFocusTrap";
import { AiBundlePanel } from "@/components/ai/AiBundlePanel";
import { AiChatPanel } from "@/components/ai/AiChatPanel";
import { AiFeedbackBar } from "@/components/ai/AiFeedbackBar";
import { AiRecommendationCard } from "@/components/ai/AiRecommendationCard";
import { getAiUserProfile } from "@/components/ai/user-profile";

export interface AiAdvisorDialogProps {
  isOpen: boolean;
  onClose: () => void;
  categories?: CategoryDto[];
  initialTab?: "quick" | "chat";
}

type AdvisorTab = "quick" | "chat";

const USAGE_OPTIONS_BY_CAT: Record<string, { id: string; label: string }[]> = {
  "ban-phim-co": [
    { id: "FPS", label: "FPS / Valorant / CS2" },
    { id: "MOBA", label: "MOBA / RPG" },
    { id: "Work", label: "Làm việc / Lập trình" },
    { id: "Study", label: "Học tập" },
    { id: "Creative", label: "Thiết kế / Sáng tạo" },
  ],
  "chuot-gaming": [
    { id: "FPS", label: "FPS / Valorant / CS2" },
    { id: "MOBA", label: "MOBA / RPG" },
    { id: "Work", label: "Làm việc cả ngày" },
    { id: "Creative", label: "Thiết kế / Chỉnh sửa" },
  ],
  "tai-nghe": [
    { id: "Audio", label: "Kiểm âm / Studio" },
    { id: "Music", label: "Nghe nhạc Hi-Fi" },
    { id: "FPS", label: "Nghe tiếng bước chân FPS" },
    { id: "Study", label: "Học online / Họp" },
    { id: "Livestream", label: "Livestream" },
  ],
  "lot-chuot": [
    { id: "FPS", label: "FPS / Valorant / CS2" },
    { id: "MOBA", label: "MOBA / Tracking nhanh" },
    { id: "Work", label: "Làm việc / setup gọn" },
  ],
  "gia-do-laptop": [
    { id: "Work", label: "Làm việc cố định" },
    { id: "Study", label: "Mang đi học / Di động" },
    { id: "Creative", label: "Thiết kế / Màn hình phụ" },
  ],
  _default: [
    { id: "FPS", label: "FPS / Valorant / CS2" },
    { id: "MOBA", label: "MOBA / RPG" },
    { id: "Work", label: "Làm việc / Lập trình" },
    { id: "Study", label: "Học tập" },
    { id: "Audio", label: "Kiểm âm / Nghe nhạc" },
    { id: "Livestream", label: "Livestream" },
  ],
};

const BUDGET_CONFIG_BY_CAT: Record<string, { min: number; max: number; step: number; presets: number[] }> = {
  "ban-phim-co": { min: 500_000, max: 5_000_000, step: 100_000, presets: [1_000_000, 1_500_000, 2_500_000, 3_500_000] },
  "chuot-gaming": { min: 300_000, max: 2_500_000, step: 50_000, presets: [600_000, 800_000, 1_200_000, 2_000_000] },
  "tai-nghe": { min: 400_000, max: 5_000_000, step: 100_000, presets: [700_000, 1_500_000, 2_500_000, 3_500_000] },
  "lot-chuot": { min: 50_000, max: 2_500_000, step: 50_000, presets: [100_000, 300_000, 1_000_000, 2_000_000] },
  "gia-do-laptop": { min: 50_000, max: 600_000, step: 10_000, presets: [80_000, 150_000, 300_000, 500_000] },
  _default: { min: 100_000, max: 5_000_000, step: 100_000, presets: [700_000, 1_500_000, 3_000_000, 5_000_000] },
};

function CategoryIcon({ slug }: { slug: string }) {
  switch (slug) {
    case "ban-phim-co":
      return <Keyboard className="h-4 w-4" />;
    case "chuot-gaming":
      return <Mouse className="h-4 w-4" />;
    case "tai-nghe":
      return <Headphones className="h-4 w-4" />;
    case "lot-chuot":
      return <Square className="h-4 w-4" />;
    case "gia-do-laptop":
      return <Laptop className="h-4 w-4" />;
    case "__bundle__":
      return <Layers className="h-4 w-4" />;
    default:
      return <Package className="h-4 w-4" />;
  }
}

function formatQuickPrice(vnd: number): string {
  if (vnd >= 1_000_000) {
    const tr = vnd / 1_000_000;
    return `${Number.isInteger(tr) ? tr.toFixed(0) : tr.toFixed(1)}tr`;
  }
  return `${Math.round(vnd / 1_000)}k`;
}

export function AiAdvisorDialog({
  isOpen,
  onClose,
  categories,
  initialTab = "quick",
}: AiAdvisorDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  const [activeTab, setActiveTab] = useState<AdvisorTab>(initialTab);
  const [fetchedCategories, setFetchedCategories] = useState<CategoryDto[]>([]);

  // BUG 06 FIX: Start completely neutral — NEVER pre-fill FPS / Claw / Thock / 5M!
  const [categorySlug, setCategorySlug] = useState<string>(""); // "" = all, "__bundle__" = setup bundle
  const [gameGenres, setGameGenres] = useState<string[]>([]);
  const [gripStyle, setGripStyle] = useState<string>(""); // "" = Không chắc / Không ưu tiên
  const [soundPreference, setSoundPreference] = useState<string>("");
  const [extraTrait, setExtraTrait] = useState<string>(""); // category-specific soft trait (e.g., isolation, pad surface, portability, rapid trigger)
  const [preferredColor, setPreferredColor] = useState<string>("");
  const [budgetUnlimited, setBudgetUnlimited] = useState<boolean>(true);
  const [budgetVnd, setBudgetVnd] = useState<number>(1_500_000);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GearRecommendResponse | null>(null);
  const [lastSubmittedKey, setLastSubmittedKey] = useState<string>("");

  const hasPropCategories = Boolean(categories && categories.length > 0);
  useDialogFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort();
      setIsLoading(false);
      return;
    }
    if (hasPropCategories) return;

    const controller = new AbortController();
    void apiFetch<CategoryDto[]>("/api/categories", {
      skipAuth: true,
      trackColdStart: false,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data)) {
          setFetchedCategories(data);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [isOpen, hasPropCategories]);

  const effectiveCategories = hasPropCategories ? categories! : fetchedCategories;

  const budgetCfg = useMemo(
    () => BUDGET_CONFIG_BY_CAT[categorySlug] ?? BUDGET_CONFIG_BY_CAT._default,
    [categorySlug],
  );

  const usageOptions = useMemo(
    () => USAGE_OPTIONS_BY_CAT[categorySlug] ?? USAGE_OPTIONS_BY_CAT._default,
    [categorySlug],
  );

  const currentCriteriaKey = JSON.stringify({
    categorySlug,
    gameGenres: [...gameGenres].sort(),
    gripStyle: categorySlug === "chuot-gaming" || !categorySlug ? gripStyle : "",
    soundPreference: categorySlug === "ban-phim-co" || !categorySlug ? soundPreference : "",
    extraTrait,
    preferredColor,
    budgetVnd: budgetUnlimited ? 0 : budgetVnd,
  });

  // BUG 08 FIX: Detect stale results whenever user modifies any criterion after receiving results
  const isStaleResult = Boolean(result && lastSubmittedKey && lastSubmittedKey !== currentCriteriaKey);

  if (!isOpen) return null;

  const handleCategoryChange = (nextSlug: string) => {
    setCategorySlug(nextSlug);
    // Clear criteria irrelevant to the newly chosen category (BUG 06)
    if (nextSlug !== "chuot-gaming") setGripStyle("");
    if (nextSlug !== "ban-phim-co") setSoundPreference("");
    setExtraTrait("");
    // Keep only genres relevant to the new category
    const allowedGenres = new Set((USAGE_OPTIONS_BY_CAT[nextSlug] ?? USAGE_OPTIONS_BY_CAT._default).map((o) => o.id));
    setGameGenres((prev) => prev.filter((g) => allowedGenres.has(g)));
    // Adjust budget slider default smoothly into the category's real price band
    const cfg = BUDGET_CONFIG_BY_CAT[nextSlug] ?? BUDGET_CONFIG_BY_CAT._default;
    if (!budgetUnlimited && (budgetVnd < cfg.min || budgetVnd > cfg.max)) {
      setBudgetVnd(cfg.presets[1] ?? cfg.presets[0]);
    }
  };

  const toggleGenre = (id: string) => {
    setGameGenres((prev) => (prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]));
  };

  const runRecommendation = async (overrideBudget?: number) => {
    if (isLoading) return; // Double-submit protection
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    const effectiveBudget =
      typeof overrideBudget === "number"
        ? overrideBudget
        : budgetUnlimited
          ? 0
          : budgetVnd;

    if (typeof overrideBudget === "number") {
      setBudgetUnlimited(overrideBudget <= 0);
      if (overrideBudget > 0) setBudgetVnd(overrideBudget);
    }

    setIsLoading(true);
    setError(null);

    const payload = {
      categorySlug: categorySlug && categorySlug !== "__bundle__" ? categorySlug : null,
      gameGenres,
      gripStyle: categorySlug === "chuot-gaming" || !categorySlug ? gripStyle || null : null,
      soundPreference: categorySlug === "ban-phim-co" || !categorySlug ? soundPreference || null : null,
      preferredColor: preferredColor || null,
      freeText: extraTrait || null,
      budgetVnd: effectiveBudget,
      userProfile: getAiUserProfile(),
      limit: 3,
    };

    const submittedKey = JSON.stringify({
      categorySlug,
      gameGenres: [...gameGenres].sort(),
      gripStyle: payload.gripStyle || "",
      soundPreference: payload.soundPreference || "",
      extraTrait,
      preferredColor,
      budgetVnd: effectiveBudget,
    });

    try {
      const response = await apiFetch<GearRecommendResponse>("/api/ai/recommend-gear", {
        method: "POST",
        skipAuth: true,
        signal: controller.signal,
        body: JSON.stringify(payload),
      });

      if (controller.signal.aborted || seq !== requestSeqRef.current) return;
      setResult(response);
      setLastSubmittedKey(submittedKey);
    } catch (err) {
      if (controller.signal.aborted || seq !== requestSeqRef.current) return;
      const isAbort = err instanceof Error && err.name === "AbortError";
      if (!isAbort) {
        setError(
          "Dịch vụ tư vấn AI đang khởi động hoặc tạm gián đoạn. Bạn có thể thử lại hoặc tiếp tục xem danh mục sản phẩm.",
        );
      }
    } finally {
      if (!controller.signal.aborted && seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runRecommendation();
  };

  const isBundleMode = categorySlug === "__bundle__";
  const hasCategoryStep =
    categorySlug === "ban-phim-co" ||
    categorySlug === "chuot-gaming" ||
    categorySlug === "tai-nghe" ||
    categorySlug === "lot-chuot" ||
    categorySlug === "gia-do-laptop";
  const budgetStepNumber = hasCategoryStep ? 4 : 3;

  const handleResetCriteria = () => {
    abortRef.current?.abort();
    setIsLoading(false);
    setCategorySlug("");
    setGameGenres([]);
    setGripStyle("");
    setSoundPreference("");
    setExtraTrait("");
    setPreferredColor("");
    setBudgetUnlimited(true);
    setBudgetVnd(1_500_000);
    setResult(null);
    setError(null);
    setLastSubmittedKey("");
  };

  const categoryCards: { slug: string; name: string }[] = [
    { slug: "", name: "Tất cả thiết bị" },
    ...(effectiveCategories.length > 0
      ? effectiveCategories.map((c) => ({ slug: c.slug, name: c.name }))
      : [
          { slug: "ban-phim-co", name: "Bàn phím cơ" },
          { slug: "chuot-gaming", name: "Chuột Gaming" },
          { slug: "tai-nghe", name: "Tai nghe" },
          { slug: "lot-chuot", name: "Lót chuột" },
          { slug: "gia-do-laptop", name: "Giá đỡ Laptop" },
        ]),
    { slug: "__bundle__", name: "Tư vấn cả bộ setup" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Trợ lý AI tư vấn thiết bị GEARVN Atelier"
        data-testid="ai-advisor-modal"
        tabIndex={-1}
        className="relative flex h-[94vh] w-full max-w-[1060px] flex-col overflow-hidden rounded-t-2xl border border-[#DEDBD5] bg-[#F7F6F3] text-[#1A1917] shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-2xl"
      >
        {/* Fixed Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#DEDBD5] bg-white px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF5EF] text-[#BB4024]">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-base font-bold text-[#1A1917] sm:text-lg">
                Trợ lý AI tư vấn GEARVN Atelier
              </h2>
              <p className="text-xs text-[#69655F]">
                Đối chiếu thông số thực tế, tồn kho và ngân sách của bạn
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode Switcher: Chọn nhanh | Trò chuyện với AI */}
            <div
              role="tablist"
              aria-label="Chế độ tư vấn AI"
              className="inline-flex rounded-xl border border-[#DEDBD5] bg-[#F7F6F3] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "quick"}
                data-testid="ai-tab-quick"
                onClick={() => setActiveTab("quick")}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  activeTab === "quick"
                    ? "bg-white text-[#BB4024] shadow-xs"
                    : "text-[#69655F] hover:text-[#1A1917]"
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>Chọn nhanh</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "chat"}
                data-testid="ai-tab-chat"
                onClick={() => setActiveTab("chat")}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  activeTab === "chat"
                    ? "bg-white text-[#BB4024] shadow-xs"
                    : "text-[#69655F] hover:text-[#1A1917]"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Trò chuyện với AI</span>
              </button>
            </div>

            <button
              type="button"
              data-autofocus
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DEDBD5] bg-white text-[#69655F] transition-colors hover:border-[#1A1917] hover:text-[#1A1917]"
              aria-label="Đóng hộp thoại tư vấn AI"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 sm:px-6 sm:py-5 sm:pb-6">
          {activeTab === "chat" ? (
            <AiChatPanel categories={effectiveCategories} onCloseModal={onClose} />
          ) : (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* LEFT COLUMN — Dynamic Questionnaire */}
              <div className="space-y-4 lg:col-span-5">
                <form id="ai-quick-advisor-form" onSubmit={handleSubmit} className="space-y-4">
                  {/* Step 1: Category cards (includes dynamic DB categories + Setup Bundle) */}
                  <section className="rounded-2xl border border-[#DEDBD5] bg-white p-3.5">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#69655F]">
                      1. Bạn đang tìm thiết bị nào?
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {categoryCards.map((cat) => {
                        const selected = categorySlug === cat.slug;
                        return (
                          <button
                            key={cat.slug || "all"}
                            type="button"
                            data-testid={`ai-cat-${cat.slug || "all"}`}
                            aria-pressed={selected}
                            onClick={() => handleCategoryChange(cat.slug)}
                            className={`flex min-h-[40px] items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                              selected
                                ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                                : "border-[#DEDBD5] bg-[#F7F6F3] text-[#1A1917] hover:border-[#BB4024]/50"
                            }`}
                          >
                            <CategoryIcon slug={cat.slug} />
                            <span className="truncate">{cat.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {!isBundleMode && (
                    <>
                      {/* Step 2: Usage */}
                      <section className="rounded-2xl border border-[#DEDBD5] bg-white p-3.5">
                        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#69655F]">
                          2. Mục đích sử dụng chính (tùy chọn)
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {usageOptions.map((opt) => {
                            const active = gameGenres.includes(opt.id);
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => toggleGenre(opt.id)}
                                className={`min-h-[34px] rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                  active
                                    ? "border-[#1A1917] bg-[#1A1917] text-white"
                                    : "border-[#DEDBD5] bg-[#F7F6F3] text-[#1A1917] hover:border-[#1A1917]/40"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      {/* Step 3: Category-specific preferences (ONLY shown when relevant!) */}
                      {categorySlug === "ban-phim-co" && (
                        <section className="space-y-3 rounded-2xl border border-[#DEDBD5] bg-white p-3.5">
                          <p className="text-xs font-bold uppercase tracking-wide text-[#69655F]">
                            3. Sở thích bàn phím cơ
                          </p>
                          <div>
                            <label htmlFor="ai-sound" className="mb-1 block text-xs font-medium text-[#1A1917]">
                              Gu âm thanh khi gõ
                            </label>
                            <select
                              id="ai-sound"
                              value={soundPreference}
                              onChange={(e) => setSoundPreference(e.target.value)}
                              className="min-h-[42px] w-full rounded-xl border border-[#DEDBD5] bg-[#F7F6F3] px-3 py-2 text-xs font-medium text-[#1A1917]"
                            >
                              <option value="">Không có ưu tiên / Chưa chắc</option>
                              <option value="thock">Âm trầm ấm, sâu (Thock)</option>
                              <option value="clack">Đanh rõ, sắc nét (Clack)</option>
                              <option value="creamy">Mượt, tròn tiếng (Creamy)</option>
                              <option value="silent">Gõ êm yên tĩnh cho văn phòng (Silent)</option>
                            </select>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { val: "", label: "Không yêu cầu thêm" },
                              { val: "rapid trigger hall effect", label: "Cần Rapid Trigger 0.1mm" },
                              { val: "layout 75% gasket mount", label: "Ưu tiên Layout 75% Gasket" },
                            ].map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => setExtraTrait(opt.val)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                                  extraTrait === opt.val
                                    ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                                    : "border-[#DEDBD5] bg-[#F7F6F3] text-[#69655F]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {categorySlug === "chuot-gaming" && (
                        <section className="space-y-3 rounded-2xl border border-[#DEDBD5] bg-white p-3.5">
                          <p className="text-xs font-bold uppercase tracking-wide text-[#69655F]">
                            3. Kiểu cầm & cảm giác chuột
                          </p>
                          <div>
                            <label htmlFor="ai-grip" className="mb-1 block text-xs font-medium text-[#1A1917]">
                              Kiểu cầm chuột quen thuộc
                            </label>
                            <select
                              id="ai-grip"
                              value={gripStyle}
                              onChange={(e) => setGripStyle(e.target.value)}
                              className="min-h-[42px] w-full rounded-xl border border-[#DEDBD5] bg-[#F7F6F3] px-3 py-2 text-xs font-medium text-[#1A1917]"
                            >
                              <option value="">Không rõ kiểu cầm / Không ưu tiên</option>
                              <option value="claw">Claw Grip (Co ngón, vẩy nhanh)</option>
                              <option value="palm">Palm Grip (Ôm trọn lòng bàn tay)</option>
                              <option value="fingertip">Fingertip Grip (Chạm đầu ngón)</option>
                            </select>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { val: "", label: "Trọng lượng nào cũng được" },
                              { val: "khong thich chuot nang sieu nhe duoi 50g", label: "Ưu tiên siêu nhẹ (<50g)" },
                            ].map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => setExtraTrait(opt.val)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                                  extraTrait === opt.val
                                    ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                                    : "border-[#DEDBD5] bg-[#F7F6F3] text-[#69655F]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {categorySlug === "tai-nghe" && (
                        <section className="space-y-2 rounded-2xl border border-[#DEDBD5] bg-white p-3.5">
                          <p className="text-xs font-bold uppercase tracking-wide text-[#69655F]">
                            3. Đặc tính âm học tai nghe
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { val: "", label: "Không có ưu tiên" },
                              { val: "open-back kiem am am truong rong", label: "Open-back (Âm trường rộng)" },
                              { val: "closed-back cach am thu dong", label: "Closed-back (Cách âm thụ động)" },
                            ].map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => setExtraTrait(opt.val)}
                                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                                  extraTrait === opt.val
                                    ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                                    : "border-[#DEDBD5] bg-[#F7F6F3] text-[#1A1917]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {categorySlug === "lot-chuot" && (
                        <section className="space-y-2 rounded-2xl border border-[#DEDBD5] bg-white p-3.5">
                          <p className="text-xs font-bold uppercase tracking-wide text-[#69655F]">
                            3. Bề mặt lót chuột
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { val: "", label: "Chưa chắc" },
                              { val: "control poron stopping power", label: "Control (Kiểm soát điểm dừng)" },
                              { val: "speed kinh glass", label: "Speed (Kính lướt siêu mượt)" },
                            ].map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => setExtraTrait(opt.val)}
                                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                                  extraTrait === opt.val
                                    ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                                    : "border-[#DEDBD5] bg-[#F7F6F3] text-[#1A1917]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {categorySlug === "gia-do-laptop" && (
                        <section className="space-y-2 rounded-2xl border border-[#DEDBD5] bg-white p-3.5">
                          <p className="text-xs font-bold uppercase tracking-wide text-[#69655F]">
                            3. Ưu tiên sử dụng giá đỡ
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { val: "", label: "Không có ưu tiên" },
                              { val: "gap gon di dong mang di hoc", label: "Gấp gọn di động (180g)" },
                              { val: "nhom cnc nguyen khoi 8kg co dinh", label: "Nhôm CNC cố định (tải 8kg)" },
                            ].map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => setExtraTrait(opt.val)}
                                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                                  extraTrait === opt.val
                                    ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                                    : "border-[#DEDBD5] bg-[#F7F6F3] text-[#1A1917]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {/* Step 4 (or 3 when category-specific step is hidden): Budget (sequential numbering BUG 13 fix!) */}
                      <section className="space-y-2.5 rounded-2xl border border-[#DEDBD5] bg-white p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold uppercase tracking-wide text-[#69655F]">
                            {budgetStepNumber}. Ngân sách tối đa
                          </p>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              data-testid="ai-reset-criteria-btn"
                              onClick={handleResetCriteria}
                              className="rounded-full border border-[#DEDBD5] bg-[#F7F6F3] px-2.5 py-0.5 text-[11px] font-medium text-[#69655F] hover:text-[#1A1917]"
                            >
                              Đặt lại
                            </button>
                            <button
                              type="button"
                              data-testid="ai-budget-unlimited-toggle"
                              onClick={() => setBudgetUnlimited((v) => !v)}
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                                budgetUnlimited
                                  ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                                  : "border-[#DEDBD5] bg-[#F7F6F3] text-[#69655F]"
                              }`}
                            >
                              {budgetUnlimited ? "✓ Không giới hạn" : "Không giới hạn"}
                            </button>
                          </div>
                        </div>

                        {!budgetUnlimited ? (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="range"
                                aria-label="Thanh trượt ngân sách tối đa"
                                min={budgetCfg.min}
                                max={budgetCfg.max}
                                step={budgetCfg.step}
                                value={Math.min(budgetCfg.max, Math.max(budgetCfg.min, budgetVnd))}
                                onChange={(e) => setBudgetVnd(Number(e.target.value))}
                                className="flex-1 accent-[#BB4024]"
                              />
                              <input
                                type="number"
                                data-testid="ai-budget-input"
                                aria-label="Nhập số tiền ngân sách tối đa (VNĐ)"
                                min={0}
                                step={50_000}
                                value={budgetVnd}
                                onChange={(e) => setBudgetVnd(Math.max(0, Number(e.target.value) || 0))}
                                className="font-mono-tech w-28 rounded-lg border border-[#DEDBD5] bg-[#F7F6F3] px-2.5 py-1.5 text-right text-xs font-semibold text-[#1A1917]"
                              />
                            </div>
                            <p className="text-xs text-[#69655F]">
                              Tối đa: <strong className="font-mono-tech text-[#1A1917]">{formatVnd(budgetVnd)}</strong>
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {budgetCfg.presets.map((val) => (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() => setBudgetVnd(val)}
                                  className={`font-mono-tech rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                                    budgetVnd === val
                                      ? "border-[#BB4024] bg-[#FFF5EF] text-[#BB4024]"
                                      : "border-[#DEDBD5] bg-[#F7F6F3] text-[#69655F] hover:text-[#1A1917]"
                                  }`}
                                >
                                  {formatQuickPrice(val)}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-[#69655F]">Hoặc chọn nhanh mức tối đa:</span>
                            {budgetCfg.presets.map((val) => (
                              <button
                                key={val}
                                type="button"
                                onClick={() => {
                                  setBudgetUnlimited(false);
                                  setBudgetVnd(val);
                                }}
                                className="font-mono-tech rounded-lg border border-[#DEDBD5] bg-[#F7F6F3] px-2.5 py-1 text-xs font-semibold text-[#1A1917] hover:border-[#BB4024] hover:text-[#BB4024]"
                              >
                                ≤ {formatQuickPrice(val)}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="pt-1">
                          <label htmlFor="ai-color" className="mb-1 block text-[11px] font-medium text-[#69655F]">
                            Màu sắc ưu tiên (tùy chọn)
                          </label>
                          <select
                            id="ai-color"
                            value={preferredColor}
                            onChange={(e) => setPreferredColor(e.target.value)}
                            className="min-h-[38px] w-full rounded-xl border border-[#DEDBD5] bg-[#F7F6F3] px-3 py-1.5 text-xs text-[#1A1917]"
                          >
                            <option value="">Không có ưu tiên màu</option>
                            <option value="black">Đen / Obsidian / Carbon</option>
                            <option value="white">Trắng / Alabaster / Chalk</option>
                            <option value="silver">Bạc / Raw Titanium</option>
                            <option value="blue">Xanh Cobalt / Navy</option>
                            <option value="red">Đỏ Vermilion</option>
                          </select>
                        </div>
                      </section>

                      <button
                        type="submit"
                        data-testid="ai-quick-submit-btn"
                        disabled={isLoading}
                        className="hidden min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#BB4024] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9E341C] disabled:opacity-60 sm:flex"
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Đang phân tích nhu cầu của bạn…</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-4 w-4" />
                            <span>{isStaleResult ? "Cập nhật gợi ý mới" : "Gợi ý sản phẩm phù hợp"}</span>
                          </>
                        )}
                      </button>
                    </>
                  )}
                </form>
              </div>

              {/* RIGHT COLUMN — Results or Bundle Panel */}
              <div className="space-y-4 lg:col-span-7" aria-live="polite">
                {isBundleMode ? (
                  <AiBundlePanel categories={effectiveCategories} onCloseModal={onClose} />
                ) : (
                  <>
                    {/* Stale criteria banner (BUG 08 FIX!) */}
                    {isStaleResult && (
                      <div
                        data-testid="ai-stale-banner"
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#BB4024]/35 bg-[#FFF5EF] px-4 py-3 text-xs text-[#1A1917]"
                      >
                        <div className="flex items-center gap-2">
                          <RefreshCw className="h-4 w-4 shrink-0 text-[#BB4024]" />
                          <span className="font-medium">
                            Tiêu chí đã thay đổi — kết quả bên dưới thuộc lần tìm trước.
                          </span>
                        </div>
                        <button
                          type="button"
                          data-testid="ai-refresh-stale-btn"
                          onClick={() => void runRecommendation()}
                          className="rounded-lg bg-[#BB4024] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9E341C]"
                        >
                          Cập nhật đề xuất
                        </button>
                      </div>
                    )}

                    {/* Error state */}
                    {error && (
                      <div
                        role="alert"
                        className="space-y-3 rounded-2xl border border-[#B91C1C]/25 bg-[#FEF2F2] p-4 text-sm text-[#7F1D1D]"
                      >
                        <p>{error}</p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void runRecommendation()}
                            className="rounded-xl bg-[#BB4024] px-3.5 py-2 text-xs font-semibold text-white"
                          >
                            Thử lại
                          </button>
                          <Link
                            href="/products"
                            onClick={onClose}
                            className="rounded-xl border border-[#DEDBD5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1917]"
                          >
                            Tiếp tục duyệt sản phẩm
                          </Link>
                        </div>
                      </div>
                    )}

                    {/* Loading skeleton */}
                    {isLoading && (
                      <div className="space-y-3" data-testid="ai-loading-skeleton">
                        {[1, 2].map((idx) => (
                          <div
                            key={idx}
                            className="animate-pulse rounded-2xl border border-[#DEDBD5] bg-white p-4"
                          >
                            <div className="flex gap-3">
                              <div className="h-24 w-28 rounded-xl bg-[#F7F6F3]" />
                              <div className="flex-1 space-y-2.5">
                                <div className="h-4 w-2/3 rounded bg-[#F7F6F3]" />
                                <div className="h-3 w-full rounded bg-[#F7F6F3]" />
                                <div className="h-3 w-4/5 rounded bg-[#F7F6F3]" />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Initial empty welcome state */}
                    {!isLoading && !result && !error && (
                      <div
                        data-testid="ai-initial-state"
                        className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#DEDBD5] bg-white p-6 text-center"
                      >
                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF5EF] text-[#BB4024]">
                          <Sparkles className="h-6 w-6" />
                        </div>
                        <h3 className="font-heading text-base font-bold text-[#1A1917]">
                          Chọn tiêu chí bên trái hoặc trò chuyện trực tiếp
                        </h3>
                        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#69655F]">
                          Bạn không cần chọn hết mọi mục — chỉ cần chọn danh mục hoặc bấm{" "}
                          <strong>Gợi ý sản phẩm phù hợp</strong>. Hệ thống chỉ đối chiếu trên sản phẩm đang mở bán và đúng ngân sách thực tế.
                        </p>
                      </div>
                    )}

                    {/* Valid Result: Budget Exceeded / No Match (NEVER shows wrong category!) */}
                    {!isLoading && result && result.recommendedProducts.length === 0 && (
                      <div
                        data-testid="ai-no-match-state"
                        className="space-y-4 rounded-2xl border border-[#DEDBD5] bg-white p-5"
                      >
                        <div className="space-y-1.5">
                          <p className="flex items-center gap-1.5 text-sm font-bold text-[#BB4024]">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>
                              {result.resultStatus === "budget_exceeded"
                                ? "Chưa có sản phẩm phù hợp trong mức ngân sách này"
                                : "Chưa tìm thấy sản phẩm khớp toàn bộ tiêu chí"}
                            </span>
                          </p>
                          <p className="text-xs leading-relaxed text-[#1A1917]">
                            {result.summaryReason}
                          </p>
                        </div>

                        {result.suggestedAdjustments && result.suggestedAdjustments.length > 0 && (
                          <ul className="space-y-1 text-xs text-[#69655F]">
                            {result.suggestedAdjustments.map((adj) => (
                              <li key={adj}>• {adj}</li>
                            ))}
                          </ul>
                        )}

                        <div className="flex flex-wrap gap-2">
                          {result.minCategoryPrice && result.minCategoryPrice > 0 && (
                            <button
                              type="button"
                              onClick={() => void runRecommendation(result.minCategoryPrice!)}
                              className="rounded-xl bg-[#BB4024] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9E341C]"
                            >
                              Tăng ngân sách lên {formatVnd(result.minCategoryPrice)}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void runRecommendation(0)}
                            className="rounded-xl border border-[#DEDBD5] bg-[#F7F6F3] px-3.5 py-2 text-xs font-semibold text-[#1A1917] hover:border-[#1A1917]"
                          >
                            Xem không giới hạn ngân sách
                          </button>
                        </div>

                        {result.alternativeProducts && result.alternativeProducts.length > 0 && (
                          <div className="space-y-2.5 border-t border-[#DEDBD5] pt-4">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#69655F]">
                              Lựa chọn nâng cấp cùng danh mục (vượt ngân sách)
                            </p>
                            {result.alternativeProducts.map((alt, idx) => (
                              <AiRecommendationCard
                                key={alt.slug}
                                item={alt}
                                rankIndex={idx}
                                isUpgrade
                                recommendationId={result.recommendationId}
                                onNavigate={onClose}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Success Results */}
                    {!isLoading && result && result.recommendedProducts.length > 0 && (
                      <div
                        data-testid="ai-results-list"
                        className={`space-y-3.5 transition-opacity ${isStaleResult ? "opacity-60" : "opacity-100"}`}
                      >
                        {(result.isFallback || result.source === "mock-rule-v1") && (
                          <div
                            data-testid="ai-fallback-notice"
                            className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-900"
                          >
                            Hệ thống đang sử dụng gợi ý dự phòng dựa trên thông tin sản phẩm hiện có.
                          </div>
                        )}
                        <div className="rounded-2xl border border-[#DEDBD5] bg-white px-4 py-3">
                          <p className="text-sm font-semibold text-[#1A1917]">
                            {result.summaryReason}
                          </p>
                        </div>

                        {result.recommendedProducts.map((item, idx) => (
                          <AiRecommendationCard
                            key={item.slug}
                            item={item}
                            rankIndex={idx}
                            isTopPick={idx === 0}
                            recommendationId={result.recommendationId}
                            suggestedBuild={result.suggestedCustomBuild}
                            soundPreference={soundPreference || null}
                            budgetVnd={budgetUnlimited ? 0 : budgetVnd}
                            onNavigate={onClose}
                          />
                        ))}

                        {result.alternativeProducts && result.alternativeProducts.length > 0 && (
                          <div className="space-y-2.5 pt-2">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#69655F]">
                              Phương án nâng cấp tùy chọn (vượt ngân sách)
                            </p>
                            {result.alternativeProducts.map((alt, idx) => (
                              <AiRecommendationCard
                                key={`alt-${alt.slug}`}
                                item={alt}
                                rankIndex={idx}
                                isUpgrade
                                recommendationId={result.recommendationId}
                                onNavigate={onClose}
                              />
                            ))}
                          </div>
                        )}

                        <div className="rounded-2xl border border-[#DEDBD5] bg-white px-4 py-3">
                          <AiFeedbackBar
                            recommendationId={result.recommendationId}
                            productSlug={result.recommendedProducts[0]?.slug}
                            modelVersion={result.modelVersion}
                            catalogVersion={result.catalogVersion}
                            rankPosition={1}
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Mobile Sticky CTA Footer with safe-area-inset-bottom */}
        {activeTab === "quick" && !isBundleMode && (
          <div
            className="fixed bottom-0 left-0 right-0 z-10 border-t border-[#DEDBD5] bg-white px-4 py-3 sm:hidden"
            style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
          >
            <button
              type="submit"
              form="ai-quick-advisor-form"
              disabled={isLoading}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#BB4024] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang phân tích…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>{isStaleResult ? "Cập nhật gợi ý mới" : "Gợi ý sản phẩm phù hợp"}</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
