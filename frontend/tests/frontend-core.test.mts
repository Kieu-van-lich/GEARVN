import assert from "node:assert/strict";
import test from "node:test";
import {
  compactCodeSearch,
  matchesProductSearch,
  normalizeViSearch,
} from "@/lib/search-normalize";
import {
  isKitProduct,
  resolveProductDetailMedia,
  resolveStudioPreviewMedia,
  resolveVariantFromParam,
  resolveVariantMediaByCode,
} from "@/lib/variant-media";
import { formatVnd } from "@/lib/format";
import {
  applyDistrictChangeCascade,
  applyProvinceChangeCascade,
  searchVnDistricts,
  searchVnProvinces,
  validateShippingAddressFields,
} from "@/lib/vn-addresses";
import {
  getBookingStatusInfo,
  getOrderStatusInfo,
  getPaymentStatusInfo,
  getStationDisplayLabels,
} from "@/lib/status-labels";
import { getOfflineCatalog } from "@/components/studio/offline-catalog";
import {
  buildOfflineStudioPreview,
  verifyBuildPreservesLocks,
} from "@/components/studio/offline-build-optimizer";
import type {
  CustomComponentOptionDto,
  ProductDetailDto,
  ProductSummaryDto,
} from "@/lib/types";

const SAMPLE_PRODUCTS: ProductSummaryDto[] = [
  {
    id: "p-k75",
    categoryName: "Bàn Phím Cơ",
    categorySlug: "ban-phim-co",
    slug: "gearvn-k75-pro",
    name: "GEARVN K-75 CNC Custom",
    brand: "GEARVN Atelier",
    basePrice: 1072500,
    shortDesc: "Kit bàn phím cơ CNC 75% Gasket Mount, hỗ trợ hot-swap.",
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "KEYBOARD",
    primaryImageUrl: "/images/products/gearvn-k75-pro/01-obsidian.webp",
    specsJson: JSON.stringify({ layout: "75%", hotSwap: "5-pin" }),
    totalStockQty: 29,
    averageRating: 4.9,
    reviewCount: 24,
    variants: [
      {
        id: "v-k75-obs",
        variantCode: "k75-obsidian",
        name: "Obsidian Vermilion",
        swatchPrimary: "#18181D",
        effectivePrice: 1072500,
        stockQty: 14,
      },
      {
        id: "v-k75-ewh",
        variantCode: "k75-ewhite",
        name: "Alabaster E-White",
        swatchPrimary: "#ECECE8",
        effectivePrice: 1122500,
        stockQty: 9,
      },
      {
        id: "v-k75-tit",
        variantCode: "k75-titanium",
        name: "Raw Titanium Silver",
        swatchPrimary: "#A4A9B0",
        effectivePrice: 1147500,
        stockQty: 6,
      },
    ],
  },
  {
    id: "p-k65",
    categoryName: "Bàn Phím Cơ",
    categorySlug: "ban-phim-co",
    slug: "gearvn-k65-he",
    name: "GEARVN K-65 Hall Effect",
    brand: "GEARVN Atelier",
    basePrice: 1647500,
    shortDesc: "Bàn phím cơ từ tính Rapid Trigger 0.1mm, 8000Hz.",
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "KEYBOARD",
    primaryImageUrl: "/images/products/gearvn-k65-he/01-stealth.webp",
    totalStockQty: 12,
    averageRating: 4.8,
    reviewCount: 15,
    variants: [],
  },
  {
    id: "p-arc01",
    categoryName: "Tai Nghe Hi-Fi",
    categorySlug: "tai-nghe",
    slug: "gearvn-arc-01",
    name: "GEARVN ARC-01 Titanium",
    brand: "GEARVN Atelier",
    basePrice: 1497500,
    shortDesc: "Tai nghe không dây Titanium Grade-5, driver Beryllium 50mm.",
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "HEADPHONE",
    primaryImageUrl: "/images/products/gearvn-arc-01/01-profile.webp",
    totalStockQty: 18,
    averageRating: 4.9,
    reviewCount: 31,
    variants: [],
  },
  {
    id: "p-m1",
    categoryName: "Chuột Gaming",
    categorySlug: "chuot-gaming",
    slug: "gearvn-m1-pro",
    name: "GEARVN M1 Pro 8K",
    brand: "GEARVN Atelier",
    basePrice: 672500,
    shortDesc: "Chuột gaming siêu nhẹ 49g, cảm biến PAW3950, 8000Hz.",
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "MOUSE",
    primaryImageUrl: "/images/products/gearvn-m1-pro/01-carbon.webp",
    totalStockQty: 20,
    averageRating: 4.9,
    reviewCount: 19,
    variants: [],
  },
  {
    id: "p-pad",
    categoryName: "Lót Chuột",
    categorySlug: "lot-chuot",
    slug: "gearvn-pad-obsidian",
    name: "GEARVN Pad Obsidian Control",
    brand: "GEARVN Atelier",
    basePrice: 222500,
    shortDesc: "Lót chuột đế Poron chống trượt độ bám kiểm soát.",
    isCustomizable3D: false,
    isExperienceable: false,
    model3DType: "NONE",
    primaryImageUrl: "/images/products/gearvn-pad-obsidian/01-travertine.webp",
    totalStockQty: 40,
    averageRating: 4.7,
    reviewCount: 11,
    variants: [],
  },
];

test("normalizeViSearch strips Vietnamese diacritics, đ/Đ, and punctuation", () => {
  assert.equal(normalizeViSearch("Bàn phím cơ"), "ban phim co");
  assert.equal(normalizeViSearch("Đế Poron chống trượt"), "de poron chong truot");
  assert.equal(normalizeViSearch("  K-75  "), "k 75");
  assert.equal(compactCodeSearch("K-75"), "k75");
  assert.equal(compactCodeSearch("ARC-01"), "arc01");
});

test("matchesProductSearch returns identical results for 'ban phim' and 'bàn phím'", () => {
  const noAccent = SAMPLE_PRODUCTS.filter((p) => matchesProductSearch(p, "ban phim")).map(
    (p) => p.slug,
  );
  const withAccent = SAMPLE_PRODUCTS.filter((p) => matchesProductSearch(p, "bàn phím")).map(
    (p) => p.slug,
  );
  assert.deepEqual(noAccent, ["gearvn-k75-pro", "gearvn-k65-he"]);
  assert.deepEqual(noAccent, withAccent);
});

test("matchesProductSearch matches hyphenless model codes (K75 == K-75, ARC01 == ARC-01) and đ/d", () => {
  const k75Compact = SAMPLE_PRODUCTS.filter((p) => matchesProductSearch(p, "K75")).map(
    (p) => p.slug,
  );
  const k75Hyphen = SAMPLE_PRODUCTS.filter((p) => matchesProductSearch(p, "K-75")).map(
    (p) => p.slug,
  );
  assert.deepEqual(k75Compact, ["gearvn-k75-pro"]);
  assert.deepEqual(k75Compact, k75Hyphen);

  const poronDe = SAMPLE_PRODUCTS.filter((p) => matchesProductSearch(p, "de poron")).map(
    (p) => p.slug,
  );
  assert.deepEqual(poronDe, ["gearvn-pad-obsidian"]);
});

test("isKitProduct labels only barebone keyboard kits as kit products", () => {
  assert.equal(isKitProduct("gearvn-k75-pro", "Kit bàn phím cơ CNC 75%"), true);
  assert.equal(isKitProduct("gearvn-arc-01", "Tai nghe Titanium"), false);
  assert.equal(isKitProduct("gearvn-m1-pro", "Chuột gaming 49g"), false);
  assert.equal(isKitProduct("gearvn-pad-obsidian", "Lót chuột đế Poron"), false);
});

test("variant resolution supports ID, variantCode, and SKU with exact color photo matching", () => {
  const detail: ProductDetailDto = {
    id: "p-k75",
    name: "GEARVN K-75 CNC Custom",
    slug: "gearvn-k75-pro",
    brand: "GEARVN Atelier",
    categorySlug: "ban-phim-co",
    categoryName: "Bàn Phím Cơ",
    basePrice: 1072500,
    shortDesc: "Kit bàn phím cơ CNC 75% Gasket Mount",
    descriptionMd: "CNC 6063",
    isCustomizable3D: true,
    isExperienceable: true,
    model3DType: "KEYBOARD",
    averageRating: 4.9,
    reviewCount: 24,
    images: [
      { id: "m1", variantId: "v-k75-obs", url: "/images/products/gearvn-k75-pro/01-obsidian.webp", altText: "Obsidian", isPrimary: true, sortOrder: 1 },
      { id: "m2", variantId: "v-k75-ewh", url: "/images/products/gearvn-k75-pro/02-ewhite.webp", altText: "E-White", isPrimary: false, sortOrder: 2 },
      { id: "m3", variantId: "v-k75-tit", url: "/images/products/gearvn-k75-pro/03-titanium.webp", altText: "Raw Titanium", isPrimary: false, sortOrder: 3 },
    ],
    variants: [
      { id: "v-k75-obs", variantCode: "k75-obsidian", sku: "GVN-K75-OBS", name: "Obsidian Vermilion", swatchPrimary: "#18181D", effectivePrice: 1072500, stockQty: 14 },
      { id: "v-k75-ewh", variantCode: "k75-ewhite", sku: "GVN-K75-EWH", name: "Alabaster E-White", swatchPrimary: "#ECECE8", effectivePrice: 1122500, stockQty: 9 },
      { id: "v-k75-tit", variantCode: "k75-titanium", sku: "GVN-K75-TIT", name: "Raw Titanium Silver", swatchPrimary: "#A4A9B0", effectivePrice: 1147500, stockQty: 6 },
    ],
    reviews: [],
  };

  assert.equal(resolveVariantFromParam(detail.variants, "k75-titanium")?.sku, "GVN-K75-TIT");
  assert.equal(resolveVariantFromParam(detail.variants, "GVN-K75-EWH")?.variantCode, "k75-ewhite");
  assert.equal(resolveVariantFromParam(detail.variants, "v-k75-obs")?.variantCode, "k75-obsidian");

  const titVariant = detail.variants[2];
  const titMedia = resolveProductDetailMedia(detail, titVariant);
  assert.equal(titMedia.imageUrl, "/images/products/gearvn-k75-pro/03-titanium.webp");
  assert.equal(titMedia.isExactColorMatch, true);

  // M1 Pro Nocturne Blue lacks dedicated color render -> must flag illustration cleanly
  const m1Cobalt = resolveVariantMediaByCode("gearvn-m1-pro", "m1-cobalt");
  assert.equal(m1Cobalt.isExactColorMatch, false);

  // Studio 2D preview reacts to case finish option
  const caseTitanium: CustomComponentOptionDto = {
    id: "opt-tit",
    code: "case-titanium",
    name: "Raw Titanium Thổi Hạt",
    priceDelta: 450000,
    stockQty: 8,
  };
  const casePc: CustomComponentOptionDto = {
    id: "opt-pc",
    code: "case-pc",
    name: "Polycarbonate Khói Mờ",
    priceDelta: 150000,
    stockQty: 10,
  };

  const studioTit = resolveStudioPreviewMedia("gearvn-k75-pro", { caseFinish: caseTitanium });
  assert.equal(studioTit.primary.imageUrl, "/images/products/gearvn-k75-pro/03-titanium.webp");
  assert.equal(studioTit.primary.isExactColorMatch, true);
  assert.ok(studioTit.gallery.length >= 2);

  const studioPc = resolveStudioPreviewMedia("gearvn-k75-pro", { caseFinish: casePc });
  assert.equal(studioPc.primary.isExactColorMatch, false);
});

test("formatVnd uses vi-VN grouping and non-breaking space before ₫", () => {
  assert.equal(formatVnd(1147500), "1.147.500\u00A0₫");
  assert.equal(formatVnd(0), "0\u00A0₫");
});

test("Vietnamese status & showroom station labels are natural and free of raw English codes", () => {
  assert.equal(getStationDisplayLabels("KEYBOARD_LAB", "Keyboard & Switch Lab").primary, "Thử bàn phím");
  assert.equal(getStationDisplayLabels("MOUSE_ARENA", "FPS Mouse Arena").primary, "Thử chuột");
  assert.equal(getStationDisplayLabels("ACOUSTIC_ROOM", "Acoustic Listening Room").primary, "Thử tai nghe");

  assert.equal(getOrderStatusInfo("BUILDING_CUSTOM").label, "Đang lắp ráp Custom");
  assert.equal(getPaymentStatusInfo("PAID").label, "Đã thanh toán");
  assert.equal(getPaymentStatusInfo("EXPIRED").label, "Quá hạn thanh toán");
  assert.equal(getBookingStatusInfo("CONFIRMED").label, "Đã xác nhận");
});

test("Studio 3D offline solver enforces locked components, incompatible locks, and real BOM budgets", () => {
  // BUG 09: K-75 + Clack + 3M
  const k75Catalog = getOfflineCatalog("gearvn-k75-pro");
  const k75Res = buildOfflineStudioPreview(k75Catalog, {
    budgetVnd: 3_000_000,
    optimizationMode: "balanced",
    soundPreference: "Clack",
  });
  assert.equal(k75Res.status, "ok");
  assert.equal(k75Res.isFallback, true);
  assert.ok(k75Res.builds.length >= 1);
  for (const b of k75Res.builds) {
    assert.ok(b.configurationTotal <= 3_000_000);
    assert.ok(b.configurationTotal >= k75Catalog.basePrice);
  }

  // BUG 10: K-65 + k65-case-frost locked + Creamy preserves k65-case-frost in every build
  const k65Catalog = getOfflineCatalog("gearvn-k65-he");
  const k65Locked = buildOfflineStudioPreview(k65Catalog, {
    budgetVnd: 4_000_000,
    optimizationMode: "balanced",
    soundPreference: "Creamy",
    lockedCodes: ["k65-case-frost"],
  });
  assert.equal(k65Locked.status, "ok");
  assert.ok(k65Locked.builds.length >= 1);
  for (const b of k65Locked.builds) {
    assert.ok(b.componentCodes.includes("k65-case-frost"));
  }

  // BUG 10 incompatible locks: case-pc + plate-brass on K-75
  const k75Conflict = buildOfflineStudioPreview(k75Catalog, {
    budgetVnd: 6_000_000,
    optimizationMode: "balanced",
    lockedCodes: ["case-pc", "plate-brass"],
  });
  assert.equal(k75Conflict.status, "incompatible_locks");
  assert.equal(k75Conflict.builds.length, 0);
  assert.ok(k75Conflict.conflictingComponentCodes?.includes("case-pc"));
  assert.ok(k75Conflict.conflictingComponentCodes?.includes("plate-brass"));

  // Pre-apply verification catches tampered builds dropping locked parts
  const lockCheckBad = verifyBuildPreservesLocks(
    k65Catalog,
    ["k65-case-stealth", "k65-sw-magnetic-amber"],
    ["k65-case-frost"],
  );
  assert.equal(lockCheckBad.ok, false);

  // BUG 11: ARC-01 + 6M returns valid balanced build and minRequiredBudget >= basePrice
  const arc01Catalog = getOfflineCatalog("gearvn-arc-01");
  const arc01Res = buildOfflineStudioPreview(arc01Catalog, {
    budgetVnd: 6_000_000,
    optimizationMode: "balanced",
    soundPreference: "Clack",
  });
  assert.equal(arc01Res.status, "ok");
  assert.ok(arc01Res.builds.length >= 1);
  assert.ok((arc01Res.minRequiredBudget ?? 0) >= arc01Catalog.basePrice);
  assert.ok(arc01Res.builds[0].configurationTotal <= 6_000_000);
});

test("Vietnam address helper supports accent-insensitive search, cascade reset, and cross-province validation", () => {
  const provinces = searchVnProvinces("ho chi minh");
  assert.ok(provinces.includes("TP. Hồ Chí Minh"));
  const districts = searchVnDistricts("Hà Nội", "hoan kiem");
  assert.deepEqual(districts, ["Quận Hoàn Kiếm"]);

  const initial = {
    receiverName: "Nguyen Van A",
    phone: "0901234567",
    provinceCity: "Hà Nội",
    district: "Quận Hoàn Kiếm",
    ward: "Phường Hàng Bài",
    streetDetail: "12 Hàng Bài",
  };
  const afterProvChange = applyProvinceChangeCascade(initial, "TP. Hồ Chí Minh");
  assert.equal(afterProvChange.provinceCity, "TP. Hồ Chí Minh");
  assert.equal(afterProvChange.district, "");
  assert.equal(afterProvChange.ward, "");

  const afterDistSelected = { ...afterProvChange, district: "Quận 1", ward: "Phường Bến Nghé" };
  const afterDistChange = applyDistrictChangeCascade(afterDistSelected, "Quận 3");
  assert.equal(afterDistChange.district, "Quận 3");
  assert.equal(afterDistChange.ward, "");

  const mismatchErrors = validateShippingAddressFields({
    ...initial,
    provinceCity: "TP. Hồ Chí Minh",
    district: "Quận Hoàn Kiếm",
    ward: "Phường Hàng Bài",
  });
  assert.ok(Boolean(mismatchErrors.district));
});
