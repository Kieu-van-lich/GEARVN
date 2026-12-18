import Link from "next/link";
import { Clock, MapPin } from "lucide-react";

const PRODUCT_LINKS = [
  { href: "/products?categorySlug=ban-phim-co", label: "Bàn phím cơ CNC" },
  { href: "/products?categorySlug=chuot-gaming", label: "Chuột Gaming 8K" },
  { href: "/products?categorySlug=tai-nghe", label: "Tai nghe kiểm âm" },
  { href: "/products?categorySlug=lot-chuot", label: "Lót chuột Poron & Kính" },
  { href: "/products?categorySlug=gia-do-laptop", label: "Giá đỡ Laptop" },
];

const SUPPORT_LINKS = [
  { href: "/studio-3d/gearvn-k75-pro", label: "Xưởng tùy chỉnh Studio 3D" },
  { href: "/booking", label: "Đặt lịch trải nghiệm Showroom" },
  { href: "/checkout", label: "Thanh toán & Giỏ hàng" },
  { href: "/account", label: "Tài khoản & Lịch sử đơn" },
];

const POLICY_LINKS = [
  { href: "/policies#shipping", label: "Vận chuyển & Giao nhận" },
  { href: "/policies#warranty", label: "Bảo hành & Bảo dưỡng" },
  { href: "/policies#returns", label: "Đổi trả & Hủy đơn" },
  { href: "/policies#privacy", label: "Bảo mật thông tin" },
  { href: "/policies#payment-support", label: "Hỗ trợ thanh toán COD / VietQR" },
];

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#0D0D0F] text-[#B1B1B8]">
      <div className="atelier-container py-12 lg:py-16">
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Brand Summary */}
          <div className="space-y-4 lg:col-span-3">
            <Link href="/" className="inline-flex items-baseline gap-2">
              <span className="font-heading text-xl font-bold tracking-[0.12em] text-[#F5F5F7]">
                GEARVN
              </span>
              <span className="text-xs font-medium tracking-[0.12em] text-[#F05A3E]">
                Atelier
              </span>
            </Link>
            <p className="text-sm leading-relaxed text-[#B1B1B8]">
              Cửa hàng gaming gear chế tác CNC, xưởng tùy chỉnh linh kiện 3D và không gian trải nghiệm trực tiếp tại TP.HCM &amp; Hà Nội.
            </p>
            <p className="font-mono-tech text-xs text-[#B1B1B8]/80">
              VNĐ · COD &amp; SePay VietQR 24/7
            </p>
          </div>

          {/* Desktop 3 link columns + Mobile collapsible groups */}
          <div className="space-y-3 lg:col-span-2">
            <details open className="group lg:open">
              <summary className="flex min-h-[40px] cursor-pointer list-none items-center justify-between font-heading text-sm font-bold text-[#F5F5F7] lg:cursor-default">
                <span>Sản phẩm</span>
                <span className="text-xs text-[#B1B1B8] lg:hidden">+</span>
              </summary>
              <ul className="mt-2 space-y-2 text-sm">
                {PRODUCT_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      className="transition-colors hover:text-[#F5F5F7]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          </div>

          <div className="space-y-3 lg:col-span-2">
            <details open className="group lg:open">
              <summary className="flex min-h-[40px] cursor-pointer list-none items-center justify-between font-heading text-sm font-bold text-[#F5F5F7] lg:cursor-default">
                <span>Tài khoản &amp; Dịch vụ</span>
                <span className="text-xs text-[#B1B1B8] lg:hidden">+</span>
              </summary>
              <ul className="mt-2 space-y-2 text-sm">
                {SUPPORT_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      className="transition-colors hover:text-[#F5F5F7]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          </div>

          <div className="space-y-3 lg:col-span-2">
            <details open className="group lg:open">
              <summary className="flex min-h-[40px] cursor-pointer list-none items-center justify-between font-heading text-sm font-bold text-[#F5F5F7] lg:cursor-default">
                <span>Chính sách &amp; Hỗ trợ</span>
                <span className="text-xs text-[#B1B1B8] lg:hidden">+</span>
              </summary>
              <ul className="mt-2 space-y-2 text-sm">
                {POLICY_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      className="transition-colors hover:text-[#F5F5F7]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          </div>

          {/* Showrooms */}
          <div className="space-y-4 lg:col-span-3">
            <h3 className="font-heading text-sm font-bold text-[#F5F5F7]">
              Hệ thống Showroom
            </h3>
            <div className="space-y-3 text-sm">
              <div>
                <p className="font-semibold text-[#F5F5F7]">TP.HCM — Quận 1</p>
                <p className="mt-1 flex items-start gap-2 text-xs leading-relaxed">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F05A3E]" />
                  <span>142 Nguyễn Thị Minh Khai, P. Võ Thị Sáu, Quận 1</span>
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#F5F5F7]">Hà Nội — Hoàn Kiếm</p>
                <p className="mt-1 flex items-start gap-2 text-xs leading-relaxed">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F05A3E]" />
                  <span>28 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội</span>
                </p>
              </div>
              <p className="flex items-center gap-2 text-xs text-[#B1B1B8]">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>Mở cửa 09:30 – 21:00 hằng ngày</span>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} GEARVN Atelier. Chế tác thiết bị thi đấu &amp; kiểm âm.</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {POLICY_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="transition-colors hover:text-[#F5F5F7]"
              >
                {item.label.split(" & ")[0]}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
