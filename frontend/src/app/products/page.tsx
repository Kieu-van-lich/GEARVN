import { Suspense } from "react";
import { ProductsCatalogClient } from "@/components/products/ProductsCatalogClient";

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F6F5F2] px-6 py-16 text-center text-sm text-[#595962]">
          Đang tải danh mục thiết bị GEARVN…
        </div>
      }
    >
      <ProductsCatalogClient />
    </Suspense>
  );
}
