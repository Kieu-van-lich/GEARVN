"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Info,
  Loader2,
  MapPin,
  Maximize2,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Star,
  Truck,
  X,
} from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  formatSpecLabel,
  formatVnd,
  getFallbackProductImage,
  parseSpecsRecord,
} from "@/lib/format";
import {
  isKitProduct,
  resolveProductDetailMedia,
  resolveVariantFromParam,
} from "@/lib/variant-media";
import type { PagedResult, ProductDetailDto, ProductSummaryDto, ReviewSummaryDto } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { useWishlistStore } from "@/stores/wishlist-store";
import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { PriceDisplay } from "@/components/ui/PriceDisplay";
import { ErrorBanner } from "@/components/ui/SurfaceStates";
import { useDialogFocusTrap } from "@/components/ui/useDialogFocusTrap";
import { RelatedProductsSections } from "@/components/ai/RelatedProductsSections";
import { recordProductViewSignal } from "@/components/ai/user-profile";

const KIT_INCLUDED_ITEMS: Record<string, string[]> = {
  "gearvn-k75-pro": [
    "Khung vỏ nhôm CNC 6063 nguyên khối & tạ đáy đồng PVD theo màu đã chọn",
    "PCB 1.2mm flex-cut hỗ trợ Hot-swap 5-pin, kết nối Tri-mode 2.4GHz / Bluetooth / USB-C",
    "Tấm định vị tiêu chuẩn FR4, bộ đệm Gasket silicone kép & pin kép 4.000 mAh",
    "Chưa bao gồm bộ switch & keycap — dùng ngay switch sẵn có hoặc tự phối trọn bộ trong Studio 3D",
  ],
};

export function ProductDetailClient({ slug }: { slug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const variantParam = searchParams.get("variant");

  const addItem = useCartStore((s) => s.addItem);
  const isCartLoading = useCartStore((s) => s.isLoading);
  const cartError = useCartStore((s) => s.error);
  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const toggleWishlist = useWishlistStore((s) => s.toggleWishlist);
  const wishlistItems = useWishlistStore((s) => s.items);
  const wishlistGuestSlugs = useWishlistStore((s) => s.guestSlugs);

  const [product, setProduct] = useState<ProductDetailDto | null>(null);
  const isWishlisted = useMemo(() => {
    if (!product) return false;
    const norm = product.slug.trim().toLowerCase();
    return user
      ? wishlistItems.some((i) => i.productSlug.toLowerCase() === norm)
      : wishlistGuestSlugs.includes(norm);
  }, [product, user, wishlistItems, wishlistGuestSlugs]);
  const [relatedProducts, setRelatedProducts] = useState<ProductSummaryDto[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFoundError, setNotFoundError] = useState(false);
  const [isAddingLocal, setIsAddingLocal] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [bisEmail, setBisEmail] = useState("");
  const [bisMsg, setBisMsg] = useState<string | null>(null);
  const [bisErr, setBisErr] = useState<string | null>(null);
  const [reviewSummary, setReviewSummary] = useState<ReviewSummaryDto | null>(null);
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState("");
  const [revMsg, setRevMsg] = useState<string | null>(null);
  const [revErr, setRevErr] = useState<string | null>(null);

  const touchStartXRef = useRef<number | null>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);

  useDialogFocusTrap(isLightboxOpen, lightboxRef, () => setIsLightboxOpen(false));

  const loadDetail = useCallback(async () => {
    setIsLoading(true);
    setNotFoundError(false);
    setLoadError(null);
    setImgFailed(false);

    try {
      const data = await apiFetch<ProductDetailDto>(`/api/products/${encodeURIComponent(slug)}`, {
        skipAuth: true,
      });
      setProduct(data);

      const matched =
        resolveVariantFromParam(data.variants, variantParam) ?? data.variants[0] ?? null;

      if (matched) {
        setSelectedVariantId(matched.id);
        const media = resolveProductDetailMedia(data, matched);
        setSelectedImageUrl(media.imageUrl);
      } else {
        setSelectedImageUrl(getFallbackProductImage(data.slug, data.images[0]?.url));
      }

      setIsLoading(false);

      // Record lightweight local view signal for session-based personalization
      recordProductViewSignal(
        data.slug,
        data.categorySlug,
        matched?.effectivePrice ?? data.basePrice,
      );

      // Load related products in same category without blocking main paint
      void apiFetch<PagedResult<ProductSummaryDto>>(
        `/api/products?categorySlug=${encodeURIComponent(data.categorySlug)}&pageSize=6`,
        { skipAuth: true, trackColdStart: false },
      )
        .then((rel) => {
          setRelatedProducts(
            (rel.items ?? []).filter((item) => item.slug !== data.slug).slice(0, 4),
          );
        })
        .catch(() => {});

      void apiFetch<ReviewSummaryDto>(
        `/api/products/${encodeURIComponent(data.slug)}/reviews?page=1&pageSize=10`,
        { skipAuth: true, trackColdStart: false },
      )
        .then((rs) => setReviewSummary(rs))
        .catch(() => {});
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFoundError(true);
      } else {
        setLoadError("Không thể tải thông tin sản phẩm lúc này. Vui lòng thử lại.");
      }
      setIsLoading(false);
    }
  }, [slug, variantParam]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  // Sync if ?variant= changes while on the same product page
  useEffect(() => {
    if (!product || !variantParam) return;
    const matched = resolveVariantFromParam(product.variants, variantParam);
    if (matched && matched.id !== selectedVariantId) {
      setSelectedVariantId(matched.id);
      const media = resolveProductDetailMedia(product, matched);
      setSelectedImageUrl(media.imageUrl);
      setImgFailed(false);
    }
  }, [product, variantParam, selectedVariantId]);

  const selectedVariant = useMemo(
    () =>
      product?.variants.find((v) => v.id === selectedVariantId) ??
      product?.variants[0] ??
      null,
    [product, selectedVariantId],
  );

  const selectedVariantMedia = useMemo(
    () => (product ? resolveProductDetailMedia(product, selectedVariant) : null),
    [product, selectedVariant],
  );

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const sorted = [...product.images].sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999),
    );
    const items = sorted.map((img) => ({
      id: img.id,
      variantId: img.variantId ?? null,
      resolvedUrl: getFallbackProductImage(product.slug, img.url),
      altText: img.altText || product.name,
    }));
    if (items.length === 0) {
      items.push({
        id: "fallback-primary",
        variantId: null,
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
    setImgFailed(false);
  }, [activeImageIndex, galleryImages]);

  const handleNextImage = useCallback(() => {
    if (galleryImages.length <= 1) return;
    const nextIdx = (activeImageIndex + 1) % galleryImages.length;
    setSelectedImageUrl(galleryImages[nextIdx].resolvedUrl);
    setImgFailed(false);
  }, [activeImageIndex, galleryImages]);

  useEffect(() => {
    if (galleryImages.length <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") {
        handlePrevImage();
      } else if (e.key === "ArrowRight") {
        handleNextImage();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [galleryImages.length, handleNextImage, handlePrevImage]);

  const handleSelectVariant = (variantId: string) => {
    if (!product) return;
    const target = product.variants.find((v) => v.id === variantId);
    if (!target) return;

    setSelectedVariantId(target.id);
    setQuantity((prev) => Math.max(1, Math.min(prev, Math.max(1, target.stockQty))));
    const media = resolveProductDetailMedia(product, target);
    setSelectedImageUrl(media.imageUrl);
    setImgFailed(false);

    // Sync ?variant= into URL cleanly without jumping scroll
    const nextUrl = `/products/${encodeURIComponent(product.slug)}?variant=${encodeURIComponent(target.variantCode)}`;
    router.replace(nextUrl, { scroll: false });
  };

  const handleAddToCart = async () => {
    if (!selectedVariant || isOutOfStock || isAddingLocal || isCartLoading) return;
    setIsAddingLocal(true);
    try {
      await addItem({ variantId: selectedVariant.id, quantity }, true);
    } finally {
      setIsAddingLocal(false);
    }
  };

  const specsMap = useMemo(
    () => parseSpecsRecord(product?.specsJson),
    [product?.specsJson],
  );

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F6F5F2] py-10 text-[#171719]">
        <div className="atelier-container">
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="aspect-[4/3] animate-pulse rounded-2xl bg-[#ECEAE4] lg:col-span-7" />
            <div className="space-y-4 lg:col-span-5">
              <div className="h-10 w-3/4 animate-pulse rounded-xl bg-[#ECEAE4]" />
              <div className="h-20 animate-pulse rounded-xl bg-[#ECEAE4]" />
              <div className="h-40 animate-pulse rounded-xl bg-[#ECEAE4]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#F6F5F2] py-16 text-[#171719]">
        <div className="mx-auto max-w-xl px-4">
          <ErrorBanner message={loadError} onRetry={() => void loadDetail()} />
          <Link
            href="/products"
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#C7381E] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại danh mục sản phẩm</span>
          </Link>
        </div>
      </div>
    );
  }

  if (notFoundError || !product) {
    return (
      <div className="min-h-screen bg-[#F6F5F2] py-20 text-[#171719]">
        <div className="mx-auto max-w-xl px-4 text-center">
          <h1 className="font-heading text-2xl font-bold">Không tìm thấy sản phẩm</h1>
          <p className="mt-2 text-base text-[#595962]">
            Sản phẩm này không tồn tại hoặc đã ngừng kinh doanh tại GEARVN Atelier.
          </p>
          <Link
            href="/products"
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#C7381E] px-6 py-3 text-sm font-semibold text-white hover:bg-[#AE2E17]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại danh mục</span>
          </Link>
        </div>
      </div>
    );
  }

  const effectivePrice = selectedVariant?.effectivePrice ?? product.basePrice;
  const maxStock = selectedVariant?.stockQty ?? 0;
  const isOutOfStock = maxStock <= 0;
  const isKit = isKitProduct(product.slug, product.shortDesc);
  const includedItems = KIT_INCLUDED_ITEMS[product.slug.toLowerCase()] ?? null;
  const isBusyAdd = isAddingLocal || isCartLoading;

  const studioHref = `/studio-3d/${encodeURIComponent(product.slug)}${
    selectedVariant ? `?variant=${encodeURIComponent(selectedVariant.variantCode)}` : ""
  }`;
  const bookingHref = `/booking?product=${encodeURIComponent(product.slug)}${
    selectedVariant ? `&variant=${encodeURIComponent(selectedVariant.id)}` : ""
  }`;

  const showIllustrationNote =
    selectedVariantMedia &&
    !selectedVariantMedia.isExactColorMatch &&
    activeGalleryItem?.resolvedUrl === selectedVariantMedia.imageUrl;

  return (
    <div className="min-h-screen bg-[#F6F5F2] pb-28 text-[#171719] lg:pb-16">
      <div className="atelier-container py-6 sm:py-10">
        {/* Breadcrumb */}
        <nav
          aria-label="Đường dẫn trang"
          className="mb-6 flex flex-wrap items-center gap-2 text-sm text-[#595962]"
        >
          <Link
            href="/products"
            className="inline-flex items-center gap-1 hover:text-[#171719]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Sản phẩm</span>
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href={`/products?categorySlug=${encodeURIComponent(product.categorySlug)}`}
            className="hover:text-[#171719]"
          >
            {product.categoryName}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-[#171719]">{product.name}</span>
        </nav>

        {/* Main 55% Gallery / 45% Buy Box */}
        <div className="grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
          {/* LEFT: Gallery (7/12 ≈ 58% -> close to 55%) */}
          <div className="min-w-0 space-y-3.5 lg:sticky lg:top-24 lg:col-span-7">
            <div
              className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-[#171719]/10 bg-[#ECEAE4]"
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartXRef.current === null) return;
                const delta =
                  (e.changedTouches[0]?.clientX ?? touchStartXRef.current) -
                  touchStartXRef.current;
                touchStartXRef.current = null;
                if (Math.abs(delta) > 40) {
                  if (delta > 0) handlePrevImage();
                  else handleNextImage();
                }
              }}
            >
              <button
                type="button"
                data-testid="gallery-zoom-trigger"
                onClick={() => setIsLightboxOpen(true)}
                aria-label="Phóng to ảnh sản phẩm toàn màn hình"
                className="block h-full w-full cursor-zoom-in text-left focus-visible:outline-none"
              >
                <img
                  src={
                    imgFailed
                      ? "/images/products/placeholder-gear.svg"
                      : activeGalleryItem?.resolvedUrl ||
                        selectedImageUrl ||
                        getFallbackProductImage(product.slug)
                  }
                  alt={activeGalleryItem?.altText || product.name}
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </button>

              {showIllustrationNote && selectedVariant && (
                <span
                  data-testid="detail-illustration-note"
                  className="absolute left-3 top-3 rounded-lg bg-[#0D0D0F]/88 px-3 py-1.5 text-xs font-medium text-[#F5F5F7]"
                >
                  Ảnh minh họa · Màu đang chọn: {selectedVariant.name}
                </span>
              )}

              <button
                type="button"
                onClick={() => setIsLightboxOpen(true)}
                aria-label="Mở ảnh toàn màn hình"
                className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-black/10 bg-white/92 text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
              >
                <Maximize2 className="h-4 w-4" />
              </button>

              {galleryImages.length > 1 && (
                <>
                  <button
                    type="button"
                    data-testid="gallery-prev"
                    onClick={handlePrevImage}
                    aria-label="Ảnh trước"
                    className="absolute left-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl border border-black/10 bg-white/92 text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    data-testid="gallery-next"
                    onClick={handleNextImage}
                    aria-label="Ảnh tiếp theo"
                    className="absolute right-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl border border-black/10 bg-white/92 text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/70 via-black/25 to-transparent px-4 pb-3 pt-10 text-white">
                <p className="line-clamp-1 text-xs font-medium">
                  {activeGalleryItem?.altText || product.name}
                </p>
                <span
                  data-testid="gallery-counter"
                  className="font-mono-tech shrink-0 rounded-md bg-black/70 px-2.5 py-1 text-xs font-medium"
                >
                  {String(activeImageIndex + 1).padStart(2, "0")} /{" "}
                  {String(galleryImages.length).padStart(2, "0")}
                </span>
              </div>
            </div>

            {galleryImages.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {galleryImages.map((img, idx) => {
                  const active = idx === activeImageIndex;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => {
                        setSelectedImageUrl(img.resolvedUrl);
                        setImgFailed(false);
                      }}
                      aria-label={`Xem ảnh ${idx + 1}: ${img.altText}`}
                      aria-current={active ? "true" : undefined}
                      className={`h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 bg-[#ECEAE4] transition-all ${
                        active
                          ? "border-[#C7381E]"
                          : "border-transparent opacity-75 hover:opacity-100"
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

          {/* RIGHT: Purchase Column (5/12 ≈ 42-45%) — Exact Prompt.md 3.4 reading order */}
          <div className="min-w-0 space-y-5 rounded-2xl border border-[#171719]/10 bg-white p-5 sm:p-6 lg:col-span-5">
            {/* 1. Name & Brand */}
            <div>
              <p className="text-xs font-semibold text-[#C7381E]">
                {product.brand} · {product.categoryName}
              </p>
              <h1 className="mt-1.5 font-heading text-2xl font-bold tracking-tight text-[#171719] sm:text-3xl">
                {product.name}
              </h1>

              {/* 2. Real Reviews (only show score when real reviews exist) */}
              {product.reviewCount > 0 && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-sm text-[#595962]">
                  <Star className="h-4 w-4 fill-[#C7381E] text-[#C7381E]" />
                  <span className="font-semibold text-[#171719]">
                    {product.averageRating.toFixed(1)}
                  </span>
                  <span>({product.reviewCount} đánh giá đã xác thực)</span>
                </div>
              )}

              {product.shortDesc && (
                <p className="mt-3 text-sm leading-relaxed text-[#595962] sm:text-base">
                  {product.shortDesc}
                </p>
              )}
            </div>

            {/* 3. Single Unambiguous Price + SKU + Stock */}
            <div className="flex flex-wrap items-end justify-between gap-4 border-y border-[#171719]/10 py-4">
              <PriceDisplay
                amount={effectivePrice}
                label={
                  isKit
                    ? `Giá bộ kit có sẵn${selectedVariant ? ` · ${selectedVariant.name}` : ""}`
                    : selectedVariant
                      ? `Giá phiên bản · ${selectedVariant.name}`
                      : "Giá bán"
                }
                size="hero"
                surface="light"
                live
                testId="detail-effective-price"
              />
              <div className="text-right">
                {selectedVariant && (
                  <p
                    data-testid="detail-active-sku"
                    className="font-mono-tech text-xs text-[#595962]"
                  >
                    SKU: {selectedVariant.sku}
                  </p>
                )}
                <p
                  data-testid="detail-stock-status"
                  className={`mt-1 text-sm font-semibold ${
                    isOutOfStock ? "text-[#B91C1C]" : "text-[#0F6E4A]"
                  }`}
                >
                  {isOutOfStock ? "Tạm hết hàng" : `Còn ${maxStock} sản phẩm`}
                </p>
              </div>
            </div>

            {/* 4. Variant & Color Selector */}
            {product.variants.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-[#595962]">
                    Phiên bản &amp; màu sắc:
                  </span>
                  <span
                    data-testid="detail-active-variant-name"
                    className="font-semibold text-[#171719]"
                  >
                    {selectedVariant?.name}
                  </span>
                </div>
                <ColorSwatches
                  items={product.variants.map((v) => ({
                    key: v.id,
                    name: `${v.name}${v.stockQty <= 0 ? " (Hết hàng)" : ""}`,
                    primaryHex: v.swatchPrimary ?? "#2B2B30",
                    accentHex: v.swatchAccent,
                    disabled: false,
                  }))}
                  selectedKey={selectedVariant?.id ?? ""}
                  onSelect={handleSelectVariant}
                  surface="light"
                  showNames
                  ariaLabel="Chọn phiên bản màu sản phẩm"
                />
              </div>
            )}

            {/* 5. Included Components & Clear Kit vs Custom 3D Explanation (Compact so CTAs fit above fold) */}
            {(includedItems || product.isCustomizable3D) && (
              <div className="space-y-2.5 rounded-xl border border-[#171719]/10 bg-[#F6F5F2] p-3.5 text-xs sm:text-sm">
                <div className="flex items-start gap-2 text-[#171719]">
                  <Package className="mt-0.5 h-4 w-4 shrink-0 text-[#C7381E]" />
                  <div>
                    <p className="font-semibold">
                      {isKit ? "Mua bộ kit có sẵn" : "Mua bản tiêu chuẩn"}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#595962]">
                      {isKit
                        ? "Gồm vỏ CNC 6063, tạ đồng PVD, PCB hot-swap 5-pin, plate FR4 và pin 4.000 mAh (chưa kèm switch & keycap)."
                        : "Nhận thiết bị hoàn chỉnh đúng màu sắc và SKU đang chọn bên trên."}
                    </p>
                  </div>
                </div>

                {includedItems && (
                  <details className="group border-t border-[#171719]/10 pt-2">
                    <summary className="cursor-pointer list-none text-xs font-semibold text-[#C7381E] hover:underline">
                      Xem đầy đủ thành phần trong hộp
                    </summary>
                    <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#595962]">
                      {includedItems.map((line) => (
                        <li key={line} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F6E4A]" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                {product.isCustomizable3D && (
                  <div className="flex items-start gap-2 border-t border-[#171719]/10 pt-2.5">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#C7381E]" />
                    <p className="text-xs leading-relaxed text-[#595962]">
                      <strong className="text-[#171719]">Tự chọn linh kiện (Studio 3D):</strong>{" "}
                      Bắt đầu từ khung nền{" "}
                      <span className="tabular-price font-semibold text-[#171719]">
                        {formatVnd(product.basePrice)}
                      </span>{" "}
                      và cộng riêng từng vỏ, plate, switch, keycap hoặc phụ kiện theo bảng giá Studio (tính độc lập với bộ kit có sẵn).
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 6. Stock, Quantity & 7. Primary Add to Cart */}
            <div className="space-y-3">
              {selectedVariant && !isOutOfStock && selectedVariant.stockQty <= 5 && (
                <p
                  data-testid="low-stock-warning"
                  className="rounded-xl border border-[#D97706]/30 bg-[#FFFBEB] px-3.5 py-2 text-xs font-semibold text-[#92400E]"
                >
                  Sắp hết hàng: chỉ còn {selectedVariant.stockQty} sản phẩm trong kho.
                </p>
              )}
              {cartError && <ErrorBanner message={cartError} surface="light" />}

              <div className="flex flex-wrap items-center gap-3">
                <div
                  className="inline-flex h-[52px] items-center rounded-xl border border-[#171719]/20 bg-white"
                  aria-label="Chọn số lượng"
                >
                  <button
                    type="button"
                    disabled={quantity <= 1 || isOutOfStock}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="inline-flex h-full w-11 items-center justify-center text-[#171719] transition-colors hover:bg-[#F6F5F2] disabled:opacity-35"
                    aria-label="Giảm số lượng"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span
                    data-testid="detail-quantity-value"
                    className="font-mono-tech min-w-[36px] text-center text-sm font-semibold text-[#171719]"
                  >
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={isOutOfStock || quantity >= maxStock}
                    onClick={() =>
                      setQuantity((q) => Math.min(Math.max(1, maxStock), q + 1))
                    }
                    className="inline-flex h-full w-11 items-center justify-center text-[#171719] transition-colors hover:bg-[#F6F5F2] disabled:opacity-35"
                    aria-label="Tăng số lượng"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  data-testid="detail-add-to-cart"
                  disabled={!selectedVariant || isOutOfStock || isBusyAdd}
                  onClick={() => void handleAddToCart()}
                  className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#AE2E17] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isBusyAdd ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Đang thêm sản phẩm vào giỏ…</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4" />
                      <span>
                        {isOutOfStock
                          ? "Tạm hết hàng"
                          : isKit
                            ? "Thêm bộ kit vào giỏ"
                            : "Thêm vào giỏ hàng"}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="detail-wishlist-toggle"
                  onClick={() => void toggleWishlist(product.id, product.slug, selectedVariant?.id)}
                  aria-label={isWishlisted ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
                  className={`inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    isWishlisted
                      ? "border-[#C7381E] bg-[#FFF1EE] text-[#C7381E]"
                      : "border-[#171719]/20 bg-white text-[#595962] hover:border-[#C7381E] hover:text-[#C7381E]"
                  }`}
                >
                  <Heart className={`h-5 w-5 ${isWishlisted ? "fill-[#C7381E]" : ""}`} />
                </button>
              </div>

              {selectedVariant && isOutOfStock && (
                <form
                  data-testid="back-in-stock-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBisMsg(null);
                    setBisErr(null);
                    try {
                      const res = await apiFetch<{ message: string }>(
                        `/api/products/variants/${selectedVariant.id}/back-in-stock`,
                        {
                          method: "POST",
                          body: JSON.stringify({ email: bisEmail.trim() || user?.email || "" }),
                        },
                      );
                      setBisMsg(res.message || "Đã đăng ký nhận thông báo khi có hàng.");
                      setBisEmail("");
                    } catch (err) {
                      setBisErr(err instanceof Error ? err.message : "Đăng ký thất bại.");
                    }
                  }}
                  className="rounded-xl border border-[#171719]/15 bg-[#F6F5F2] p-3.5 text-xs"
                >
                  <p className="mb-2 font-semibold text-[#171719]">
                    Báo tôi khi {selectedVariant.name} có hàng trở lại
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="email"
                      required
                      value={bisEmail}
                      onChange={(e) => setBisEmail(e.target.value)}
                      placeholder={user?.email || "Nhập email của bạn..."}
                      className="min-h-[40px] flex-1 rounded-lg border border-[#171719]/20 bg-white px-3 text-xs text-[#171719] focus:border-[#C7381E] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] rounded-lg bg-[#171719] px-4 text-xs font-semibold text-white hover:bg-[#C7381E]"
                    >
                      Đăng ký
                    </button>
                  </div>
                  {bisMsg && <p className="mt-2 font-medium text-[#166534]">{bisMsg}</p>}
                  {bisErr && <p className="mt-2 font-medium text-[#B91C1C]">{bisErr}</p>}
                </form>
              )}

              {/* 8 & 9. Secondary CTAs: Customize 3D & Showroom Booking */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {product.isCustomizable3D && (
                  <Link
                    href={studioHref}
                    prefetch={false}
                    data-testid="detail-studio-link"
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#171719]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
                  >
                    <Sliders className="h-4 w-4 text-[#C7381E]" />
                    <span>Tự chọn linh kiện 3D</span>
                  </Link>
                )}

                {product.isExperienceable && (
                  <Link
                    href={bookingHref}
                    prefetch={false}
                    data-testid="detail-booking-link"
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#171719]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#171719] transition-colors hover:border-[#171719]"
                  >
                    <CalendarClock className="h-4 w-4 text-[#595962]" />
                    <span>Đặt lịch trải nghiệm</span>
                  </Link>
                )}
              </div>
            </div>

            {/* 10. Shipping & Warranty Summary */}
            <div className="space-y-2 border-t border-[#171719]/10 pt-4 text-xs text-[#595962] sm:text-sm">
              <p className="flex items-center gap-2">
                <Truck className="h-4 w-4 shrink-0 text-[#C7381E]" />
                <span>
                  Miễn phí giao hàng từ {formatVnd(1_000_000)} ·{" "}
                  <Link href="/policies#shipping" className="font-medium text-[#171719] underline">
                    Xem vận chuyển
                  </Link>
                </span>
              </p>
              <p className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#C7381E]" />
                <span>
                  Thanh toán COD &amp; SePay VietQR ·{" "}
                  <Link href="/policies#warranty" className="font-medium text-[#171719] underline">
                    Bảo hành &amp; bảo dưỡng
                  </Link>
                </span>
              </p>
              {product.isExperienceable && (
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[#C7381E]" />
                  <span>Có máy trưng bày tại Showroom TP.HCM Q1 &amp; Hà Nội Hoàn Kiếm</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Below-the-fold: Description, Technical Specs & Real Reviews */}
        <div className="mt-12 grid gap-8 border-t border-[#171719]/10 pt-10 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <h2 className="font-heading text-2xl font-bold text-[#171719]">
              Mô tả &amp; Thông số kỹ thuật
            </h2>
            {product.descriptionMd && (
              <p className="text-base leading-relaxed text-[#595962]">
                {product.descriptionMd}
              </p>
            )}
            <div className="overflow-hidden rounded-2xl border border-[#171719]/10 bg-white">
              <dl className="divide-y divide-[#171719]/10">
                {Object.entries(specsMap).map(([key, val]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm"
                  >
                    <dt className="text-[#595962]">{formatSpecLabel(key)}</dt>
                    <dd className="font-mono-tech text-right font-medium text-[#171719]">
                      {val}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-heading text-2xl font-bold text-[#171719]">
                Đánh giá ({reviewSummary?.totalCount ?? product.reviewCount})
              </h2>
              {(reviewSummary?.totalCount ?? product.reviewCount) > 0 && (
                <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#171719]">
                  <Star className="h-4 w-4 fill-[#C7381E] text-[#C7381E]" />
                  <span>{(reviewSummary?.averageRating ?? product.averageRating).toFixed(1)} / 5</span>
                </div>
              )}
            </div>

            {reviewSummary && reviewSummary.totalCount > 0 && (
              <div className="mb-4 space-y-1.5 rounded-2xl border border-[#171719]/10 bg-white p-4 text-xs">
                {[5, 4, 3, 2, 1].map((star) => {
                  const cnt = reviewSummary.histogram?.[String(star)] ?? 0;
                  const pct = reviewSummary.totalCount > 0 ? Math.round((cnt / reviewSummary.totalCount) * 100) : 0;
                  return (
                    <div key={star} className="flex items-center gap-2">
                      <span className="w-8 font-mono-tech font-semibold">{star}★</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#ECEAE4]">
                        <div className="h-full rounded-full bg-[#C7381E]" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-8 text-right font-mono-tech text-[#595962]">{cnt}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mb-4 rounded-2xl border border-[#171719]/10 bg-white p-5 text-sm">
              {user ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setRevMsg(null);
                    setRevErr(null);
                    try {
                      await apiFetch(`/api/products/${encodeURIComponent(product.slug)}/reviews`, {
                        method: "POST",
                        body: JSON.stringify({ rating: revRating, comment: revComment.trim() }),
                      });
                      setRevMsg("Cảm ơn bạn đã gửi đánh giá xác nhận mua hàng.");
                      setRevComment("");
                      const fresh = await apiFetch<ReviewSummaryDto>(
                        `/api/products/${encodeURIComponent(product.slug)}/reviews?page=1&pageSize=10`,
                        { skipAuth: true, trackColdStart: false },
                      );
                      setReviewSummary(fresh);
                    } catch (err) {
                      setRevErr(err instanceof Error ? err.message : "Không thể gửi đánh giá.");
                    }
                  }}
                  className="space-y-3"
                >
                  <p className="font-heading text-sm font-bold text-[#171719]">
                    Gửi đánh giá của bạn (dành cho khách đã mua)
                  </p>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setRevRating(s)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                          revRating >= s
                            ? "border-[#C7381E] bg-[#FFF1EE] text-[#C7381E]"
                            : "border-[#171719]/15 text-[#595962]"
                        }`}
                      >
                        {s}★
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    rows={2}
                    placeholder="Chia sẻ trải nghiệm thực tế của bạn..."
                    className="w-full rounded-xl border border-[#171719]/20 px-3 py-2 text-xs text-[#171719] focus:border-[#C7381E] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#171719] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C7381E]"
                  >
                    Gửi đánh giá
                  </button>
                  {revMsg && <p className="text-xs font-medium text-[#166534]">{revMsg}</p>}
                  {revErr && <p className="text-xs font-medium text-[#B91C1C]">{revErr}</p>}
                </form>
              ) : (
                <p className="text-xs text-[#595962]">
                  <button
                    type="button"
                    onClick={() => openAuthModal("login")}
                    className="font-semibold text-[#C7381E] underline"
                  >
                    Đăng nhập
                  </button>{" "}
                  để gửi đánh giá sau khi đã mua sản phẩm.
                </p>
              )}
            </div>

            {product.reviews.length === 0 ? (
              <div className="rounded-2xl border border-[#171719]/10 bg-white p-6 text-sm leading-relaxed text-[#595962]">
                Sản phẩm này hiện chưa có đánh giá từ khách hàng. Bạn có thể ghé Showroom TP.HCM hoặc Hà Nội để trải nghiệm trực tiếp trước khi mua.
              </div>
            ) : (
              <div className="space-y-3">
                {product.reviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="rounded-2xl border border-[#171719]/10 bg-white p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-sm font-bold text-[#171719]">
                        {rev.authorName}
                      </span>
                      <span className="font-mono-tech text-xs font-semibold text-[#C7381E]">
                        {rev.rating}/5 ★
                      </span>
                    </div>
                    {rev.comment && (
                      <p className="mt-2 text-sm leading-relaxed text-[#595962]">
                        {rev.comment}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* AI Similar & Complementary Recommendations */}
        <RelatedProductsSections
          productSlug={product.slug}
          categorySlug={product.categorySlug}
          fallbackSimilar={relatedProducts}
          onQuickAdd={(variantId) => void addItem({ variantId, quantity: 1 })}
        />
      </div>

      {/* Mobile Sticky Purchase Bar (safe-area, does not overlap content thanks to pb-28) */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-[#171719]/12 bg-white/96 px-4 pt-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs text-[#595962]">
              {selectedVariant?.name || product.name}
            </p>
            <p className="tabular-price text-lg font-bold text-[#171719]">
              {formatVnd(effectivePrice)}
            </p>
          </div>
          <button
            type="button"
            disabled={!selectedVariant || isOutOfStock || isBusyAdd}
            onClick={() => void handleAddToCart()}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17] disabled:opacity-50"
          >
            {isBusyAdd ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShoppingBag className="h-4 w-4" />
            )}
            <span>{isOutOfStock ? "Hết hàng" : "Thêm vào giỏ"}</span>
          </button>
        </div>
      </div>

      {/* Accessible Fullscreen Lightbox */}
      {isLightboxOpen && activeGalleryItem && (
        <div
          ref={lightboxRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Xem toàn màn hình ${product.name}`}
          data-testid="product-lightbox"
          tabIndex={-1}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsLightboxOpen(false);
          }}
          className="fixed inset-0 z-50 flex flex-col bg-[#0D0D0F]/96 text-[#F5F5F7]"
        >
          <div className="flex items-center justify-between gap-4 border-b border-white/12 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-semibold sm:text-base">
                {product.name}
              </p>
              <p className="truncate text-xs text-[#B1B1B8]">{activeGalleryItem.altText}</p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="font-mono-tech rounded-md bg-white/10 px-2.5 py-1 text-xs">
                {String(activeImageIndex + 1).padStart(2, "0")} /{" "}
                {String(galleryImages.length).padStart(2, "0")}
              </span>
              <button
                type="button"
                data-autofocus
                data-testid="lightbox-close"
                onClick={() => setIsLightboxOpen(false)}
                aria-label="Đóng xem ảnh"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-white/5 text-white transition-colors hover:bg-[#C7381E]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsLightboxOpen(false);
            }}
            className="relative flex flex-1 items-center justify-center px-4 py-6 sm:px-16"
          >
            <img
              src={activeGalleryItem.resolvedUrl}
              alt={activeGalleryItem.altText}
              className="max-h-[78vh] max-w-[92vw] rounded-xl object-contain"
            />
            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  data-testid="lightbox-prev"
                  onClick={handlePrevImage}
                  aria-label="Ảnh trước"
                  className="absolute left-3 top-1/2 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-xl border border-white/20 bg-[#0D0D0F]/85 text-white hover:bg-[#C7381E] sm:left-6"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  data-testid="lightbox-next"
                  onClick={handleNextImage}
                  aria-label="Ảnh tiếp theo"
                  className="absolute right-3 top-1/2 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-xl border border-white/20 bg-[#0D0D0F]/85 text-white hover:bg-[#C7381E] sm:right-6"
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
