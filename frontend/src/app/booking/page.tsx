import { Suspense } from "react";
import { BookingClient } from "@/components/booking/BookingClient";

export default function BookingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F6F3] px-6 py-16 text-center text-sm text-[#69655F]">
          Đang tải hệ thống đặt lịch Showroom GEARVN…
        </div>
      }
    >
      <BookingClient />
    </Suspense>
  );
}
