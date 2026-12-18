"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Sliders } from "lucide-react";
import {
  cleanGroupLabel,
  resolveReadableBuildComponents,
} from "@/lib/custom-build-display";
import { formatVnd } from "@/lib/format";
import type { CustomBuildComponentSummaryDto } from "@/lib/types";

interface CustomBuildDetailsDisclosureProps {
  buildCode: string;
  productSlug?: string | null;
  customComponents?: CustomBuildComponentSummaryDto[] | null;
  snapshotJson?: string | null;
  engravingText?: string | null;
  defaultOpen?: boolean;
  onNavigateStudio?: () => void;
  compact?: boolean;
  surface?: "light" | "dark";
}

export function CustomBuildDetailsDisclosure({
  buildCode,
  productSlug,
  customComponents,
  snapshotJson,
  engravingText,
  defaultOpen = false,
  onNavigateStudio,
  compact = false,
  surface = "light",
}: CustomBuildDetailsDisclosureProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  const resolved = useMemo(
    () =>
      resolveReadableBuildComponents({
        customComponents,
        snapshotJson,
      }),
    [customComponents, snapshotJson],
  );

  const finalEngraving = engravingText?.trim() || resolved.engravingText;
  const summaryPreview = useMemo(() => {
    if (resolved.components.length === 0) return null;
    return resolved.components
      .slice(0, 2)
      .map((c) => c.componentName)
      .join(" · ");
  }, [resolved.components]);

  const studioHref = productSlug
    ? `/studio-3d/${encodeURIComponent(productSlug)}?build=${encodeURIComponent(buildCode)}`
    : null;

  const isLight = surface === "light";

  return (
    <div className="mt-2 space-y-1.5">
      {summaryPreview && !isOpen && (
        <p
          className={`line-clamp-1 text-xs ${
            isLight ? "text-[#595962]" : "text-[#B1B1B8]"
          }`}
        >
          {summaryPreview}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          data-testid={`toggle-build-details-${buildCode}`}
          className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
            isLight
              ? "border-[#171719]/15 bg-white text-[#171719] hover:border-[#C7381E] hover:text-[#C7381E]"
              : "border-white/15 bg-white/5 text-[#F5F5F7] hover:border-[#E3482B]"
          }`}
        >
          <span>{isOpen ? "Ẩn linh kiện" : "Xem linh kiện"}</span>
          {isOpen ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {studioHref && (
          <Link
            href={studioHref}
            prefetch={false}
            onClick={onNavigateStudio}
            className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline ${
              isLight ? "text-[#C7381E]" : "text-[#F05A3E]"
            }`}
          >
            <Sliders className="h-3 w-3" />
            <span>Mở lại Studio</span>
          </Link>
        )}
      </div>

      {isOpen && (
        <div
          data-testid={`build-details-panel-${buildCode}`}
          className={`rounded-xl border ${compact ? "p-3" : "p-3.5"} space-y-2 text-xs ${
            isLight
              ? "border-[#171719]/12 bg-white text-[#171719]"
              : "border-white/12 bg-[#0D0D0F] text-[#F5F5F7]"
          }`}
        >
          <div
            className={`flex items-center justify-between gap-2 border-b pb-1.5 ${
              isLight ? "border-[#171719]/10" : "border-white/10"
            }`}
          >
            <span className={isLight ? "text-[#595962]" : "text-[#B1B1B8]"}>
              Mã cấu hình
            </span>
            <span
              className={`font-mono-tech font-semibold ${
                isLight ? "text-[#C7381E]" : "text-[#F05A3E]"
              }`}
            >
              {buildCode}
            </span>
          </div>

          {resolved.components.length > 0 ? (
            <ul className="space-y-1.5">
              {resolved.components.map((comp) => (
                <li
                  key={`${comp.groupKey}-${comp.componentCode}`}
                  className="flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <span
                      className={`block text-[11px] ${
                        isLight ? "text-[#595962]" : "text-[#B1B1B8]"
                      }`}
                    >
                      {cleanGroupLabel(comp.groupLabel)}
                    </span>
                    <span className="font-medium">{comp.componentName}</span>
                  </div>
                  <span
                    className={`tabular-price shrink-0 font-semibold ${
                      isLight ? "text-[#171719]" : "text-[#F5F5F7]"
                    }`}
                  >
                    {comp.priceDelta === 0
                      ? "Tiêu chuẩn"
                      : `+${formatVnd(comp.priceDelta)}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={isLight ? "text-[#595962]" : "text-[#B1B1B8]"}>
              Cấu hình tùy chỉnh mã <span className="font-mono-tech">{buildCode}</span>.
            </p>
          )}

          {finalEngraving && (
            <div
              className={`flex items-center justify-between gap-2 border-t pt-1.5 ${
                isLight ? "border-[#171719]/10" : "border-white/10"
              }`}
            >
              <span className={isLight ? "text-[#595962]" : "text-[#B1B1B8]"}>
                Khắc laser
              </span>
              <span className="font-mono-tech font-semibold">
                &ldquo;{finalEngraving}&rdquo;
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
