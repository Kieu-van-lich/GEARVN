"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Clock,
  Cpu,
  MapPin,
  ShieldCheck,
  Sliders,
  Sparkles,
  Truck,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { isKitProduct, resolveVariantMediaByCode } from "@/lib/variant-media";
import type { CategoryDto, PagedResult, ProductSummaryDto } from "@/lib/types";
import type { ShowcaseVariantOption } from "@/components/home/HeroShowcase3D";
import { AiGearAdvisorModal } from "@/components/products/AiGearAdvisorModal";
import { ProductCard } from "@/components/ui/ProductCard";
import { useCartStore } from "@/stores/cart-store";
import heroStyles from "./HeroOriginal.module.css";

const HeroShowcase3D = dynamic(
  () => import("@/components/home/HeroShowcase3D").then((m) => m.HeroShowcase3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[234px] w-full items-center justify-center rounded-2xl border border-white/10 bg-[#131317] sm:h-[320px] lg:h-[376px]">
        <div className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#9E9A91]">
          Đang khởi tạo WebGL 3D…
        </div>
      </div>
    ),
  },
);

interface FlagshipSpec {
  slug: string;
  shortLabel: string;
  kicker: string;
  heroHeadline: string;
  heroSubline: string;
  defaultDesc: string;
  defaultName: string;
  defaultPrice: number;
  modelType: "KEYBOARD_75" | "HEADPHONE_ARC" | "MOUSE_PRO";
  defaultVariants: ShowcaseVariantOption[];
}

const FLAGSHIPS: FlagshipSpec[] = [
  {
    slug: "gearvn-k75-pro",
    shortLabel: "K-75",
    kicker: "Bàn phím cơ CNC Custom 75%",
    heroHeadline: "Phối chiếc K-75 của bạn",
    heroSubline: "Chọn vỏ CNC, đổi switch và nghe thử âm gõ.",
    defaultDesc:
      "Kit bàn phím cơ 75% phay CNC nhôm 6063 nguyên khối, tạ đồng PVD, Gasket Mount và hot-swap 5-pin.",
    defaultName: "GEARVN K-75 CNC Custom",
    defaultPrice: 1_072_500,
    modelType: "KEYBOARD_75",
    defaultVariants: [
      {
        code: "k75-obsidian",
        name: "Obsidian Vermilion",
        primaryHex: "#1E1F24",
        accentHex: "#B8251E",
      },
      {
        code: "k75-ewhite",
        name: "Alabaster E-White",
        primaryHex: "#EAE6DD",
        accentHex: "#22242A",
      },
      {
        code: "k75-titanium",
        name: "Raw Titanium Silver",
        primaryHex: "#B4B4AE",
        accentHex: "#C89B6E",
      },
    ],
  },
  {
    slug: "gearvn-arc-01",
    shortLabel: "ARC-01",
    kicker: "Tai nghe kiểm âm Titanium Open-back",
    heroHeadline: "Chế tác ARC-01 Titanium",
    heroSubline: "Hoàn thiện khung Ti-6Al-4V, vòng dẫn âm & đệm da cừu Ý.",
    defaultDesc:
      "Tai nghe kiểm âm không gian mở phay từ Titanium Grade-5, màng loa Beryllium 50mm và đệm da cừu Ý.",
    defaultName: "GEARVN ARC-01 Titanium",
    defaultPrice: 2_190_000,
    modelType: "HEADPHONE_ARC",
    defaultVariants: [
      {
        code: "obsidian-vermilion",
        name: "Obsidian Vermilion",
        primaryHex: "#4E4C49",
        accentHex: "#D84A2E",
      },
      {
        code: "raw-titanium",
        name: "Raw Titanium",
        primaryHex: "#B8B7B2",
        accentHex: "#C89B6E",
      },
      {
        code: "cobalt-nocturne",
        name: "Cobalt Nocturne",
        primaryHex: "#23252A",
        accentHex: "#4D82B8",
      },
    ],
  },
  {
    slug: "gearvn-m1-pro",
    shortLabel: "M1 Pro",
    kicker: "Chuột Esports siêu nhẹ 8000Hz",
    heroHeadline: "Cân chỉnh M1 Pro 8K",
    heroSubline: "Chọn lớp phủ vỏ, con lăn TTC Gold & feet kính.",
    defaultDesc:
      "Chuột không dây siêu nhẹ 49g, cảm biến PAW3950, switch quang học Omron và receiver 8.000 Hz.",
    defaultName: "GEARVN M1 Pro 8K",
    defaultPrice: 672_500,
    modelType: "MOUSE_PRO",
    defaultVariants: [
      {
        code: "m1-carbon",
        name: "Carbon Vermilion",
        primaryHex: "#202126",
        accentHex: "#C4251E",
      },
      {
        code: "m1-chalk",
        name: "Chalk White",
        primaryHex: "#ECE8DF",
        accentHex: "#D84A2E",
      },
      {
        code: "m1-cobalt",
        name: "Nocturne Blue",
        primaryHex: "#253346",
        accentHex: "#4D82B8",
      },
    ],
  },
];

const CATEGORY_VISUALS: Record<string, { image: string; subtitle: string }> = {
  "ban-phim-co": {
    image: "/images/products/gearvn-k75-pro/01-obsidian.webp",
    subtitle: "CNC 6063 · Gasket & Hall Effect",
  },
  "chuot-gaming": {
    image: "/images/products/gearvn-m1-pro/01-carbon.webp",
    subtitle: "Siêu nhẹ 49g · PAW3950 8K",
  },
  "tai-nghe": {
    image: "/images/products/gearvn-arc-01/01-profile.webp",
    subtitle: "Open-back Titanium & Planar",
  },
  "lot-chuot": {
    image: "/images/products/gearvn-pad-obsidian/01-travertine.webp",
    subtitle: "Poron XSoft & Kính Speed",
  },
  "gia-do-laptop": {
    image: "/images/products/gearvn-stand-cnc/01-six-level.webp",
    subtitle: "Nhôm CNC 6 góc & Gấp gọn",
  },
};

const MATERIAL_STORIES = [
  {
    eyebrow: "Nhôm hàng không 6063",
    title: "Phay CNC 5 trục, cấu trúc Gasket silicone kép",
    body: "Thân vỏ K-75 và K-65 được gia công nguyên khối kết hợp tạ đáy đồng PVD, giữ tiếng gõ gọn, không rỗng và dễ tháo lắp bảo dưỡng.",
    image: "/images/products/gearvn-k75-pro/06-exploded-slate.webp",
    alt: "Cấu trúc tách lớp Gasket Mount của bàn phím K-75 CNC trên đá phiến",
  },
  {
    eyebrow: "Titanium Grade-5 & Beryllium",
    title: "Buồng âm mở lắp ráp mô-đun bảo dưỡng trọn đời",
    body: "ARC-01 sử dụng khung Ti-6Al-4V cứng nhẹ, màng loa Beryllium 50mm và đệm da cừu Ý hít nam châm có thể thay mới trong vài giây.",
    image: "/images/products/gearvn-arc-01/02-material.webp",
    alt: "Cận cảnh khung Titanium Grade-5 và đệm tai da cừu trên ARC-01",
  },
];

export function HomeLanding() {
  const addItem = useCartStore((s) => s.addItem);

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [liveProducts, setLiveProducts] = useState<ProductSummaryDto[]>([]);
  const [activeSlug, setActiveSlug] = useState<string>("gearvn-k75-pro");
  const [variantCode, setVariantCode] = useState<string>("k75-obsidian");
  const [heroWebglActive, setHeroWebglActive] = useState(true);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadHomeData() {
      try {
        const [cats, prods] = await Promise.all([
          apiFetch<CategoryDto[]>("/api/categories", {
            trackColdStart: false,
            skipAuth: true,
          }).catch(() => []),
          apiFetch<PagedResult<ProductSummaryDto>>("/api/products?pageSize=12", {
            trackColdStart: false,
            skipAuth: true,
          }).catch(() => null),
        ]);

        if (!active) return;
        if (Array.isArray(cats) && cats.length > 0) setCategories(cats);
        if (prods?.items && prods.items.length > 0) setLiveProducts(prods.items);
      } catch {
        // Fallback smoothly to defaults when API is unreachable
      }
    }
    void loadHomeData();
    return () => {
      active = false;
    };
  }, []);

  const productsBySlug = useMemo(() => {
    const map: Record<string, ProductSummaryDto> = {};
    for (const p of liveProducts) map[p.slug] = p;
    return map;
  }, [liveProducts]);

  // Only show flagship tabs whose models exist when live data has loaded
  const availableFlagships = useMemo(() => {
    if (liveProducts.length === 0) return FLAGSHIPS;
    const filtered = FLAGSHIPS.filter((f) => Boolean(productsBySlug[f.slug]));
    return filtered.length > 0 ? filtered : FLAGSHIPS;
  }, [liveProducts.length, productsBySlug]);

  const currentSpec = useMemo(
    () =>
      availableFlagships.find((f) => f.slug === activeSlug) ?? availableFlagships[0],
    [availableFlagships, activeSlug],
  );

  const liveData = productsBySlug[currentSpec.slug];

  const availableVariants: ShowcaseVariantOption[] = useMemo(() => {
    if (liveData?.variants && liveData.variants.length > 0) {
      return liveData.variants.map((v) => ({
        code: v.variantCode,
        name: v.name,
        primaryHex: v.swatchPrimary ?? "#2B2B30",
        accentHex: v.swatchAccent ?? "#E3482B",
      }));
    }
    return currentSpec.defaultVariants;
  }, [liveData, currentSpec]);

  const activeVariant = useMemo(
    () =>
      availableVariants.find((v) => v.code === variantCode) ?? availableVariants[0],
    [availableVariants, variantCode],
  );

  const heroMedia = useMemo(
    () =>
      resolveVariantMediaByCode(
        currentSpec.slug,
        activeVariant.code,
        liveData?.primaryImageUrl,
        activeVariant.name,
      ),
    [currentSpec.slug, activeVariant.code, activeVariant.name, liveData?.primaryImageUrl],
  );

  const handleSelectModel = (slug: string) => {
    setActiveSlug(slug);
    const live = productsBySlug[slug];
    const spec = availableFlagships.find((f) => f.slug === slug) ?? availableFlagships[0];
    const firstCode = live?.variants?.[0]?.variantCode ?? spec.defaultVariants[0].code;
    setVariantCode(firstCode);
  };

  const activeLiveVariant = liveData?.variants?.find(
    (v) => v.variantCode === activeVariant.code,
  );
  const displayName = liveData?.name ?? currentSpec.defaultName;
  const displayPrice =
    activeLiveVariant?.effectivePrice ?? liveData?.basePrice ?? currentSpec.defaultPrice;
  const displayDesc = liveData?.shortDesc ?? currentSpec.defaultDesc;
  const currentIsKit = isKitProduct(currentSpec.slug, displayDesc);
  const isOutOfStock =
    activeLiveVariant !== undefined && activeLiveVariant.stockQty <= 0;

  const featuredProducts = useMemo(() => {
    if (liveProducts.length > 0) {
      const preferredOrder = [
        "gearvn-k75-pro",
        "gearvn-arc-01",
        "gearvn-m1-pro",
        "gearvn-k65-he",
      ];
      const picked: ProductSummaryDto[] = [];
      for (const s of preferredOrder) {
        if (productsBySlug[s]) picked.push(productsBySlug[s]);
      }
      if (picked.length < 4) {
        for (const p of liveProducts) {
          if (!picked.some((x) => x.slug === p.slug)) picked.push(p);
          if (picked.length >= 4) break;
        }
      }
      return picked.slice(0, 4);
    }

    return FLAGSHIPS.map((f) => ({
      id: `fallback-${f.slug}`,
      name: f.defaultName,
      slug: f.slug,
      brand: "GEARVN Atelier",
      categorySlug:
        f.modelType === "HEADPHONE_ARC"
          ? "tai-nghe"
          : f.modelType === "MOUSE_PRO"
            ? "chuot-gaming"
            : "ban-phim-co",
      categoryName:
        f.modelType === "HEADPHONE_ARC"
          ? "Tai nghe"
          : f.modelType === "MOUSE_PRO"
            ? "Chuột Gaming"
            : "Bàn phím cơ",
      basePrice: f.defaultPrice,
      shortDesc: f.defaultDesc,
      specsJson: null,
      isCustomizable3D: true,
      isExperienceable: true,
      model3DType: f.modelType,
      primaryImageUrl: resolveVariantMediaByCode(f.slug, f.defaultVariants[0].code).imageUrl,
      totalStockQty: 10,
      averageRating: 0,
      reviewCount: 0,
      variants: f.defaultVariants.map((v, idx) => ({
        id: `${f.slug}-v-${idx}`,
        variantCode: v.code,
        name: v.name,
        swatchPrimary: v.primaryHex,
        swatchAccent: v.accentHex,
        effectivePrice: f.defaultPrice,
        stockQty: 10,
      })),
    }));
  }, [liveProducts, productsBySlug]);

  const displayCategories = useMemo(() => {
    if (categories.length > 0) return categories;
    return [
      { id: "c1", slug: "ban-phim-co", name: "Bàn phím cơ", sortOrder: 1, productCount: 2 },
      { id: "c2", slug: "chuot-gaming", name: "Chuột Gaming", sortOrder: 2, productCount: 2 },
      { id: "c3", slug: "tai-nghe", name: "Tai nghe", sortOrder: 3, productCount: 2 },
      { id: "c4", slug: "lot-chuot", name: "Lót chuột", sortOrder: 4, productCount: 2 },
      { id: "c5", slug: "gia-do-laptop", name: "Giá đỡ Laptop", sortOrder: 5, productCount: 2 },
    ];
  }, [categories]);

  const studioHref = `/studio-3d/${currentSpec.slug}?variant=${encodeURIComponent(activeVariant.code)}`;
  const bookingHref = `/booking?product=${encodeURIComponent(currentSpec.slug)}${
    activeLiveVariant ? `&variant=${encodeURIComponent(activeLiveVariant.id)}` : ""
  }`;

  return (
    <div>
      {/* =====================================================================
          1. ORIGINAL HERO BANNER — 6-LAYER DARK EDITORIAL + GRID + GEARVN + 3D
          (Restored strictly to pre-redesign visual spec; Bands 2-7 stay redesigned)
         ===================================================================== */}
      <section
        data-testid="hero-section-original"
        className={`${heroStyles.heroSection} border-b border-white/10 pt-4 pb-9 sm:pt-6 sm:pb-11 lg:pt-8 lg:pb-12`}
      >
        {/* Layer 2: Scoped Original 64x64 Background Grid */}
        <div
          aria-hidden="true"
          data-testid="hero-background-grid"
          className={heroStyles.gridLayer}
        />

        {/* Layer 3: Giant GEARVN Background Typography */}
        <div
          aria-hidden="true"
          data-testid="hero-giant-wordmark"
          className={heroStyles.giantWordmark}
        >
          GEARVN
        </div>

        <div className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
          {/* Layer 6: Flagship Model Switcher Row (Pill) + 3D Status Badge */}
          <div className="relative z-20 mb-3.5 flex flex-wrap items-center justify-between gap-3 sm:mb-4 lg:mb-[18px]">
            <div
              className="inline-flex rounded-full border border-white/15 bg-[#131317] p-1"
              role="tablist"
              aria-label="Chọn mẫu flagship 3D"
            >
              {availableFlagships.map((item) => {
                const isSelected = item.slug === currentSpec.slug;
                return (
                  <button
                    key={item.slug}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    data-testid={`hero-tab-${item.slug}`}
                    onClick={() => handleSelectModel(item.slug)}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all sm:px-4 sm:py-1.5 ${
                      isSelected
                        ? "bg-[#D84A2E] text-[#F4F1EB] shadow-md"
                        : "text-[#9E9A91] hover:text-[#F4F1EB]"
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>

            {heroWebglActive ? (
              <span
                data-testid="hero-webgl-badge"
                className="font-mono-tech hidden items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-[#9E9A91] sm:inline-flex"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#D84A2E]" />
                <span>Atelier 3D WebGL Real-time</span>
              </span>
            ) : (
              <span
                data-testid="hero-webgl-badge"
                className="font-mono-tech hidden items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-[#9E9A91] sm:inline-flex"
              >
                <span>Chế độ xem ảnh 2D</span>
              </span>
            )}
          </div>

          <div className="grid items-center gap-5 sm:gap-6 lg:grid-cols-12 lg:gap-10">
            {/* Layer 4: Product Preview / 3D Canvas (Right on Desktop, Top on Mobile) */}
            <div className="relative z-10 order-1 min-w-0 lg:order-2 lg:col-span-7">
              <HeroShowcase3D
                modelType={currentSpec.modelType}
                activeVariant={activeVariant}
                fallbackImageUrl={heroMedia.imageUrl}
                fallbackAltText={heroMedia.altText}
                isExactColorMatch={heroMedia.isExactColorMatch}
                productName={displayName}
                onWebglStateChange={setHeroWebglActive}
              />
            </div>

            {/* Layer 5 & 6: Hero Content & Interactive Controls (Left on Desktop) */}
            <div
              key={currentSpec.slug}
              className={`${heroStyles.contentReveal} relative z-20 order-2 min-w-0 space-y-3 sm:space-y-3.5 lg:order-1 lg:col-span-5 lg:space-y-4`}
            >
              <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#D84A2E]">
                {currentSpec.kicker}
              </p>

              <h1 className="font-heading text-[26px] font-bold leading-[1.08] tracking-tight text-[#F4F1EB] sm:text-4xl lg:text-[44px]">
                {currentSpec.heroHeadline}
              </h1>

              <p className="max-w-lg text-sm leading-relaxed text-[#9E9A91] sm:text-[15px]">
                {currentSpec.heroSubline}
              </p>

              {/* Original Price + Color Selector Card (Dynamic live price & synced color) */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#131317]/90 px-4 py-2.5">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#9E9A91]">
                    {displayName} ·{" "}
                    <span className="text-[#C89B6E]">
                      {currentIsKit ? "Giá kit từ" : "Giá phiên bản"}
                    </span>
                    {isOutOfStock && (
                      <span className="ml-2 text-[#EA5A3D]">· Tạm hết hàng</span>
                    )}
                  </p>
                  <p
                    data-testid="hero-active-price"
                    aria-live="polite"
                    className="font-mono-tech tabular-price text-xl font-bold text-[#F4F1EB] sm:text-[22px]"
                  >
                    {formatVnd(displayPrice)}
                  </p>
                </div>

                <div
                  className="flex items-center gap-2"
                  role="group"
                  aria-label={`Chọn phối màu cho ${displayName}`}
                >
                  {availableVariants.map((variant) => {
                    const selected = variant.code === activeVariant.code;
                    return (
                      <button
                        key={variant.code}
                        type="button"
                        data-testid={`hero-swatch-${variant.code}`}
                        aria-pressed={selected}
                        onClick={() => setVariantCode(variant.code)}
                        title={variant.name}
                        aria-label={`Phối màu ${variant.name}`}
                        className={`relative h-7 w-7 rounded-full border-2 transition-transform ${
                          selected
                            ? "scale-110 border-[#D84A2E]"
                            : "border-white/20 hover:scale-105"
                        }`}
                        style={{ backgroundColor: variant.primaryHex }}
                      >
                        {selected && (
                          <Check className="m-auto h-3.5 w-3.5 text-[#D84A2E]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Original Two Pill CTA Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                <Link
                  href={studioHref}
                  prefetch={false}
                  data-testid="hero-primary-cta"
                  className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#D84A2E] px-5 py-2.5 text-sm font-semibold text-[#F4F1EB] shadow-lg shadow-[#D84A2E]/20 transition-all hover:bg-[#EA5A3D] sm:flex-initial sm:px-[22px]"
                >
                  <Sliders className="h-4 w-4 shrink-0" />
                  <span>Tùy chỉnh {currentSpec.shortLabel}</span>
                </Link>

                <Link
                  href={bookingHref}
                  prefetch={false}
                  data-testid="hero-booking-cta"
                  className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/20 bg-[#131317] px-5 py-2.5 text-sm font-medium text-[#F4F1EB] transition-colors hover:border-[#D84A2E]/60 sm:flex-initial sm:px-[22px]"
                >
                  <CalendarClock className="h-4 w-4 shrink-0 text-[#9E9A91]" />
                  <span>Đặt lịch thử</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. DANH MỤC CÓ ẢNH — WARM LIGHT SURFACE (#F6F5F2)
         ===================================================================== */}
      <section className="bg-[#F6F5F2] py-14 text-[#171719] sm:py-20 lg:py-24">
        <div className="atelier-container">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4 sm:mb-10">
            <div>
              <h2 className="font-heading type-section text-[#171719]">
                Chọn theo nhóm thiết bị
              </h2>
              <p className="mt-2 text-base text-[#595962]">
                Năm dòng sản phẩm trọng tâm được chọn lọc cho bàn làm việc và thi đấu.
              </p>
            </div>
            <Link
              href="/products"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#C7381E] hover:underline"
            >
              <span>Xem tất cả sản phẩm</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-5">
            {displayCategories.slice(0, 5).map((cat) => {
              const visual = CATEGORY_VISUALS[cat.slug] ?? {
                image: "/images/products/gearvn-k75-pro/01-obsidian.webp",
                subtitle: cat.description || "Xem sản phẩm",
              };
              return (
                <Link
                  key={cat.slug}
                  href={`/products?categorySlug=${encodeURIComponent(cat.slug)}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[#171719]/10 bg-white transition-colors hover:border-[#C7381E]/50"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-[#ECEAE4]">
                    <img
                      src={visual.image}
                      alt={cat.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-3.5 sm:p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-heading text-sm font-bold text-[#171719] group-hover:text-[#C7381E] sm:text-base">
                        {cat.name}
                      </h3>
                      <span className="font-mono-tech text-xs text-[#595962]">
                        {cat.productCount}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-1 text-xs text-[#595962]">
                      {visual.subtitle}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. SẢN PHẨM NỔI BẬT — WARM LIGHT SURFACE (#F6F5F2)
         ===================================================================== */}
      <section className="border-t border-[#171719]/10 bg-[#F6F5F2] py-14 text-[#171719] sm:py-20 lg:py-24">
        <div className="atelier-container">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4 sm:mb-10">
            <div>
              <h2 className="font-heading type-section text-[#171719]">
                Thiết bị nổi bật tại Atelier
              </h2>
              <p className="mt-2 text-base text-[#595962]">
                So sánh nhanh màu sắc, thông số chính và giá thực tế của từng phiên bản.
              </p>
            </div>
            <Link
              href="/products"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#171719]/20 bg-white px-4 py-2 text-sm font-semibold text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
            >
              <span>Mở danh mục đầy đủ</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            {featuredProducts.map((product) => (
              <ProductCard
                key={product.slug}
                product={product}
                onQuickAdd={(variantId) => void addItem({ variantId, quantity: 1 })}
              />
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          4. TRẢI NGHIỆM STUDIO 3D — DARK CONTRAST BAND (#0D0D0F)
         ===================================================================== */}
      <section className="bg-[#0D0D0F] py-16 text-[#F5F5F7] sm:py-24 lg:py-28">
        <div className="atelier-container">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-5">
              <p className="text-sm font-semibold text-[#F05A3E]">
                Xưởng tùy chỉnh GEARVN Studio 3D
              </p>
              <h2 className="font-heading type-section text-[#F5F5F7]">
                Tự chọn từng linh kiện, thấy rõ chênh lệch giá
              </h2>
              <p className="text-base leading-relaxed text-[#B1B1B8]">
                Phối vỏ nhôm CNC, tấm định vị, switch và keycap trên 4 dòng thiết bị hỗ trợ Studio. Hệ thống kiểm tra tương thích tự động, cho nghe thử âm gõ và lưu mã chia sẻ để mở lại hoặc mang ra Showroom thử trực tiếp.
              </p>

              <ol className="space-y-3 border-t border-white/12 pt-5 text-sm text-[#F5F5F7]">
                <li className="flex gap-3">
                  <span className="font-mono-tech text-[#F05A3E]">01</span>
                  <span>Chọn màu vỏ, vật liệu và cảm giác gõ hoặc cầm nắm.</span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono-tech text-[#F05A3E]">02</span>
                  <span>Đối chiếu giá nền và từng khoản cộng thêm minh bạch.</span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono-tech text-[#F05A3E]">03</span>
                  <span>Thêm cấu hình vào giỏ hoặc gửi mã cấu hình đến Showroom.</span>
                </li>
              </ol>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/studio-3d/gearvn-k75-pro"
                  prefetch={false}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17]"
                >
                  <Sliders className="h-4 w-4" />
                  <span>Mở Studio 3D</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setIsAiModalOpen(true)}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-[#F5F5F7] transition-colors hover:border-white/45"
                >
                  <Cpu className="h-4 w-4 text-[#F05A3E]" />
                  <span>Gợi ý cấu hình AI</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-2xl bg-[#19191C]">
                <img
                  src="/images/products/gearvn-k75-pro/05-switches.webp"
                  alt="Switch cơ học và cấu kiện tùy chỉnh trong GEARVN Studio 3D"
                  loading="lazy"
                  className="aspect-[16/10] w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          5. CÔNG NGHỆ & VẬT LIỆU — WARM LIGHT EDITORIAL (#F6F5F2)
         ===================================================================== */}
      <section className="bg-[#F6F5F2] py-16 text-[#171719] sm:py-24 lg:py-28">
        <div className="atelier-container space-y-12 lg:space-y-16">
          <div className="max-w-2xl">
            <h2 className="font-heading type-section text-[#171719]">
              Vật liệu chế tác và kết cấu bên trong
            </h2>
            <p className="mt-3 text-base text-[#595962]">
              Đặt gần ánh sáng tự nhiên để thấy độ hoàn thiện bề mặt, khe phay và từng thành phần có thể bảo dưỡng lâu dài.
            </p>
          </div>

          <div className="space-y-10 lg:space-y-16">
            {MATERIAL_STORIES.map((story, idx) => (
              <div
                key={story.title}
                className="grid items-center gap-6 lg:grid-cols-12 lg:gap-12"
              >
                <div
                  className={`overflow-hidden rounded-2xl bg-[#ECEAE4] lg:col-span-7 ${
                    idx % 2 === 1 ? "lg:order-2" : ""
                  }`}
                >
                  <img
                    src={story.image}
                    alt={story.alt}
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
                <div
                  className={`space-y-3 lg:col-span-5 ${
                    idx % 2 === 1 ? "lg:order-1" : ""
                  }`}
                >
                  <p className="text-sm font-semibold text-[#C7381E]">
                    {story.eyebrow}
                  </p>
                  <h3 className="font-heading text-2xl font-bold leading-snug text-[#171719] sm:text-3xl">
                    {story.title}
                  </h3>
                  <p className="text-base leading-relaxed text-[#595962]">
                    {story.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          6. GÓC MÁY THỰC TẾ & SHOWROOM TRẢI NGHIỆM — WARM ARCHITECTURAL BAND
         ===================================================================== */}
      <section className="border-t border-[#171719]/10 bg-white py-16 text-[#171719] sm:py-24">
        <div className="atelier-container space-y-10">
          <div className="grid items-end gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-sm font-semibold text-[#C7381E]">
                Showroom GEARVN Atelier
              </p>
              <h2 className="mt-2 font-heading type-section text-[#171719]">
                Gõ thử, cầm thử và nghe trực tiếp trước khi quyết định
              </h2>
            </div>
            <div className="lg:col-span-5 lg:text-right">
              <Link
                href="/booking"
                prefetch={false}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17]"
              >
                <CalendarClock className="h-4 w-4" />
                <span>Đặt lịch trải nghiệm miễn phí</span>
              </Link>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12 lg:gap-6">
            <div className="overflow-hidden rounded-2xl bg-[#ECEAE4] lg:col-span-7">
              <img
                src="/images/products/gearvn-arc-01/04-lifestyle.webp"
                alt="Không gian nghe kiểm âm và góc máy thực tế tại GEARVN Atelier"
                loading="lazy"
                className="aspect-[16/10] h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-between gap-4 lg:col-span-5">
              <div className="overflow-hidden rounded-2xl bg-[#ECEAE4]">
                <img
                  src="/images/products/gearvn-stand-fold/08-lifestyle-desk.webp"
                  alt="Góc bàn làm việc tối giản với thiết bị GEARVN"
                  loading="lazy"
                  className="aspect-[16/9] w-full object-cover"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <div className="rounded-2xl border border-[#171719]/10 bg-[#F6F5F2] p-4">
                  <p className="font-heading text-base font-bold text-[#171719]">
                    TP.HCM — Quận 1
                  </p>
                  <p className="mt-1 flex items-start gap-2 text-sm text-[#595962]">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#C7381E]" />
                    <span>142 Nguyễn Thị Minh Khai, P. Võ Thị Sáu, Quận 1</span>
                  </p>
                  <p className="mt-1.5 flex items-center gap-2 text-xs text-[#595962]">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span>09:30 – 21:00 hằng ngày · Phiên 90 phút</span>
                  </p>
                </div>

                <div className="rounded-2xl border border-[#171719]/10 bg-[#F6F5F2] p-4">
                  <p className="font-heading text-base font-bold text-[#171719]">
                    Hà Nội — Hoàn Kiếm
                  </p>
                  <p className="mt-1 flex items-start gap-2 text-sm text-[#595962]">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#C7381E]" />
                    <span>28 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội</span>
                  </p>
                  <p className="mt-1.5 flex items-center gap-2 text-xs text-[#595962]">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span>09:30 – 21:00 hằng ngày · Đổi hoặc hủy trước 2 giờ</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          7. CHÍNH SÁCH MINH BẠCH — WARM LIGHT STRIP (#F6F5F2)
         ===================================================================== */}
      <section className="border-t border-[#171719]/10 bg-[#F6F5F2] py-12 text-[#171719] sm:py-16">
        <div className="atelier-container">
          <div className="grid gap-6 sm:grid-cols-3">
            <div className="flex items-start gap-3.5">
              <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#C7381E]" />
              <div>
                <h3 className="font-heading text-base font-bold">
                  Miễn phí giao hàng từ {formatVnd(1_000_000)}
                </h3>
                <p className="mt-1 text-sm text-[#595962]">
                  Đơn dưới {formatVnd(1_000_000)} áp dụng phí tiêu chuẩn {formatVnd(30_000)}.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C7381E]" />
              <div>
                <h3 className="font-heading text-base font-bold">
                  Thanh toán COD &amp; SePay VietQR 24/7
                </h3>
                <p className="mt-1 text-sm text-[#595962]">
                  Kiểm tra ngoại quan khi nhận hàng COD hoặc đối soát chuyển khoản tự động.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-[#C7381E]" />
              <div>
                <h3 className="font-heading text-base font-bold">
                  Hỗ trợ thay thế mô-đun tại Showroom
                </h3>
                <p className="mt-1 text-sm text-[#595962]">
                  Xem đầy đủ điều khoản tại{" "}
                  <Link href="/policies" className="font-semibold text-[#C7381E] hover:underline">
                    Chính sách &amp; Hỗ trợ
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <AiGearAdvisorModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        categories={categories.length > 0 ? categories : undefined}
      />
    </div>
  );
}
