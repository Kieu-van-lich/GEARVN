"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Cpu,
  GitCompareArrows,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { getSpecLabel } from "@/lib/format";
import {
  fetchCatalogWithSmartSearch,
  matchesProductSearch,
} from "@/lib/search-normalize";
import type { CategoryDto, PagedResult, ProductSummaryDto } from "@/lib/types";
import { useCartStore } from "@/stores/cart-store";
import { AiGearAdvisorModal } from "@/components/products/AiGearAdvisorModal";
import { QuickViewModal } from "@/components/products/QuickViewModal";
import { CompareProductsModal } from "@/components/products/CompareProductsModal";
import { ProductCard } from "@/components/ui/ProductCard";
import { EmptyStatePanel, ErrorBanner } from "@/components/ui/SurfaceStates";
import { useDialogFocusTrap } from "@/components/ui/useDialogFocusTrap";

interface SpecSchemaField {
  key: string;
  label: string;
  type?: string;
  values?: string[];
}

const RESERVED_QUERY_KEYS = new Set([
  "categorySlug",
  "search",
  "minPrice",
  "maxPrice",
  "customizable3d",
  "experienceable",
  "inStockOnly",
  "maxWeightG",
  "sortBy",
  "page",
  "pageSize",
]);

const PRICE_TIERS = [
  { label: "Dưới 1 triệu", min: "", max: "1000000" },
  { label: "1 – 3 triệu", min: "1000000", max: "3000000" },
  { label: "3 – 6 triệu", min: "3000000", max: "6000000" },
  { label: "Trên 6 triệu", min: "6000000", max: "" },
];

const SCROLL_STORAGE_PREFIX = "gearvn_catalog_scroll:";
const RECENT_SEARCHES_KEY = "gearvn_recent_searches";
const QUICK_SEARCH_SUGGESTIONS = ["Bàn phím cơ", "Chuột 8K", "K-75", "Tai nghe", "Lót chuột"];

export function ProductsCatalogClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const addItem = useCartStore((s) => s.addItem);

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [productsPage, setProductsPage] = useState<PagedResult<ProductSummaryDto>>({
    items: [],
    page: 1,
    pageSize: 12,
    totalItems: 0,
    totalPages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTruncatedNotice, setSearchTruncatedNotice] = useState(false);

  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [quickViewTarget, setQuickViewTarget] = useState<{
    product: ProductSummaryDto;
    variantCode?: string;
  } | null>(null);

  // Compare up to 3 same-category products
  const [compareItems, setCompareItems] = useState<ProductSummaryDto[]>([]);
  const [compareNotice, setCompareNotice] = useState<string | null>(null);
  const [isCompareOpen, setIsCompareOpen] = useState(false);

  const filterSheetRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(isFilterSheetOpen, filterSheetRef, () =>
    setIsFilterSheetOpen(false),
  );

  // Synchronized queryString state
  const [queryString, setQueryString] = useState<string>(() => searchParams.toString());
  const latestParamsRef = useRef<string>(queryString);
  const pendingQueryRef = useRef<string | null>(null);
  const fetchSeqRef = useRef<number>(0);
  const restoredScrollRef = useRef<string | null>(null);

  useEffect(() => {
    const incoming = searchParams.toString();
    if (pendingQueryRef.current !== null) {
      if (incoming === pendingQueryRef.current) {
        pendingQueryRef.current = null;
      }
      return;
    }
    if (incoming !== latestParamsRef.current) {
      latestParamsRef.current = incoming;
      setQueryString(incoming);
    }
  }, [searchParams]);

  const effectiveParams = useMemo(() => new URLSearchParams(queryString), [queryString]);

  const categorySlug = effectiveParams.get("categorySlug") ?? "";
  const search = effectiveParams.get("search") ?? "";
  const customizable3d = effectiveParams.get("customizable3d") === "true";
  const experienceable = effectiveParams.get("experienceable") === "true";
  const inStockOnly = effectiveParams.get("inStockOnly") === "true";
  const minPrice = effectiveParams.get("minPrice") ?? "";
  const maxPrice = effectiveParams.get("maxPrice") ?? "";
  const maxWeightG = effectiveParams.get("maxWeightG") ?? "";
  const sortBy = effectiveParams.get("sortBy") ?? "featured";
  const page = Number(effectiveParams.get("page") ?? "1") || 1;

  const [searchInput, setSearchInput] = useState(search);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.filter((s): s is string => typeof s === "string").slice(0, 6));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const recordRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const activeSpecs = useMemo(() => {
    const out: Record<string, string> = {};
    effectiveParams.forEach((value, key) => {
      if (!value) return;
      if (key.startsWith("specs[") && key.endsWith("]")) {
        out[key.slice(6, -1)] = value;
      } else if (key.startsWith("spec.")) {
        out[key.slice(5)] = value;
      } else if (!RESERVED_QUERY_KEYS.has(key)) {
        out[key] = value;
      }
    });
    return out;
  }, [effectiveParams]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.slug === categorySlug) ?? null,
    [categories, categorySlug],
  );

  const dynamicFields = useMemo<SpecSchemaField[]>(() => {
    if (!activeCategory?.specSchemaJson) return [];
    try {
      const parsed = JSON.parse(activeCategory.specSchemaJson) as {
        fields?: SpecSchemaField[];
      };
      return parsed.fields ?? [];
    } catch {
      return [];
    }
  }, [activeCategory]);

  // Save scroll position for Back navigation restoration
  useEffect(() => {
    const saveScroll = () => {
      try {
        sessionStorage.setItem(
          `${SCROLL_STORAGE_PREFIX}${latestParamsRef.current}`,
          String(window.scrollY),
        );
      } catch {}
    };
    window.addEventListener("scroll", saveScroll, { passive: true });
    return () => {
      saveScroll();
      window.removeEventListener("scroll", saveScroll);
    };
  }, []);

  // Load categories
  useEffect(() => {
    let active = true;
    void apiFetch<CategoryDto[]>("/api/categories", {
      trackColdStart: false,
      skipAuth: true,
    })
      .then((data) => {
        if (active && Array.isArray(data)) setCategories(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Load products with smart normalized search + abort/seq race protection
  const loadProducts = useCallback(async (signal?: AbortSignal) => {
    const seq = ++fetchSeqRef.current;
    setIsLoading(true);
    setLoadError(null);
    setSearchTruncatedNotice(false);

    try {
      const { paged, searchScanTruncated } = await fetchCatalogWithSmartSearch(
        {
          categorySlug,
          search,
          minPrice,
          maxPrice,
          customizable3d,
          experienceable,
          inStockOnly,
          maxWeightG,
          sortBy,
          specs: activeSpecs,
          page,
          pageSize: 12,
        },
        signal,
        true,
      );

      if (signal?.aborted || seq !== fetchSeqRef.current) return;
      setProductsPage(paged);
      setSearchTruncatedNotice(searchScanTruncated);
      setIsLoading(false);

      // Restore previous scroll offset when navigating Back to the same query
      if (restoredScrollRef.current !== latestParamsRef.current) {
        restoredScrollRef.current = latestParamsRef.current;
        try {
          const saved = sessionStorage.getItem(
            `${SCROLL_STORAGE_PREFIX}${latestParamsRef.current}`,
          );
          if (saved) {
            const y = Number(saved);
            if (Number.isFinite(y) && y > 0) {
              requestAnimationFrame(() =>
                window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior }),
              );
            }
          }
        } catch {}
      }
    } catch {
      if (signal?.aborted || seq !== fetchSeqRef.current) return;
      setLoadError("Không thể tải danh sách sản phẩm lúc này. Vui lòng thử lại.");
      setIsLoading(false);
    }
  }, [
    categorySlug,
    search,
    minPrice,
    maxPrice,
    customizable3d,
    experienceable,
    inStockOnly,
    maxWeightG,
    sortBy,
    page,
    activeSpecs,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    void loadProducts(controller.signal);
    return () => controller.abort();
  }, [loadProducts]);

  const updateUrlParams = useCallback(
    (mutator: (params: URLSearchParams) => void, resetPage = true) => {
      const next = new URLSearchParams(latestParamsRef.current);
      mutator(next);
      if (resetPage) next.delete("page");
      const qs = next.toString();
      latestParamsRef.current = qs;
      pendingQueryRef.current = qs;
      setQueryString(qs);
      router.replace(qs ? `/products?${qs}` : "/products", { scroll: false });
    },
    [router],
  );

  // 300ms debounce so typing updates catalog search cleanly without spamming API
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === search.trim()) return;
    const timer = setTimeout(() => {
      updateUrlParams((p) => {
        if (trimmed) {
          p.set("search", trimmed);
          recordRecentSearch(trimmed);
        } else {
          p.delete("search");
        }
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, search, updateUrlParams, recordRecentSearch]);

  const clearAllFilters = () => {
    setSearchInput("");
    latestParamsRef.current = "";
    pendingQueryRef.current = "";
    setQueryString("");
    router.replace("/products", { scroll: false });
  };

  const handleToggleCompare = (product: ProductSummaryDto) => {
    setCompareNotice(null);
    setCompareItems((prev) => {
      if (prev.some((p) => p.slug === product.slug)) {
        return prev.filter((p) => p.slug !== product.slug);
      }
      if (prev.length > 0 && prev[0].categorySlug !== product.categorySlug) {
        setCompareNotice(
          `Chỉ so sánh các sản phẩm cùng loại (${prev[0].categoryName}). Hãy bỏ chọn nhóm cũ trước khi thêm ${product.categoryName}.`,
        );
        return prev;
      }
      if (prev.length >= 4) {
        setCompareNotice("Bạn có thể so sánh tối đa 4 sản phẩm cùng loại.");
        return prev;
      }
      return [...prev, product];
    });
  };

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; kind: string; specKey?: string }[] = [];
    if (activeCategory) {
      chips.push({ key: "category", label: activeCategory.name, kind: "category" });
    }
    if (search) {
      chips.push({ key: "search", label: `Từ khóa: "${search}"`, kind: "search" });
    }
    if (customizable3d) {
      chips.push({ key: "customizable3d", label: "Có Studio 3D", kind: "customizable3d" });
    }
    if (experienceable) {
      chips.push({ key: "experienceable", label: "Thử tại Showroom", kind: "experienceable" });
    }
    if (inStockOnly) {
      chips.push({ key: "inStockOnly", label: "Còn hàng", kind: "inStockOnly" });
    }
    if (minPrice || maxPrice) {
      chips.push({
        key: "price",
        label: `Giá ${minPrice ? `${Number(minPrice) / 1_000_000}tr` : "0"} – ${maxPrice ? `${Number(maxPrice) / 1_000_000}tr` : "trở lên"}`,
        kind: "price",
      });
    }
    if (maxWeightG) {
      chips.push({ key: "maxWeightG", label: `≤ ${maxWeightG}g`, kind: "maxWeightG" });
    }
    for (const [k, v] of Object.entries(activeSpecs)) {
      chips.push({
        key: `spec-${k}`,
        label: `${getSpecLabel(k)}: ${v}`,
        kind: "spec",
        specKey: k,
      });
    }
    return chips;
  }, [
    activeCategory,
    search,
    customizable3d,
    experienceable,
    inStockOnly,
    minPrice,
    maxPrice,
    maxWeightG,
    activeSpecs,
  ]);

  const handleRemoveChip = (chip: { kind: string; specKey?: string }) => {
    switch (chip.kind) {
      case "category":
        updateUrlParams((p) => {
          p.delete("categorySlug");
          for (const key of Array.from(p.keys())) {
            if (key.startsWith("specs[") || key.startsWith("spec.")) p.delete(key);
          }
        });
        break;
      case "search":
        setSearchInput("");
        updateUrlParams((p) => p.delete("search"));
        break;
      case "customizable3d":
        updateUrlParams((p) => p.delete("customizable3d"));
        break;
      case "experienceable":
        updateUrlParams((p) => p.delete("experienceable"));
        break;
      case "inStockOnly":
        updateUrlParams((p) => p.delete("inStockOnly"));
        break;
      case "price":
        updateUrlParams((p) => {
          p.delete("minPrice");
          p.delete("maxPrice");
        });
        break;
      case "maxWeightG":
        updateUrlParams((p) => p.delete("maxWeightG"));
        break;
      case "spec":
        if (chip.specKey) {
          const k = chip.specKey;
          updateUrlParams((p) => {
            p.delete(`specs[${k}]`);
            p.delete(`spec.${k}`);
            p.delete(k);
          });
        }
        break;
    }
  };

  // Unused import check prevention (ensure matchesProductSearch stays referenced in case of future local ops)
  void matchesProductSearch;

  const mobileFilterContent = (
    <div className="space-y-6">
      <div>
        <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[#595962]">
          Danh mục
        </h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              updateUrlParams((p) => {
                p.delete("categorySlug");
                for (const key of Array.from(p.keys())) {
                  if (key.startsWith("specs[") || key.startsWith("spec.")) p.delete(key);
                }
              })
            }
            className={`min-h-[40px] rounded-xl border px-3.5 py-2 text-sm font-semibold ${
              !categorySlug
                ? "border-[#C7381E] bg-[#C7381E] text-white"
                : "border-[#171719]/15 bg-white text-[#171719]"
            }`}
          >
            Tất cả
          </button>
          {categories.map((cat) => {
            const active = cat.slug === categorySlug;
            return (
              <button
                key={cat.slug}
                type="button"
                onClick={() =>
                  updateUrlParams((p) => {
                    p.set("categorySlug", cat.slug);
                    for (const key of Array.from(p.keys())) {
                      if (key.startsWith("specs[") || key.startsWith("spec.")) p.delete(key);
                    }
                    p.delete("maxWeightG");
                  })
                }
                className={`min-h-[40px] rounded-xl border px-3.5 py-2 text-sm font-semibold ${
                  active
                    ? "border-[#C7381E] bg-[#C7381E] text-white"
                    : "border-[#171719]/15 bg-white text-[#171719]"
                }`}
              >
                {cat.name} ({cat.productCount})
              </button>
            );
          })}
        </div>
      </div>

      {dynamicFields.length > 0 && (
        <div className="space-y-4 border-t border-[#171719]/10 pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#C7381E]">
            Thông số {activeCategory?.name}
          </h3>
          {dynamicFields.map((field) => {
            if (field.type === "number" && field.key === "weightG") {
              return (
                <div key={field.key}>
                  <p className="mb-2 text-xs font-semibold text-[#171719]">
                    Trọng lượng tối đa
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {["50", "65", "400"].map((w) => {
                      const active = maxWeightG === w;
                      return (
                        <button
                          key={w}
                          type="button"
                          onClick={() =>
                            updateUrlParams((p) => {
                              if (active) p.delete("maxWeightG");
                              else p.set("maxWeightG", w);
                            })
                          }
                          className={`font-mono-tech min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                            active
                              ? "border-[#C7381E] bg-[#FFF1EE] text-[#C7381E]"
                              : "border-[#171719]/15 bg-white text-[#171719]"
                          }`}
                        >
                          ≤ {w}g
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            }
            if (!field.values || field.values.length === 0) return null;
            const currentVal = activeSpecs[field.key] ?? "";
            return (
              <div key={field.key}>
                <p className="mb-2 text-xs font-semibold text-[#171719]">
                  {field.label}
                </p>
                <div className="flex flex-wrap gap-2">
                  {field.values.map((val) => {
                    const active = currentVal.toLowerCase() === val.toLowerCase();
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          updateUrlParams((p) => {
                            if (active) p.delete(`specs[${field.key}]`);
                            else p.set(`specs[${field.key}]`, val);
                          })
                        }
                        className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          active
                            ? "border-[#C7381E] bg-[#C7381E] text-white"
                            : "border-[#171719]/15 bg-white text-[#171719]"
                        }`}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="border-t border-[#171719]/10 pt-5">
        <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[#595962]">
          Khoảng giá
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {PRICE_TIERS.map((tier) => {
            const active = minPrice === tier.min && maxPrice === tier.max;
            return (
              <button
                key={tier.label}
                type="button"
                onClick={() =>
                  updateUrlParams((p) => {
                    if (active) {
                      p.delete("minPrice");
                      p.delete("maxPrice");
                    } else {
                      if (tier.min) p.set("minPrice", tier.min);
                      else p.delete("minPrice");
                      if (tier.max) p.set("maxPrice", tier.max);
                      else p.delete("maxPrice");
                    }
                  })
                }
                className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold ${
                  active
                    ? "border-[#C7381E] bg-[#FFF1EE] text-[#C7381E]"
                    : "border-[#171719]/15 bg-white text-[#171719]"
                }`}
              >
                {tier.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 border-t border-[#171719]/10 pt-5">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#595962]">
          Tính năng &amp; tồn kho
        </h3>
        {[
          {
            label: "Hỗ trợ Studio 3D",
            checked: customizable3d,
            key: "customizable3d",
          },
          {
            label: "Có thể thử tại Showroom",
            checked: experienceable,
            key: "experienceable",
          },
          {
            label: "Chỉ hiện sản phẩm còn hàng",
            checked: inStockOnly,
            key: "inStockOnly",
          },
        ].map((item) => (
          <label
            key={item.key}
            className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-[#171719]/12 bg-white px-3.5 py-2 text-sm text-[#171719]"
          >
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={item.checked}
              onChange={(e) =>
                updateUrlParams((p) => {
                  if (e.target.checked) p.set(item.key, "true");
                  else p.delete(item.key);
                })
              }
              className="h-4 w-4 accent-[#C7381E]"
            />
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F5F2] pb-24 text-[#171719]">
      <div className="atelier-container py-6 sm:py-10">
        {/* Top Header + Search + AI Advisor */}
        <div className="flex flex-col gap-4 border-b border-[#171719]/10 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-heading type-section text-[#171719]">
              {activeCategory ? activeCategory.name : "Danh mục Gaming Gear"}
            </h1>
            <p className="mt-1.5 text-sm text-[#595962] sm:text-base">
              {activeCategory?.description ||
                "So sánh màu sắc, thông số thực tế và chọn cấu hình phù hợp."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const term = searchInput.trim();
                if (term) recordRecentSearch(term);
                updateUrlParams((p) => {
                  if (term) p.set("search", term);
                  else p.delete("search");
                });
              }}
              className="relative flex-1 sm:min-w-[280px]"
            >
              <label htmlFor="catalog-search-input" className="sr-only">
                Tìm sản phẩm trong danh mục
              </label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595962]" />
              <input
                id="catalog-search-input"
                data-testid="catalog-search-input"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm ban phim, K75, chuột 49g..."
                className="min-h-[46px] w-full rounded-xl border border-[#171719]/20 bg-white py-2.5 pl-10 pr-10 text-sm text-[#171719] placeholder:text-[#595962]/70 focus:border-[#C7381E] focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  data-testid="catalog-search-clear"
                  onClick={() => {
                    setSearchInput("");
                    updateUrlParams((p) => p.delete("search"));
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#595962] hover:bg-[#F6F5F2] hover:text-[#171719]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </form>

            <button
              type="button"
              onClick={() => setIsAiModalOpen(true)}
              data-testid="open-ai-advisor"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#171719]/20 bg-white px-4 py-2 text-sm font-semibold text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
            >
              <Cpu className="h-4 w-4 text-[#C7381E]" />
              <span>Tư vấn AI</span>
            </button>
          </div>
        </div>

        {/* Quick Search Suggestions & Recent Searches */}
        <div
          data-testid="catalog-search-suggestions"
          className="mt-3 flex flex-wrap items-center gap-1.5 text-xs"
        >
          <span className="font-medium text-[#595962]">Gợi ý:</span>
          {QUICK_SEARCH_SUGGESTIONS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => {
                setSearchInput(term);
                recordRecentSearch(term);
                updateUrlParams((p) => p.set("search", term));
              }}
              className="rounded-full border border-[#171719]/12 bg-white px-2.5 py-1 text-xs font-medium text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
            >
              {term}
            </button>
          ))}
          {recentSearches.length > 0 && (
            <>
              <span className="ml-2 font-medium text-[#595962]">Gần đây:</span>
              {recentSearches.slice(0, 4).map((term) => (
                <button
                  key={`recent-${term}`}
                  type="button"
                  onClick={() => {
                    setSearchInput(term);
                    updateUrlParams((p) => p.set("search", term));
                  }}
                  className="rounded-full bg-[#ECEAE4] px-2.5 py-1 text-xs font-medium text-[#171719] transition-colors hover:bg-[#171719] hover:text-white"
                >
                  {term}
                </button>
              ))}
            </>
          )}
        </div>

        {/* Desktop Horizontal Filter Bar */}
        <div className="mt-5 hidden space-y-3 rounded-2xl border border-[#171719]/10 bg-white p-4 lg:block">
          {/* Row 1: Category Pills + Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo danh mục">
              <button
                type="button"
                onClick={() =>
                  updateUrlParams((p) => {
                    p.delete("categorySlug");
                    for (const key of Array.from(p.keys())) {
                      if (key.startsWith("specs[") || key.startsWith("spec.")) p.delete(key);
                    }
                  })
                }
                aria-pressed={!categorySlug}
                className={`min-h-[40px] rounded-xl px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  !categorySlug
                    ? "bg-[#171719] text-white"
                    : "bg-[#F6F5F2] text-[#171719] hover:bg-[#ECEAE4]"
                }`}
              >
                Tất cả
              </button>
              {categories.map((cat) => {
                const active = cat.slug === categorySlug;
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateUrlParams((p) => {
                        p.set("categorySlug", cat.slug);
                        for (const key of Array.from(p.keys())) {
                          if (key.startsWith("specs[") || key.startsWith("spec.")) p.delete(key);
                        }
                        p.delete("maxWeightG");
                      })
                    }
                    className={`min-h-[40px] rounded-xl px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                      active
                        ? "bg-[#C7381E] text-white"
                        : "bg-[#F6F5F2] text-[#171719] hover:bg-[#ECEAE4]"
                    }`}
                  >
                    {cat.name}{" "}
                    <span className="font-mono-tech text-xs opacity-75">
                      ({cat.productCount})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <span
                data-testid="catalog-result-count"
                className="font-mono-tech text-xs font-medium text-[#595962]"
              >
                {isLoading ? "Đang tải..." : `${productsPage.totalItems} sản phẩm`}
              </span>
              <select
                value={sortBy}
                onChange={(e) => updateUrlParams((p) => p.set("sortBy", e.target.value))}
                aria-label="Sắp xếp sản phẩm"
                className="min-h-[40px] rounded-xl border border-[#171719]/20 bg-white px-3.5 py-1.5 text-sm font-medium text-[#171719]"
              >
                <option value="featured">Nổi bật &amp; Studio 3D</option>
                <option value="price_asc">Giá: Thấp đến cao</option>
                <option value="price_desc">Giá: Cao đến thấp</option>
                <option value="newest">Mới ra mắt</option>
              </select>
            </div>
          </div>

          {/* Row 2: Price Tiers + Quick Toggles */}
          <div className="flex flex-wrap items-center gap-2 border-t border-[#171719]/8 pt-3">
            <span className="text-xs font-semibold text-[#595962]">Giá:</span>
            {PRICE_TIERS.map((tier) => {
              const active = minPrice === tier.min && maxPrice === tier.max;
              return (
                <button
                  key={tier.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    updateUrlParams((p) => {
                      if (active) {
                        p.delete("minPrice");
                        p.delete("maxPrice");
                      } else {
                        if (tier.min) p.set("minPrice", tier.min);
                        else p.delete("minPrice");
                        if (tier.max) p.set("maxPrice", tier.max);
                        else p.delete("maxPrice");
                      }
                    })
                  }
                  className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#C7381E] bg-[#FFF1EE] text-[#C7381E]"
                      : "border-[#171719]/15 bg-white text-[#171719] hover:border-[#171719]/35"
                  }`}
                >
                  {tier.label}
                </button>
              );
            })}

            <span className="mx-1 h-4 w-px bg-[#171719]/15" aria-hidden="true" />

            {[
              { label: "Hỗ trợ Studio 3D", active: customizable3d, key: "customizable3d" },
              { label: "Thử tại Showroom", active: experienceable, key: "experienceable" },
              { label: "Còn hàng", active: inStockOnly, key: "inStockOnly" },
            ].map((toggle) => (
              <button
                key={toggle.key}
                type="button"
                aria-pressed={toggle.active}
                onClick={() =>
                  updateUrlParams((p) => {
                    if (toggle.active) p.delete(toggle.key);
                    else p.set(toggle.key, "true");
                  })
                }
                className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                  toggle.active
                    ? "border-[#C7381E] bg-[#C7381E] text-white"
                    : "border-[#171719]/15 bg-white text-[#171719] hover:border-[#171719]/35"
                }`}
              >
                {toggle.label}
              </button>
            ))}
          </div>

          {/* Row 3: Dynamic Category Specs (when a category is selected) */}
          {dynamicFields.length > 0 && (
            <div className="flex flex-wrap items-center gap-4 border-t border-[#171719]/8 pt-3">
              {dynamicFields.map((field) => {
                if (field.type === "number" && field.key === "weightG") {
                  return (
                    <div key={field.key} className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#595962]">Trọng lượng:</span>
                      {["50", "65"].map((w) => {
                        const active = maxWeightG === w;
                        return (
                          <button
                            key={w}
                            type="button"
                            onClick={() =>
                              updateUrlParams((p) => {
                                if (active) p.delete("maxWeightG");
                                else p.set("maxWeightG", w);
                              })
                            }
                            className={`font-mono-tech min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                              active
                                ? "border-[#C7381E] bg-[#FFF1EE] text-[#C7381E]"
                                : "border-[#171719]/15 text-[#171719]"
                            }`}
                          >
                            ≤ {w}g
                          </button>
                        );
                      })}
                    </div>
                  );
                }
                if (!field.values?.length) return null;
                const currentVal = activeSpecs[field.key] ?? "";
                return (
                  <div key={field.key} className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#595962]">
                      {field.label}:
                    </span>
                    {field.values.map((val) => {
                      const active = currentVal.toLowerCase() === val.toLowerCase();
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            updateUrlParams((p) => {
                              if (active) p.delete(`specs[${field.key}]`);
                              else p.set(`specs[${field.key}]`, val);
                            })
                          }
                          className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                            active
                              ? "border-[#C7381E] bg-[#C7381E] text-white"
                              : "border-[#171719]/15 bg-[#F6F5F2] text-[#171719] hover:border-[#171719]/35"
                          }`}
                        >
                          {val}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Mobile Filter Trigger + Sort + Result Count */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsFilterSheetOpen(true)}
              data-testid="mobile-filter-trigger"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#171719]/20 bg-white px-4 py-2 text-sm font-semibold text-[#171719]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#C7381E]" />
              <span>Bộ lọc{activeFilterChips.length > 0 ? ` (${activeFilterChips.length})` : ""}</span>
            </button>

            <span className="font-mono-tech text-xs font-medium text-[#595962]">
              {isLoading ? "Đang tải..." : `${productsPage.totalItems} kết quả`}
            </span>
          </div>

          <select
            value={sortBy}
            onChange={(e) => updateUrlParams((p) => p.set("sortBy", e.target.value))}
            aria-label="Sắp xếp sản phẩm"
            className="min-h-[44px] rounded-xl border border-[#171719]/20 bg-white px-3 py-2 text-xs font-semibold text-[#171719]"
          >
            <option value="featured">Nổi bật &amp; 3D</option>
            <option value="price_asc">Giá thấp → cao</option>
            <option value="price_desc">Giá cao → thấp</option>
            <option value="newest">Mới nhất</option>
          </select>
        </div>

        {/* Active Filter Chips */}
        {activeFilterChips.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => handleRemoveChip(chip)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#C7381E]/30 bg-[#FFF1EE] px-3 py-1 text-xs font-semibold text-[#C7381E] hover:bg-[#FFE3DC]"
              >
                <span>{chip.label}</span>
                <X className="h-3.5 w-3.5" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              data-testid="clear-all-filters-btn"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#595962] hover:text-[#171719]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại tất cả</span>
            </button>
          </div>
        )}

        {searchTruncatedNotice && (
          <p className="mt-3 text-xs text-[#595962]">
            Đang lọc không dấu trong 250 sản phẩm đầu tiên theo bộ lọc hiện tại. Hãy chọn thêm danh mục để thu hẹp phạm vi tìm kiếm.
          </p>
        )}

        {compareNotice && (
          <div className="mt-4">
            <ErrorBanner message={compareNotice} surface="light" />
          </div>
        )}

        {loadError && (
          <div className="mt-5">
            <ErrorBanner
              message={loadError}
              onRetry={() => void loadProducts()}
              surface="light"
            />
          </div>
        )}

        {/* Product Grid — strictly separated Loading / Error / Empty / Success states (Section 14.8) */}
        <div className="mt-6">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-[380px] animate-pulse rounded-2xl border border-[#171719]/8 bg-white"
                />
              ))}
            </div>
          ) : loadError && productsPage.items.length === 0 ? (
            <EmptyStatePanel
              title="Không thể tải danh sách sản phẩm lúc này"
              description="Kết nối tới máy chủ đang tạm gián đoạn. Vui lòng thử tải lại hoặc xóa bộ lọc để thử lại."
              action={
                <>
                  <button
                    type="button"
                    data-testid="catalog-error-retry-btn"
                    onClick={() => void loadProducts()}
                    className="min-h-[44px] rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#AE2E17]"
                  >
                    Tải lại sản phẩm
                  </button>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="min-h-[44px] rounded-xl border border-[#171719]/20 bg-white px-5 py-2.5 text-sm font-semibold text-[#171719]"
                  >
                    Đặt lại bộ lọc
                  </button>
                </>
              }
            />
          ) : productsPage.items.length === 0 ? (
            <EmptyStatePanel
              title="Không tìm thấy sản phẩm phù hợp"
              description="Thử xóa bớt bộ lọc, kiểm tra lại từ khóa hoặc để AI gợi ý mẫu thiết bị theo nhu cầu của bạn."
              action={
                <>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="min-h-[44px] rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#AE2E17]"
                  >
                    Xóa toàn bộ bộ lọc
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAiModalOpen(true)}
                    className="min-h-[44px] rounded-xl border border-[#171719]/20 bg-white px-5 py-2.5 text-sm font-semibold text-[#171719]"
                  >
                    Mở Tư vấn AI
                  </button>
                </>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
              {productsPage.items.map((product, idx) => (
                <ProductCard
                  key={product.slug}
                  product={product}
                  priorityImage={idx < 4}
                  onQuickAdd={(variantId) => void addItem({ variantId, quantity: 1 })}
                  onQuickView={(p, variantCode) =>
                    setQuickViewTarget({ product: p, variantCode })
                  }
                  isCompared={compareItems.some((c) => c.slug === product.slug)}
                  compareDisabled={
                    compareItems.length >= 3 ||
                    (compareItems.length > 0 &&
                      compareItems[0].categorySlug !== product.categorySlug)
                  }
                  onToggleCompare={handleToggleCompare}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {productsPage.totalPages > 1 && (
            <nav
              aria-label="Phân trang danh mục"
              className="mt-10 flex items-center justify-center gap-2"
            >
              {Array.from({ length: productsPage.totalPages }, (_, i) => i + 1).map(
                (pNum) => (
                  <button
                    key={pNum}
                    type="button"
                    aria-current={pNum === productsPage.page ? "page" : undefined}
                    onClick={() => {
                      updateUrlParams((p) => p.set("page", String(pNum)), false);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={`font-mono-tech h-11 w-11 rounded-xl text-sm font-semibold transition-colors ${
                      pNum === productsPage.page
                        ? "bg-[#C7381E] text-white"
                        : "border border-[#171719]/15 bg-white text-[#171719] hover:border-[#C7381E]"
                    }`}
                  >
                    {pNum}
                  </button>
                ),
              )}
            </nav>
          )}
        </div>
      </div>

      {/* Sticky Compare Bar (when >= 1 item selected) */}
      {compareItems.length > 0 && (
        <div
          data-testid="compare-tray"
          className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-[#171719]/15 bg-white/98 px-4 pt-3 shadow-[0_-6px_24px_rgba(0,0,0,0.08)] backdrop-blur-md"
        >
          <div className="atelier-container flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#171719]">
                <GitCompareArrows className="h-4 w-4 text-[#C7381E]" />
                <span>So sánh ({compareItems.length}/3):</span>
              </span>
              {compareItems.map((item) => (
                <span
                  key={item.slug}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#171719]/15 bg-[#F6F5F2] px-2.5 py-1 text-xs font-medium text-[#171719]"
                >
                  <span className="max-w-[140px] truncate">{item.name}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleCompare(item)}
                    aria-label={`Bỏ ${item.name}`}
                    className="text-[#595962] hover:text-[#B91C1C]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCompareItems([]);
                  setCompareNotice(null);
                }}
                className="min-h-[40px] rounded-xl border border-[#171719]/15 px-3.5 py-1.5 text-xs font-semibold text-[#595962] hover:text-[#171719]"
              >
                Xóa chọn
              </button>
              <button
                type="button"
                data-testid="open-compare-modal-btn"
                disabled={compareItems.length < 2}
                onClick={() => setIsCompareOpen(true)}
                className="min-h-[40px] rounded-xl bg-[#C7381E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#AE2E17] disabled:opacity-45"
              >
                So sánh ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Sheet Filter Drawer */}
      {isFilterSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsFilterSheetOpen(false);
          }}
        >
          <div
            ref={filterSheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Bộ lọc thiết bị"
            tabIndex={-1}
            className="pb-safe flex max-h-[85vh] w-full flex-col rounded-t-2xl bg-[#F6F5F2] p-5 text-[#171719]"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#171719]/12 pb-3">
              <h2 className="font-heading text-base font-bold">Bộ lọc sản phẩm</h2>
              <button
                type="button"
                data-autofocus
                onClick={() => setIsFilterSheetOpen(false)}
                aria-label="Đóng bộ lọc"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#171719]/15 bg-white text-[#171719]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pr-1">{mobileFilterContent}</div>
            <div className="mt-4 flex gap-2.5 border-t border-[#171719]/12 pt-3">
              <button
                type="button"
                onClick={clearAllFilters}
                className="min-h-[46px] rounded-xl border border-[#171719]/20 bg-white px-4 py-2 text-sm font-semibold text-[#171719]"
              >
                Xóa lọc
              </button>
              <button
                type="button"
                data-testid="mobile-filter-apply-btn"
                onClick={() => setIsFilterSheetOpen(false)}
                className="min-h-[46px] flex-1 rounded-xl bg-[#C7381E] px-5 py-2 text-sm font-semibold text-white"
              >
                {isLoading ? "Đang lọc..." : `Xem ${productsPage.totalItems} sản phẩm`}
              </button>
            </div>
          </div>
        </div>
      )}

      <QuickViewModal
        product={quickViewTarget?.product ?? null}
        initialVariantCode={quickViewTarget?.variantCode}
        onClose={() => setQuickViewTarget(null)}
      />

      <CompareProductsModal
        products={compareItems}
        isOpen={isCompareOpen}
        onClose={() => setIsCompareOpen(false)}
        onRemove={(slug) =>
          setCompareItems((prev) => prev.filter((p) => p.slug !== slug))
        }
      />

      <AiGearAdvisorModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        categories={categories}
      />
    </div>
  );
}
