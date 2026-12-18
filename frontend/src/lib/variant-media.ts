import { getFallbackProductImage } from "@/lib/format";
import type {
  CartItemDto,
  CustomComponentOptionDto,
  ProductDetailDto,
  ProductSummaryDto,
  ProductVariantDetailDto,
  ProductVariantSwatchDto,
} from "@/lib/types";
import { resolveReadableBuildComponents } from "@/lib/custom-build-display";

export interface ResolvedVariantMedia {
  imageUrl: string;
  altText: string;
  isExactColorMatch: boolean;
  colorName: string;
}

export interface Studio2DGalleryItem {
  url: string;
  alt: string;
  label: string;
  isIllustration?: boolean;
}

/**
 * Chỉ gắn nhãn "Giá kit" cho sản phẩm thực sự bán dưới dạng kit lắp ráp (bàn phím barebone/kit).
 * Không gán "Giá kit" cho tai nghe, chuột, lót chuột hay giá đỡ laptop.
 */
export function isKitProduct(slug: string, shortDesc?: string | null): boolean {
  const s = (slug || "").toLowerCase();
  if (s === "gearvn-k75-pro") return true;
  if (shortDesc && /\bkit\s+bàn\s+phím/i.test(shortDesc)) return true;
  return false;
}

/**
 * Ảnh gốc theo mã biến thể / mã linh kiện vỏ dùng chung giữa Hero, Card, Chi tiết, Studio 2D và Giỏ hàng.
 */
const VARIANT_CODE_MEDIA: Record<
  string,
  Record<string, { url: string; alt: string; exact: boolean; colorName: string }>
> = {
  "gearvn-k75-pro": {
    "k75-obsidian": {
      url: "/images/products/gearvn-k75-pro/01-obsidian.webp",
      alt: "GEARVN K-75 CNC Obsidian Vermilion trên bề mặt travertine",
      exact: true,
      colorName: "Obsidian Vermilion",
    },
    "gvn-k75-obs": {
      url: "/images/products/gearvn-k75-pro/01-obsidian.webp",
      alt: "GEARVN K-75 CNC Obsidian Vermilion trên bề mặt travertine",
      exact: true,
      colorName: "Obsidian Vermilion",
    },
    "case-obsidian": {
      url: "/images/products/gearvn-k75-pro/01-obsidian.webp",
      alt: "GEARVN K-75 CNC vỏ Obsidian Đen Nhám",
      exact: true,
      colorName: "Obsidian CNC Đen Nhám",
    },
    "k75-ewhite": {
      url: "/images/products/gearvn-k75-pro/02-ewhite.webp",
      alt: "GEARVN K-75 CNC Alabaster E-White trắng sứ",
      exact: true,
      colorName: "Alabaster E-White",
    },
    "gvn-k75-ewh": {
      url: "/images/products/gearvn-k75-pro/02-ewhite.webp",
      alt: "GEARVN K-75 CNC Alabaster E-White trắng sứ",
      exact: true,
      colorName: "Alabaster E-White",
    },
    "case-ewhite": {
      url: "/images/products/gearvn-k75-pro/02-ewhite.webp",
      alt: "GEARVN K-75 CNC vỏ Alabaster E-White Sứ",
      exact: true,
      colorName: "Alabaster E-White Sứ",
    },
    "k75-titanium": {
      url: "/images/products/gearvn-k75-pro/03-titanium.webp",
      alt: "GEARVN K-75 CNC Raw Titanium Silver bạc thổi hạt",
      exact: true,
      colorName: "Raw Titanium Silver",
    },
    "gvn-k75-tit": {
      url: "/images/products/gearvn-k75-pro/03-titanium.webp",
      alt: "GEARVN K-75 CNC Raw Titanium Silver bạc thổi hạt",
      exact: true,
      colorName: "Raw Titanium Silver",
    },
    "case-titanium": {
      url: "/images/products/gearvn-k75-pro/03-titanium.webp",
      alt: "GEARVN K-75 CNC vỏ Raw Titanium Thổi Hạt",
      exact: true,
      colorName: "Raw Titanium Thổi Hạt",
    },
    "case-cobalt": {
      url: "/images/products/gearvn-k75-pro/01-obsidian.webp",
      alt: "Ảnh minh họa K-75 — màu đang chọn: Cobalt Nocturne Anodized",
      exact: false,
      colorName: "Cobalt Nocturne Anodized",
    },
    "case-pc": {
      url: "/images/products/gearvn-k75-pro/06-exploded-slate.webp",
      alt: "Ảnh minh họa K-75 — màu đang chọn: Polycarbonate Bán Trong Suốt",
      exact: false,
      colorName: "Polycarbonate Bán Trong Suốt",
    },
  },
  "gearvn-arc-01": {
    "obsidian-vermilion": {
      url: "/images/products/gearvn-arc-01/01-profile.webp",
      alt: "GEARVN ARC-01 Titanium Obsidian Vermilion",
      exact: true,
      colorName: "Obsidian Vermilion",
    },
    "gvn-arc01-obs": {
      url: "/images/products/gearvn-arc-01/01-profile.webp",
      alt: "GEARVN ARC-01 Titanium Obsidian Vermilion",
      exact: true,
      colorName: "Obsidian Vermilion",
    },
    "hp-m-obsidian": {
      url: "/images/products/gearvn-arc-01/01-profile.webp",
      alt: "GEARVN ARC-01 Titanium Phủ PVD Ám Khói",
      exact: true,
      colorName: "Titanium Phủ PVD Ám Khói",
    },
    "raw-titanium": {
      url: "/images/products/gearvn-arc-01/02-material.webp",
      alt: "GEARVN ARC-01 Raw Titanium Grade-5",
      exact: true,
      colorName: "Raw Titanium",
    },
    "gvn-arc01-raw": {
      url: "/images/products/gearvn-arc-01/02-material.webp",
      alt: "GEARVN ARC-01 Raw Titanium Grade-5",
      exact: true,
      colorName: "Raw Titanium",
    },
    "hp-m-raw": {
      url: "/images/products/gearvn-arc-01/02-material.webp",
      alt: "GEARVN ARC-01 Titanium Thổi Hạt Satin Nguyên Bản",
      exact: true,
      colorName: "Titanium Thổi Hạt Satin",
    },
    "cobalt-nocturne": {
      url: "/images/products/gearvn-arc-01/03-construction.webp",
      alt: "GEARVN ARC-01 Cobalt Nocturne",
      exact: true,
      colorName: "Cobalt Nocturne",
    },
    "gvn-arc01-cob": {
      url: "/images/products/gearvn-arc-01/03-construction.webp",
      alt: "GEARVN ARC-01 Cobalt Nocturne",
      exact: true,
      colorName: "Cobalt Nocturne",
    },
    "hp-m-carbon": {
      url: "/images/products/gearvn-arc-01/01-profile.webp",
      alt: "GEARVN ARC-01 PVD Carbon Đen Tuyệt Đối",
      exact: false,
      colorName: "PVD Carbon Đen Tuyệt Đối",
    },
    "sage-mineral": {
      url: "/images/products/gearvn-arc-01/05-case.webp",
      alt: "GEARVN ARC-01 Sage Mineral",
      exact: false,
      colorName: "Sage Mineral",
    },
    "hp-m-sage": {
      url: "/images/products/gearvn-arc-01/04-lifestyle.webp",
      alt: "Ảnh minh họa ARC-01 — màu đang chọn: Anodized Men Ngọc Bắc Âu",
      exact: false,
      colorName: "Anodized Men Ngọc Bắc Âu",
    },
  },
  "gearvn-m1-pro": {
    "m1-carbon": {
      url: "/images/products/gearvn-m1-pro/01-carbon.webp",
      alt: "GEARVN M1 Pro 8K Carbon Vermilion 49g",
      exact: true,
      colorName: "Carbon Vermilion",
    },
    "gvn-m1p-car": {
      url: "/images/products/gearvn-m1-pro/01-carbon.webp",
      alt: "GEARVN M1 Pro 8K Carbon Vermilion 49g",
      exact: true,
      colorName: "Carbon Vermilion",
    },
    "ms-s-carbon": {
      url: "/images/products/gearvn-m1-pro/01-carbon.webp",
      alt: "GEARVN M1 Pro 8K Đen Carbon UV Mờ",
      exact: true,
      colorName: "Đen Carbon UV Mờ",
    },
    "m1-chalk": {
      url: "/images/products/gearvn-m1-pro/02-chalk.webp",
      alt: "GEARVN M1 Pro 8K Chalk White",
      exact: true,
      colorName: "Chalk White",
    },
    "gvn-m1p-chk": {
      url: "/images/products/gearvn-m1-pro/02-chalk.webp",
      alt: "GEARVN M1 Pro 8K Chalk White",
      exact: true,
      colorName: "Chalk White",
    },
    "ms-s-chalk": {
      url: "/images/products/gearvn-m1-pro/02-chalk.webp",
      alt: "GEARVN M1 Pro 8K Trắng Phấn Chống Trơn",
      exact: true,
      colorName: "Trắng Phấn Chống Trơn",
    },
    "m1-cobalt": {
      url: "/images/products/gearvn-m1-pro/01-carbon.webp",
      alt: "Ảnh minh họa M1 Pro 8K — màu đang chọn: Nocturne Blue",
      exact: false,
      colorName: "Nocturne Blue",
    },
    "gvn-m1p-cob": {
      url: "/images/products/gearvn-m1-pro/01-carbon.webp",
      alt: "Ảnh minh họa M1 Pro 8K — màu đang chọn: Nocturne Blue",
      exact: false,
      colorName: "Nocturne Blue",
    },
    "ms-s-titanium": {
      url: "/images/products/gearvn-m1-pro/04-parts-carbon.webp",
      alt: "Ảnh minh họa M1 Pro 8K — màu đang chọn: Hợp Kim Magie Xám Titan",
      exact: false,
      colorName: "Hợp Kim Magie Xám Titan",
    },
    "ms-s-vermilion": {
      url: "/images/products/gearvn-m1-pro/05-scroll-macro.webp",
      alt: "Ảnh minh họa M1 Pro 8K — màu đang chọn: Đỏ Chu Sa Esports Edition",
      exact: false,
      colorName: "Đỏ Chu Sa Esports Edition",
    },
  },
  "gearvn-k65-he": {
    "k65-stealth": {
      url: "/images/products/gearvn-k65-he/01-stealth.webp",
      alt: "GEARVN K-65 Hall Effect Stealth Carbon",
      exact: true,
      colorName: "Stealth Carbon",
    },
    "gvn-k65-stl": {
      url: "/images/products/gearvn-k65-he/01-stealth.webp",
      alt: "GEARVN K-65 Hall Effect Stealth Carbon",
      exact: true,
      colorName: "Stealth Carbon",
    },
    "k65-case-stealth": {
      url: "/images/products/gearvn-k65-he/01-stealth.webp",
      alt: "GEARVN K-65 Hall Effect Stealth Carbon Đen Nhám",
      exact: true,
      colorName: "Stealth Carbon Đen Nhám",
    },
    "k65-frost": {
      url: "/images/products/gearvn-k65-he/02-frost.webp",
      alt: "GEARVN K-65 Hall Effect Frost Titanium",
      exact: true,
      colorName: "Frost Titanium",
    },
    "gvn-k65-frs": {
      url: "/images/products/gearvn-k65-he/02-frost.webp",
      alt: "GEARVN K-65 Hall Effect Frost Titanium",
      exact: true,
      colorName: "Frost Titanium",
    },
    "k65-case-frost": {
      url: "/images/products/gearvn-k65-he/02-frost.webp",
      alt: "GEARVN K-65 Hall Effect Frost Titanium Bạc Xước",
      exact: true,
      colorName: "Frost Titanium Bạc Xước",
    },
    "k65-case-vermilion": {
      url: "/images/products/gearvn-k65-he/01-stealth.webp",
      alt: "Ảnh minh họa K-65 HE — màu đang chọn: Signal Vermilion Esports",
      exact: false,
      colorName: "Signal Vermilion Esports",
    },
  },
  "gearvn-m2-ergo": {
    "m2-slate": {
      url: "/images/products/gearvn-m2-ergo/01-slate.webp",
      alt: "GEARVN M2 Ergo Pro Matte Slate",
      exact: true,
      colorName: "Matte Slate",
    },
    "m2-sage": {
      url: "/images/products/gearvn-m2-ergo/02-copper-wheel.webp",
      alt: "GEARVN M2 Ergo Pro Sage Mineral",
      exact: true,
      colorName: "Sage Mineral",
    },
  },
  "gearvn-pad-obsidian": {
    "pad-black": {
      url: "/images/products/gearvn-pad-obsidian/01-travertine.webp",
      alt: "Lót chuột GEARVN Obsidian Control XL Đen",
      exact: true,
      colorName: "Obsidian Đen",
    },
    "pad-vermilion": {
      url: "/images/products/gearvn-pad-obsidian/02-pair-m2.webp",
      alt: "Lót chuột GEARVN Obsidian Control XL Signal Red",
      exact: true,
      colorName: "Signal Red",
    },
  },
  "gearvn-pad-speed": {
    "glass-obsidian": {
      url: "/images/products/gearvn-pad-speed/01-travertine-corner.webp",
      alt: "Lót chuột Kính Glass Speed Smoked Black",
      exact: true,
      colorName: "Smoked Black Glass",
    },
    "glass-alabaster": {
      url: "/images/products/gearvn-pad-speed/02-light-glide.webp",
      alt: "Lót chuột Kính Glass Speed Frosted Alabaster",
      exact: true,
      colorName: "Frosted Alabaster",
    },
  },
  "gearvn-stand-cnc": {
    "stand-space": {
      url: "/images/products/gearvn-stand-cnc/01-six-level.webp",
      alt: "Giá đỡ Laptop Monolith CNC Space Obsidian",
      exact: true,
      colorName: "Space Obsidian",
    },
    "stand-silver": {
      url: "/images/products/gearvn-stand-cnc/02-angle-view.webp",
      alt: "Giá đỡ Laptop Monolith CNC Raw Silver",
      exact: true,
      colorName: "Raw Silver",
    },
  },
};

const STUDIO_SUPPORTING_GALLERY: Record<string, Studio2DGalleryItem[]> = {
  "gearvn-k75-pro": [
    {
      url: "/images/products/gearvn-k75-pro/04-detail-right.webp",
      alt: "Cận cảnh núm xoay CNC và cụm phím điều hướng K-75",
      label: "Chi tiết núm xoay",
    },
    {
      url: "/images/products/gearvn-k75-pro/05-switches.webp",
      alt: "Switch cơ học hot-swap 5-pin & stab cân wire",
      label: "Switch & Hot-swap",
    },
    {
      url: "/images/products/gearvn-k75-pro/06-exploded-slate.webp",
      alt: "Giải phẫu nội thất Gasket Mount K-75",
      label: "Cấu tạo tách lớp",
    },
  ],
  "gearvn-k65-he": [
    {
      url: "/images/products/gearvn-k65-he/03-detail-right.webp",
      alt: "Cận cảnh vát chamfer CNC K-65 HE",
      label: "Chi tiết khung CNC",
    },
    {
      url: "/images/products/gearvn-k65-he/05-switch-anatomy.webp",
      alt: "Giải phẫu switch từ tính Hall Effect",
      label: "Switch Hall Effect",
    },
    {
      url: "/images/products/gearvn-k65-he/06-exploded.webp",
      alt: "Cấu trúc Top Mount & PCB True 8K",
      label: "Cấu tạo tách lớp",
    },
  ],
  "gearvn-arc-01": [
    {
      url: "/images/products/gearvn-arc-01/02-material.webp",
      alt: "Vật liệu Titanium Grade-5 và da cừu Ý",
      label: "Vật liệu & đệm tai",
    },
    {
      url: "/images/products/gearvn-arc-01/03-construction.webp",
      alt: "Cấu trúc mô-đun ARC-01",
      label: "Cấu tạo mô-đun",
    },
    {
      url: "/images/products/gearvn-arc-01/04-lifestyle.webp",
      alt: "Không gian nghe kiểm âm ARC-01",
      label: "Góc thực tế",
    },
  ],
  "gearvn-m1-pro": [
    {
      url: "/images/products/gearvn-m1-pro/05-scroll-macro.webp",
      alt: "Cận cảnh con lăn CNC và encoder TTC Gold",
      label: "Con lăn & encoder",
    },
    {
      url: "/images/products/gearvn-m1-pro/03-bottom-macro.webp",
      alt: "Mặt đáy khoét giảm trọng lượng và cảm biến PAW3950",
      label: "Mặt đáy & cảm biến",
    },
    {
      url: "/images/products/gearvn-m1-pro/06-components-flatlay.webp",
      alt: "Tổ hợp linh kiện Esports M1 Pro 8K",
      label: "Tách lớp linh kiện",
    },
  ],
};

const SECONDARY_CARD_IMAGE: Record<string, string> = {
  "gearvn-k75-pro": "/images/products/gearvn-k75-pro/04-detail-right.webp",
  "gearvn-k65-he": "/images/products/gearvn-k65-he/05-switch-anatomy.webp",
  "gearvn-arc-01": "/images/products/gearvn-arc-01/02-material.webp",
  "gearvn-arc-studio": "/images/products/gearvn-arc-studio/03-planar-driver.webp",
  "gearvn-m1-pro": "/images/products/gearvn-m1-pro/05-scroll-macro.webp",
  "gearvn-m2-ergo": "/images/products/gearvn-m2-ergo/04-warm-sunlight.webp",
  "gearvn-pad-obsidian": "/images/products/gearvn-pad-obsidian/03-weave-macro.webp",
  "gearvn-pad-speed": "/images/products/gearvn-pad-speed/03-travertine-full.webp",
  "gearvn-stand-cnc": "/images/products/gearvn-stand-cnc/04-hinge-macro.webp",
  "gearvn-stand-fold": "/images/products/gearvn-stand-fold/02-laptop-on-stand.webp",
};

export function getSecondaryCardImage(product: ProductSummaryDto): string | null {
  if (product.imageUrls && product.imageUrls.length > 1) {
    const primary = getFallbackProductImage(product.slug, product.primaryImageUrl);
    const second = product.imageUrls.find((u) => u && u !== primary);
    if (second) return second;
  }
  return SECONDARY_CARD_IMAGE[product.slug.toLowerCase()] ?? null;
}

export function resolveVariantMediaByCode(
  productSlug: string,
  codeOrSku?: string | null,
  fallbackUrl?: string | null,
  fallbackColorName?: string,
): ResolvedVariantMedia {
  const slugKey = (productSlug || "").toLowerCase();
  const codeKey = (codeOrSku || "").trim().toLowerCase();
  const map = VARIANT_CODE_MEDIA[slugKey];

  if (map && codeKey && map[codeKey]) {
    const hit = map[codeKey];
    return {
      imageUrl: hit.url,
      altText: hit.alt,
      isExactColorMatch: hit.exact,
      colorName: fallbackColorName || hit.colorName,
    };
  }

  return {
    imageUrl: getFallbackProductImage(productSlug, fallbackUrl),
    altText: fallbackColorName ? `${productSlug} — ${fallbackColorName}` : productSlug,
    isExactColorMatch: true,
    colorName: fallbackColorName || "",
  };
}

/**
 * Tìm biến thể từ tham số ?variant= theo id, variantCode hoặc sku (không phân biệt hoa/thường).
 */
export function resolveVariantFromParam<
  T extends { id: string; variantCode: string; sku?: string },
>(variants: T[], param?: string | null): T | null {
  if (!param || variants.length === 0) return null;
  const target = param.trim().toLowerCase();
  return (
    variants.find(
      (v) =>
        v.id.toLowerCase() === target ||
        v.variantCode.toLowerCase() === target ||
        (v.sku ? v.sku.toLowerCase() === target : false),
    ) ?? null
  );
}

/**
 * Ánh xạ ảnh theo ID biến thể trên trang Chi tiết sản phẩm (ưu tiên variantId thật từ API,
 * sau đó đối chiếu mã biến thể, và báo rõ nếu phải dùng ảnh minh họa).
 */
export function resolveProductDetailMedia(
  product: ProductDetailDto,
  variant: ProductVariantDetailDto | null,
): ResolvedVariantMedia {
  const images = product.images ?? [];
  if (variant) {
    const exactById = images.find(
      (img) => img.variantId && img.variantId.toLowerCase() === variant.id.toLowerCase(),
    );
    if (exactById) {
      return {
        imageUrl: getFallbackProductImage(product.slug, exactById.url),
        altText: exactById.altText || `${product.name} — ${variant.name}`,
        isExactColorMatch: true,
        colorName: variant.name,
      };
    }

    const byCode = resolveVariantMediaByCode(
      product.slug,
      variant.variantCode || variant.sku,
      images[0]?.url,
      variant.name,
    );
    if (byCode.imageUrl) {
      return byCode;
    }

    return {
      imageUrl: getFallbackProductImage(product.slug, images[0]?.url),
      altText: `${product.name} — ${variant.name}`,
      isExactColorMatch: false,
      colorName: variant.name,
    };
  }

  return {
    imageUrl: getFallbackProductImage(product.slug, images[0]?.url),
    altText: images[0]?.altText || product.name,
    isExactColorMatch: true,
    colorName: "",
  };
}

/**
 * Ánh xạ ảnh sản phẩm theo swatch màu trên thẻ ProductCard / Hero.
 */
export function resolveSummaryVariantMedia(
  product: ProductSummaryDto,
  variant?: ProductVariantSwatchDto | null,
): ResolvedVariantMedia {
  if (!variant) {
    return {
      imageUrl: getFallbackProductImage(product.slug, product.primaryImageUrl),
      altText: product.name,
      isExactColorMatch: true,
      colorName: "",
    };
  }
  return resolveVariantMediaByCode(
    product.slug,
    variant.variantCode,
    product.primaryImageUrl,
    variant.name,
  );
}

/**
 * Gallery 2D đúng màu cho Studio 3D (dùng cả khi tải trước 2D và chế độ fallback khi WebGL lỗi/không khả dụng).
 */
export function resolveStudioPreviewMedia(
  productSlug: string,
  selectedOptionsByGroup: Record<string, CustomComponentOptionDto | undefined>,
): {
  primary: ResolvedVariantMedia;
  gallery: Studio2DGalleryItem[];
} {
  const finishOption =
    selectedOptionsByGroup.caseFinish ??
    selectedOptionsByGroup.metalFinish ??
    selectedOptionsByGroup.shellFinish;

  const primary = resolveVariantMediaByCode(
    productSlug,
    finishOption?.code,
    null,
    finishOption?.name,
  );

  const supporting = STUDIO_SUPPORTING_GALLERY[productSlug.toLowerCase()] ?? [];
  const gallery: Studio2DGalleryItem[] = [
    {
      url: primary.imageUrl,
      alt: primary.altText,
      label: primary.colorName || "Góc chính diện",
      isIllustration: !primary.isExactColorMatch,
    },
    ...supporting.filter((s) => s.url !== primary.imageUrl),
  ];

  return { primary, gallery };
}

/**
 * Ánh xạ ảnh đúng màu cho từng dòng sản phẩm trong CartDrawer và Checkout.
 */
export function resolveCartItemImage(item: CartItemDto): ResolvedVariantMedia {
  if (item.previewImageUrl?.trim()) {
    return {
      imageUrl: item.previewImageUrl.trim(),
      altText: item.variantName ? `${item.productName} — ${item.variantName}` : item.productName,
      isExactColorMatch: true,
      colorName: item.variantName || "",
    };
  }

  if (item.itemType === "CUSTOM_3D") {
    const resolved = resolveReadableBuildComponents({
      customComponents: item.customComponents,
      snapshotJson: item.customSnapshotJson,
    });
    const finishComp = resolved.components.find((c) =>
      ["caseFinish", "metalFinish", "shellFinish"].includes(c.groupKey),
    );
    if (finishComp) {
      return resolveVariantMediaByCode(
        item.productSlug,
        finishComp.componentCode,
        null,
        finishComp.componentName,
      );
    }
  }

  return resolveVariantMediaByCode(
    item.productSlug,
    item.skuOrBuildCode,
    null,
    item.variantName ?? undefined,
  );
}
