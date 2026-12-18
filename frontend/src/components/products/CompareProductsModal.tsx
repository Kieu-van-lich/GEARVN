"use client";

import { useMemo, useRef } from "react";
import Link from "next/link";
import { Trash2, X } from "lucide-react";
import {
  formatVnd,
  getFallbackProductImage,
  getSpecLabel,
  parseSpecsRecord,
} from "@/lib/format";
import type { ProductSummaryDto } from "@/lib/types";
import { useDialogFocusTrap } from "@/components/ui/useDialogFocusTrap";

interface CompareProductsModalProps {
  products: ProductSummaryDto[];
  isOpen: boolean;
  onClose: () => void;
  onRemove: (slug: string) => void;
}

export function CompareProductsModal({
  products,
  isOpen,
  onClose,
  onRemove,
}: CompareProductsModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(isOpen, dialogRef, onClose);

  const parsedSpecsList = useMemo(
    () => products.map((p) => parseSpecsRecord(p.specsJson)),
    [products],
  );

  const specKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const rec of parsedSpecsList) {
      for (const k of Object.keys(rec)) keys.add(k);
    }
    return Array.from(keys);
  }, [parsedSpecsList]);

  if (!isOpen || products.length === 0) return null;

  const rows: Array<{
    label: string;
    values: string[];
    isDiff: boolean;
  }> = [
    {
      label: "Giá khởi điểm",
      values: products.map((p) => formatVnd(p.basePrice)),
      isDiff: new Set(products.map((p) => p.basePrice)).size > 1,
    },
    {
      label: "Thương hiệu",
      values: products.map((p) => p.brand),
      isDiff: new Set(products.map((p) => p.brand)).size > 1,
    },
    {
      label: "Tùy chỉnh 3D",
      values: products.map((p) => (p.isCustomizable3D ? "Có hỗ trợ Studio 3D" : "Bản tiêu chuẩn")),
      isDiff: new Set(products.map((p) => p.isCustomizable3D)).size > 1,
    },
    {
      label: "Trải nghiệm Showroom",
      values: products.map((p) => (p.isExperienceable ? "Có máy trưng bày" : "Chưa có tại quầy")),
      isDiff: new Set(products.map((p) => p.isExperienceable)).size > 1,
    },
    {
      label: "Tình trạng kho",
      values: products.map((p) =>
        p.totalStockQty > 0 ? `Còn ${p.totalStockQty} sản phẩm` : "Tạm hết hàng",
      ),
      isDiff: new Set(products.map((p) => p.totalStockQty > 0)).size > 1,
    },
    ...specKeys.map((key) => {
      const vals = parsedSpecsList.map((rec) => rec[key] ?? "Chưa có thông tin");
      return {
        label: getSpecLabel(key),
        values: vals,
        isDiff: new Set(vals).size > 1,
      };
    }),
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="So sánh sản phẩm cùng loại"
        data-testid="compare-modal"
        tabIndex={-1}
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#171719]/15 bg-white text-[#171719] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#171719]/10 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-heading text-lg font-bold">
              So sánh {products[0]?.categoryName} ({products.length}/4)
            </h2>
            <p className="text-xs text-[#595962]">
              Các dòng tô nền ấm thể hiện điểm khác biệt giữa các mẫu. &ldquo;Chưa có thông tin&rdquo; nghĩa là nhà sản xuất không công bố thông số đó.
            </p>
          </div>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            aria-label="Đóng bảng so sánh"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#171719]/15 text-[#171719] hover:border-[#C7381E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-5 sm:p-6">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#171719]/12 align-top">
                <th className="w-40 pb-4 pr-4 text-xs font-semibold uppercase tracking-wide text-[#595962]">
                  Tiêu chí
                </th>
                {products.map((p) => (
                  <th key={p.slug} className="w-1/4 min-w-[160px] pb-4 px-3 font-normal">
                    <div className="space-y-2.5">
                      <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-[#ECEAE4]">
                        <img
                          src={getFallbackProductImage(p.slug, p.primaryImageUrl)}
                          alt={p.name}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => onRemove(p.slug)}
                          aria-label={`Bỏ ${p.name} khỏi so sánh`}
                          className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-[#171719] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <Link
                        href={`/products/${encodeURIComponent(p.slug)}`}
                        onClick={onClose}
                        className="block font-heading text-sm font-bold text-[#171719] hover:text-[#C7381E]"
                      >
                        {p.name}
                      </Link>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#171719]/10">
              {rows.map((row) => (
                <tr
                  key={row.label}
                  className={row.isDiff ? "bg-[#FFF7F5]" : "bg-white"}
                >
                  <th
                    scope="row"
                    className="py-3 pr-4 text-xs font-semibold text-[#595962]"
                  >
                    {row.label}
                  </th>
                  {row.values.map((val, idx) => (
                    <td
                      key={`${row.label}-${idx}`}
                      className="px-3 py-3 text-sm font-medium text-[#171719]"
                    >
                      {val}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
