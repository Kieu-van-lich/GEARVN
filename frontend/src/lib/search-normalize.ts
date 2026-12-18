import { apiFetch } from "@/lib/api-client";
import type { PagedResult, ProductSummaryDto } from "@/lib/types";

/**
 * Chuẩn hóa chuỗi tiếng Việt để tìm kiếm không phân biệt dấu, chữ hoa/thường và đ/d.
 * Ví dụ: "Bàn phím cơ" -> "ban phim co", "Đế Poron" -> "de poron", "K-75" -> "k 75".
 */
export function normalizeViSearch(input: string): string {
  return input
    .trim()
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Dạng rút gọn không khoảng trắng & gạch nối để so khớp mã model như K75 / K-75, ARC01 / ARC-01.
 */
export function compactCodeSearch(input: string): string {
  return normalizeViSearch(input).replace(/\s+/g, "");
}

function buildSearchableText(product: ProductSummaryDto): {
  normalized: string;
  compact: string;
} {
  const parts: string[] = [
    product.name,
    product.slug,
    product.brand,
    product.categoryName,
    product.categorySlug,
    product.shortDesc ?? "",
    product.specsJson ?? "",
  ];

  if (Array.isArray(product.variants)) {
    for (const v of product.variants) {
      parts.push(v.name, v.variantCode);
    }
  }

  const joined = parts.join(" ");
  return {
    normalized: normalizeViSearch(joined),
    compact: compactCodeSearch(joined),
  };
}

/**
 * Kiểm tra sản phẩm có khớp từ khóa không dấu, đ/d và biến thể mã (K75 vs K-75) hay không.
 * Hỗ trợ nhiều từ khóa tách bằng khoảng trắng (tất cả token đều phải khớp).
 */
export function matchesProductSearch(
  product: ProductSummaryDto,
  rawQuery: string,
): boolean {
  const normQuery = normalizeViSearch(rawQuery);
  if (!normQuery) return true;

  const compactQuery = normQuery.replace(/\s+/g, "");
  const haystack = buildSearchableText(product);

  if (
    haystack.normalized.includes(normQuery) ||
    (compactQuery.length >= 2 && haystack.compact.includes(compactQuery))
  ) {
    return true;
  }

  const tokens = normQuery.split(" ").filter(Boolean);
  if (tokens.length <= 1) return false;

  return tokens.every(
    (token) =>
      haystack.normalized.includes(token) ||
      (token.length >= 2 && haystack.compact.includes(token)),
  );
}

export interface SmartCatalogSearchParams {
  categorySlug?: string;
  search?: string;
  minPrice?: string;
  maxPrice?: string;
  customizable3d?: boolean;
  experienceable?: boolean;
  inStockOnly?: boolean;
  maxWeightG?: string;
  sortBy?: string;
  specs?: Record<string, string>;
  page: number;
  pageSize: number;
}

export interface SmartCatalogSearchResult {
  paged: PagedResult<ProductSummaryDto>;
  usedClientNormalizedSearch: boolean;
  searchScanTruncated: boolean;
}

export async function fetchCatalogWithSmartSearch(
  params: SmartCatalogSearchParams,
  signal?: AbortSignal,
  trackColdStart = true,
): Promise<SmartCatalogSearchResult> {
  const query = new URLSearchParams();
  appendNonSearchFilters(query, params);
  const trimmedSearch = params.search?.trim() ?? "";
  if (trimmedSearch) {
    query.set("search", trimmedSearch);
  }
  query.set("page", String(Math.max(1, params.page)));
  query.set("pageSize", String(Math.max(1, params.pageSize)));

  const paged = await apiFetch<PagedResult<ProductSummaryDto>>(
    `/api/products?${query.toString()}`,
    { skipAuth: true, signal, trackColdStart },
  );

  return {
    paged,
    usedClientNormalizedSearch: false,
    searchScanTruncated: false,
  };
}

function appendNonSearchFilters(
  query: URLSearchParams,
  params: SmartCatalogSearchParams,
): void {
  if (params.categorySlug) query.set("categorySlug", params.categorySlug);
  if (params.minPrice) query.set("minPrice", params.minPrice);
  if (params.maxPrice) query.set("maxPrice", params.maxPrice);
  if (params.customizable3d) query.set("customizable3d", "true");
  if (params.experienceable) query.set("experienceable", "true");
  if (params.inStockOnly) query.set("inStockOnly", "true");
  if (params.maxWeightG) query.set("maxWeightG", params.maxWeightG);
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.specs) {
    for (const [k, v] of Object.entries(params.specs)) {
      if (v) query.set(`specs[${k}]`, v);
    }
  }
}
