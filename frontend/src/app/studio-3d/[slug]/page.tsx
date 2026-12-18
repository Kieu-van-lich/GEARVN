import { Suspense } from "react";
import { Studio3DClient } from "@/components/studio/Studio3DClient";

export default async function Studio3DProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0D0D0F] px-6 py-16 text-center text-sm text-[#B1B1B8]">
          Đang khởi tạo Xưởng tùy chỉnh GEARVN Studio 3D…
        </div>
      }
    >
      <Studio3DClient slug={slug} />
    </Suspense>
  );
}
