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

  return (
    <div className="mt-1.5 space-y-1.5">
      {summaryPreview && !isOpen && (
        <p className="line-clamp-1 text-[11px] text-[#9E9A91]">{summaryPreview}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          data-testid={`toggle-build-details-${buildCode}`}
          className="inline-flex items-center gap-1 rounded-full border border-[#D84A2E]/40 bg-[#D84A2E]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#F4F1EB] transition hover:border-[#D84A2E] hover:bg-[#D84A2E]/20"
        >
          <span>{isOpen ? "Ẩn cấu hình" : "Xem cấu hình"}</span>
          {isOpen ? (
            <ChevronUp className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
        </button>

        {studioHref && (
          <Link
            href={studioHref}
            prefetch={false}
            onClick={onNavigateStudio}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C89B6E] hover:text-[#F4F1EB] hover:underline"
          >
            <Sliders className="h-3 w-3" />
            <span>Mở lại Studio</span>
          </Link>
        )}
      </div>

      {isOpen && (
        <div
          data-testid={`build-details-panel-${buildCode}`}
          className={`rounded-xl border border-white/10 bg-[#0A0A0C]/90 ${
            compact ? "p-2.5" : "p-3"
          } space-y-1.5 text-xs`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#9E9A91]">
              Mã cấu hình
            </span>
            <span className="font-mono-tech text-[11px] font-semibold text-[#E46045]">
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
                    <span className="block text-[10px] text-[#9E9A91]">
                      {cleanGroupLabel(comp.groupLabel)}
                    </span>
                    <span className="font-medium text-[#F4F1EB]">
                      {comp.componentName}
                    </span>
                  </div>
                  <span className="font-mono-tech shrink-0 text-[11px] text-[#C89B6E]">
                    {comp.priceDelta === 0
                      ? "Tiêu chuẩn"
                      : `+${formatVnd(comp.priceDelta)}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-[#9E9A91]">
              Cấu hình Custom 3D mã <span className="font-mono-tech text-[#F4F1EB]">{buildCode}</span>.
            </p>
          )}

          {finalEngraving && (
            <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-1.5">
              <span className="text-[10px] text-[#9E9A91]">Khắc laser</span>
              <span className="font-mono-tech font-semibold text-[#C89B6E]">
                &ldquo;{finalEngraving}&rdquo;
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
