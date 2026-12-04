import Link from "next/link";
import { MapPin, Clock, ArrowUpRight } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#0A0A0C] text-[#9E9A91]">
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-10">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand Summary */}
          <div className="space-y-4">
            <div className="flex items-baseline gap-2.5">
              <span className="font-heading text-xl font-bold tracking-[0.14em] text-[#F4F1EB]">
                GEARVN
              </span>
              <span className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#D84A2E]">
                Atelier
              </span>
            </div>
            <p className="text-sm leading-relaxed text-[#9E9A91]">
              Không gian chế tác Gaming Gear CNC, tùy chỉnh vật liệu PBR 3D theo thời gian thực và đặt lịch trải nghiệm trực tiếp tại Showroom.
            </p>
            <p className="font-mono-tech text-xs text-[#9E9A91]/80">
              VNĐ · COD &amp; SePay VietQR 24/7
            </p>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h3 className="font-mono-tech text-xs font-semibold uppercase tracking-[0.18em] text-[#F4F1EB]">
              Điều hướng
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/products" prefetch={false} className="inline-flex items-center gap-1 hover:text-[#F4F1EB]">
                  <span>Danh mục Gaming Gear</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#D84A2E]" />
                </Link>
              </li>
              <li>
                <Link href="/studio-3d/gearvn-k75-pro" prefetch={false} className="hover:text-[#F4F1EB]">
                  Xưởng Custom 3D WebGL
                </Link>
              </li>
              <li>
                <Link href="/booking" prefetch={false} className="hover:text-[#F4F1EB]">
                  Đặt lịch Trải nghiệm
                </Link>
              </li>
              <li>
                <Link href="/checkout" prefetch={false} className="hover:text-[#F4F1EB]">
                  Thanh toán &amp; Đơn hàng
                </Link>
              </li>
              <li>
                <Link href="/policies" prefetch={false} className="hover:text-[#F4F1EB]">
                  Chính sách &amp; Hỗ trợ
                </Link>
              </li>
            </ul>
          </div>

          {/* Showroom HCM */}
          <div className="space-y-3">
            <h3 className="font-mono-tech text-xs font-semibold uppercase tracking-[0.18em] text-[#F4F1EB]">
              Atelier TP.HCM (Quận 1)
            </h3>
            <p className="flex items-start gap-2 text-sm leading-relaxed">
              <MapPin className="mt-1 h-4 w-4 shrink-0 text-[#D84A2E]" />
              <span>142 Nguyễn Thị Minh Khai, P. Võ Thị Sáu, Quận 1, TP.HCM</span>
            </p>
            <p className="flex items-center gap-2 font-mono-tech text-xs">
              <Clock className="h-3.5 w-3.5 text-[#9E9A91]" />
              <span>09:30 – 21:00 · Phiên 90 phút</span>
            </p>
          </div>

          {/* Showroom HN */}
          <div className="space-y-3">
            <h3 className="font-mono-tech text-xs font-semibold uppercase tracking-[0.18em] text-[#F4F1EB]">
              Atelier Hà Nội (Hoàn Kiếm)
            </h3>
            <p className="flex items-start gap-2 text-sm leading-relaxed">
              <MapPin className="mt-1 h-4 w-4 shrink-0 text-[#D84A2E]" />
              <span>28 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội</span>
            </p>
            <p className="flex items-center gap-2 font-mono-tech text-xs">
              <Clock className="h-3.5 w-3.5 text-[#9E9A91]" />
              <span>09:30 – 21:00 · Acoustic Room 1:1</span>
            </p>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} GEARVN Atelier. Chế tác thiết bị thi đấu &amp; kiểm âm.</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#9E9A91]">
            <Link href="/policies#shipping" className="hover:text-[#F4F1EB]">
              Vận chuyển
            </Link>
            <Link href="/policies#warranty" className="hover:text-[#F4F1EB]">
              Bảo hành
            </Link>
            <Link href="/policies#returns" className="hover:text-[#F4F1EB]">
              Đổi trả
            </Link>
            <Link href="/policies#privacy" className="hover:text-[#F4F1EB]">
              Bảo mật
            </Link>
            <Link href="/policies#payment-support" className="text-[#EA5A3D] hover:underline">
              Hỗ trợ thanh toán
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
