"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Sliders,
  Sparkles,
  Check,
  MapPin,
  Cpu,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import type { PagedResult, ProductSummaryDto } from "@/lib/types";
import type { ShowcaseVariantOption } from "@/components/home/HeroShowcase3D";
import { AiGearAdvisorModal } from "@/components/products/AiGearAdvisorModal";

const HeroShowcase3D = dynamic(
  () =>
    import("@/components/home/HeroShowcase3D").then((m) => m.HeroShowcase3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[300px] w-full items-center justify-center rounded-2xl border border-white/10 bg-[#131317] sm:h-[380px] lg:h-[440px]">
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
  defaultName: string;
  defaultPrice: number;
  modelType: "KEYBOARD_75" | "HEADPHONE_ARC" | "MOUSE_PRO";
  highlights: string;
  fallbackImage: string;
  defaultVariants: ShowcaseVariantOption[];
}

const FLAGSHIPS: FlagshipSpec[] = [
  {
    slug: "gearvn-k75-pro",
    shortLabel: "K-75",
    kicker: "Bàn phím cơ CNC Custom 75%",
    heroHeadline: "Phối chiếc K-75 của bạn",
    heroSubline: "Chọn vỏ CNC, đổi switch và nghe thử âm gõ.",
    defaultName: "GEARVN K-75 CNC Custom",
    defaultPrice: 1_072_500,
    modelType: "KEYBOARD_75",
    highlights: "Layout 75% · Hot-swap 5-pin · Gasket Mount",
    fallbackImage: "/images/products/gearvn-k75-pro/01-obsidian.webp",
    defaultVariants: [
      {
        code: "k75-obsidian",
        name: "Obsidian Vermilion",
        primaryHex: "#1E1F24",
        accentHex: "#B8251E",
      },
      {
        code: "k75-titanium",
        name: "Raw Titanium Silver",
        primaryHex: "#B4B4AE",
        accentHex: "#C89B6E",
      },
      {
        code: "k75-ewhite",
        name: "Alabaster E-White",
        primaryHex: "#EAE6DD",
        accentHex: "#22242A",
      },
    ],
  },
  {
    slug: "gearvn-arc-01",
    shortLabel: "ARC-01",
    kicker: "Tai nghe kiểm âm Titanium Open-back",
    heroHeadline: "Chế tác ARC-01 Titanium",
    heroSubline: "Hoàn thiện khung Ti-6Al-4V, vòng dẫn âm & đệm da cừu Ý.",
    defaultName: "GEARVN ARC-01 Titanium",
    defaultPrice: 2_190_000,
    modelType: "HEADPHONE_ARC",
    highlights: "Open-back · Driver Beryllium 50mm · 365 g",
    fallbackImage: "/images/products/gearvn-arc-01/01-profile.webp",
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
    defaultName: "GEARVN M1 Pro 8K",
    defaultPrice: 672_500,
    modelType: "MOUSE_PRO",
    highlights: "49 g · Polling Rate 8.000 Hz · PAW3950",
    fallbackImage: "/images/products/gearvn-m1-pro/01-carbon.webp",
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

const CRAFT_GALLERY = [
  {
    title: "Kiến trúc buồng âm & Khung CNC",
    caption: "Phay chính xác 5 trục, dung sai ±0.02mm trên nhôm 6063 & Titanium Grade-5.",
    img: "/images/products/gearvn-arc-01/02-material.webp",
  },
  {
    title: "Bề mặt Anodized & PVD đa lớp",
    caption: "Tùy biến sắc độ Obsidian, Raw Titanium, Cobalt hoặc E-White trực tiếp trong Studio 3D.",
    img: "/images/products/gearvn-k75-pro/06-exploded-slate.webp",
  },
  {
    title: "Lắp ráp mô-đun bảo dưỡng trọn đời",
    caption: "Mọi switch, gasket, pad da và dây balanced đều chuẩn hóa để thay thế nhanh.",
    img: "/images/products/gearvn-m1-pro/06-components-flatlay.webp",
  },
  {
    title: "Trải nghiệm 1:1 tại Showroom Atelier",
    caption: "Phòng acoustic riêng và bàn switch tester tại Quận 1 (TP.HCM) & Hoàn Kiếm (Hà Nội).",
    img: "/images/products/gearvn-arc-studio/05-lifestyle.webp",
  },
];

export function HomeLanding() {
  const [liveProducts, setLiveProducts] = useState<Record<string, ProductSummaryDto>>({});
  const [activeSlug, setActiveSlug] = useState<string>("gearvn-k75-pro");
  const [variantCode, setVariantCode] = useState<string>("k75-obsidian");
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadLiveFlagships() {
      try {
        const res = await apiFetch<PagedResult<ProductSummaryDto>>(
          "/api/products?customizable3d=true&pageSize=6",
          { trackColdStart: false, skipAuth: true },
        );
        if (!active || !res?.items) return;
        const mapped: Record<string, ProductSummaryDto> = {};
        for (const item of res.items) {
          mapped[item.slug] = item;
        }
        setLiveProducts(mapped);
      } catch {
        // Fallback smoothly to static showcase data when Backend is offline
      }
    }
    void loadLiveFlagships();
    return () => {
      active = false;
    };
  }, []);

  const currentSpec = useMemo(
    () => FLAGSHIPS.find((f) => f.slug === activeSlug) ?? FLAGSHIPS[0],
    [activeSlug],
  );

  const liveData = liveProducts[currentSpec.slug];

  const availableVariants: ShowcaseVariantOption[] = useMemo(() => {
    if (liveData?.variants && liveData.variants.length > 0) {
      return liveData.variants.map((v) => ({
        code: v.variantCode,
        name: v.name,
        primaryHex: v.swatchPrimary ?? "#2B2B30",
        accentHex: v.swatchAccent ?? "#D84A2E",
      }));
    }
    return currentSpec.defaultVariants;
  }, [liveData, currentSpec]);

  const activeVariant = useMemo(
    () =>
      availableVariants.find((v) => v.code === variantCode) ?? availableVariants[0],
    [availableVariants, variantCode],
  );

  const handleSelectModel = (slug: string) => {
    setActiveSlug(slug);
    const live = liveProducts[slug];
    const spec = FLAGSHIPS.find((f) => f.slug === slug) ?? FLAGSHIPS[0];
    const firstCode = live?.variants?.[0]?.variantCode ?? spec.defaultVariants[0].code;
    setVariantCode(firstCode);
  };

  const displayName = liveData?.name ?? currentSpec.defaultName;
  const displayPrice =
    liveData?.variants?.find((v) => v.variantCode === activeVariant.code)?.effectivePrice ??
    liveData?.basePrice ??
    currentSpec.defaultPrice;

  return (
    <div className="bg-[#0A0A0C] text-[#F4F1EB]">
      {/* =====================================================================
          BAND 1: HERO EDITORIAL + 3D FLAGSHIP SWITCHER
         ===================================================================== */}
      <section className="editorial-grid-bg relative overflow-hidden border-b border-white/10 pt-5 pb-12 sm:pt-8 sm:pb-16 lg:pt-12 lg:pb-20">
        {/* Giant Background Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 select-none font-heading text-[22vw] font-bold leading-none tracking-[0.12em] text-white/[0.025] lg:text-[18rem]"
        >
          GEARVN
        </div>

        <div className="relative mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
          {/* Flagship Model Switcher Row — Always visible on first screen (390px + 1440px) */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div
              className="inline-flex rounded-full border border-white/15 bg-[#131317] p-1"
              role="tablist"
              aria-label="Chọn mẫu flagship 3D"
            >
              {FLAGSHIPS.map((item) => {
                const isSelected = item.slug === currentSpec.slug;
                return (
                  <button
                    key={item.slug}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    data-testid={`hero-tab-${item.slug}`}
                    onClick={() => handleSelectModel(item.slug)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all sm:px-4 ${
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

            <span className="font-mono-tech hidden items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-[#9E9A91] sm:inline-flex">
              <Sparkles className="h-3.5 w-3.5 text-[#D84A2E]" />
              <span>Atelier 3D WebGL Real-time</span>
            </span>
          </div>

          <div className="grid items-center gap-7 lg:grid-cols-12 lg:gap-10">
            {/* 3D Canvas Right on Desktop, Compact Showcase Above CTA on Mobile */}
            <div className="order-1 min-w-0 lg:order-2 lg:col-span-7">
              <HeroShowcase3D
                modelType={currentSpec.modelType}
                activeVariant={activeVariant}
                fallbackImageUrl={currentSpec.fallbackImage}
                productName={displayName}
              />
            </div>

            {/* Editorial Copy & Primary CTA */}
            <div className="order-2 min-w-0 space-y-4 lg:order-1 lg:col-span-5 lg:space-y-5">
              <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#D84A2E]">
                {currentSpec.kicker}
              </p>

              <h1 className="font-heading text-3xl font-bold leading-[1.08] tracking-tight text-[#F4F1EB] sm:text-4xl lg:text-5xl">
                {currentSpec.heroHeadline}
              </h1>

              <p className="max-w-lg text-sm leading-relaxed text-[#9E9A91] sm:text-base">
                {currentSpec.heroSubline}
              </p>

              {/* Price + Quick Color Swatches */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#131317]/90 px-4 py-3">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#9E9A91]">
                    {displayName} · <span className="text-[#C89B6E]">Giá kit từ</span>
                  </p>
                  <p className="font-mono-tech text-xl font-bold text-[#F4F1EB] sm:text-2xl">
                    {formatVnd(displayPrice)}
                  </p>
                </div>

                <div className="flex items-center gap-2" aria-label="Chọn phối màu">
                  {availableVariants.map((variant) => {
                    const selected = variant.code === activeVariant.code;
                    return (
                      <button
                        key={variant.code}
                        type="button"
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

              {/* Single Primary CTA + Secondary Booking CTA */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={`/studio-3d/${currentSpec.slug}?variant=${encodeURIComponent(activeVariant.code)}`}
                  prefetch={false}
                  className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#D84A2E] px-5 py-3 text-sm font-semibold text-[#F4F1EB] shadow-lg shadow-[#D84A2E]/20 transition-all hover:bg-[#EA5A3D] sm:flex-initial sm:px-6"
                >
                  <Sliders className="h-4 w-4 shrink-0" />
                  <span>Tùy chỉnh {currentSpec.shortLabel}</span>
                </Link>

                <Link
                  href={`/booking?product=${currentSpec.slug}`}
                  prefetch={false}
                  className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/20 bg-[#131317] px-5 py-3 text-sm font-medium text-[#F4F1EB] transition-colors hover:border-[#D84A2E]/60 sm:flex-initial"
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
          BAND 2: 3 FLAGSHIP PRODUCT COMPARISON ROW (Synced Specs & Pricing)
         ===================================================================== */}
      <section className="border-b border-white/10 bg-[#0A0A0C] py-14 sm:py-20">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#D84A2E]">
                Bộ sưu tập chủ lực
              </p>
              <h2 className="mt-1.5 font-heading text-2xl font-bold text-[#F4F1EB] sm:text-3xl">
                Ba thiết bị tiêu biểu của GEARVN Atelier
              </h2>
            </div>

            <Link
              href="/products"
              prefetch={false}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#F4F1EB] hover:text-[#D84A2E]"
            >
              <span>Xem toàn bộ 10+ thiết bị</span>
              <ArrowRight className="h-4 w-4 text-[#D84A2E]" />
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {FLAGSHIPS.map((spec) => {
              const live = liveProducts[spec.slug];
              const cardName = live?.name ?? spec.defaultName;
              const cardPrice = live?.basePrice ?? spec.defaultPrice;
              const imgUrl = spec.fallbackImage;

              return (
                <article
                  key={spec.slug}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#131317] transition-colors hover:border-[#D84A2E]/50"
                >
                  <Link href={`/products/${spec.slug}`} prefetch={false} className="relative block aspect-[16/10] overflow-hidden bg-[#1B1B21]">
                    <img
                      src={imgUrl}
                      alt={cardName}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-[#0A0A0C]/85 px-2.5 py-1 text-[10px] font-medium text-[#F4F1EB] backdrop-blur-md">
                      <Sparkles className="h-3 w-3 text-[#D84A2E]" />
                      <span>Studio 3D</span>
                    </div>
                  </Link>

                  <div className="flex flex-1 flex-col p-5">
                    <Link
                      href={`/products/${spec.slug}`}
                      prefetch={false}
                      className="min-h-[3.25rem] font-heading text-lg font-semibold leading-snug text-[#F4F1EB] group-hover:text-[#D84A2E]"
                    >
                      {cardName}
                    </Link>

                    <p className="font-mono-tech mt-1 text-xs text-[#9E9A91]">
                      {spec.highlights}
                    </p>

                    <p className="mt-2 flex items-center gap-1.5 text-xs text-[#9E9A91]">
                      <MapPin className="h-3.5 w-3.5 text-[#D84A2E]" />
                      <span>Có sẵn trải nghiệm tại Showroom</span>
                    </p>

                    <div className="mt-auto pt-5">
                      <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#C89B6E]">
                        Giá kit từ
                      </p>
                      <p className="font-mono-tech mb-3 text-lg font-bold text-[#F4F1EB]">
                        {formatVnd(cardPrice)}
                      </p>
                      <div className="flex gap-2">
                        <Link
                          href={`/studio-3d/${spec.slug}`}
                          prefetch={false}
                          className="flex-1 rounded-full bg-[#D84A2E] px-4 py-2 text-center text-xs font-semibold text-[#F4F1EB] transition-colors hover:bg-[#EA5A3D]"
                        >
                          Tùy chỉnh 3D
                        </Link>
                        <Link
                          href={`/products/${spec.slug}`}
                          prefetch={false}
                          className="rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-[#F4F1EB] hover:border-white/35"
                        >
                          Chi tiết
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          BAND 3: CRAFTSMANSHIP & ENGINEERING GALLERY
         ===================================================================== */}
      <section className="border-b border-white/10 bg-[#0A0A0C] py-14 sm:py-20">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
          <div className="mb-10 max-w-2xl space-y-2">
            <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#D84A2E]">
              Kỹ nghệ chế tác
            </p>
            <h2 className="font-heading text-2xl font-bold text-[#F4F1EB] sm:text-3xl">
              Vật liệu chuẩn hàng không &amp; Âm học tinh chỉnh
            </h2>
            <p className="font-editorial text-lg italic text-[#9E9A91]">
              Từng đường phay CNC và lớp phủ Anodized được kiểm định trước khi giao đến bàn thi đấu của bạn.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CRAFT_GALLERY.map((card) => (
              <div
                key={card.title}
                className="overflow-hidden rounded-2xl border border-white/10 bg-[#131317]"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#1B1B21]">
                  <img
                    src={card.img}
                    alt={card.title}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="space-y-1.5 p-4">
                  <h3 className="font-heading text-base font-semibold text-[#F4F1EB]">
                    {card.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#9E9A91]">
                    {card.caption}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          BAND 4: ALABASTER CONTRAST BAND (#F5F2EC) — STUDIO 3D & SHOWROOM BOOKING
         ===================================================================== */}
      <section className="bg-[#F5F2EC] py-16 text-[#121215] sm:py-22">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
          <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
            {/* Card 1: Customizer 3D + AI Gear Advisor */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#121215]/15 bg-[#EAE5DC] p-7 sm:p-9">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#121215] px-3 py-1 text-[11px] font-medium uppercase tracking-widest text-[#F4F1EB]">
                  <Cpu className="h-3.5 w-3.5 text-[#D84A2E]" />
                  <span>Custom 3D &amp; AI Tư Vấn</span>
                </div>
                <h2 className="font-heading text-2xl font-bold leading-tight text-[#121215] sm:text-3xl">
                  Xưởng Tùy Chỉnh 3D &amp; Định Giá Linh Kiện Thời Gian Thực
                </h2>
                <p className="text-sm leading-relaxed text-[#57544E] sm:text-base">
                  Phối màu vỏ CNC, chọn plate FR4 / PC / Brass, so sánh switch và nghe thử âm gõ trực tiếp. Hệ thống tự kiểm tra tương thích linh kiện, lưu mã chia sẻ ShareCode và đẩy thẳng vào giỏ hàng.
                </p>
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/studio-3d/gearvn-k75-pro"
                  prefetch={false}
                  className="inline-flex items-center gap-2 rounded-full bg-[#D84A2E] px-6 py-3 text-sm font-semibold text-[#F4F1EB] transition-colors hover:bg-[#EA5A3D]"
                >
                  <span>Khám phá Studio 3D</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  data-testid="home-open-ai-advisor"
                  onClick={() => setIsAiModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#121215]/25 px-5 py-3 text-sm font-semibold text-[#121215] transition-colors hover:border-[#121215] hover:bg-[#121215]/5"
                >
                  <Cpu className="h-4 w-4 text-[#D84A2E]" />
                  <span>Tìm gear bằng AI</span>
                </button>
              </div>
            </div>

            {/* Card 2: Showroom Experience Booking */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#121215]/15 bg-[#131317] p-7 text-[#F4F1EB] sm:p-9">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-medium uppercase tracking-widest text-[#F4F1EB]">
                  <MapPin className="h-3.5 w-3.5 text-[#D84A2E]" />
                  <span>TP.HCM Q1 &amp; Hà Nội Hoàn Kiếm</span>
                </div>
                <h2 className="font-heading text-2xl font-bold leading-tight sm:text-3xl">
                  Đặt Lịch Trải Nghiệm Thực Tế Trước Khi Xuống Tiền
                </h2>
                <p className="text-sm leading-relaxed text-[#9E9A91] sm:text-base">
                  Giữ trước khu vực Keyboard &amp; Switch Lab, FPS Mouse Arena hoặc Acoustic Listening Room 1:1. Đính kèm bản build 3D để kỹ thuật viên lắp sẵn switch bạn muốn thử.
                </p>
              </div>
              <div className="mt-7">
                <Link
                  href="/booking"
                  prefetch={false}
                  className="inline-flex items-center gap-2 rounded-full bg-[#F4F1EB] px-6 py-3 text-sm font-semibold text-[#121215] transition-colors hover:bg-[#D84A2E] hover:text-[#F4F1EB]"
                >
                  <CalendarClock className="h-4 w-4" />
                  <span>Đặt lịch Showroom ngay</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <AiGearAdvisorModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
      />
    </div>
  );
}
