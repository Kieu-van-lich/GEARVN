"use client";

import { Loader2 } from "lucide-react";
import { useColdStartStore } from "@/stores/cold-start-store";
import { useCartStore } from "@/stores/cart-store";

export function ColdStartBanner() {
  const isWakingUp = useColdStartStore((s) => s.isWakingUp);
  const pendingCartMessage = useCartStore((s) => s.pendingMessage);

  if (!isWakingUp) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="slow-network-status"
      className="fixed bottom-4 right-4 z-50 max-w-sm rounded-2xl border border-[#171719]/15 bg-white px-4 py-3.5 text-sm text-[#171719] shadow-xl"
    >
      <div className="flex items-start gap-3">
        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#C7381E]" />
        <div className="space-y-0.5">
          <p className="font-semibold text-[#171719]">
            {pendingCartMessage || "Đang đồng bộ dữ liệu cửa hàng…"}
          </p>
          <p className="text-xs leading-relaxed text-[#595962]">
            Phản hồi đang chậm hơn bình thường. Vui lòng giữ nguyên trang trong giây lát, hệ thống đang xử lý yêu cầu của bạn.
          </p>
        </div>
      </div>
    </div>
  );
}
