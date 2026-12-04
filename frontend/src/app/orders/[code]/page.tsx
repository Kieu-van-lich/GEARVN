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
        <div className="py-20 text-center text-sm text-[#9E9A91]">
          Đang tải thông tin đơn hàng…
        </div>
      }
    >
      <OrderTrackingClient orderCode={code} />
    </Suspense>
  );
}
