import Link from "next/link";
import { ArrowLeft, Compass, Sliders } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center bg-[#F6F5F2] px-4 py-16 text-[#171719]">
      <div className="w-full max-w-lg rounded-2xl border border-[#171719]/12 bg-white p-8 text-center">
        <p className="font-mono-tech text-sm font-semibold text-[#C7381E]">404</p>
        <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight">
          Không tìm thấy trang bạn yêu cầu
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#595962]">
          Đường dẫn có thể đã thay đổi hoặc sản phẩm không còn được niêm yết. Bạn có thể quay về trang chủ hoặc duyệt danh mục thiết bị hiện có.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#AE2E17]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Về trang chủ</span>
          </Link>
          <Link
            href="/products"
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#171719]/20 px-5 py-2.5 text-sm font-semibold text-[#171719] hover:border-[#171719]"
          >
            <Compass className="h-4 w-4" />
            <span>Xem sản phẩm</span>
          </Link>
          <Link
            href="/studio-3d/gearvn-k75-pro"
            prefetch={false}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#171719]/20 px-5 py-2.5 text-sm font-semibold text-[#171719] hover:border-[#C7381E] hover:text-[#C7381E]"
          >
            <Sliders className="h-4 w-4" />
            <span>Studio 3D</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
