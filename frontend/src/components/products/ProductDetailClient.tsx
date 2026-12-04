"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  ShoppingBag,
  Sliders,
  Star,
  X,
} from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  formatSpecLabel,
  formatVnd,
  getFallbackProductImage,
  parseSpecsRecord,
} from "@/lib/format";
import type { ProductDetailDto } from "@/lib/types";
import { useCartStore } from "@/stores/cart-store";

const FALLBACK_DETAILS: Record<string, ProductDetailDto> = {
  "gearvn-k75-pro": {
    id: "fallback-k75",
    name: "GEARVN K-75 CNC Custom",
    slug: "gearvn-k75-pro",
    brand: "GEARVN Atelier",
    categorySlug: "ban-phim-co",
    categoryName: "Bàn phím cơ",
    basePrice: 1_072_500,
    shortDesc:
      "Kit bàn phím cơ 75% phay CNC nhôm 6063 nguyên khối, tạ đồng PVD, Gasket Mount và núm xoay đa năng.",
    descriptionMd:
      "K-75 được gia công CNC 5 trục từ nhôm hàng không 6063, tích hợp cấu trúc Gasket silicone kép, PCB 1.2mm flex-cut hỗ trợ Hot-swap 5-pin và kết nối Tri-mode 2.4GHz độ trễ thấp.",
    specsJson:
      '{"layout":"75%","switchType":"Linear","weightG":1680,"mount":"Gasket Mount","connection":"Tri-mode 2.4GHz","caseMaterial":"Nhôm CNC 6063 + Tạ đồng","hotSwap":"5-pin Kailh Socket","battery":"4.000 mAh (kép)"}',
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "KEYBOARD_75",
    averageRating: 4.9,
    reviewCount: 2,
    variants: [
      {
        id: "demo-k75-obs",
        sku: "GVN-K75-OBS",
        variantCode: "k75-obsidian",
        name: "Obsidian Vermilion",
        swatchPrimary: "#2B2B30",
        swatchAccent: "#D84A2E",
        effectivePrice: 1_072_500,
        stockQty: 14,
      },
      {
        id: "demo-k75-tit",
        sku: "GVN-K75-TIT",
        variantCode: "k75-titanium",
        name: "Raw Titanium Silver",
        swatchPrimary: "#B4B4AE",
        swatchAccent: "#C89B6E",
        effectivePrice: 1_147_500,
        stockQty: 8,
      },
    ],
    images: [
      {
        id: "img-1",
        url: "/images/products/gearvn-k75-pro/01-obsidian.webp",
        altText: "GEARVN K-75 CNC Obsidian điểm đỏ son trên travertine",
        sortOrder: 1,
        isPrimary: true,
      },
      {
        id: "img-2",
        url: "/images/products/gearvn-k75-pro/03-titanium.webp",
        altText: "GEARVN K-75 CNC Raw Titanium bạc thổi hạt",
        sortOrder: 2,
        isPrimary: false,
      },
    ],
    reviews: [],
  },
  "gearvn-arc-01": {
    id: "fallback-arc01",
    name: "GEARVN ARC-01 Titanium",
    slug: "gearvn-arc-01",
    brand: "GEARVN Acoustic",
    categorySlug: "tai-nghe",
    categoryName: "Tai nghe",
    basePrice: 2_190_000,
    shortDesc:
      "Tai nghe kiểm âm không gian mở phay từ Titanium Grade-5, màng loa Beryllium 50mm và da cừu Ý.",
    descriptionMd:
      "Buồng âm Ti-6Al-4V triệt tiêu rung chấn, dải tần 5 Hz – 52 kHz với độ méo hài tổng dưới 0.04%, lắp ráp mô-đun bảo dưỡng trọn đời.",
    specsJson:
      '{"acousticType":"Open-back","driverType":"Beryllium 50mm","weightG":365,"impedance":"32 Ohm","frequencyResponse":"5 Hz - 52 kHz","earpads":"Da cừu Ý hít nam châm"}',
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "HEADPHONE_ARC",
    averageRating: 0,
    reviewCount: 0,
    variants: [
      {
        id: "demo-arc-obs",
        sku: "GVN-ARC01-OBS",
        variantCode: "obsidian-vermilion",
        name: "Obsidian Vermilion",
        swatchPrimary: "#4E4C49",
        swatchAccent: "#C9522B",
        effectivePrice: 2_190_000,
        stockQty: 6,
      },
    ],
    images: [
      {
        id: "img-arc-1",
        url: "/images/products/gearvn-arc-01/01-profile.webp",
        altText: "GEARVN ARC-01 Titanium",
        sortOrder: 1,
        isPrimary: true,
      },
    ],
    reviews: [],
  },
  "gearvn-m1-pro": {
    id: "fallback-m1",
    name: "GEARVN M1 Pro 8K",
    slug: "gearvn-m1-pro",
    brand: "GEARVN Esports",
    categorySlug: "chuot-gaming",
    categoryName: "Chuột Gaming",
    basePrice: 672_500,
    shortDesc:
      "Chuột không dây siêu nhẹ 49g vỏ hợp kim magie-nhựa cao cấp, cảm biến PAW3950 và receiver 8K Hz.",
    specsJson:
      '{"weightG":49,"weightClass":"< 50g","pollingRate":"8000Hz","gripShape":"Đối xứng","sensor":"PixArt PAW3950 (30.000 DPI)"}',
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "MOUSE_PRO",
    averageRating: 0,
    reviewCount: 0,
    variants: [
      {
        id: "demo-m1-car",
        sku: "GVN-M1P-CAR",
        variantCode: "m1-carbon",
        name: "Carbon Vermilion",
        swatchPrimary: "#1E1F24",
        swatchAccent: "#D84A2E",
        effectivePrice: 672_500,
        stockQty: 22,
      },
    ],
    images: [
      {
        id: "img-m1-1",
        url: "/images/products/gearvn-m1-pro/01-carbon.webp",
        altText: "GEARVN M1 Pro 8K Carbon Vermilion",
        sortOrder: 1,
        isPrimary: true,
      },
    ],
    reviews: [],
  },
};

export function ProductDetailClient({ slug }: { slug: string }) {
  const addItem = useCartStore((s) => s.addItem);
  const isCartLoading = useCartStore((s) => s.isLoading);

  const [product, setProduct] = useState<ProductDetailDto | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [isLoading, setIsLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadDetail() {
      setIsLoading(true);
      setNotFoundError(false);
      setIsOfflineFallback(false);

      try {
        const data = await apiFetch<ProductDetailDto>(`/api/products/${slug}`, {
          skipAuth: true,
        });
        if (!active) return;
        setProduct(data);
        const firstVar = data.variants[0];
        if (firstVar) {
          setSelectedVariantId(firstVar.id);
          const matchImg = data.images.find((i) => i.variantId === firstVar.id);
          const fallbackImg = getFallbackProductImage(
            data.slug,
            matchImg?.url ?? data.images[0]?.url,
          );
          setSelectedImageUrl(fallbackImg);
        } else {
          setSelectedImageUrl(
            getFallbackProductImage(data.slug, data.images[0]?.url),
          );
        }
        setIsLoading(false);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFoundError(true);
          setIsLoading(false);
          return;
        }

        const fallback = FALLBACK_DETAILS[slug.toLowerCase()];
        if (fallback) {
          setProduct(fallback);
          setSelectedVariantId(fallback.variants[0]?.id ?? "");
          setSelectedImageUrl(
            getFallbackProductImage(fallback.slug, fallback.images[0]?.url),
          );
          setIsOfflineFallback(true);
        } else {
          setNotFoundError(true);
        }
        setIsLoading(false);
      }
    }
    void loadDetail();
    return () => {
      active = false;
    };
  }, [slug]);

  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const selectedVariant = useMemo(
    () =>
      product?.variants.find((v) => v.id === selectedVariantId) ??
      product?.variants[0] ??
      null,
    [product, selectedVariantId],
  );

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const sorted = [...product.images].sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999),
    );
    const items = sorted.map((img) => ({
      id: img.id,
      resolvedUrl: getFallbackProductImage(product.slug, img.url),
      altText: img.altText || product.name,
    }));
    if (items.length === 0) {
      items.push({
        id: "fallback-primary",
        resolvedUrl: getFallbackProductImage(product.slug, null),
        altText: product.name,
      });
    }
    return items;
  }, [product]);

  const activeImageIndex = useMemo(() => {
    if (galleryImages.length === 0) return 0;
    const found = galleryImages.findIndex((item) => item.resolvedUrl === selectedImageUrl);
    return found >= 0 ? found : 0;
  }, [galleryImages, selectedImageUrl]);

  const activeGalleryItem = galleryImages[activeImageIndex] ?? null;

  const handlePrevImage = useCallback(() => {
    if (galleryImages.length <= 1) return;
    const nextIdx = (activeImageIndex - 1 + galleryImages.length) % galleryImages.length;
    setSelectedImageUrl(galleryImages[nextIdx].resolvedUrl);
  }, [activeImageIndex, galleryImages]);

  const handleNextImage = useCallback(() => {
    if (galleryImages.length <= 1) return;
    const nextIdx = (activeImageIndex + 1) % galleryImages.length;
    setSelectedImageUrl(galleryImages[nextIdx].resolvedUrl);
  }, [activeImageIndex, galleryImages]);

  useEffect(() => {
    if (galleryImages.length === 0 && !isLightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape" && isLightboxOpen) {
        setIsLightboxOpen(false);
      } else if (e.key === "ArrowLeft" && galleryImages.length > 1) {
        handlePrevImage();
      } else if (e.key === "ArrowRight" && galleryImages.length > 1) {
        handleNextImage();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [galleryImages.length, handleNextImage, handlePrevImage, isLightboxOpen]);

  const handleSelectVariant = (variantId: string) => {
    setSelectedVariantId(variantId);
    if (!product) return;
    const matchImg = product.images.find((i) => i.variantId === variantId);
    if (matchImg) {
      setSelectedImageUrl(getFallbackProductImage(product.slug, matchImg.url));
    }
  };

  const specsMap = useMemo(
    () => parseSpecsRecord(product?.specsJson),
    [product?.specsJson],
  );

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="h-[380px] animate-pulse rounded-2xl bg-[#131317] lg:col-span-6" />
          <div className="h-[380px] animate-pulse rounded-2xl bg-[#131317] lg:col-span-6" />
        </div>
      </div>
    );
  }

  if (notFoundError || !product) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="font-heading text-2xl font-bold text-[#F4F1EB]">
          Không tìm thấy sản phẩm
        </h1>
        <p className="mt-2 text-sm text-[#9E9A91]">
          Sản phẩm này không tồn tại hoặc đã ngừng kinh doanh tại GEARVN Atelier.
        </p>
        <Link
          href="/products"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#D84A2E] px-6 py-2.5 text-sm font-semibold text-[#F4F1EB]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại danh mục</span>
        </Link>
      </div>
    );
  }

  const effectivePrice = selectedVariant?.effectivePrice ?? product.basePrice;
  const maxStock = selectedVariant?.stockQty ?? 0;
  const isOutOfStock = maxStock <= 0;

  return (
    <div className="bg-[#0A0A0C] py-8 text-[#F4F1EB] sm:py-12">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* Breadcrumb */}
        <div className="mb-6 flex flex-wrap items-center gap-2 text-xs text-[#9E9A91]">
          <Link href="/products" className="inline-flex items-center gap-1 hover:text-[#F4F1EB]">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Sản phẩm</span>
          </Link>
          <span>/</span>
          <Link
            href={`/products?categorySlug=${product.categorySlug}`}
            className="hover:text-[#F4F1EB]"
          >
            {product.categoryName}
          </Link>
          <span>/</span>
          <span className="text-[#F4F1EB]">{product.name}</span>
        </div>

        {isOfflineFallback && (
          <div className="mb-6 rounded-xl border border-white/15 bg-[#131317] px-4 py-2.5 text-xs text-[#9E9A91]">
            Đang hiển thị thông tin sản phẩm mẫu (Backend API chưa kết nối).
          </div>
        )}

        <div className="grid gap-10 lg:grid-cols-12">
          {/* Left: Gallery */}
          <div className="min-w-0 space-y-3.5 lg:col-span-6">
            <div className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-white/10 bg-[#131317]">
              <button
                type="button"
                data-testid="gallery-zoom-trigger"
                onClick={() => setIsLightboxOpen(true)}
                aria-label="Phóng to ảnh sản phẩm"
                className="block h-full w-full cursor-zoom-in text-left focus:outline-none"
              >
                <img
                  src={
                    activeGalleryItem?.resolvedUrl ||
                    selectedImageUrl ||
                    getFallbackProductImage(product.slug)
                  }
                  alt={activeGalleryItem?.altText || product.name}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                />
              </button>

              {/* Expand Hint Pill */}
              <button
                type="button"
                onClick={() => setIsLightboxOpen(true)}
                aria-label="Mở toàn màn hình"
                className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#0A0A0C]/75 text-[#F4F1EB] backdrop-blur-md transition hover:border-[#D84A2E] hover:bg-[#D84A2E]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>

              {/* Prev / Next Overlay Controls */}
              {galleryImages.length > 1 && (
                <>
                  <button
                    type="button"
                    data-testid="gallery-prev"
                    onClick={handlePrevImage}
                    aria-label="Ảnh trước"
                    className="absolute left-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#0A0A0C]/75 text-[#F4F1EB] backdrop-blur-md transition hover:border-[#D84A2E] hover:bg-[#D84A2E]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    data-testid="gallery-next"
                    onClick={handleNextImage}
                    aria-label="Ảnh tiếp theo"
                    className="absolute right-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#0A0A0C]/75 text-[#F4F1EB] backdrop-blur-md transition hover:border-[#D84A2E] hover:bg-[#D84A2E]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}

              {/* Bottom Caption & Counter */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-[#0A0A0C]/90 via-[#0A0A0C]/45 to-transparent px-4 pb-3 pt-8">
                <p className="line-clamp-1 text-xs text-[#E4DFD6]">
                  {activeGalleryItem?.altText || product.name}
                </p>
                <span
                  data-testid="gallery-counter"
                  className="font-mono-tech shrink-0 rounded-full border border-white/15 bg-[#0A0A0C]/85 px-2.5 py-0.5 text-[11px] font-medium text-[#F4F1EB]"
                >
                  {String(activeImageIndex + 1).padStart(2, "0")} /{" "}
                  {String(galleryImages.length).padStart(2, "0")}
                </span>
              </div>
            </div>

            {galleryImages.length > 0 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {galleryImages.map((img, idx) => {
                  const active = idx === activeImageIndex;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setSelectedImageUrl(img.resolvedUrl)}
                      aria-label={`Xem ảnh ${idx + 1}: ${img.altText}`}
                      className={`h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                        active
                          ? "border-[#D84A2E] ring-1 ring-[#D84A2E]/40"
                          : "border-white/10 opacity-70 hover:border-white/30 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={img.resolvedUrl}
                        alt={img.altText}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Purchase & Options */}
          <div className="space-y-6 lg:col-span-6">
            <div>
              <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#D84A2E]">
                {product.brand} · {product.categoryName}
              </p>
              <h1 className="mt-1.5 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
                {product.name}
              </h1>
              {product.shortDesc && (
                <p className="mt-3 text-sm leading-relaxed text-[#9E9A91] sm:text-base">
                  {product.shortDesc}
                </p>
              )}
            </div>

            {/* Price & Stock */}
            <div className="flex flex-wrap items-baseline justify-between gap-4 rounded-2xl border border-white/10 bg-[#131317] px-5 py-4">
              <div>
                <p className="text-xs text-[#9E9A91]">
                  {product.isCustomizable3D
                    ? `Giá kit từ ${formatVnd(product.basePrice)}`
                    : "Giá niêm yết"}
                </p>
                <p
                  data-testid="detail-effective-price"
                  className="font-mono-tech text-2xl font-bold text-[#F4F1EB] sm:text-3xl"
                >
                  {formatVnd(effectivePrice)}
                </p>
                {product.isCustomizable3D && (
                  <p className="mt-1 text-[11px] text-[#9E9A91]">
                    Trong Studio 3D, tổng giá build sẽ cộng thêm switch, keycap &amp; phụ kiện bạn chọn.
                  </p>
                )}
              </div>
              <div className="text-right">
                {selectedVariant && (
                  <p className="font-mono-tech text-xs text-[#9E9A91]">
                    SKU: {selectedVariant.sku}
                  </p>
                )}
                <p
                  className={`mt-1 text-xs font-semibold ${
                    isOutOfStock ? "text-[#D84A2E]" : "text-emerald-400"
                  }`}
                >
                  {isOutOfStock ? "Tạm hết hàng" : `Còn ${maxStock} sản phẩm`}
                </p>
              </div>
            </div>

            {/* Variant Selector */}
            {product.variants.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#9E9A91]">
                  Phiên bản phối màu:{" "}
                  <span className="font-semibold text-[#F4F1EB]">
                    {selectedVariant?.name}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {product.variants.map((v) => {
                    const selected = v.id === selectedVariant?.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleSelectVariant(v.id)}
                        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                          selected
                            ? "border-[#D84A2E] bg-[#D84A2E]/15 text-[#F4F1EB]"
                            : "border-white/15 bg-[#131317] text-[#9E9A91] hover:text-[#F4F1EB]"
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/25"
                          style={{ backgroundColor: v.swatchPrimary ?? "#2B2B30" }}
                        />
                        <span>{v.name}</span>
                        {selected && <Check className="h-3.5 w-3.5 text-[#D84A2E]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity + 3 CTAs */}
            <div className="space-y-3 border-t border-white/10 pt-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center rounded-full border border-white/15 bg-[#131317] px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-1.5 text-[#9E9A91] hover:text-[#F4F1EB]"
                    aria-label="Giảm số lượng"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="font-mono-tech min-w-[32px] text-center text-sm font-semibold">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) => Math.min(Math.max(1, maxStock), q + 1))
                    }
                    className="p-1.5 text-[#9E9A91] hover:text-[#F4F1EB]"
                    aria-label="Tăng số lượng"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!selectedVariant || isOutOfStock || isCartLoading || isOfflineFallback}
                  onClick={() => {
                    if (selectedVariant) {
                      void addItem({ variantId: selectedVariant.id, quantity });
                    }
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#D84A2E] px-6 py-3 text-sm font-semibold text-[#F4F1EB] transition-colors hover:bg-[#EA5A3D] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isCartLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShoppingBag className="h-4 w-4" />
                  )}
                  <span>Thêm vào giỏ</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-3">
                {product.isCustomizable3D && (
                  <Link
                    href={`/studio-3d/${product.slug}${selectedVariant ? `?variant=${encodeURIComponent(selectedVariant.variantCode)}` : ""}`}
                    prefetch={false}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-[#D84A2E]/60 bg-[#D84A2E]/10 px-5 py-2.5 text-sm font-semibold text-[#F4F1EB] transition-colors hover:bg-[#D84A2E] hover:text-[#F4F1EB]"
                  >
                    <Sliders className="h-4 w-4" />
                    <span>Tùy chỉnh 3D ngay</span>
                  </Link>
                )}

                {product.isExperienceable && (
                  <Link
                    href={`/booking?product=${product.slug}${selectedVariant ? `&variant=${selectedVariant.id}` : ""}`}
                    prefetch={false}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-white/20 bg-[#131317] px-5 py-2.5 text-sm font-medium text-[#F4F1EB] hover:border-white/40"
                  >
                    <CalendarClock className="h-4 w-4 text-[#D84A2E]" />
                    <span>Đặt lịch test mẫu này</span>
                  </Link>
                )}
              </div>

              {product.isExperienceable && (
                <p className="flex items-center gap-1.5 text-xs text-[#9E9A91]">
                  <MapPin className="h-3.5 w-3.5 text-[#D84A2E]" />
                  <span>Có sẵn thiết bị trưng bày tại Atelier TP.HCM Q1 &amp; Hà Nội Hoàn Kiếm</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Technical Specs & Reviews */}
        <div className="mt-14 grid gap-8 border-t border-white/10 pt-10 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            <h2 className="font-heading text-xl font-bold">Thông số kỹ thuật</h2>
            {product.descriptionMd && (
              <p className="text-sm leading-relaxed text-[#9E9A91]">
                {product.descriptionMd}
              </p>
            )}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#131317]">
              <dl className="divide-y divide-white/10">
                {Object.entries(specsMap).map(([key, val]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                  >
                    <dt className="text-[#9E9A91]">{formatSpecLabel(key)}</dt>
                    <dd className="font-mono-tech text-right font-medium text-[#F4F1EB]">
                      {val}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-heading text-xl font-bold">
                Đánh giá từ khách hàng ({product.reviewCount})
              </h2>
              {product.reviewCount > 0 ? (
                <div className="flex items-center gap-1.5 text-sm">
                  <Star className="h-4 w-4 fill-[#D84A2E] text-[#D84A2E]" />
                  <span className="font-mono-tech font-semibold">
                    {product.averageRating.toFixed(1)}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-[#9E9A91]">Chưa có đánh giá nào</span>
              )}
            </div>

            {product.reviews.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#131317] p-6 text-sm text-[#9E9A91]">
                Chưa có đánh giá nào cho sản phẩm này. Hãy đặt mua hoặc ghé Showroom để trải nghiệm thực tế!
              </div>
            ) : (
              <div className="space-y-3">
                {product.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-white/10 bg-[#131317] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-heading text-sm font-semibold">
                        {rev.authorName}
                      </span>
                      <span className="font-mono-tech text-xs text-[#D84A2E]">
                        {rev.rating}/5 ★
                      </span>
                    </div>
                    {rev.comment && (
                      <p className="mt-2 text-xs leading-relaxed text-[#9E9A91]">
                        {rev.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Product Gallery Lightbox Modal */}
      {isLightboxOpen && activeGalleryItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem ảnh ${product.name}`}
          data-testid="product-lightbox"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsLightboxOpen(false);
          }}
          className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-semibold text-[#F4F1EB] sm:text-base">
                {product.name}
              </p>
              <p className="truncate text-xs text-[#9E9A91]">{activeGalleryItem.altText}</p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="font-mono-tech rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-[#F4F1EB]">
                {String(activeImageIndex + 1).padStart(2, "0")} /{" "}
                {String(galleryImages.length).padStart(2, "0")}
              </span>
              <button
                type="button"
                data-testid="lightbox-close"
                onClick={() => setIsLightboxOpen(false)}
                aria-label="Đóng xem ảnh"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#F4F1EB] transition hover:border-[#D84A2E] hover:bg-[#D84A2E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsLightboxOpen(false);
            }}
            className="relative flex flex-1 items-center justify-center px-4 py-6 sm:px-14"
          >
            <img
              src={activeGalleryItem.resolvedUrl}
              alt={activeGalleryItem.altText}
              className="max-h-[78vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
            />
            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  data-testid="lightbox-prev"
                  onClick={handlePrevImage}
                  aria-label="Ảnh trước"
                  className="absolute left-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#0A0A0C]/80 text-[#F4F1EB] transition hover:border-[#D84A2E] hover:bg-[#D84A2E] sm:left-6"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  data-testid="lightbox-next"
                  onClick={handleNextImage}
                  aria-label="Ảnh tiếp theo"
                  className="absolute right-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#0A0A0C]/80 text-[#F4F1EB] transition hover:border-[#D84A2E] hover:bg-[#D84A2E] sm:right-6"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
