import type {
  BomLineDto,
  CalculatePriceResponse,
  CustomComponentGroupDto,
  CustomComponentOptionDto,
  CustomizerCatalogDto,
} from "@/lib/types";

export const FLAGSHIP_STUDIO_TABS = [
  { slug: "gearvn-k75-pro", shortLabel: "K-75 CNC", categoryLabel: "Bàn phím cơ 75%" },
  { slug: "gearvn-k65-he", shortLabel: "K-65 HE 65%", categoryLabel: "Phím Từ Tính 8K" },
  { slug: "gearvn-arc-01", shortLabel: "ARC-01 Titanium", categoryLabel: "Tai nghe kiểm âm" },
  { slug: "gearvn-m1-pro", shortLabel: "M1 Pro 8K", categoryLabel: "Chuột 49g Esports" },
] as const;

function opt(
  code: string,
  name: string,
  priceDelta: number,
  stockQty: number,
  swatchHex: string | null,
  pbrMaterialJson: string | null,
  soundProfile: string | null = null,
  compatibilityRulesJson: string | null = null,
): CustomComponentOptionDto {
  return {
    id: `offline-${code}`,
    code,
    name,
    priceDelta,
    stockQty,
    swatchHex,
    pbrMaterialJson,
    soundProfile,
    compatibilityRulesJson,
  };
}

function grp(
  productSlug: string,
  groupKey: string,
  label: string,
  selectionType: CustomComponentGroupDto["selectionType"],
  isRequired: boolean,
  sortOrder: number,
  options: CustomComponentOptionDto[],
): CustomComponentGroupDto {
  return {
    id: `offline-grp-${productSlug}-${groupKey}`,
    groupKey,
    label,
    selectionType,
    isRequired,
    sortOrder,
    options,
  };
}

export const OFFLINE_CUSTOMIZER_CATALOGS: Record<string, CustomizerCatalogDto> = {
  "gearvn-k75-pro": {
    productId: "offline-gearvn-k75-pro",
    productSlug: "gearvn-k75-pro",
    productName: "GEARVN K-75 CNC Custom",
    basePrice: 4_290_000,
    model3DType: "KEYBOARD_75",
    model3DUrl: null,
    groups: [
      grp("gearvn-k75-pro", "caseFinish", "01. Vỏ Case & Tạ Đáy CNC", "SINGLE", true, 1, [
        opt("case-obsidian", "Obsidian CNC Đen Nhám", 0, 18, "#232429", '{"metalness":0.85,"roughness":0.34,"weightHex":"#D84A2E"}'),
        opt("case-titanium", "Raw Titanium Thổi Hạt", 450_000, 10, "#B4B4AD", '{"metalness":0.94,"roughness":0.24,"weightHex":"#C89B6E"}'),
        opt("case-ewhite", "Alabaster E-White Sứ", 250_000, 9, "#EAE5DC", '{"metalness":0.12,"roughness":0.42,"weightHex":"#22242A"}'),
        opt("case-cobalt", "Cobalt Nocturne Anodized", 300_000, 7, "#283B52", '{"metalness":0.86,"roughness":0.28,"weightHex":"#5C8EC2"}'),
        opt(
          "case-pc",
          "Polycarbonate Bán Trong Suốt",
          350_000,
          5,
          "#8FA2B2",
          '{"metalness":0.08,"roughness":0.18,"opacity":0.72,"weightHex":"#D84A2E"}',
          null,
          '{"recommendedPlates":["plate-pc","plate-fr4"]}',
        ),
      ]),
      grp("gearvn-k75-pro", "plate", "02. Tấm Định Vị (Plate)", "SINGLE", true, 2, [
        opt("plate-fr4", "FR4 Đen Viền Vàng (Cân bằng)", 0, 25, "#1B1C20", '{"metalness":0.20,"roughness":0.55}', "balanced"),
        opt("plate-pc", "Polycarbonate (Âm trầm Thock)", 150_000, 19, "#C6CED6", '{"metalness":0.05,"roughness":0.25}', "thock"),
        opt(
          "plate-brass",
          "Đồng Thau Phay CNC (Đanh Clack)",
          390_000,
          11,
          "#C89B54",
          '{"metalness":0.92,"roughness":0.22}',
          "clack",
          '{"incompatibleWith":["case-pc"]}',
        ),
      ]),
      grp("gearvn-k75-pro", "switchType", "03. Bộ 82 Switch Cơ / Từ Tính", "SINGLE", true, 3, [
        opt("sw-oilking", "Gateron Oil King (Linear · Âm Thock)", 650_000, 24, "#18181B", '{"stemHex":"#232328"}', "thock"),
        opt("sw-panda", "Holy Panda V2 (Tactile · Đanh Rõ)", 720_000, 16, "#EDE7DD", '{"stemHex":"#EA5A3D"}', "clack"),
        opt("sw-cream", "KTT Strawberry V2 (Linear · Creamy)", 490_000, 30, "#F4C2C2", '{"stemHex":"#D84A2E"}', "creamy"),
        opt("sw-silent", "Gazzew Boba U4 (Silent · Văn phòng)", 790_000, 14, "#E3DFD8", '{"stemHex":"#7C9A82"}', "silent"),
      ]),
      grp("gearvn-k75-pro", "keycapAlpha", "04. Keycap Vùng Ký Tự (Alphas)", "SINGLE", true, 4, [
        opt("kc-a-chalk", "PBT Alabaster Trắng Ấm", 450_000, 22, "#E7E2D8", '{"material":"PBT Double-shot"}'),
        opt("kc-a-graphite", "PBT Graphite Than Chì", 450_000, 18, "#2A2C32", '{"material":"PBT Double-shot"}'),
        opt("kc-a-dolch", "GMK Dolch Xám Cổ Điển", 690_000, 12, "#5D6068", '{"material":"ABS Double-shot"}'),
        opt("kc-a-sage", "PBT Sage Khoáng Xanh", 550_000, 10, "#6E7B71", '{"material":"PBT Dye-sub"}'),
      ]),
      grp("gearvn-k75-pro", "keycapMod", "05. Keycap Phím Chức Năng (Modifiers)", "SINGLE", true, 5, [
        opt("kc-m-obsidian", "Obsidian Đen Mờ", 200_000, 25, "#18191D", '{"material":"PBT"}'),
        opt("kc-m-slate", "Slate Xám Xi Măng", 200_000, 20, "#444750", '{"material":"PBT"}'),
        opt("kc-m-navy", "Cobalt Đêm Sâu", 250_000, 15, "#1F2F46", '{"material":"PBT"}'),
        opt("kc-m-chalk", "Trắng Sứ Đồng Bộ", 220_000, 14, "#DFDBD1", '{"material":"PBT"}'),
      ]),
      grp("gearvn-k75-pro", "keycapAccent", "06. Keycap Điểm Nhấn & Chỉ Viền CNC", "SINGLE", true, 6, [
        opt("kc-ac-vermilion", "Đỏ Chu Sa GEARVN (Esc & Chỉ Viền CNC)", 150_000, 30, "#D84A2E", '{"material":"PBT"}'),
        opt("kc-ac-brass", "Vàng Đồng Cổ Brass", 220_000, 16, "#C89B6E", '{"material":"CNC Brass Artisan"}'),
        opt("kc-ac-cobalt", "Xanh Cobalt Thẫm", 150_000, 21, "#4D82B8", '{"material":"PBT"}'),
        opt("kc-ac-mono", "Đơn Sắc Tối Giản", 0, 35, "#2A2C32", '{"material":"PBT"}'),
      ]),
      grp("gearvn-k75-pro", "services", "07. Dịch Vụ Chế Tác Xưởng", "MULTI", false, 7, [
        opt("k75-srv-lube", "Lube Switch + Cân Wire Stab thủ công tại xưởng", 290_000, 999, "#C89B6E", '{"service":true}'),
        opt("k75-srv-engrave", "Khắc Laser Tên / Ký hiệu lên tạ đồng đáy", 180_000, 999, "#D84A2E", '{"service":true,"supportsText":true}'),
      ]),
    ],
  },

  "gearvn-arc-01": {
    productId: "offline-gearvn-arc-01",
    productSlug: "gearvn-arc-01",
    productName: "GEARVN ARC-01 Titanium",
    basePrice: 21_900_000,
    model3DType: "HEADPHONE_ARC",
    model3DUrl: null,
    groups: [
      grp("gearvn-arc-01", "metalFinish", "01. Hợp Kim Khung Titanium Grade-5", "SINGLE", true, 1, [
        opt("hp-m-obsidian", "Titanium Phủ PVD Ám Khói", 1_000_000, 8, "#4E4C49", '{"metalness":0.90,"roughness":0.25}'),
        opt("hp-m-raw", "Titanium Thổi Hạt Satin Nguyên Bản", 1_500_000, 5, "#B8B7B2", '{"metalness":0.94,"roughness":0.23}'),
        opt("hp-m-carbon", "PVD Carbon Đen Tuyệt Đối", 1_200_000, 6, "#23252A", '{"metalness":0.87,"roughness":0.33}'),
        opt("hp-m-sage", "Anodized Men Ngọc Bắc Âu", 1_600_000, 4, "#6E7B71", '{"metalness":0.88,"roughness":0.28}'),
      ]),
      grp("gearvn-arc-01", "waveguideRing", "02. Vòng Dẫn Âm Anodized", "SINGLE", true, 2, [
        opt("hp-r-vermilion", "Đỏ Chu Sa Signal Vermilion", 0, 12, "#D84A2E", '{"ringColor":"#d4522a"}'),
        opt("hp-r-champagne", "Đồng Thau Champagne", 350_000, 9, "#C89B6E", '{"ringColor":"#c89662"}'),
        opt("hp-r-cobalt", "Xanh Cobalt Mastering", 250_000, 10, "#4D82B8", '{"ringColor":"#3d73ab"}'),
      ]),
      grp("gearvn-arc-01", "earpadLeather", "03. Đệm Da Cừu Ý & Lưới Âm Học", "SINGLE", true, 3, [
        opt("hp-e-charcoal", "Da Cừu Than Chì (Âm trung lập)", 0, 15, "#1A1B1F", '{"leather":"sheepskin"}', "neutral"),
        opt("hp-e-espresso", "Da Cừu Nâu Espresso (Âm ấm dày)", 450_000, 8, "#4A372C", '{"leather":"sheepskin"}', "warm"),
        opt("hp-e-stone", "Da Cừu Sắc Đá Alcantara Hybrids", 550_000, 7, "#48494F", '{"leather":"alcantara-hybrid"}', "analytical"),
      ]),
      grp("gearvn-arc-01", "cableKit", "04. Bộ Cáp Tham Chiếu & Phụ Kiện", "SINGLE", true, 4, [
        opt("hp-c-std", "Cáp bện OFC 3.5mm + Jack 6.35mm", 0, 20, "#383A40", '{"connector":"3.5mm+6.35mm"}'),
        opt("hp-c-xlr", "Cáp Balanced 4-Pin XLR Mạ Bạc + 4.4mm", 1_690_000, 10, "#B4B4AE", '{"connector":"4-pin-XLR+4.4mm"}'),
      ]),
      grp("gearvn-arc-01", "services", "05. Dịch Vụ Khắc Laser Độc Bản", "TEXT_INPUT", false, 5, [
        opt("arc-srv-engrave", "Khắc Laser Tên Độc Bản lên gọng Titanium", 490_000, 999, "#D84A2E", '{"service":true,"supportsText":true}'),
      ]),
    ],
  },

  "gearvn-m1-pro": {
    productId: "offline-gearvn-m1-pro",
    productSlug: "gearvn-m1-pro",
    productName: "GEARVN M1 Pro 8K",
    basePrice: 2_690_000,
    model3DType: "MOUSE_PRO",
    model3DUrl: null,
    groups: [
      grp("gearvn-m1-pro", "shellFinish", "01. Lớp Phủ Vỏ Chuột 49g", "SINGLE", true, 1, [
        opt("ms-s-carbon", "Đen Carbon UV Mờ", 0, 25, "#1E1F24", '{"metalness":0.25,"roughness":0.45}'),
        opt("ms-s-chalk", "Trắng Phấn Chống Trơn", 150_000, 15, "#EAE5DC", '{"metalness":0.08,"roughness":0.38}'),
        opt("ms-s-titanium", "Hợp Kim Magie Xám Titan", 450_000, 9, "#8B8D92", '{"metalness":0.78,"roughness":0.28}'),
        opt("ms-s-vermilion", "Đỏ Chu Sa Esports Edition", 250_000, 11, "#B83C24", '{"metalness":0.20,"roughness":0.36}'),
      ]),
      grp("gearvn-m1-pro", "scrollWheel", "02. Con Lăn & Vòng Encoder", "SINGLE", true, 2, [
        opt("ms-w-vermilion", "Nhôm Đỏ Chu Sa", 100_000, 22, "#D84A2E", '{"material":"CNC Aluminum"}'),
        opt("ms-w-gold", "Đồng Champagne TTC Gold", 150_000, 14, "#C89B6E", '{"encoder":"TTC Gold"}'),
        opt("ms-w-cobalt", "Xanh Cobalt Đêm", 100_000, 18, "#4D82B8", '{"material":"CNC Aluminum"}'),
      ]),
      grp("gearvn-m1-pro", "sideButtons", "03. Cụm Nút Hông & Click", "SINGLE", true, 3, [
        opt("ms-b-dark", "Đen Mờ Đồng Bộ", 0, 30, "#141518", '{"switch":"Omron Optical"}'),
        opt("ms-b-accent", "Phối Màu Tương Phản", 90_000, 20, "#D84A2E", '{"switch":"Omron Optical"}'),
        opt("ms-b-silver", "Bạc Phay Xước", 120_000, 15, "#C2C4C8", '{"switch":"Omron Optical"}'),
      ]),
      grp("gearvn-m1-pro", "gripFeet", "04. Feet & Receiver 8000Hz", "SINGLE", true, 4, [
        opt("ms-f-ptfe", "Feet PTFE Nguyên Chất + 1K Dongle", 0, 40, "#EFECE6", '{"pollingRate":1000}'),
        opt("ms-f-8k", "Combo Receiver 8000Hz + Grip Tape", 390_000, 17, "#D84A2E", '{"pollingRate":8000}'),
        opt("ms-f-glass", "Feet Kính Aluminosilicate + 8K Dongle", 590_000, 10, "#4D82B8", '{"pollingRate":8000,"feet":"glass"}'),
      ]),
      grp("gearvn-m1-pro", "services", "05. Dịch Vụ Khắc Nickname", "TEXT_INPUT", false, 5, [
        opt("m1-srv-engrave", "Khắc Nickname In-game trên lưng chuột", 150_000, 999, "#D84A2E", '{"service":true,"supportsText":true}'),
      ]),
    ],
  },

  "gearvn-k65-he": {
    productId: "offline-gearvn-k65-he",
    productSlug: "gearvn-k65-he",
    productName: "GEARVN K-65 Hall Effect",
    basePrice: 3_490_000,
    model3DType: "KEYBOARD_65",
    model3DUrl: null,
    groups: [
      grp("gearvn-k65-he", "caseFinish", "01. Vỏ Case Nhôm CNC 65% Top-Mount", "SINGLE", true, 1, [
        opt("k65-case-stealth", "Stealth Carbon Đen Nhám", 0, 18, "#1A1B1F", '{"metalness":0.84,"roughness":0.30,"underglowHex":"#EA5A3D"}'),
        opt("k65-case-frost", "Frost Titanium Bạc Xước", 200_000, 10, "#9EA2A8", '{"metalness":0.90,"roughness":0.26,"underglowHex":"#4D82B8"}'),
        opt("k65-case-vermilion", "Signal Vermilion Esports", 350_000, 6, "#8C2819", '{"metalness":0.82,"roughness":0.28,"underglowHex":"#EA5A3D"}'),
      ]),
      grp("gearvn-k65-he", "plate", "02. Tấm Định Vị Từ Tính (Plate)", "SINGLE", true, 2, [
        opt("k65-plate-alu", "Nhôm Anodized CNC (Mặc định Top-Mount)", 0, 24, "#26282E", '{"metalness":0.86,"roughness":0.28}', "clack"),
        opt("k65-plate-cf", "Carbon Fiber 1.5mm Siêu Cứng 8K", 290_000, 15, "#141518", '{"metalness":0.35,"roughness":0.38}', "clack"),
        opt("k65-plate-fr4", "FR4 Vàng Đen Giảm Chấn", 180_000, 19, "#1E2024", '{"metalness":0.22,"roughness":0.52}', "creamy"),
      ]),
      grp("gearvn-k65-he", "switchType", "03. Bộ 68 Switch Nam Châm Hall Effect", "SINGLE", true, 3, [
        opt("k65-sw-jade", "Gateron Magnetic Jade Pro (0.1mm Rapid Trigger)", 0, 26, "#7DA88B", '{"stemHex":"#5D9C76"}', "clack"),
        opt("k65-sw-lekker", "Lekker L45 Tuyến Tính Siêu Nhẹ", 190_000, 20, "#D84A2E", '{"stemHex":"#EA5A3D"}', "creamy"),
        opt("k65-sw-amber", "Raptor HE Hall Effect Đậm Âm", 250_000, 14, "#C89B6E", '{"stemHex":"#C89B6E"}', "thock"),
      ]),
      grp("gearvn-k65-he", "keycapAlpha", "04. Keycap PBT Gaming 65%", "SINGLE", true, 4, [
        opt("k65-kc-carbon", "PBT Smoked Carbon Đen Khói", 0, 25, "#25272D", '{"material":"PBT Double-shot"}'),
        opt("k65-kc-chalk", "PBT Chalk Xám Trắng Tương Phản", 220_000, 17, "#DEDAD0", '{"material":"PBT Double-shot"}'),
        opt("k65-kc-cobalt", "PBT Cobalt Esports", 260_000, 12, "#2C4363", '{"material":"PBT Double-shot"}'),
      ]),
      grp("gearvn-k65-he", "keycapAccent", "05. Cụm Phím Điều Hướng & Esc HE", "SINGLE", true, 5, [
        opt("k65-ac-stealth", "Đơn Sắc Stealth + Chỉ Đồng CNC", 0, 35, "#25272D", '{"material":"PBT Monochrome","stripeHex":"#D08D5B"}'),
        opt("k65-ac-vermilion", "Đỏ Chu Sa Signal Vermilion", 0, 30, "#EA5A3D", '{"material":"PBT Accent"}'),
        opt("k65-ac-cobalt", "Xanh Cobalt Ice", 90_000, 20, "#4D82B8", '{"material":"PBT Accent"}'),
        opt("k65-ac-gold", "Vàng Champagne CNC", 180_000, 11, "#C89B6E", '{"material":"CNC Aluminum Artisan"}'),
      ]),
      grp("gearvn-k65-he", "services", "06. Hiệu Chuẩn Rapid Trigger & Khắc Tên", "MULTI", false, 6, [
        opt("k65-srv-calib", "Cân chỉnh Deadzone 0.1mm + Lube Stabilizer", 190_000, 999, "#C89B6E", '{"service":true}'),
        opt("k65-srv-engrave", "Khắc Laser Tên Tuyển Thủ mặt đáy", 180_000, 999, "#D84A2E", '{"service":true,"supportsText":true}'),
      ]),
    ],
  },
};

export function findOfflineCatalog(slug: string): CustomizerCatalogDto | null {
  return OFFLINE_CUSTOMIZER_CATALOGS[slug] ?? null;
}

export function getOfflineCatalog(slug: string): CustomizerCatalogDto {
  return OFFLINE_CUSTOMIZER_CATALOGS[slug] ?? OFFLINE_CUSTOMIZER_CATALOGS["gearvn-k75-pro"];
}

const DEFAULT_PREFERRED_CODES: Record<string, Record<string, string>> = {
  "gearvn-k75-pro": {
    caseFinish: "case-obsidian",
    keycapAlpha: "kc-a-graphite",
    keycapMod: "kc-m-obsidian",
    keycapAccent: "kc-ac-vermilion",
  },
  "gearvn-k65-he": {
    caseFinish: "k65-case-stealth",
    keycapAlpha: "k65-kc-carbon",
    keycapAccent: "k65-ac-stealth",
  },
  "gearvn-m1-pro": {
    shellFinish: "ms-s-carbon",
    scrollWheel: "ms-w-vermilion",
    sideButtons: "ms-b-dark",
    gripFeet: "ms-f-ptfe",
  },
};

export function getDefaultSelectedCodes(catalog: CustomizerCatalogDto): string[] {
  const defaults: string[] = [];
  const sortedGroups = [...catalog.groups].sort((a, b) => a.sortOrder - b.sortOrder);
  const preferredMap = DEFAULT_PREFERRED_CODES[catalog.productSlug] ?? {};

  for (const group of sortedGroups) {
    if (!group.isRequired || group.options.length === 0) continue;
    const preferredCode = preferredMap[group.groupKey];
    let preferred: CustomComponentOptionDto | undefined;
    if (preferredCode) {
      preferred = group.options.find((o) => o.code === preferredCode && o.stockQty > 0);
    }
    preferred ??=
      group.options.find((o) => o.priceDelta === 0 && o.stockQty > 0) ??
      group.options.find((o) => o.stockQty > 0) ??
      group.options[0];
    if (preferred) {
      defaults.push(preferred.code);
    }
  }
  return defaults;
}

export function parsePbrJson(raw?: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * Mirrors Backend CustomizerService.EvaluateConfiguration for 0ms client-side pricing & compatibility validation.
 */
export function evaluateConfigurationLocally(
  catalog: CustomizerCatalogDto,
  requestedCodes: string[],
  engravingText?: string | null,
): CalculatePriceResponse {
  const distinctCodes = Array.from(
    new Set(requestedCodes.map((c) => c.trim()).filter(Boolean)),
  );

  const byCode = new Map<
    string,
    { group: CustomComponentGroupDto; option: CustomComponentOptionDto }
  >();
  for (const group of catalog.groups) {
    for (const option of group.options) {
      byCode.set(option.code.toLowerCase(), { group, option });
    }
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  const selectedPairs: { group: CustomComponentGroupDto; option: CustomComponentOptionDto }[] = [];

  if (engravingText && engravingText.trim().length > 100) {
    errors.push("Nội dung khắc cá nhân hóa không được vượt quá 100 ký tự.");
  }

  for (const code of distinctCodes) {
    const found = byCode.get(code.toLowerCase());
    if (found) {
      selectedPairs.push(found);
    } else {
      errors.push(`Linh kiện '${code}' không thuộc cấu hình '${catalog.productSlug}'.`);
    }
  }

  const selectedByGroup = new Map<string, CustomComponentOptionDto[]>();
  for (const pair of selectedPairs) {
    const list = selectedByGroup.get(pair.group.groupKey) ?? [];
    list.push(pair.option);
    selectedByGroup.set(pair.group.groupKey, list);
  }

  const sortedGroups = [...catalog.groups].sort((a, b) => a.sortOrder - b.sortOrder);
  for (const group of sortedGroups) {
    const chosen = selectedByGroup.get(group.groupKey) ?? [];
    if (group.isRequired && chosen.length === 0) {
      errors.push(`Nhóm bắt buộc '${group.label}' chưa được chọn linh kiện.`);
    }
    if (group.selectionType.toUpperCase() === "SINGLE" && chosen.length > 1) {
      errors.push(`Nhóm '${group.label}' chỉ được chọn tối đa 1 linh kiện.`);
    }
  }

  const selectedMap = new Map<string, CustomComponentOptionDto>(
    selectedPairs.map((p) => [p.option.code.toLowerCase(), p.option]),
  );
  const selectedPlates = selectedPairs
    .filter((p) => p.group.groupKey.toLowerCase() === "plate")
    .map((p) => p.option.code.toLowerCase());
  const reportedPairs = new Set<string>();

  for (const { option } of selectedPairs) {
    if (!option.compatibilityRulesJson) continue;
    try {
      const rules = JSON.parse(option.compatibilityRulesJson) as {
        incompatibleWith?: string[];
        recommendedPlates?: string[];
      };

      if (Array.isArray(rules.incompatibleWith)) {
        for (const targetCode of rules.incompatibleWith) {
          const other = selectedMap.get(targetCode.trim().toLowerCase());
          if (!other) continue;
          const pairKey =
            option.code.toLowerCase() <= other.code.toLowerCase()
              ? `${option.code.toLowerCase()}|${other.code.toLowerCase()}`
              : `${other.code.toLowerCase()}|${option.code.toLowerCase()}`;
          if (!reportedPairs.has(pairKey)) {
            reportedPairs.add(pairKey);
            errors.push(
              `Linh kiện '${option.name}' (${option.code}) không tương thích với '${other.name}' (${other.code}).`,
            );
          }
        }
      }

      if (Array.isArray(rules.recommendedPlates) && selectedPlates.length > 0) {
        const recLower = rules.recommendedPlates.map((p) => p.trim().toLowerCase());
        const matched = selectedPlates.some((sp) => recLower.includes(sp));
        if (!matched) {
          warnings.push(
            `'${option.name}' hoạt động tối ưu hơn khi đi cùng plate: ${rules.recommendedPlates.join(", ")}.`,
          );
        }
      }
    } catch {
      // Ignore invalid rule JSON
    }
  }

  const orderedPairs = [...selectedPairs].sort(
    (a, b) => a.group.sortOrder - b.group.sortOrder || a.option.name.localeCompare(b.option.name),
  );

  const bomItems: BomLineDto[] = orderedPairs.map(({ group, option }) => ({
    groupKey: group.groupKey,
    groupLabel: group.label,
    componentCode: option.code,
    componentName: option.name,
    priceDelta: option.priceDelta,
    stockQty: option.stockQty,
    soundProfile: option.soundProfile ?? null,
  }));

  const componentsTotal = bomItems.reduce((sum, item) => sum + item.priceDelta, 0);
  const outOfStockCodes = orderedPairs
    .filter(({ option }) => option.stockQty <= 0)
    .map(({ option }) => option.code);
  const maxBuildableQty =
    orderedPairs.length > 0
      ? Math.min(...orderedPairs.map(({ option }) => Math.max(0, option.stockQty)))
      : 0;
  const soundSummary = orderedPairs
    .map(({ option }) => option.soundProfile)
    .filter(Boolean)
    .join(" + ");

  return {
    productSlug: catalog.productSlug,
    basePrice: catalog.basePrice,
    componentsTotal,
    totalPrice: catalog.basePrice + componentsTotal,
    isValid: errors.length === 0,
    isInStock: outOfStockCodes.length === 0,
    maxBuildableQty,
    soundProfileSummary: soundSummary || null,
    bomItems,
    compatibilityErrors: errors,
    outOfStockCodes,
    warnings,
  };
}
