import { Suspense } from "react";
import { ProductsCatalogClient } from "@/components/products/ProductsCatalogClient";

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0A0A0C] px-6 py-16 text-center text-sm text-[#9E9A91]">
          Đang tải danh mục thiết bị GEARVN…
        </div>
      }
    >
      <ProductsCatalogClient />
    </Suspense>
  );
}
