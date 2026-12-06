export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString("vi-VN")} ₫`;
}

export function formatBookingDateVi(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatBookingDateTimeVi(isoDate: string, timeSlot: string): string {
  const cleanTime = timeSlot.trim().slice(0, 5);
  return `${cleanTime}, ${formatBookingDateVi(isoDate)}`;
}

export const SPEC_LABELS: Record<string, string> = {
  layout: "Layout",
  switchType: "Switch",
  mount: "Cấu trúc",
  connection: "Kết nối",
  weightG: "Trọng lượng",
  weightClass: "Phân khúc nặng",
  pollingRate: "Polling Rate",
  gripShape: "Dáng cầm",
  acousticType: "Âm học",
  driverType: "Driver",
  surface: "Bề mặt",
  material: "Chất liệu",
  size: "Kích thước",
  angle: "Góc nghiêng",
  caseMaterial: "Vật liệu vỏ",
  hotSwap: "Hot-swap",
  battery: "Pin",
  sensor: "Cảm biến",
  mainSwitch: "Switch chính",
  impedance: "Trở kháng",
  frequencyResponse: "Dải tần",
  earpads: "Đệm tai",
};

export function getSpecLabel(key: string): string {
  return SPEC_LABELS[key] ?? key;
}

export function formatSpecLabel(key: string): string {
  return getSpecLabel(key);
}

export function slugifyVi(input: string): string {
  return input
    .trim()
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getFallbackProductImage(slug: string, primaryImageUrl?: string | null): string {
  const cleanedUrl = primaryImageUrl?.trim();
  if (
    cleanedUrl &&
    (cleanedUrl.startsWith("http://") ||
      cleanedUrl.startsWith("https://") ||
      cleanedUrl.startsWith("/"))
  ) {
    return cleanedUrl;
  }
  if (slug.includes("k75")) {
    return "/images/products/gearvn-k75-pro/01-obsidian.webp";
  }
  if (slug.includes("k65")) {
    return "/images/products/gearvn-k65-he/01-stealth.webp";
  }
  if (slug.includes("arc-studio")) {
    return "/images/products/gearvn-arc-studio/01-travertine.webp";
  }
  if (slug.includes("arc")) {
    return "/images/products/gearvn-arc-01/01-profile.webp";
  }
  if (slug.includes("m1")) {
    return "/images/products/gearvn-m1-pro/01-carbon.webp";
  }
  if (slug.includes("m2")) {
    return "/images/products/gearvn-m2-ergo/01-slate.webp";
  }
  if (slug.includes("pad-speed") || slug.includes("pad-glass")) {
    return "/images/products/gearvn-pad-speed/01-travertine-corner.webp";
  }
  if (slug.includes("pad") || slug.includes("lot")) {
    return "/images/products/gearvn-pad-obsidian/01-travertine.webp";
  }
  if (slug.includes("stand-fold") || slug.includes("stand-slim")) {
    return "/images/products/gearvn-stand-fold/01-dual-fan-hero.webp";
  }
  if (slug.includes("stand") || slug.includes("gia")) {
    return "/images/products/gearvn-stand-cnc/01-six-level.webp";
  }
  return "/images/products/placeholder-gear.svg";
}

export function parseSpecsRecord(specsJson?: string | null): Record<string, string> {
  if (!specsJson) return {};
  try {
    const parsed = JSON.parse(specsJson) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === null || v === undefined) continue;
      out[k] = k === "weightG" && typeof v === "number" ? `${v}g` : String(v);
    }
    return out;
  } catch {
    return {};
  }
}
