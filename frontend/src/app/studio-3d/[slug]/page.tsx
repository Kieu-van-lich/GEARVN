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
        <div className="min-h-screen bg-[#0A0A0C] px-6 py-16 text-center text-sm text-[#9E9A91]">
          Đang khởi tạo không gian GEARVN 3D Studio...
        </div>
      }
    >
      <Studio3DClient slug={slug} />
    </Suspense>
  );
}
