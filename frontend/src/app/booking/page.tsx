import { Suspense } from "react";
import { BookingClient } from "@/components/booking/BookingClient";

export default function BookingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0A0A0C] px-6 py-16 text-center text-sm text-[#9E9A91]">
          Đang tải hệ thống đặt lịch GEARVN Private Atelier...
        </div>
      }
    >
      <BookingClient />
    </Suspense>
  );
}
