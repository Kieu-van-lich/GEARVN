import { Suspense } from "react";
import { OrderTrackingClient } from "@/components/checkout/OrderTrackingClient";

export default async function OrderTrackingPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F6F5F2] py-20 text-center text-sm text-[#595962]">
          Đang tải thông tin đơn hàng…
        </div>
      }
    >
      <OrderTrackingClient orderCode={code} />
    </Suspense>
  );
}
