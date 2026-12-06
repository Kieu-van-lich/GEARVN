"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  SlidersHorizontal,
  X,
  Sparkles,
  MapPin,
  Cpu,
  ShoppingBag,
  RotateCcw,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import {
  formatVnd,
  getFallbackProductImage,
  getSpecLabel,
  parseSpecsRecord,
} from "@/lib/format";
import type { CategoryDto, PagedResult, ProductSummaryDto } from "@/lib/types";
import { useCartStore } from "@/stores/cart-store";
import { AiGearAdvisorModal } from "@/components/products/AiGearAdvisorModal";

interface SpecSchemaField {
  key: string;
  label: string;
  type?: string;
  values?: string[];
}

const FALLBACK_CATEGORIES: CategoryDto[] = [
  {
    id: "cat-kb",
    name: "Bàn phím cơ",
    slug: "ban-phim-co",
    sortOrder: 1,
    productCount: 2,
    specSchemaJson:
      '{"fields":[{"key":"layout","label":"Layout","values":["65%","75%"]},{"key":"switchType","label":"Switch","values":["Linear","Tactile","Hall Effect"]},{"key":"mount","label":"Cấu trúc","values":["Gasket Mount","Top Mount"]}]}',
  },
  {
    id: "cat-mouse",
    name: "Chuột Gaming",
    slug: "chuot-gaming",
    sortOrder: 2,
    productCount: 2,
    specSchemaJson:
      '{"fields":[{"key":"weightG","label":"Trọng lượng (g)","type":"number"},{"key":"weightClass","label":"Phân khúc","values":["< 50g","50g – 65g"]},{"key":"pollingRate","label":"Polling Rate","values":["4000Hz","8000Hz"]},{"key":"gripShape","label":"Dáng cầm","values":["Đối xứng","Công thái học"]}]}',
  },
  {
    id: "cat-audio",
    name: "Tai nghe",
    slug: "tai-nghe",
    sortOrder: 3,
    productCount: 2,
    specSchemaJson:
      '{"fields":[{"key":"acousticType","label":"Âm học","values":["Open-back","Closed-back"]},{"key":"driverType","label":"Driver","values":["Beryllium 50mm","Planar 45mm"]}]}',
  },
  {
    id: "cat-pad",
    name: "Lót chuột",
    slug: "lot-chuot",
    sortOrder: 4,
    productCount: 2,
    specSchemaJson:
      '{"fields":[{"key":"size","label":"Kích thước","values":["490 x 420 mm","450 x 400 mm"]},{"key":"surface","label":"Bề mặt","values":["Control Poron","Kính Speed"]}]}',
  },
  {
    id: "cat-stand",
    name: "Giá đỡ Laptop",
    slug: "gia-do-laptop",
    sortOrder: 5,
    productCount: 2,
    specSchemaJson:
      '{"fields":[{"key":"material","label":"Chất liệu","values":["Nhôm CNC nguyên khối","Hợp kim gập gọn"]},{"key":"angle","label":"Góc nghiêng","values":["6 cấp độ","4 cấp độ"]}]}',
  },
];

const FALLBACK_PRODUCTS: ProductSummaryDto[] = [
  {
    id: "p-k75",
    name: "GEARVN K-75 CNC Custom",
    slug: "gearvn-k75-pro",
    brand: "GEARVN Atelier",
    categorySlug: "ban-phim-co",
    categoryName: "Bàn phím cơ",
    basePrice: 1_072_500,
    shortDesc: "Kit bàn phím cơ 75% phay CNC nhôm 6063, tạ đồng PVD, Gasket Mount.",
    specsJson: '{"layout":"75%","switchType":"Linear","mount":"Gasket Mount"}',
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "KEYBOARD_75",
    totalStockQty: 27,
    averageRating: 4.9,
    reviewCount: 12,
    variants: [],
  },
  {
    id: "p-arc01",
    name: "GEARVN ARC-01 Titanium",
    slug: "gearvn-arc-01",
    brand: "GEARVN Acoustic",
    categorySlug: "tai-nghe",
    categoryName: "Tai nghe",
    basePrice: 2_190_000,
    shortDesc: "Tai nghe kiểm âm Titanium Grade-5, driver Beryllium 50mm.",
    specsJson: '{"acousticType":"Open-back","driverType":"Beryllium 50mm","weightG":365}',
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "HEADPHONE_ARC",
    totalStockQty: 22,
    averageRating: 5.0,
    reviewCount: 8,
    variants: [],
  },
  {
    id: "p-m1",
    name: "GEARVN M1 Pro 8K",
    slug: "gearvn-m1-pro",
    brand: "GEARVN Esports",
    categorySlug: "chuot-gaming",
    categoryName: "Chuột Gaming",
    basePrice: 672_500,
    shortDesc: "Chuột không dây siêu nhẹ 49g, cảm biến PAW3950, receiver 8K Hz.",
    specsJson: '{"weightG":49,"weightClass":"< 50g","pollingRate":"8000Hz","gripShape":"Đối xứng"}',
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "MOUSE_PRO",
    totalStockQty: 49,
    averageRating: 4.8,
    reviewCount: 19,
    variants: [],
  },
];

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

export function ProductsCatalogClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const addItem = useCartStore((s) => s.addItem);

  const [categories, setCategories] = useState<CategoryDto[]>(FALLBACK_CATEGORIES);
  const [productsPage, setProductsPage] = useState<PagedResult<ProductSummaryDto>>({
    items: FALLBACK_PRODUCTS,
    page: 1,
    pageSize: 12,
    totalItems: FALLBACK_PRODUCTS.length,
    totalPages: 1,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  // Synchronized filter query state immune to Slow 3G router race conditions
  const [queryString, setQueryString] = useState<string>(() => searchParams.toString());
  const latestParamsRef = useRef<string>(queryString);
  const pendingQueryRef = useRef<string | null>(null);
  const fetchSeqRef = useRef<number>(0);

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

  // Parsed filter state from synchronized queryString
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

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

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

  // Fetch Categories once
  useEffect(() => {
    let active = true;
    async function loadCategories() {
      try {
        const data = await apiFetch<CategoryDto[]>("/api/categories", {
          trackColdStart: false,
          skipAuth: true,
        });
        if (active && Array.isArray(data) && data.length > 0) {
          setCategories(data);
        }
      } catch {
        // Keep FALLBACK_CATEGORIES smoothly
      }
    }
    void loadCategories();
    return () => {
      active = false;
    };
  }, []);

  // Fetch Products whenever synchronized filter params change (with AbortController + seq guard)
  useEffect(() => {
    const seq = ++fetchSeqRef.current;
    const controller = new AbortController();

    async function loadProducts() {
      setIsLoading(true);
      setOfflineNotice(null);

      const query = new URLSearchParams();
      if (categorySlug) query.set("categorySlug", categorySlug);
      if (search) query.set("search", search);
      if (minPrice) query.set("minPrice", minPrice);
      if (maxPrice) query.set("maxPrice", maxPrice);
      if (customizable3d) query.set("customizable3d", "true");
      if (experienceable) query.set("experienceable", "true");
      if (inStockOnly) query.set("inStockOnly", "true");
      if (maxWeightG) query.set("maxWeightG", maxWeightG);
      if (sortBy) query.set("sortBy", sortBy);
      query.set("page", String(page));
      query.set("pageSize", "12");

      for (const [k, v] of Object.entries(activeSpecs)) {
        query.set(`specs[${k}]`, v);
      }

      try {
        const data = await apiFetch<PagedResult<ProductSummaryDto>>(
          `/api/products?${query.toString()}`,
          { skipAuth: true, signal: controller.signal },
        );
        if (!controller.signal.aborted && seq === fetchSeqRef.current) {
          setProductsPage(data);
          setIsLoading(false);
        }
      } catch {
        if (controller.signal.aborted || seq !== fetchSeqRef.current) return;
        // Graceful offline filter on fallback sample data so page never crashes
        const localFiltered = FALLBACK_PRODUCTS.filter((p) => {
          if (categorySlug && p.categorySlug !== categorySlug) return false;
          if (
            search &&
            !p.name.toLowerCase().includes(search.toLowerCase()) &&
            !p.slug.toLowerCase().includes(search.toLowerCase())
          ) {
            return false;
          }
          if (minPrice && p.basePrice < Number(minPrice)) return false;
          if (maxPrice && p.basePrice > Number(maxPrice)) return false;
          if (customizable3d && !p.isCustomizable3D) return false;
          if (experienceable && !p.isExperienceable) return false;
          return true;
        });
        setProductsPage({
          items: localFiltered,
          page: 1,
          pageSize: 12,
          totalItems: localFiltered.length,
          totalPages: 1,
        });
        setOfflineNotice(
          "Đang hiển thị danh mục mẫu (Backend API chưa kết nối).",
        );
        setIsLoading(false);
      }
    }
    void loadProducts();
    return () => {
      controller.abort();
    };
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

  const updateUrlParams = useCallback(
    (mutator: (params: URLSearchParams) => void, resetPage = true) => {
      const next = new URLSearchParams(latestParamsRef.current);
      mutator(next);
      if (resetPage) {
        next.delete("page");
      }
      const qs = next.toString();
      latestParamsRef.current = qs;
      pendingQueryRef.current = qs;
      setQueryString(qs);
      router.replace(qs ? `/products?${qs}` : "/products", { scroll: false });
    },
    [router],
  );

  const clearAllFilters = () => {
    setSearchInput("");
    latestParamsRef.current = "";
    pendingQueryRef.current = "";
    setQueryString("");
    router.replace("/products", { scroll: false });
  };

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; kind: string; specKey?: string }[] = [];
    if (activeCategory) {
      chips.push({ key: "category", label: activeCategory.name, kind: "category" });
    }
    if (search) {
      chips.push({ key: "search", label: `Từ khóa: ${search}`, kind: "search" });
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
        label: `Giá ${minPrice ? `${Number(minPrice) / 1_000_000}tr` : "0"} – ${maxPrice ? `${Number(maxPrice) / 1_000_000}tr` : "∞"}`,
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
            if (key.startsWith("specs[") || key.startsWith("spec.")) {
              p.delete(key);
            }
          }
        });
        break;
      case "search":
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

  const filterControls = (
    <div className="space-y-6">
      {/* Categories */}
      <div>
        <h3 className="font-mono-tech mb-2.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9E9A91]">
          Danh mục thiết bị
        </h3>
        <div className="flex flex-wrap gap-1.5 lg:flex-col">
          <button
            type="button"
            onClick={() =>
              updateUrlParams((p) => {
                p.delete("categorySlug");
                for (const key of Array.from(p.keys())) {
                  if (key.startsWith("specs[") || key.startsWith("spec.")) {
                    p.delete(key);
                  }
                }
              })
            }
            className={`rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
              !categorySlug
                ? "bg-[#D84A2E] text-[#F4F1EB]"
                : "bg-[#131317] text-[#9E9A91] hover:text-[#F4F1EB]"
            }`}
          >
            Tất cả thiết bị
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
                      if (key.startsWith("specs[") || key.startsWith("spec.")) {
                        p.delete(key);
                      }
                    }
                    p.delete("maxWeightG");
                  })
                }
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#D84A2E] text-[#F4F1EB]"
                    : "bg-[#131317] text-[#9E9A91] hover:text-[#F4F1EB]"
                }`}
              >
                <span>{cat.name}</span>
                <span className="font-mono-tech ml-2 text-[10px] opacity-80">
                  {cat.productCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Spec Filters from specSchemaJson */}
      {dynamicFields.length > 0 && (
        <div className="space-y-4 border-t border-white/10 pt-5">
          <h3 className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D84A2E]">
            Thông số {activeCategory?.name}
          </h3>
          {dynamicFields.map((field) => {
            if (field.type === "number" && field.key === "weightG") {
              const weightPresets = ["50", "65", "400"];
              return (
                <div key={field.key}>
                  <p className="mb-2 text-xs font-medium text-[#F4F1EB]">
                    Trọng lượng tối đa
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {weightPresets.map((w) => {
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
                          className={`font-mono-tech rounded-full border px-2.5 py-1 text-xs ${
                            active
                              ? "border-[#D84A2E] bg-[#D84A2E]/20 text-[#F4F1EB]"
                              : "border-white/15 text-[#9E9A91] hover:text-[#F4F1EB]"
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
                <p className="mb-2 text-xs font-medium text-[#F4F1EB]">
                  {field.label}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {field.values.map((val) => {
                    const active = currentVal.toLowerCase() === val.toLowerCase();
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          updateUrlParams((p) => {
                            if (active) {
                              p.delete(`specs[${field.key}]`);
                            } else {
                              p.set(`specs[${field.key}]`, val);
                            }
                          })
                        }
                        className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                          active
                            ? "border-[#D84A2E] bg-[#D84A2E] text-[#F4F1EB]"
                            : "border-white/15 bg-[#0A0A0C] text-[#9E9A91] hover:text-[#F4F1EB]"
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

      {/* Price Tiers */}
      <div className="border-t border-white/10 pt-5">
        <h3 className="font-mono-tech mb-2.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9E9A91]">
          Khoảng giá (VNĐ)
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { label: "Dưới 1tr", min: "", max: "1000000" },
            { label: "1tr – 3tr", min: "1000000", max: "3000000" },
            { label: "3tr – 6tr", min: "3000000", max: "6000000" },
            { label: "Trên 6tr", min: "6000000", max: "" },
          ].map((tier) => {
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
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                  active
                    ? "border-[#D84A2E] bg-[#D84A2E]/20 text-[#F4F1EB]"
                    : "border-white/15 bg-[#0A0A0C] text-[#9E9A91] hover:text-[#F4F1EB]"
                }`}
              >
                {tier.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Capabilities */}
      <div className="space-y-2 border-t border-white/10 pt-5">
        <h3 className="font-mono-tech mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9E9A91]">
          Tính năng trải nghiệm
        </h3>
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#0A0A0C] px-3 py-2 text-xs">
          <span>Có Studio Custom 3D</span>
          <input
            type="checkbox"
            checked={customizable3d}
            onChange={(e) =>
              updateUrlParams((p) => {
                if (e.target.checked) p.set("customizable3d", "true");
                else p.delete("customizable3d");
              })
            }
            className="accent-[#D84A2E]"
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#0A0A0C] px-3 py-2 text-xs">
          <span>Thử tại Showroom</span>
          <input
            type="checkbox"
            checked={experienceable}
            onChange={(e) =>
              updateUrlParams((p) => {
                if (e.target.checked) p.set("experienceable", "true");
                else p.delete("experienceable");
              })
            }
            className="accent-[#D84A2E]"
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#0A0A0C] px-3 py-2 text-xs">
          <span>Chỉ hiện còn hàng</span>
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) =>
              updateUrlParams((p) => {
                if (e.target.checked) p.set("inStockOnly", "true");
                else p.delete("inStockOnly");
              })
            }
            className="accent-[#D84A2E]"
          />
        </label>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0A0A0C] py-6 text-[#F4F1EB] sm:py-10">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* Title + Search + AI Button */}
        <div className="flex flex-col gap-4 border-b border-white/10 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#D84A2E]">
              GEARVN Catalog &amp; Specs
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold sm:text-3xl">
              {activeCategory ? activeCategory.name : "Danh mục Gaming Gear"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateUrlParams((p) => {
                  if (searchInput.trim()) p.set("search", searchInput.trim());
                  else p.delete("search");
                });
              }}
              className="relative flex-1 sm:min-w-[260px]"
            >
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9E9A91]" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm K-75, Hall Effect, 49g..."
                className="w-full rounded-full border border-white/15 bg-[#131317] py-2 pl-9 pr-4 text-sm text-[#F4F1EB] placeholder:text-[#9E9A91]/60 focus:border-[#D84A2E] focus:outline-none"
              />
            </form>

            <button
              type="button"
              onClick={() => setIsAiModalOpen(true)}
              data-testid="open-ai-advisor"
              className="inline-flex items-center gap-2 rounded-full bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] transition-colors hover:bg-[#EA5A3D] sm:text-sm"
            >
              <Cpu className="h-4 w-4" />
              <span>AI Gợi ý Gear</span>
            </button>
          </div>
        </div>

        {/* Mobile Filter Trigger + Sort + Result Count */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsFilterSheetOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#131317] px-3.5 py-1.5 text-xs font-medium text-[#F4F1EB] lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#D84A2E]" />
              <span>Bộ lọc ({activeFilterChips.length})</span>
            </button>

            <span data-testid="catalog-result-count" className="font-mono-tech text-xs text-[#9E9A91]">
              {isLoading ? "Đang lọc..." : `${productsPage.totalItems} sản phẩm`}
            </span>
          </div>

          <select
            value={sortBy}
            onChange={(e) => updateUrlParams((p) => p.set("sortBy", e.target.value))}
            aria-label="Sắp xếp sản phẩm"
            className="rounded-full border border-white/15 bg-[#131317] px-3.5 py-1.5 text-xs text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
          >
            <option value="featured">Nổi bật &amp; Custom 3D</option>
            <option value="price_asc">Giá: Thấp → Cao</option>
            <option value="price_desc">Giá: Cao → Thấp</option>
            <option value="newest">Mới ra mắt</option>
          </select>
        </div>

        {/* Active Filter Chips */}
        {activeFilterChips.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => handleRemoveChip(chip)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D84A2E]/40 bg-[#D84A2E]/15 px-3 py-1 text-xs font-medium text-[#F4F1EB] hover:bg-[#D84A2E]/30"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 text-xs text-[#9E9A91] hover:text-[#F4F1EB]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Xóa lọc</span>
            </button>
          </div>
        )}

        {offlineNotice && (
          <div className="mt-4 rounded-xl border border-white/15 bg-[#131317] px-4 py-2.5 text-xs text-[#9E9A91]">
            {offlineNotice}
          </div>
        )}

        {/* Main Content: Sidebar + Product Grid */}
        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-20 rounded-2xl border border-white/10 bg-[#131317] p-5">
              {filterControls}
            </div>
          </aside>

          <div className="lg:col-span-9">
            {isLoading ? (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-80 animate-pulse rounded-2xl border border-white/10 bg-[#131317]"
                  />
                ))}
              </div>
            ) : productsPage.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#131317] px-6 py-16 text-center">
                <p className="font-heading text-lg font-semibold">
                  Không tìm thấy sản phẩm khớp bộ lọc
                </p>
                <p className="mt-1.5 max-w-md text-sm text-[#9E9A91]">
                  Thử bỏ bớt điều kiện thông số hoặc sử dụng Trợ lý AI để tìm thiết bị phù hợp.
                </p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-5 rounded-full bg-[#D84A2E] px-5 py-2.5 text-xs font-semibold text-[#F4F1EB]"
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {productsPage.items.map((product) => {
                  const specRecord = parseSpecsRecord(product.specsJson);
                  const topSpecs = Object.entries(specRecord).slice(0, 2);
                  const firstVariant = product.variants?.[0];

                  return (
                    <article
                      key={product.slug}
                      className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#131317] transition-colors hover:border-[#D84A2E]/50"
                    >
                      <Link
                        href={`/products/${product.slug}`}
                        className="relative block aspect-[16/10] overflow-hidden bg-[#1B1B21]"
                      >
                        <img
                          src={getFallbackProductImage(product.slug, product.primaryImageUrl)}
                          alt={product.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                        />
                        {product.isCustomizable3D && (
                          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#0A0A0C]/85 px-2.5 py-1 text-[10px] font-semibold text-[#F4F1EB]">
                            <Sparkles className="h-3 w-3 text-[#D84A2E]" />
                            Studio 3D
                          </span>
                        )}
                      </Link>

                      <div className="flex flex-1 flex-col p-4 sm:p-5">
                        <Link
                          href={`/products/${product.slug}`}
                          className="min-h-[3rem] font-heading text-base font-semibold leading-snug text-[#F4F1EB] hover:text-[#D84A2E]"
                        >
                          {product.name}
                        </Link>

                        <p className="font-mono-tech mt-1 text-xs text-[#9E9A91]">
                          {topSpecs.length > 0
                            ? topSpecs.map(([, v]) => v).join(" · ")
                            : product.categoryName}
                        </p>

                        {product.isExperienceable && (
                          <p className="mt-2 flex items-center gap-1 text-[11px] text-[#9E9A91]">
                            <MapPin className="h-3 w-3 text-[#D84A2E]" />
                            <span>Thử tại Showroom</span>
                          </p>
                        )}

                        <div className="mt-auto pt-4">
                          {product.isCustomizable3D && (
                            <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#C89B6E]">
                              Giá kit từ
                            </p>
                          )}
                          <p className="font-mono-tech mb-3 text-lg font-bold text-[#F4F1EB]">
                            {formatVnd(product.basePrice)}
                          </p>

                          <div className="flex gap-2">
                            {product.isCustomizable3D ? (
                              <Link
                                href={`/studio-3d/${product.slug}`}
                                prefetch={false}
                                className="flex-1 rounded-full bg-[#D84A2E] px-3 py-2 text-center text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
                              >
                                Tùy chỉnh 3D
                              </Link>
                            ) : (
                              <Link
                                href={`/products/${product.slug}`}
                                className="flex-1 rounded-full bg-[#D84A2E] px-3 py-2 text-center text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
                              >
                                Xem chi tiết
                              </Link>
                            )}

                            {firstVariant && (
                              <button
                                type="button"
                                onClick={() =>
                                  void addItem({ variantId: firstVariant.id, quantity: 1 })
                                }
                                title="Thêm vào giỏ"
                                aria-label={`Thêm ${product.name} vào giỏ`}
                                className="inline-flex items-center justify-center rounded-full border border-white/15 px-3 py-2 text-xs text-[#F4F1EB] hover:border-[#D84A2E]"
                              >
                                <ShoppingBag className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {productsPage.totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-2">
                {Array.from({ length: productsPage.totalPages }, (_, i) => i + 1).map(
                  (pNum) => (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() =>
                        updateUrlParams((p) => p.set("page", String(pNum)), false)
                      }
                      className={`font-mono-tech h-9 w-9 rounded-full text-xs font-semibold ${
                        pNum === productsPage.page
                          ? "bg-[#D84A2E] text-[#F4F1EB]"
                          : "border border-white/15 bg-[#131317] text-[#9E9A91] hover:text-[#F4F1EB]"
                      }`}
                    >
                      {pNum}
                    </button>
                  ),
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Bottom Sheet Filter */}
      {isFilterSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Bộ lọc sản phẩm"
        >
          <button
            type="button"
            onClick={() => setIsFilterSheetOpen(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            aria-label="Đóng bộ lọc"
          />
          <div className="relative z-10 flex max-h-[82vh] w-full flex-col rounded-t-2xl border-t border-white/15 bg-[#131317] p-5">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="font-heading text-base font-bold">Bộ lọc thiết bị</h2>
              <button
                type="button"
                onClick={() => setIsFilterSheetOpen(false)}
                className="rounded-full border border-white/15 p-1.5 text-[#9E9A91]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pr-1">{filterControls}</div>
            <div className="mt-4 flex gap-2 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={clearAllFilters}
                className="rounded-full border border-white/15 px-4 py-2.5 text-xs font-medium text-[#9E9A91]"
              >
                Xóa lọc
              </button>
              <button
                type="button"
                data-testid="mobile-filter-apply-btn"
                onClick={() => setIsFilterSheetOpen(false)}
                className="flex-1 rounded-full bg-[#D84A2E] px-5 py-2.5 text-xs font-semibold text-[#F4F1EB]"
              >
                {isLoading ? "Đang lọc..." : `Xem ${productsPage.totalItems} sản phẩm`}
              </button>
            </div>
          </div>
        </div>
      )}

      <AiGearAdvisorModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        categories={categories}
      />
    </div>
  );
}
