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

const MAX_SCAN_PAGES = 5;
const SCAN_PAGE_SIZE = 50;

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

/**
 * Gọi /api/products tôn trọng toàn bộ bộ lọc phía server.
 * Khi có từ khóa `search`, tải trọn các trang theo bộ lọc hiện tại (tối đa 250 SP = 5x50)
 * để so khớp không dấu / đ-d / mã K75-K-75 chính xác thay vì chỉ lọc trên 1 trang 12 sản phẩm.
 */
export async function fetchCatalogWithSmartSearch(
  params: SmartCatalogSearchParams,
  signal?: AbortSignal,
  trackColdStart = true,
): Promise<SmartCatalogSearchResult> {
  const trimmedSearch = params.search?.trim() ?? "";

  if (!trimmedSearch) {
    const query = new URLSearchParams();
    appendNonSearchFilters(query, params);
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

  // Fetch page 1 with pageSize=50 (backend cap) and all non-search server filters
  const baseQuery = new URLSearchParams();
  appendNonSearchFilters(baseQuery, params);
  baseQuery.set("page", "1");
  baseQuery.set("pageSize", String(SCAN_PAGE_SIZE));

  const firstPage = await apiFetch<PagedResult<ProductSummaryDto>>(
    `/api/products?${baseQuery.toString()}`,
    { skipAuth: true, signal, trackColdStart },
  );

  const allItems: ProductSummaryDto[] = [...(firstPage.items ?? [])];
  const totalPages = firstPage.totalPages ?? 1;
  const pagesToFetch = Math.min(totalPages, MAX_SCAN_PAGES);
  const searchScanTruncated = totalPages > MAX_SCAN_PAGES;

  if (pagesToFetch > 1) {
    const extraPromises: Promise<PagedResult<ProductSummaryDto>>[] = [];
    for (let p = 2; p <= pagesToFetch; p += 1) {
      const pq = new URLSearchParams(baseQuery);
      pq.set("page", String(p));
      extraPromises.push(
        apiFetch<PagedResult<ProductSummaryDto>>(`/api/products?${pq.toString()}`, {
          skipAuth: true,
          signal,
          trackColdStart: false,
        }),
      );
    }
    const extraResults = await Promise.all(extraPromises);
    for (const pageRes of extraResults) {
      allItems.push(...(pageRes.items ?? []));
    }
  }

  const matched = allItems.filter((item) => matchesProductSearch(item, trimmedSearch));
  const totalItems = matched.length;
  const resultTotalPages =
    totalItems === 0 ? 0 : Math.ceil(totalItems / Math.max(1, params.pageSize));
  const safePage =
    resultTotalPages === 0 ? 1 : Math.min(Math.max(1, params.page), resultTotalPages);
  const pagedItems = matched.slice(
    (safePage - 1) * params.pageSize,
    safePage * params.pageSize,
  );

  return {
    paged: {
      items: pagedItems,
      page: safePage,
      pageSize: params.pageSize,
      totalItems,
      totalPages: resultTotalPages,
    },
    usedClientNormalizedSearch: true,
    searchScanTruncated,
  };
}
