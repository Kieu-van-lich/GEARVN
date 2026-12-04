import Link from "next/link";
import {
  Truck,
  ShieldCheck,
  RotateCcw,
  Lock,
  CreditCard,
  MapPin,
  Clock,
  AlertCircle,
} from "lucide-react";

export const metadata = {
  title: "Chính sách & Hỗ trợ Thanh toán — GEARVN Atelier",
  description:
    "Thông tin vận chuyển, bảo hành, đổi trả, bảo mật dữ liệu và hướng dẫn hỗ trợ thanh toán COD / SePay VietQR tại GEARVN Atelier.",
};

export default function PoliciesPage() {
  return (
    <div className="min-h-screen bg-[#0A0A0C] py-10 text-[#F4F1EB] sm:py-14">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="border-b border-white/10 pb-6">
          <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#D84A2E]">
            GEARVN Atelier Policies
          </p>
          <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
            Chính sách &amp; Hỗ trợ khách hàng
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#9E9A91]">
            Tổng hợp quy định vận chuyển, thanh toán, bảo hành, đổi trả và bảo mật thông tin áp dụng trên hệ thống GEARVN Atelier.
          </p>

          {/* Anchor Jump Navigation */}
          <nav
            aria-label="Mục lục chính sách"
            className="mt-5 flex flex-wrap gap-2 text-xs"
          >
            {[
              { href: "#shipping", label: "Vận chuyển" },
              { href: "#payment-support", label: "Hỗ trợ thanh toán" },
              { href: "#warranty", label: "Bảo hành" },
              { href: "#returns", label: "Đổi trả" },
              { href: "#privacy", label: "Bảo mật" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-full border border-white/15 bg-[#131317] px-3.5 py-1.5 font-medium text-[#F4F1EB] transition hover:border-[#D84A2E]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="mt-8 space-y-6">
          {/* 1. Shipping */}
          <section
            id="shipping"
            className="scroll-mt-24 rounded-2xl border border-white/10 bg-[#131317] p-6"
          >
            <div className="flex items-center gap-2.5">
              <Truck className="h-5 w-5 text-[#D84A2E]" />
              <h2 className="font-heading text-xl font-bold">1. Chính sách vận chuyển</h2>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#F4F1EB]/90">
              <li>
                <strong>Miễn phí vận chuyển toàn quốc</strong> cho đơn hàng có tạm tính từ{" "}
                <span className="font-mono-tech font-semibold text-[#C89B6E]">1.000.000 ₫</span> trở lên.
              </li>
              <li>
                Đơn hàng dưới <span className="font-mono-tech">1.000.000 ₫</span> áp dụng phí vận chuyển tiêu chuẩn{" "}
                <span className="font-mono-tech font-semibold text-[#F4F1EB]">30.000 ₫</span>.
              </li>
              <li>
                Các bản build <strong>Custom 3D</strong> sẽ được lắp ráp và kiểm tra theo bảng kê linh kiện (BOM) trước khi bàn giao đơn vị vận chuyển.
              </li>
            </ul>
          </section>

          {/* 2. Payment Support */}
          <section
            id="payment-support"
            className="scroll-mt-24 rounded-2xl border border-[#D84A2E]/40 bg-[#131317] p-6"
          >
            <div className="flex items-center gap-2.5">
              <CreditCard className="h-5 w-5 text-[#D84A2E]" />
              <h2 className="font-heading text-xl font-bold">
                2. Thanh toán &amp; Hỗ trợ sự cố giao dịch
              </h2>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#F4F1EB]/90">
              <li>
                Hệ thống hỗ trợ 2 phương thức thanh toán chính thức:{" "}
                <strong>SePay VietQR 24/7</strong> (đối soát tự động qua mã đơn hàng) và{" "}
                <strong>Thanh toán khi nhận hàng (COD)</strong>.
              </li>
              <li>
                Khi quét mã SePay VietQR, vui lòng giữ nguyên <strong>số tiền</strong> và{" "}
                <strong>nội dung chuyển khoản (mã đơn GVN...)</strong> để hệ thống tự động cập nhật sang trạng thái{" "}
                <span className="font-mono-tech text-emerald-300">PAID / CONFIRMED</span>.
              </li>
              <li>
                Nếu đã chuyển khoản nhưng sau 5 phút trạng thái đơn chưa cập nhật hoặc chuyển nhầm nội dung/số tiền, vui lòng lưu biên lai giao dịch kèm mã đơn hàng và liên hệ quầy hỗ trợ tại Showroom hoặc kênh CSKH chính thức.
              </li>
            </ul>

            <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs text-amber-100">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>Thông tin liên hệ CSKH đang chờ cập nhật chính thức từ chủ dự án</span>
              </p>
              <p className="mt-1.5 leading-relaxed text-amber-100/90">
                Hotline hỗ trợ thanh toán và email CSKH chính thức sẽ được công bố tại đây trước ngày vận hành chính thức. Trong thời gian này, khách hàng có thể tra cứu trực tiếp tại{" "}
                <Link href="/checkout" className="underline">
                  trang Thanh toán / Theo dõi đơn
                </Link>{" "}
                hoặc đến trực tiếp 2 Showroom GEARVN Atelier bên dưới.
              </p>
            </div>
          </section>

          {/* 3. Warranty */}
          <section
            id="warranty"
            className="scroll-mt-24 rounded-2xl border border-white/10 bg-[#131317] p-6"
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#D84A2E]" />
              <h2 className="font-heading text-xl font-bold">3. Chính sách bảo hành</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#F4F1EB]/90">
              Tất cả thiết bị GEARVN Atelier đều được kiểm định trước khi xuất xưởng và hỗ trợ kiểm tra, thay thế mô-đun linh kiện (switch, gasket, đệm tai, feet chuột, cáp balanced) tại hai cơ sở Showroom TP.HCM và Hà Nội.
            </p>
            <p className="mt-3 rounded-xl border border-white/10 bg-[#0A0A0C] p-3.5 text-xs text-[#9E9A91]">
              <strong>[Đang chờ chủ dự án xác nhận]</strong> Thời hạn bảo hành chi tiết (12 / 24 / 36 tháng) cho từng nhóm sản phẩm (Bàn phím cơ CNC, Chuột 8K, Tai nghe kiểm âm, Lót chuột, Giá đỡ Laptop) sẽ được điền chính thức trước khi phát hành.
            </p>
          </section>

          {/* 4. Returns */}
          <section
            id="returns"
            className="scroll-mt-24 rounded-2xl border border-white/10 bg-[#131317] p-6"
          >
            <div className="flex items-center gap-2.5">
              <RotateCcw className="h-5 w-5 text-[#D84A2E]" />
              <h2 className="font-heading text-xl font-bold">4. Chính sách đổi trả &amp; hủy đơn</h2>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#F4F1EB]/90">
              <li>
                Với đơn thanh toán <strong>COD</strong>, khách hàng có thể kiểm tra ngoại quan hàng hóa trước khi thanh toán.
              </li>
              <li>
                Với lịch hẹn trải nghiệm <strong>Showroom Atelier</strong>, khách hàng được đổi giờ hoặc hủy miễn phí trước giờ hẹn tối thiểu <strong>2 tiếng</strong>.
              </li>
            </ul>
            <p className="mt-3 rounded-xl border border-white/10 bg-[#0A0A0C] p-3.5 text-xs text-[#9E9A91]">
              <strong>[Đang chờ chủ dự án xác nhận]</strong> Số ngày đổi trả miễn phí đối với sản phẩm tiêu chuẩn và quy định hoàn hủy riêng đối với đơn lắp ráp Custom 3D có khắc laser sẽ được bổ sung trước khi phát hành.
            </p>
          </section>

          {/* 5. Privacy */}
          <section
            id="privacy"
            className="scroll-mt-24 rounded-2xl border border-white/10 bg-[#131317] p-6"
          >
            <div className="flex items-center gap-2.5">
              <Lock className="h-5 w-5 text-[#D84A2E]" />
              <h2 className="font-heading text-xl font-bold">5. Bảo mật dữ liệu khách hàng</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#F4F1EB]/90">
              Thông tin tài khoản, địa chỉ giao hàng, lịch sử đơn hàng và lịch hẹn Showroom chỉ được sử dụng để xử lý đơn hàng, đối soát thanh toán SePay VietQR và chuẩn bị thiết bị trải nghiệm tại Showroom. Khách vãng lai tra cứu đơn hàng cần đối chiếu đúng mã đơn hàng cùng email đặt hàng.
            </p>
          </section>

          {/* Verified Showroom Locations */}
          <section className="rounded-2xl border border-white/10 bg-[#131317] p-6">
            <h2 className="font-heading text-lg font-bold">Hệ thống Showroom GEARVN Atelier</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-[#0A0A0C] p-4 text-xs">
                <p className="font-heading text-sm font-semibold text-[#F4F1EB]">
                  GEARVN Atelier TP.HCM (Quận 1)
                </p>
                <p className="mt-2 flex items-start gap-2 text-[#9E9A91]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D84A2E]" />
                  <span>142 Nguyễn Thị Minh Khai, P. Võ Thị Sáu, Quận 1, TP.HCM</span>
                </p>
                <p className="font-mono-tech mt-1.5 flex items-center gap-2 text-[#9E9A91]">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>09:30 – 21:00 hằng ngày</span>
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0A0A0C] p-4 text-xs">
                <p className="font-heading text-sm font-semibold text-[#F4F1EB]">
                  GEARVN Atelier Hà Nội (Hoàn Kiếm)
                </p>
                <p className="mt-2 flex items-start gap-2 text-[#9E9A91]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D84A2E]" />
                  <span>28 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội</span>
                </p>
                <p className="font-mono-tech mt-1.5 flex items-center gap-2 text-[#9E9A91]">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>09:30 – 21:00 hằng ngày</span>
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
