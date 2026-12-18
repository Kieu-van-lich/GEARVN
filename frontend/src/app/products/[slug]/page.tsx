import { Suspense } from "react";
import { ProductDetailClient } from "@/components/products/ProductDetailClient";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F6F5F2] px-6 py-16 text-center text-sm text-[#595962]">
          Đang tải chi tiết sản phẩm…
        </div>
      }
    >
      <ProductDetailClient slug={slug} />
    </Suspense>
  );
}
