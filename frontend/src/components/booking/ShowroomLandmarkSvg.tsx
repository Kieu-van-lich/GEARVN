"use client";

/**
 * Architectural line-art SVG illustrations from approved booking.html reference:
 * - Hanoi: Tháp Rùa (Hoàn Kiếm)
 * - Ho Chi Minh City: Chợ Bến Thành & skyline
 */
export function ShowroomLandmarkSvg({
  city,
  slug,
  className,
}: {
  city?: string | null;
  slug?: string | null;
  className?: string;
}) {
  const normalized = `${city ?? ""} ${slug ?? ""}`.toLowerCase();
  const isHanoi =
    normalized.includes("hà nội") ||
    normalized.includes("ha noi") ||
    normalized.includes("-hn-") ||
    normalized.includes("hoàn kiếm");

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 160 110"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {isHanoi ? (
        <>
          <path d="M5 97h149M24 93h115M35 89h94M45 85h71M51 85V65h59v20M46 65h69l-6-6H52zM57 59V43h47v16M51 43h59l-8-6H59zM65 37V26h31v11M59 26q12-2 21-13 9 11 22 13H59M80 13V5m-3 5h6M46 61l-4-5m72 5 4-5M52 40l-5-6m62 6 5-6M62 25l-5-5m42 5 5-5M57 85V74a5 5 0 0 1 10 0v11M75 85V74a5 5 0 0 1 10 0v11M93 85V74a5 5 0 0 1 10 0v11M62 59v-8a4 4 0 0 1 8 0v8m6 0v-8a4 4 0 0 1 8 0v8m6 0v-8a4 4 0 0 1 8 0v8M71 36v-6h5v6m8 0v-6h5v6M12 101h36m18 0h37m10 0h32M27 105h51m12 0h33" />
          <path d="M12 84q-9-20 6-17-1-15 12-9 9 5 7 14 10 0 5 12M122 83q-6-14 3-14-1-13 9-14 10-2 12 13 14-2 9 16M21 74l6 6v10m0-10 5-6m103 15V72m-5 5 5 5 7-9" />
        </>
      ) : (
        <path d="M2 98h155M17 94h136M21 90V68h35m47 0h45v22M9 68l23-14h26m44 0h26l26 14M55 90V48h49v42M50 48h59L98 35H61zM58 35h43L80 16zM80 16V7m0 2 13 3-13 2M64 35v-6m31 6v-6M59 48v42m41-42v42M65 90V75q14-14 29 0v15M71 90V76h17v14M78 76v14M20 73h35m49 0h44M28 90V78h7v12m6 0V78h7v12m64 0V78h7v12m6 0V78h7v12m6 0V78h5v12M72 58a8 8 0 1 1 16 0 8 8 0 1 1-16 0M80 52v6l4 2M105 44V24h7v-8h5V4h2v12h5v8h5v30m-19-25v15m5-21v21m5-21v25m5-19v22M22 56V39h14v13m-10-9h5m-5 4h5M39 51V23l10 7v21M33 102h42m9 0h48" />
      )}
    </svg>
  );
}
