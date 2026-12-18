"use client";

import { useState } from "react";
import { Check, ThumbsDown, ThumbsUp } from "lucide-react";
import { sendAiSignalNonBlocking } from "@/components/ai/user-profile";

interface AiFeedbackBarProps {
  recommendationId?: string | null;
  productSlug?: string | null;
  modelVersion?: string | null;
  catalogVersion?: string | null;
  rankPosition?: number;
}

const NEGATIVE_REASONS = [
  { id: "too_expensive", label: "Quá đắt" },
  { id: "wrong_need", label: "Không đúng nhu cầu" },
  { id: "dislike_design", label: "Không thích thiết kế" },
  { id: "want_other", label: "Muốn xem sản phẩm khác" },
] as const;

export function AiFeedbackBar({
  recommendationId,
  productSlug,
  modelVersion,
  catalogVersion,
  rankPosition,
}: AiFeedbackBarProps) {
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [showReasons, setShowReasons] = useState(false);

  const handleSubmit = (feedbackType: string) => {
    setSubmitted(feedbackType);
    setShowReasons(false);
    sendAiSignalNonBlocking({
      recommendationId: recommendationId ?? undefined,
      productSlug: productSlug ?? undefined,
      modelVersion: modelVersion ?? undefined,
      catalogVersion: catalogVersion ?? undefined,
      rankPosition,
      feedbackType,
    });
  };

  if (submitted) {
    return (
      <div
        data-testid="ai-feedback-thanks"
        className="flex items-center gap-1.5 text-xs font-medium text-[#186244]"
      >
        <Check className="h-3.5 w-3.5 shrink-0" />
        <span>Cảm ơn phản hồi của bạn — dữ liệu giúp AI tư vấn ngày càng sát hơn.</span>
      </div>
    );
  }

  return (
    <div className="space-y-2" data-testid="ai-feedback-bar">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#69655F]">
        <span>Gợi ý này có hữu ích với bạn?</span>
        <button
          type="button"
          data-testid="ai-feedback-helpful"
          onClick={() => handleSubmit("helpful")}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#DEDBD5] bg-white px-2.5 py-1 text-xs font-medium text-[#1A1917] transition-colors hover:border-[#186244] hover:text-[#186244]"
        >
          <ThumbsUp className="h-3.5 w-3.5" />
          <span>Hữu ích</span>
        </button>
        <button
          type="button"
          data-testid="ai-feedback-not-helpful"
          onClick={() => setShowReasons((v) => !v)}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#DEDBD5] bg-white px-2.5 py-1 text-xs font-medium text-[#1A1917] transition-colors hover:border-[#BB4024] hover:text-[#BB4024]"
        >
          <ThumbsDown className="h-3.5 w-3.5" />
          <span>Chưa phù hợp</span>
        </button>
      </div>

      {showReasons && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {NEGATIVE_REASONS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => handleSubmit(r.id)}
              className="min-h-[30px] rounded-full border border-[#DEDBD5] bg-[#F7F6F3] px-3 py-1 text-xs text-[#1A1917] transition-colors hover:border-[#BB4024] hover:bg-[#FFF5EF] hover:text-[#BB4024]"
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
