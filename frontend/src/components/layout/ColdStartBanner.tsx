"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useColdStartStore } from "@/stores/cold-start-store";

export function ColdStartBanner() {
  const isWakingUp = useColdStartStore((s) => s.isWakingUp);

  if (!isWakingUp) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border border-[#D84A2E]/40 bg-[#131317]/95 px-4 py-3 text-sm text-[#F4F1EB] shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-start gap-3">
        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#D84A2E]" />
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 font-medium text-[#F4F1EB]">
            <span>Đang đánh thức máy chủ GEARVN</span>
            <Sparkles className="h-3.5 w-3.5 text-[#D84A2E]" />
          </p>
          <p className="text-xs leading-relaxed text-[#9E9A91]">
            Hệ thống Render đang khởi động từ chế độ nghỉ (15–30s cho lần truy cập đầu tiên). Vui lòng đợi trong giây lát…
          </p>
        </div>
      </div>
    </div>
  );
}
