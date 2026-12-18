"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import type {
  AiRelatedProductItemDto,
  AiRelatedProductsResponse,
  ProductSummaryDto,
} from "@/lib/types";
import { ProductCard } from "@/components/ui/ProductCard";

interface RelatedProductsSectionsProps {
  productSlug: string;
  categorySlug: string;
  fallbackSimilar?: ProductSummaryDto[];
  onQuickAdd?: (variantId: string) => void;
}

function toProductSummary(item: AiRelatedProductItemDto): ProductSummaryDto {
  return {
    id: item.id || item.slug,
    name: item.productName,
    slug: item.slug,
    brand: item.brand || "GEARVN Atelier",
    categorySlug: item.categorySlug,
    categoryName: item.categoryName,
    basePrice: item.actualPrice,
    shortDesc: item.shortDesc || item.reason,
    specsJson: item.specsJson ?? null,
    isCustomizable3D: item.isCustomizable3D,
    isExperienceable: item.isShowroomAvailable,
    model3DType: item.model3DType || "NONE",
    primaryImageUrl: item.imageUrl ?? null,
    totalStockQty: item.totalStockQty,
    averageRating: 0,
    reviewCount: 0,
    variants: [],
  };
}

export function RelatedProductsSections({
  productSlug,
  categorySlug,
  fallbackSimilar = [],
  onQuickAdd,
}: RelatedProductsSectionsProps) {
  const [similar, setSimilar] = useState<AiRelatedProductItemDto[]>([]);
  const [complementary, setComplementary] = useState<AiRelatedProductItemDto[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!productSlug) return;
    const controller = new AbortController();
    setLoaded(false);

    void Promise.all([
      apiFetch<AiRelatedProductsResponse>("/api/ai/recommend-similar", {
        method: "POST",
        skipAuth: true,
        trackColdStart: false,
        signal: controller.signal,
        body: JSON.stringify({ productSlug, category: categorySlug, limit: 4 }),
      }).catch(() => null),
      apiFetch<AiRelatedProductsResponse>("/api/ai/recommend-complementary", {
        method: "POST",
        skipAuth: true,
        trackColdStart: false,
        signal: controller.signal,
        body: JSON.stringify({ productSlug, limit: 4 }),
      }).catch(() => null),
    ]).then(([simRes, compRes]) => {
      if (controller.signal.aborted) return;
      if (simRes?.items) {
        setSimilar(simRes.items.filter((x) => x.slug !== productSlug));
      }
      if (compRes?.items) {
        setComplementary(compRes.items.filter((x) => x.slug !== productSlug));
      }
      setLoaded(true);
    });

    return () => controller.abort();
  }, [productSlug, categorySlug]);

  const displayedSimilar: ProductSummaryDto[] =
    similar.length > 0
      ? similar.map(toProductSummary)
      : loaded
        ? fallbackSimilar.filter((x) => x.slug !== productSlug)
        : [];

  if (displayedSimilar.length === 0 && complementary.length === 0) {
    return null;
  }

  return (
    <div className="space-y-12 border-t border-[#171719]/10 bg-[#F6F5F2] py-12">
      {displayedSimilar.length > 0 && (
        <section
          data-testid="similar-products-section"
          className="atelier-container space-y-5"
          aria-labelledby="similar-products-heading"
        >
          <div>
            <h2
              id="similar-products-heading"
              className="font-heading text-xl font-bold tracking-tight text-[#171719] sm:text-2xl"
            >
              Sản phẩm tương tự
            </h2>
            <p className="mt-1 text-sm text-[#595962]">
              Các lựa chọn thay thế cùng nhóm thiết bị để bạn dễ đối chiếu tính năng và mức giá.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {displayedSimilar.map((item) => (
              <ProductCard key={item.slug} product={item} onQuickAdd={onQuickAdd} />
            ))}
          </div>
        </section>
      )}

      {complementary.length > 0 && (
        <section
          data-testid="complementary-products-section"
          className="atelier-container space-y-5"
          aria-labelledby="complementary-products-heading"
        >
          <div>
            <h2
              id="complementary-products-heading"
              className="font-heading text-xl font-bold tracking-tight text-[#171719] sm:text-2xl"
            >
              Có thể dùng cùng
            </h2>
            <p className="mt-1 text-sm text-[#595962]">
              Thiết bị bổ trợ đồng bộ cho góc bàn làm việc và trải nghiệm chơi game của bạn.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {complementary.map((item) => (
              <ProductCard
                key={item.slug}
                product={toProductSummary(item)}
                onQuickAdd={onQuickAdd}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
