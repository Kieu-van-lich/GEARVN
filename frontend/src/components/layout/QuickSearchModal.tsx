"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Search, Sliders, X } from "lucide-react";
import { formatVnd, getFallbackProductImage } from "@/lib/format";
import { fetchCatalogWithSmartSearch } from "@/lib/search-normalize";
import type { ProductSummaryDto } from "@/lib/types";
import { useDialogFocusTrap } from "@/components/ui/useDialogFocusTrap";

interface QuickSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const POPULAR_QUERIES = ["K-75", "Bàn phím cơ", "Chuột 8K", "ARC-01", "Lót chuột"];

export function QuickSearchModal({ isOpen, onClose }: QuickSearchModalProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductSummaryDto[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useDialogFocusTrap(isOpen, dialogRef, onClose);

  const runSearch = useCallback(async (raw: string) => {
    abortRef.current?.abort();
    const trimmed = raw.trim();
    if (!trimmed) {
      seqRef.current += 1;
      setResults([]);
      setTotalItems(0);
      setIsLoading(false);
      setError(null);
      setActiveIndex(-1);
      return;
    }

    const seq = ++seqRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setError(null);

    try {
      const { paged } = await fetchCatalogWithSmartSearch(
        { search: trimmed, page: 1, pageSize: 6, sortBy: "featured" },
        controller.signal,
        false,
      );
      if (controller.signal.aborted || seq !== seqRef.current) return;
      setResults(paged.items);
      setTotalItems(paged.totalItems);
      setActiveIndex(paged.items.length > 0 ? 0 : -1);
      setIsLoading(false);
    } catch {
      if (controller.signal.aborted || seq !== seqRef.current) return;
      setError("Không thể tải kết quả tìm kiếm lúc này. Vui lòng thử lại.");
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      void runSearch(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [isOpen, query, runSearch]);

  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const trimmed = query.trim();
  const fullResultsHref = trimmed
    ? `/products?search=${encodeURIComponent(trimmed)}`
    : "/products";

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (results.length > 0) {
        setActiveIndex((prev) => (prev + 1) % results.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (results.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && results[activeIndex]) {
        const picked = results[activeIndex];
        onClose();
        router.push(`/products/${encodeURIComponent(picked.slug)}`);
      } else if (trimmed) {
        onClose();
        router.push(fullResultsHref);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-12 sm:pt-20"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Tìm kiếm nhanh sản phẩm GEARVN"
        data-testid="quick-search-modal"
        tabIndex={-1}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#171719]/15 bg-white text-[#171719] shadow-2xl"
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 border-b border-[#171719]/10 px-4 py-3.5 sm:px-5">
          <Search className="h-5 w-5 shrink-0 text-[#595962]" aria-hidden="true" />
          <label htmlFor="quick-search-input" className="sr-only">
            Tìm kiếm sản phẩm
          </label>
          <input
            ref={inputRef}
            id="quick-search-input"
            data-autofocus
            data-testid="quick-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tìm bàn phím cơ, K-75, K75, chuột 49g, tai nghe..."
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-base text-[#171719] placeholder:text-[#595962]/75 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Xóa từ khóa"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#595962] hover:bg-[#F6F5F2] hover:text-[#171719]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm kiếm"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-[#171719]/15 px-2.5 text-xs font-medium text-[#595962] hover:bg-[#F6F5F2] hover:text-[#171719]"
          >
            Esc
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[65vh] overflow-y-auto p-4 sm:p-5">
          {!trimmed ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#595962]">
                Gợi ý tìm kiếm nhanh
              </p>
              <div className="flex flex-wrap gap-2">
                {POPULAR_QUERIES.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="min-h-[38px] rounded-lg border border-[#171719]/15 bg-[#F6F5F2] px-3.5 py-1.5 text-sm font-medium text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
                  >
                    {term}
                  </button>
                ))}
              </div>
              <p className="pt-1 text-xs text-[#595962]">
                Hỗ trợ gõ không dấu (ví dụ: &ldquo;ban phim&rdquo;) và mã rút gọn (ví dụ: &ldquo;K75&rdquo;). Dùng phím ↑ ↓ để chọn, Enter để mở.
              </p>
            </div>
          ) : isLoading ? (
            <div className="flex items-center justify-center gap-2.5 py-10 text-sm text-[#595962]">
              <Loader2 className="h-4 w-4 animate-spin text-[#C7381E]" />
              <span>Đang tìm sản phẩm khớp &ldquo;{trimmed}&rdquo;…</span>
            </div>
          ) : error ? (
            <div className="space-y-3 rounded-xl border border-[#B91C1C]/20 bg-[#FEF2F2] p-4 text-sm text-[#7F1D1D]">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void runSearch(query)}
                className="rounded-lg bg-[#C7381E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AE2E17]"
              >
                Thử lại
              </button>
            </div>
          ) : results.length === 0 ? (
            <div className="py-8 text-center">
              <p className="font-heading text-base font-bold text-[#171719]">
                Không tìm thấy sản phẩm cho &ldquo;{trimmed}&rdquo;
              </p>
              <p className="mt-1 text-sm text-[#595962]">
                Hãy thử từ khóa ngắn hơn hoặc duyệt toàn bộ danh mục thiết bị.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  className="min-h-[40px] rounded-xl border border-[#171719]/20 px-4 py-2 text-xs font-semibold text-[#171719] hover:border-[#C7381E]"
                >
                  Xóa từ khóa
                </button>
                <Link
                  href="/products"
                  onClick={onClose}
                  className="inline-flex min-h-[40px] items-center rounded-xl bg-[#C7381E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AE2E17]"
                >
                  Xem toàn bộ danh mục
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#595962]">
                <span data-testid="quick-search-count">
                  Tìm thấy {totalItems} sản phẩm
                </span>
                <span>Phím ↑ ↓ chọn · Enter mở</span>
              </div>

              <ul role="listbox" aria-label="Gợi ý sản phẩm" className="divide-y divide-[#171719]/8">
                {results.map((item, idx) => {
                  const highlighted = idx === activeIndex;
                  return (
                    <li key={item.slug} role="option" aria-selected={highlighted}>
                      <Link
                        href={`/products/${encodeURIComponent(item.slug)}`}
                        onClick={onClose}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={`flex items-center gap-3.5 rounded-xl px-2.5 py-2.5 transition-colors ${
                          highlighted ? "bg-[#F6F5F2]" : "hover:bg-[#F6F5F2]"
                        }`}
                      >
                        <img
                          src={getFallbackProductImage(item.slug, item.primaryImageUrl)}
                          alt={item.name}
                          className="h-14 w-16 shrink-0 rounded-lg bg-[#ECEAE4] object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate font-heading text-sm font-bold text-[#171719]">
                              {item.name}
                            </p>
                            {item.isCustomizable3D && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#FFF1EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#C7381E]">
                                <Sliders className="h-2.5 w-2.5" />
                                3D
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-[#595962]">
                            {item.categoryName} · {item.brand}
                          </p>
                        </div>
                        <p className="tabular-price shrink-0 text-sm font-bold text-[#171719]">
                          {formatVnd(item.basePrice)}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              <div className="border-t border-[#171719]/10 pt-3">
                <Link
                  href={fullResultsHref}
                  onClick={onClose}
                  data-testid="quick-search-view-all"
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#171719] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#C7381E]"
                >
                  <span>
                    Xem tất cả {totalItems} kết quả cho &ldquo;{trimmed}&rdquo;
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
