import Link from "next/link";
import {
  AlertCircle,
  Clock,
  CreditCard,
  Lock,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Truck,
} from "lucide-react";

export const metadata = {
  title: "Chính sách & Hỗ trợ Thanh toán — GEARVN Atelier",
  description:
    "Thông tin vận chuyển, bảo hành, đổi trả, bảo mật dữ liệu và hướng dẫn hỗ trợ thanh toán COD / SePay VietQR tại GEARVN Atelier.",
};

export default function PoliciesPage() {
  return (
    <div className="min-h-screen bg-[#F6F5F2] py-10 text-[#171719] sm:py-14">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="border-b border-[#171719]/12 pb-6">
          <p className="text-xs font-semibold text-[#C7381E]">
            Chính sách GEARVN Atelier
          </p>
          <h1 className="mt-1.5 font-heading type-section text-[#171719]">
            Chính sách &amp; Hỗ trợ khách hàng
          </h1>
          <p className="mt-2 text-base leading-relaxed text-[#595962]">
            Tổng hợp quy định vận chuyển, thanh toán, bảo hành, đổi trả và bảo mật thông tin áp dụng trên hệ thống GEARVN Atelier.
          </p>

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
                className="inline-flex min-h-[38px] items-center rounded-xl border border-[#171719]/15 bg-white px-4 py-1.5 font-semibold text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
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
            className="scroll-mt-24 rounded-2xl border border-[#171719]/10 bg-white p-6"
          >
            <div className="flex items-center gap-2.5">
              <Truck className="h-5 w-5 text-[#C7381E]" />
              <h2 className="font-heading text-xl font-bold">1. Chính sách vận chuyển</h2>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#171719]">
              <li>
                <strong>Miễn phí vận chuyển toàn quốc</strong> cho đơn hàng có tạm tính từ{" "}
                <span className="tabular-price font-semibold">1.000.000&nbsp;₫</span> trở lên.
              </li>
              <li>
                Đơn hàng dưới <span className="tabular-price">1.000.000&nbsp;₫</span> áp dụng phí vận chuyển tiêu chuẩn{" "}
                <span className="tabular-price font-semibold">30.000&nbsp;₫</span>.
              </li>
              <li>
                Các cấu hình <strong>Studio 3D</strong> được lắp ráp và kiểm tra theo bảng kê linh kiện (BOM) trước khi bàn giao đơn vị vận chuyển.
              </li>
            </ul>
          </section>

          {/* 2. Payment Support */}
          <section
            id="payment-support"
            className="scroll-mt-24 rounded-2xl border border-[#C7381E]/30 bg-white p-6"
          >
            <div className="flex items-center gap-2.5">
              <CreditCard className="h-5 w-5 text-[#C7381E]" />
              <h2 className="font-heading text-xl font-bold">
                2. Thanh toán &amp; Hỗ trợ sự cố giao dịch
              </h2>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#171719]">
              <li>
                Hỗ trợ hai phương thức thanh toán: <strong>SePay VietQR 24/7</strong> (đối soát tự động theo mã đơn hàng) và{" "}
                <strong>Thanh toán khi nhận hàng (COD)</strong>.
              </li>
              <li>
                Khi quét mã VietQR, vui lòng giữ nguyên <strong>số tiền</strong> và{" "}
                <strong>nội dung chuyển khoản (mã đơn GVN...)</strong> để hệ thống tự động xác nhận trạng thái đã thanh toán.
              </li>
              <li>
                Nếu đã chuyển khoản nhưng sau 5 phút trạng thái đơn chưa cập nhật hoặc chuyển nhầm nội dung/số tiền, vui lòng lưu biên lai kèm mã đơn hàng và liên hệ quầy hỗ trợ tại Showroom.
              </li>
            </ul>

            <div className="mt-4 rounded-xl border border-amber-700/20 bg-amber-50 p-4 text-xs text-[#8A4F00]">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Thông tin kênh liên hệ CSKH đang được chủ dự án cập nhật</span>
              </p>
              <p className="mt-1.5 leading-relaxed">
                Hotline hỗ trợ thanh toán và email CSKH chính thức sẽ được bổ sung tại đây. Hiện bạn có thể tra cứu trực tiếp tại{" "}
                <Link href="/checkout" className="font-semibold underline">
                  trang Thanh toán
                </Link>{" "}
                hoặc đến hai Showroom GEARVN Atelier bên dưới.
              </p>
            </div>
          </section>

          {/* 3. Warranty */}
          <section
            id="warranty"
            className="scroll-mt-24 rounded-2xl border border-[#171719]/10 bg-white p-6"
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#C7381E]" />
              <h2 className="font-heading text-xl font-bold">3. Chính sách bảo hành</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#171719]">
              Tất cả thiết bị GEARVN Atelier đều được kiểm định trước khi xuất xưởng và hỗ trợ kiểm tra, thay thế mô-đun linh kiện (switch, gasket, đệm tai, feet chuột, cáp) tại hai cơ sở Showroom TP.HCM và Hà Nội.
            </p>
            <p className="mt-3 rounded-xl border border-[#171719]/10 bg-[#F6F5F2] p-3.5 text-xs text-[#595962]">
              <strong>Lưu ý:</strong> Thời hạn bảo hành chi tiết cho từng nhóm sản phẩm sẽ được công bố theo xác nhận chính thức của cửa hàng.
            </p>
          </section>

          {/* 4. Returns */}
          <section
            id="returns"
            className="scroll-mt-24 rounded-2xl border border-[#171719]/10 bg-white p-6"
          >
            <div className="flex items-center gap-2.5">
              <RotateCcw className="h-5 w-5 text-[#C7381E]" />
              <h2 className="font-heading text-xl font-bold">4. Chính sách đổi trả &amp; hủy lịch</h2>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#171719]">
              <li>
                Với đơn thanh toán <strong>COD</strong>, khách hàng được kiểm tra ngoại quan hàng hóa trước khi thanh toán.
              </li>
              <li>
                Với lịch hẹn trải nghiệm <strong>Showroom</strong>, khách hàng được đổi giờ hoặc hủy miễn phí trước giờ hẹn tối thiểu <strong>2 tiếng</strong>.
              </li>
            </ul>
            <p className="mt-3 rounded-xl border border-[#171719]/10 bg-[#F6F5F2] p-3.5 text-xs text-[#595962]">
              <strong>Lưu ý:</strong> Quy định đổi trả chi tiết cho từng dòng sản phẩm và đơn lắp ráp có khắc laser cá nhân hóa sẽ được cập nhật theo quy chuẩn chính thức của cửa hàng.
            </p>
          </section>

          {/* 5. Privacy */}
          <section
            id="privacy"
            className="scroll-mt-24 rounded-2xl border border-[#171719]/10 bg-white p-6"
          >
            <div className="flex items-center gap-2.5">
              <Lock className="h-5 w-5 text-[#C7381E]" />
              <h2 className="font-heading text-xl font-bold">5. Bảo mật dữ liệu khách hàng</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#171719]">
              Thông tin tài khoản, địa chỉ giao hàng, lịch sử đơn hàng và lịch hẹn Showroom chỉ được sử dụng để xử lý đơn hàng, đối soát thanh toán SePay VietQR và chuẩn bị thiết bị trải nghiệm tại Showroom. Khách vãng lai tra cứu đơn hàng cần đối chiếu đúng mã đơn cùng email đặt hàng.
            </p>
          </section>

          {/* Verified Showroom Locations */}
          <section className="rounded-2xl border border-[#171719]/10 bg-white p-6">
            <h2 className="font-heading text-lg font-bold">Hệ thống Showroom GEARVN Atelier</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[#171719]/10 bg-[#F6F5F2] p-4 text-xs">
                <p className="font-heading text-sm font-bold text-[#171719]">
                  GEARVN Atelier TP.HCM (Quận 1)
                </p>
                <p className="mt-2 flex items-start gap-2 text-[#595962]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C7381E]" />
                  <span>142 Nguyễn Thị Minh Khai, P. Võ Thị Sáu, Quận 1, TP.HCM</span>
                </p>
                <p className="mt-1.5 flex items-center gap-2 text-[#595962]">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>09:30 – 21:00 hằng ngày</span>
                </p>
              </div>
              <div className="rounded-xl border border-[#171719]/10 bg-[#F6F5F2] p-4 text-xs">
                <p className="font-heading text-sm font-bold text-[#171719]">
                  GEARVN Atelier Hà Nội (Hoàn Kiếm)
                </p>
                <p className="mt-2 flex items-start gap-2 text-[#595962]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C7381E]" />
                  <span>28 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội</span>
                </p>
                <p className="mt-1.5 flex items-center gap-2 text-[#595962]">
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
