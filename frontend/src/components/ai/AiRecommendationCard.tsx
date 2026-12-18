"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  Sliders,
} from "lucide-react";
import { formatVnd, getFallbackProductImage } from "@/lib/format";
import type { RecommendedProductDto, SuggestedCustomBuildDto } from "@/lib/types";
import { sendAiSignalNonBlocking } from "@/components/ai/user-profile";

interface AiRecommendationCardProps {
  item: RecommendedProductDto;
  rankIndex: number;
  isTopPick?: boolean;
  isUpgrade?: boolean;
  recommendationId?: string | null;
  suggestedBuild?: SuggestedCustomBuildDto | null;
  soundPreference?: string | null;
  budgetVnd?: number;
  onNavigate?: () => void;
}

const FRIENDLY_NAMES_BY_SLUG: Record<string, string> = {
  "gearvn-k75-pro": "GEARVN K-75 CNC Custom",
  "gearvn-k65-he": "GEARVN K-65 Hall Effect",
  "gearvn-m1-pro": "GEARVN M1 Pro 8K",
  "gearvn-m2-ergo": "GEARVN M2 Ergo Pro",
  "gearvn-arc-01": "GEARVN ARC-01 Titanium",
  "gearvn-arc-studio": "GEARVN Studio Planar Closed",
  "gearvn-pad-obsidian": "Lót chuột GEARVN Obsidian Control XL",
  "gearvn-pad-speed": "Lót chuột Kính GEARVN Glass Speed",
  "gearvn-stand-cnc": "Giá đỡ Laptop GEARVN Aluminum CNC",
  "gearvn-stand-fold": "Giá đỡ Laptop GEARVN Slim Fold",
};

function resolveFriendlyProductName(item: RecommendedProductDto): string {
  const cleanName = item.productName?.trim();
  if (cleanName && !/^[a-z0-9-]+$/i.test(cleanName)) {
    return cleanName;
  }
  return (
    FRIENDLY_NAMES_BY_SLUG[item.slug?.toLowerCase() ?? ""] ||
    cleanName ||
    "Sản phẩm GEARVN Atelier"
  );
}

export function AiRecommendationCard({
  item,
  rankIndex,
  isTopPick = false,
  isUpgrade = false,
  recommendationId,
  suggestedBuild,
  soundPreference,
  budgetVnd,
  onNavigate,
}: AiRecommendationCardProps) {
  const displayName = resolveFriendlyProductName(item);
  const imageUrl =
    getFallbackProductImage(item.slug, item.imageUrl) || "/images/products/placeholder-gear.svg";
  const matchLabel =
    item.matchLevel ||
    (item.matchScore >= 0.76 ? "Rất phù hợp" : item.matchScore >= 0.56 ? "Phù hợp" : "Cân nhắc");

  const isMatchedBuild =
    suggestedBuild &&
    suggestedBuild.productSlug.toLowerCase() === item.slug.toLowerCase() &&
    suggestedBuild.componentCodes.length > 0;

  const studioParams = new URLSearchParams();
  if (isMatchedBuild) {
    studioParams.set("codes", suggestedBuild.componentCodes.join(","));
  }
  if (soundPreference) {
    studioParams.set("tone", soundPreference);
  }
  if (budgetVnd && budgetVnd > 0) {
    studioParams.set("budget", String(budgetVnd));
  }
  const studioHref = `/studio-3d/${encodeURIComponent(item.slug)}${
    studioParams.toString() ? `?${studioParams.toString()}` : ""
  }`;

  const bookingParams = new URLSearchParams({ product: item.slug });
  if (isMatchedBuild) {
    bookingParams.set("codes", suggestedBuild.componentCodes.join(","));
  }
  const bookingHref = `/booking?${bookingParams.toString()}`;

  const handleTrackClick = () => {
    sendAiSignalNonBlocking({
      recommendationId: recommendationId ?? undefined,
      productSlug: item.slug,
      rankPosition: rankIndex + 1,
      feedbackType: "",
      signalType: "click",
    });
    onNavigate?.();
  };

  return (
    <article
      data-testid={`ai-result-card-${item.slug}`}
      className={`rounded-2xl border p-4 transition-colors ${
        isTopPick && !isUpgrade
          ? "border-[#BB4024]/45 bg-[#FFF5EF]/45"
          : "border-[#DEDBD5] bg-white"
      }`}
    >
      <div className="flex flex-col gap-3.5 sm:flex-row">
        <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl border border-[#DEDBD5] bg-[#F7F6F3] sm:h-24 sm:w-28">
          <img
            src={imageUrl}
            alt={displayName}
            className="h-full w-full object-cover"
          />
          {isTopPick && !isUpgrade && (
            <span className="absolute left-2 top-2 rounded-full bg-[#BB4024] px-2 py-0.5 text-[10px] font-semibold text-white">
              Phù hợp nhất
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {item.categoryName && (
                  <span className="rounded-full border border-[#DEDBD5] bg-[#F7F6F3] px-2 py-0.5 text-[11px] font-medium text-[#69655F]">
                    {item.categoryName}
                  </span>
                )}
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    matchLabel === "Rất phù hợp"
                      ? "bg-[#E8F5EE] text-[#186244]"
                      : matchLabel === "Phù hợp"
                        ? "bg-[#FFF5EF] text-[#BB4024]"
                        : "bg-[#F7F6F3] text-[#69655F]"
                  }`}
                >
                  {matchLabel}
                </span>
                {item.stockStatus === "out_of_stock" && (
                  <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
                    Tạm hết hàng
                  </span>
                )}
              </div>
              <h4 className="mt-1 font-heading text-base font-bold text-[#1A1917]">
                {displayName}
              </h4>
            </div>

            {typeof item.actualPrice === "number" && item.actualPrice > 0 && (
              <div className="text-right">
                <p className="font-mono-tech tabular-price text-base font-bold text-[#1A1917]">
                  {formatVnd(item.actualPrice)}
                </p>
                {item.budgetStatus === "within_budget" && (
                  <p className="text-[11px] font-medium text-[#186244]">Đúng ngân sách</p>
                )}
                {item.budgetStatus === "exceeded" && typeof item.budgetDifference === "number" && item.budgetDifference > 0 && (
                  <p className="text-[11px] font-medium text-[#BB4024]">
                    +{formatVnd(item.budgetDifference)} so với ngân sách
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Highlights */}
          {item.highlights && item.highlights.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {item.highlights.slice(0, 3).map((hl) => (
                <span
                  key={hl}
                  className="font-mono-tech rounded-md bg-[#F7F6F3] px-2 py-0.5 text-[11px] text-[#69655F]"
                >
                  {hl}
                </span>
              ))}
            </div>
          )}

          {/* Match Reasons */}
          {item.matchReasons && item.matchReasons.length > 0 ? (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#69655F]">
                Vì sao phù hợp với bạn?
              </p>
              <ul className="space-y-1">
                {item.matchReasons.slice(0, 4).map((reason) => (
                  <li key={reason} className="flex items-start gap-1.5 text-xs leading-relaxed text-[#1A1917]">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#186244]" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[#1A1917]">{item.reason}</p>
          )}

          {/* Tradeoffs */}
          {item.tradeoffs && item.tradeoffs.length > 0 && (
            <div className="rounded-xl border border-[#DEDBD5] bg-[#F7F6F3] px-3 py-2">
              <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#69655F]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#BB4024]" />
                <span>Điểm cần cân nhắc</span>
              </p>
              {item.tradeoffs.slice(0, 2).map((t) => (
                <p key={t} className="text-xs leading-relaxed text-[#69655F]">
                  {t}
                </p>
              ))}
            </div>
          )}

          {/* Matched 3D Build summary inside card when directly relevant */}
          {isMatchedBuild && suggestedBuild.configurationTotal && (
            <div className="rounded-xl border border-[#BB4024]/25 bg-[#FFF5EF] px-3 py-2 text-xs text-[#1A1917]">
              <p className="font-semibold text-[#BB4024]">
                Có sẵn cấu hình Studio 3D tối ưu ({formatVnd(suggestedBuild.configurationTotal)})
              </p>
              {suggestedBuild.reasons && suggestedBuild.reasons[0] && (
                <p className="mt-0.5 text-[#69655F]">{suggestedBuild.reasons[0]}</p>
              )}
            </div>
          )}

          {/* Only show actions actually supported by this product */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              href={`/products/${encodeURIComponent(item.slug)}`}
              onClick={handleTrackClick}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#1A1917] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#33312E]"
            >
              <span>Xem chi tiết</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            {item.isCustomizable3D && (
              <Link
                href={studioHref}
                onClick={handleTrackClick}
                data-testid={`ai-open-studio-${item.slug}`}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#BB4024] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#9E341C]"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>{isMatchedBuild ? "Mở cấu hình trong Studio 3D" : "Tùy chỉnh 3D"}</span>
              </Link>
            )}

            {item.isShowroomAvailable && (
              <Link
                href={bookingHref}
                onClick={handleTrackClick}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DEDBD5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1917] transition-colors hover:border-[#BB4024] hover:text-[#BB4024]"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Đặt lịch thử</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
