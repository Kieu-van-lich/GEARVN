"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CameraPreset } from "@/components/studio/Studio3DCanvas";
import {
  evaluateConfigurationLocally,
  findOfflineCatalog,
  FLAGSHIP_STUDIO_TABS,
  getDefaultSelectedCodes,
  parsePbrJson,
} from "@/components/studio/offline-catalog";
import {
  disposeSoundEngine,
  normalizeSoundProfile,
  playSwitchCadence,
  playSwitchSound,
} from "@/components/studio/sound-engine";
import { apiFetch } from "@/lib/api-client";
import { formatVnd, getFallbackProductImage } from "@/lib/format";
import type {
  CalculatePriceRequest,
  CalculatePriceResponse,
  CustomComponentGroupDto,
  CustomComponentOptionDto,
  CustomizerCatalogDto,
  GearRecommendRequest,
  GearRecommendResponse,
  SaveConfigurationRequest,
  SavedConfigurationDto,
} from "@/lib/types";
import { useCartStore } from "@/stores/cart-store";

const Studio3DCanvas = dynamic(
  () => import("@/components/studio/Studio3DCanvas").then((mod) => mod.Studio3DCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] w-full items-center justify-center rounded-2xl border border-white/10 bg-[#111115] sm:h-[460px] lg:h-[580px]">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-[#D84A2E]" />
          <p className="font-mono-tech text-xs text-[#9E9A91]">
            Đang nạp mô hình 3D Atelier...
          </p>
        </div>
      </div>
    ),
  },
);

const CURATED_AI_FALLBACKS: Record<
  string,
  Record<string, { codes: string[]; reason: string }>
> = {
  "gearvn-k75-pro": {
    thock: {
      codes: ["case-obsidian", "plate-pc", "sw-oilking", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion", "k75-srv-lube"],
      reason: "AI Đề xuất (Thock): Polycarbonate plate kết hợp Gateron Oil King và dịch vụ Lube + cân Stab tại xưởng cho âm trầm sâu gọn.",
    },
    clack: {
      codes: ["case-titanium", "plate-brass", "sw-panda", "kc-a-dolch", "kc-m-slate", "kc-ac-brass"],
      reason: "AI Đề xuất (Clack): Vỏ Raw Titanium phối tạ & plate đồng thau CNC cùng Holy Panda V2 cho âm phản hồi đanh rõ.",
    },
    creamy: {
      codes: ["case-ewhite", "plate-fr4", "sw-cream", "kc-a-chalk", "kc-m-navy", "kc-ac-vermilion"],
      reason: "AI Đề xuất (Creamy): Plate FR4 + KTT Strawberry V2 mang lại cảm giác gõ êm mượt, cân bằng lực nhấn.",
    },
    silent: {
      codes: ["case-cobalt", "plate-pc", "sw-silent", "kc-a-graphite", "kc-m-slate", "kc-ac-cobalt"],
      reason: "AI Đề xuất (Silent): Plate PC kết hợp Gazzew Boba U4 triệt tiêu tiếng ồn tối đa cho môi trường làm việc yên tĩnh.",
    },
  },
  "gearvn-arc-01": {
    thock: {
      codes: ["hp-m-raw", "hp-r-champagne", "hp-e-espresso", "hp-c-xlr"],
      reason: "AI Đề xuất Audiophile: Khung Titanium Thổi Hạt nguyên bản + đệm da cừu Espresso và cáp Balanced 4-Pin XLR cho dải trung ấm giàu chi tiết.",
    },
  },
  "gearvn-m1-pro": {
    thock: {
      codes: ["ms-s-titanium", "ms-w-vermilion", "ms-b-accent", "ms-f-8k"],
      reason: "AI Đề xuất Esports 8K: Vỏ hợp kim magie 49g + Combo Receiver 8000Hz & Grip Tape tối ưu tốc độ phản hồi FPS.",
    },
  },
  "gearvn-k65-he": {
    thock: {
      codes: ["k65-case-stealth", "k65-plate-fr4", "k65-sw-amber", "k65-kc-carbon", "k65-ac-gold", "k65-srv-calib"],
      reason: "AI Đề xuất (Thock HE): Raptor HE Hall Effect kết hợp plate FR4 và hiệu chuẩn Rapid Trigger 0.1mm cho âm trầm chắc tay.",
    },
    clack: {
      codes: ["k65-case-frost", "k65-plate-cf", "k65-sw-jade", "k65-kc-chalk", "k65-ac-cobalt", "k65-srv-calib"],
      reason: "AI Đề xuất (Clack 8K): Plate Carbon Fiber + Magnetic Jade Pro mang lại phản hồi siêu nhanh và âm clack sắc nét.",
    },
    creamy: {
      codes: ["k65-case-vermilion", "k65-plate-fr4", "k65-sw-lekker", "k65-kc-cobalt", "k65-ac-vermilion", "k65-srv-calib"],
      reason: "AI Đề xuất (Creamy HE): Lekker L45 tuyến tính kết hợp plate FR4 tạo cảm giác lướt nhẹ mượt cho mọi pha strafe FPS.",
    },
    silent: {
      codes: ["k65-case-stealth", "k65-plate-fr4", "k65-sw-lekker", "k65-kc-carbon", "k65-ac-cobalt"],
      reason: "AI Đề xuất (Gọn êm): Vỏ Stealth Carbon phối FR4 giảm chấn hạn chế tiếng vang khi gõ và chơi game ban đêm.",
    },
  },
};

const VARIANT_TO_STUDIO_CODES: Record<string, Record<string, string[]>> = {
  "gearvn-k75-pro": {
    "k75-obsidian": ["case-obsidian"],
    "gvn-k75-obs": ["case-obsidian"],
    "k75-ewhite": ["case-ewhite"],
    "gvn-k75-ewh": ["case-ewhite"],
    "k75-titanium": ["case-titanium"],
    "gvn-k75-tit": ["case-titanium"],
  },
  "gearvn-k65-he": {
    "k65-stealth": ["k65-case-stealth"],
    "gvn-k65-stl": ["k65-case-stealth"],
    "k65-frost": ["k65-case-frost"],
    "gvn-k65-frs": ["k65-case-frost"],
  },
  "gearvn-m1-pro": {
    "m1-carbon": ["ms-s-carbon", "ms-w-vermilion"],
    "gvn-m1p-car": ["ms-s-carbon", "ms-w-vermilion"],
    "m1-chalk": ["ms-s-chalk"],
    "gvn-m1p-chk": ["ms-s-chalk"],
    "m1-cobalt": ["ms-w-cobalt"],
    "gvn-m1p-cob": ["ms-w-cobalt"],
  },
  "gearvn-arc-01": {
    "obsidian-vermilion": ["hp-m-carbon", "hp-r-vermilion"],
    "gvn-arc01-obs": ["hp-m-carbon", "hp-r-vermilion"],
    "raw-titanium": ["hp-m-raw"],
    "gvn-arc01-raw": ["hp-m-raw"],
    "cobalt-nocturne": ["hp-m-carbon", "hp-r-cobalt"],
    "gvn-arc01-cob": ["hp-m-carbon", "hp-r-cobalt"],
    "sage-mineral": ["hp-m-sage"],
    "gvn-arc01-sag": ["hp-m-sage"],
  },
};

function resolveVariantPresetCodes(productSlug: string, variantParam: string | null): string[] {
  if (!variantParam) return [];
  const productMap = VARIANT_TO_STUDIO_CODES[productSlug.toLowerCase()];
  if (!productMap) return [];
  return productMap[variantParam.trim().toLowerCase()] ?? [];
}

interface Studio3DClientProps {
  slug: string;
}

export function Studio3DClient({ slug }: Studio3DClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const addCartItem = useCartStore((s) => s.addItem);

  const buildParam = searchParams.get("build");
  const codesParam = searchParams.get("codes");
  const variantParam = searchParams.get("variant");

  const [catalog, setCatalog] = useState<CustomizerCatalogDto | null>(() => findOfflineCatalog(slug));
  const [unsupportedSlug, setUnsupportedSlug] = useState<boolean>(() => findOfflineCatalog(slug) === null);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);

  const [selectedCodes, setSelectedCodes] = useState<string[]>(() => {
    const initial = findOfflineCatalog(slug);
    if (!initial) return [];
    const preset = resolveVariantPresetCodes(initial.productSlug, variantParam);
    return preset.length > 0
      ? mergeCodesWithDefaults(initial, preset)
      : getDefaultSelectedCodes(initial);
  });
  const [engravingText, setEngravingText] = useState("");
  const [serverPricing, setServerPricing] = useState<CalculatePriceResponse | null>(null);
  const [isPricingSyncing, setIsPricingSyncing] = useState(false);

  const [explodeFactor, setExplodeFactor] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("hero");
  const [presetVersion, setPresetVersion] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [aiTonePref, setAiTonePref] = useState<"thock" | "clack" | "creamy" | "silent">("thock");

  const [isSaving, setIsSaving] = useState(false);
  const [isAddingCart, setIsAddingCart] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);

  const [savedConfigId, setSavedConfigId] = useState<string | null>(null);
  const [savedShareCode, setSavedShareCode] = useState<string | null>(buildParam || null);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const dirtyAfterSaveRef = useRef(false);

  useEffect(() => {
    return () => {
      disposeSoundEngine();
    };
  }, []);

  // Load catalog + optionally restore ?build= or ?codes=
  useEffect(() => {
    let active = true;

    async function loadStudio() {
      dirtyAfterSaveRef.current = false;
      setIsCatalogLoading(true);
      setStatusNotice(null);
      setAiMessage(null);
      setServerPricing(null);

      let resolvedCatalog: CustomizerCatalogDto | null = findOfflineCatalog(slug);
      let usedOffline = false;

      try {
        const apiCatalog = await apiFetch<CustomizerCatalogDto>(
          `/api/customizer/${encodeURIComponent(slug)}`,
          { trackColdStart: true },
        );
        resolvedCatalog = apiCatalog;
        setUnsupportedSlug(false);
      } catch {
        const offline = findOfflineCatalog(slug);
        if (!offline) {
          if (!active) return;
          setCatalog(null);
          setUnsupportedSlug(true);
          setIsOfflineFallback(false);
          setSelectedCodes([]);
          setIsCatalogLoading(false);
          return;
        }
        resolvedCatalog = offline;
        usedOffline = true;
        setUnsupportedSlug(false);
      }

      if (!active) return;

      setCatalog(resolvedCatalog);
      setIsOfflineFallback(usedOffline);

      // Determine initial selected codes
      let initialCodes = getDefaultSelectedCodes(resolvedCatalog);
      let initialEngraving = "";
      let restoredShareCode: string | null = null;
      let restoredId: string | null = null;

      if (buildParam) {
        try {
          const saved = await apiFetch<SavedConfigurationDto>(
            `/api/customizer/configurations/${encodeURIComponent(buildParam)}`,
            { trackColdStart: false },
          );
          if (active && saved.productSlug.toLowerCase() === resolvedCatalog.productSlug.toLowerCase()) {
            initialCodes = saved.selectedComponentCodes;
            initialEngraving = saved.engravingText || "";
            restoredShareCode = saved.shareCode;
            restoredId = saved.id;
            setStatusNotice({
              type: "info",
              text: `Đã khôi phục cấu hình chia sẻ ${saved.shareCode}.`,
            });
          }
        } catch {
          if (active) {
            setStatusNotice({
              type: "info",
              text: `Không tải được mã cấu hình ${buildParam}; đang hiển thị cấu hình mặc định.`,
            });
          }
        }
      } else if (codesParam) {
        const requested = codesParam
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean);
        if (requested.length > 0) {
          initialCodes = mergeCodesWithDefaults(resolvedCatalog, requested);
        }
      } else if (variantParam) {
        const variantPreset = resolveVariantPresetCodes(
          resolvedCatalog.productSlug,
          variantParam,
        );
        if (variantPreset.length > 0) {
          initialCodes = mergeCodesWithDefaults(resolvedCatalog, variantPreset);
        }
      }

      if (!active) return;
      setSelectedCodes((prev) =>
        dirtyAfterSaveRef.current && !buildParam && !codesParam && !variantParam
          ? mergeCodesWithDefaults(resolvedCatalog, prev)
          : initialCodes,
      );
      setEngravingText(initialEngraving);
      setSavedShareCode(restoredShareCode);
      setSavedConfigId(restoredId);
      setIsCatalogLoading(false);
    }

    void loadStudio();
    return () => {
      active = false;
    };
  }, [slug, buildParam, codesParam, variantParam]);

  // Fast 0ms client-side pricing & compatibility check
  const localPricing = useMemo<CalculatePriceResponse>(() => {
    if (!catalog) {
      return {
        productSlug: slug,
        basePrice: 0,
        componentsTotal: 0,
        totalPrice: 0,
        isValid: false,
        isInStock: false,
        maxBuildableQty: 0,
        soundProfileSummary: null,
        bomItems: [],
        compatibilityErrors: [],
        outOfStockCodes: [],
        warnings: [],
      };
    }
    return evaluateConfigurationLocally(catalog, selectedCodes, engravingText);
  }, [catalog, engravingText, selectedCodes, slug]);

  // Debounced 250ms Backend BOM reconciliation
  useEffect(() => {
    if (!catalog || isCatalogLoading || isOfflineFallback) return;
    let active = true;
    const activeSlug = catalog.productSlug;

    const timer = setTimeout(async () => {
      setIsPricingSyncing(true);
      try {
        const payload: CalculatePriceRequest = {
          productSlug: activeSlug,
          selectedComponentCodes: selectedCodes,
          engravingText: engravingText.trim() || null,
        };
        const res = await apiFetch<CalculatePriceResponse>("/api/customizer/calculate-price", {
          method: "POST",
          body: JSON.stringify(payload),
          trackColdStart: false,
        });
        if (active) {
          setServerPricing(res);
        }
      } catch {
        if (active) {
          setServerPricing(null);
        }
      } finally {
        if (active) setIsPricingSyncing(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [catalog, selectedCodes, engravingText, isCatalogLoading, isOfflineFallback]);

  const effectivePricing = serverPricing ?? localPricing;

  // Map selected options by groupKey for 3D materials + UI state
  const selectedOptionsByGroup = useMemo(() => {
    if (!catalog) return {};
    const codeSet = new Set(selectedCodes.map((c) => c.toLowerCase()));
    const map: Record<string, CustomComponentOptionDto | undefined> = {};
    for (const group of catalog.groups) {
      const match = group.options.find((opt) => codeSet.has(opt.code.toLowerCase()));
      if (match) {
        map[group.groupKey] = match;
      }
    }
    return map;
  }, [catalog, selectedCodes]);

  const activeSoundProfile = useMemo(() => {
    const switchProfile = selectedOptionsByGroup.switchType?.soundProfile;
    const plateProfile = selectedOptionsByGroup.plate?.soundProfile;
    return normalizeSoundProfile(switchProfile, plateProfile);
  }, [selectedOptionsByGroup.switchType, selectedOptionsByGroup.plate]);

  const sortedGroups = useMemo(
    () => (catalog ? [...catalog.groups].sort((a, b) => a.sortOrder - b.sortOrder) : []),
    [catalog],
  );

  const handleSelectOption = useCallback(
    (group: CustomComponentGroupDto, option: CustomComponentOptionDto) => {
      if (!catalog) return;
      dirtyAfterSaveRef.current = true;
      setSavedShareCode(null);
      setSavedConfigId(null);

      setSelectedCodes((prev) => {
        const groupCodes = new Set(group.options.map((o) => o.code.toLowerCase()));
        const selectionType = group.selectionType.toUpperCase();

        if (selectionType === "SINGLE") {
          const withoutGroup = prev.filter((c) => !groupCodes.has(c.toLowerCase()));
          return [...withoutGroup, option.code];
        }

        // MULTI or TEXT_INPUT toggle
        const exists = prev.some((c) => c.toLowerCase() === option.code.toLowerCase());
        if (exists) {
          return prev.filter((c) => c.toLowerCase() !== option.code.toLowerCase());
        }
        return [...prev, option.code];
      });

      if (
        soundEnabled &&
        (catalog.model3DType === "KEYBOARD_75" || catalog.model3DType === "KEYBOARD_65") &&
        (group.groupKey === "switchType" || group.groupKey === "plate")
      ) {
        const nextSwitch =
          group.groupKey === "switchType"
            ? option.soundProfile
            : selectedOptionsByGroup.switchType?.soundProfile;
        const nextPlate =
          group.groupKey === "plate" ? option.soundProfile : selectedOptionsByGroup.plate?.soundProfile;
        playSwitchSound(normalizeSoundProfile(nextSwitch, nextPlate));
      }
    },
    [catalog, selectedOptionsByGroup.plate, selectedOptionsByGroup.switchType, soundEnabled],
  );

  const handleEngravingChange = useCallback(
    (value: string, textOption?: CustomComponentOptionDto) => {
      dirtyAfterSaveRef.current = true;
      setSavedShareCode(null);
      setSavedConfigId(null);
      setEngravingText(value);

      if (textOption) {
        const hasText = value.trim().length > 0;
        setSelectedCodes((prev) => {
          const hasCode = prev.some((c) => c.toLowerCase() === textOption.code.toLowerCase());
          if (hasText && !hasCode) return [...prev, textOption.code];
          if (!hasText && hasCode) {
            return prev.filter((c) => c.toLowerCase() !== textOption.code.toLowerCase());
          }
          return prev;
        });
      }
    },
    [],
  );

  const handlePresetChange = useCallback(
    (preset: CameraPreset) => {
      setCameraPreset(preset);
      setPresetVersion((v) => v + 1);
      if (preset === "exploded" && explodeFactor < 0.25) {
        setExplodeFactor(0.75);
      } else if (preset !== "exploded" && explodeFactor > 0.65) {
        setExplodeFactor(0);
      }
    },
    [explodeFactor],
  );

  const handleAiSuggestBuild = useCallback(async () => {
    if (!catalog) return;
    setIsAiLoading(true);
    setStatusNotice(null);

    try {
      const req: GearRecommendRequest = {
        gameGenres: catalog.model3DType === "MOUSE_PRO" ? ["FPS", "Esports"] : ["FPS", "Custom Typing"],
        soundPreference:
          catalog.model3DType === "KEYBOARD_75" || catalog.model3DType === "KEYBOARD_65"
            ? aiTonePref
            : null,
        gripStyle: catalog.model3DType === "MOUSE_PRO" ? "Claw" : null,
        budgetVnd: Math.max(catalog.basePrice + 2_500_000, 6_500_000),
        categorySlug:
          catalog.model3DType === "HEADPHONE_ARC"
            ? "tai-nghe"
            : catalog.model3DType === "MOUSE_PRO"
              ? "chuot-gaming"
              : "ban-phim-co",
      };

      const res = await apiFetch<GearRecommendResponse>("/api/ai/recommend-gear", {
        method: "POST",
        body: JSON.stringify(req),
        trackColdStart: false,
      });

      const aiCodes = res.suggestedCustomBuild?.componentCodes ?? [];
      if (aiCodes.length > 0) {
        const merged = mergeCodesWithDefaults(catalog, aiCodes);
        setSelectedCodes(merged);
        setSavedShareCode(null);
        setSavedConfigId(null);
        dirtyAfterSaveRef.current = true;
      }
      setAiMessage(res.summaryReason || "Đã áp dụng cấu hình tối ưu theo AI Gear Advisor.");
    } catch {
      const catalogFallbacks = CURATED_AI_FALLBACKS[catalog.productSlug];
      const preset =
        catalogFallbacks?.[aiTonePref] ??
        catalogFallbacks?.thock ??
        Object.values(catalogFallbacks || {})[0];
      if (preset) {
        const merged = mergeCodesWithDefaults(catalog, preset.codes);
        setSelectedCodes(merged);
        setSavedShareCode(null);
        setSavedConfigId(null);
        dirtyAfterSaveRef.current = true;
        setAiMessage(preset.reason);
      }
    } finally {
      setIsAiLoading(false);
    }
  }, [aiTonePref, catalog]);

  const saveConfigurationToServer = useCallback(async (): Promise<SavedConfigurationDto | null> => {
    if (!catalog) return null;
    const payload: SaveConfigurationRequest = {
      productSlug: catalog.productSlug,
      selectedComponentCodes: selectedCodes,
      engravingText: engravingText.trim() || null,
      previewImageUrl: null,
    };

    const saved = await apiFetch<SavedConfigurationDto>("/api/customizer/configurations", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    setSavedConfigId(saved.id);
    setSavedShareCode(saved.shareCode);
    dirtyAfterSaveRef.current = false;

    const url = `/studio-3d/${catalog.productSlug}?build=${encodeURIComponent(saved.shareCode)}`;
    router.replace(url, { scroll: false });
    return saved;
  }, [catalog, engravingText, router, selectedCodes]);

  const handleSaveAndShare = useCallback(async () => {
    if (!catalog || !effectivePricing.isValid || !effectivePricing.isInStock) return;
    setIsSaving(true);
    setStatusNotice(null);

    try {
      const saved = await saveConfigurationToServer();
      if (!saved) return;

      const shareUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/studio-3d/${catalog.productSlug}?build=${encodeURIComponent(saved.shareCode)}`
          : `/studio-3d/${catalog.productSlug}?build=${saved.shareCode}`;

      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl).catch(() => {});
      }

      setStatusNotice({
        type: "success",
        text: `Đã lưu cấu hình (${saved.shareCode}) và sao chép liên kết chia sẻ.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể kết nối máy chủ để lưu mã chia sẻ lúc này.";
      setStatusNotice({
        type: "error",
        text: msg.includes("fetch") || msg.includes("Failed")
          ? "Backend API chưa kết nối — không thể lưu ShareCode lên máy chủ lúc này."
          : msg,
      });
    } finally {
      setIsSaving(false);
    }
  }, [catalog, effectivePricing.isInStock, effectivePricing.isValid, saveConfigurationToServer]);

  const handleAddBuildToCart = useCallback(async () => {
    if (!effectivePricing.isValid || !effectivePricing.isInStock) return;
    setIsAddingCart(true);
    setStatusNotice(null);

    try {
      let targetConfigId = savedConfigId;
      let targetShareCode = savedShareCode;

      if (!targetConfigId || !targetShareCode || dirtyAfterSaveRef.current) {
        const saved = await saveConfigurationToServer();
        if (saved) {
          targetConfigId = saved.id;
          targetShareCode = saved.shareCode;
        }
      }

      if (!targetConfigId && !targetShareCode) {
        throw new Error("Cần lưu cấu hình trước khi thêm vào giỏ.");
      }

      const ok = await addCartItem(
        {
          savedConfigId: targetConfigId ?? undefined,
          shareCode: targetShareCode ?? undefined,
          quantity: 1,
        },
        true,
      );

      if (ok) {
        setStatusNotice({
          type: "success",
          text: `Đã thêm build ${targetShareCode || ""} vào giỏ hàng.`,
        });
      } else {
        setStatusNotice({
          type: "error",
          text: "Không thể thêm vào giỏ hàng — vui lòng kiểm tra kết nối Backend API.",
        });
      }
    } catch {
      setStatusNotice({
        type: "error",
        text: "Backend API chưa kết nối — hãy bật API server để đồng bộ cấu hình 3D vào giỏ hàng.",
      });
    } finally {
      setIsAddingCart(false);
    }
  }, [
    addCartItem,
    effectivePricing.isInStock,
    effectivePricing.isValid,
    saveConfigurationToServer,
    savedConfigId,
    savedShareCode,
  ]);

  const bookingHref = useMemo(() => {
    if (!catalog) return "/booking";
    const query = savedShareCode
      ? `product=${encodeURIComponent(catalog.productSlug)}&build=${encodeURIComponent(savedShareCode)}`
      : `product=${encodeURIComponent(catalog.productSlug)}&codes=${encodeURIComponent(selectedCodes.join(","))}`;
    return `/booking?${query}`;
  }, [catalog, savedShareCode, selectedCodes]);

  if (isCatalogLoading && !catalog) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center bg-[#0A0A0C] px-4 text-[#F4F1EB]">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#D84A2E]" />
          <p className="font-mono-tech text-xs text-[#9E9A91]">
            Đang tải cấu hình Xưởng Custom 3D...
          </p>
        </div>
      </div>
    );
  }

  if (unsupportedSlug || !catalog) {
    return (
      <div className="min-h-screen bg-[#0A0A0C] px-4 py-14 text-[#F4F1EB] sm:px-6 lg:px-10">
        <div
          data-testid="studio-unsupported-state"
          className="mx-auto max-w-2xl rounded-2xl border border-white/10 bg-[#131317] p-6 sm:p-8"
        >
          <span className="font-mono-tech inline-flex rounded-full border border-[#D84A2E]/40 bg-[#D84A2E]/15 px-3 py-0.5 text-[10px] uppercase tracking-widest text-[#EA5A3D]">
            GEARVN Xưởng Custom 3D
          </span>
          <h1 className="mt-4 font-heading text-2xl font-semibold text-[#F4F1EB]">
            Sản phẩm này không hỗ trợ Tùy chỉnh 3D
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#9E9A91]">
            Mẫu <span className="font-mono-tech text-[#F4F1EB]">{slug}</span> là phiên bản hoàn
            thiện sẵn hoặc chưa có cấu trúc linh kiện Custom 3D. Bạn có thể xem chi tiết thông số
            sản phẩm hoặc mở trực tiếp một trong 4 mẫu gear hỗ trợ Xưởng 3D bên dưới.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={`/products/${encodeURIComponent(slug)}`}
              prefetch={false}
              className="rounded-xl bg-[#D84A2E] px-4 py-2.5 text-xs font-semibold text-[#F4F1EB] transition hover:bg-[#EA5A3D]"
            >
              Xem chi tiết sản phẩm
            </Link>
            <Link
              href="/products"
              prefetch={false}
              className="rounded-xl border border-white/15 bg-[#0A0A0C] px-4 py-2.5 text-xs font-medium text-[#F4F1EB] transition hover:border-white/35"
            >
              Quay lại danh mục Gear
            </Link>
          </div>

          <div className="mt-8 border-t border-white/10 pt-5">
            <p className="font-mono-tech mb-3 text-[11px] uppercase tracking-wider text-[#9E9A91]">
              4 Mẫu Gear hỗ trợ Studio 3D
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {FLAGSHIP_STUDIO_TABS.map((tab) => (
                <Link
                  key={tab.slug}
                  href={`/studio-3d/${tab.slug}`}
                  prefetch={false}
                  className="rounded-xl border border-white/10 bg-[#0A0A0C] px-3.5 py-2.5 transition hover:border-[#D84A2E]/60"
                >
                  <p className="font-heading text-sm font-semibold text-[#F4F1EB]">
                    {tab.shortLabel}
                  </p>
                  <p className="font-mono-tech text-[11px] text-[#9E9A91]">{tab.categoryLabel}</p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const fallbackImageUrl = getFallbackProductImage(catalog.productSlug, null);

  return (
    <div className="min-h-screen bg-[#0A0A0C] pb-24 text-[#F4F1EB] lg:pb-8">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        {/* Top Studio Bar & Flagship Switcher */}
        <div className="mb-6 flex flex-col gap-4 border-b border-white/10 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="font-mono-tech rounded-full border border-[#D84A2E]/40 bg-[#D84A2E]/15 px-3 py-0.5 text-[10px] uppercase tracking-widest text-[#EA5A3D]">
                GEARVN Xưởng Custom 3D
              </span>
              <span className="font-mono-tech rounded-full border border-white/15 bg-[#131317] px-3 py-0.5 text-[10px] text-[#C89B6E]">
                Giá kit từ {formatVnd(catalog.basePrice)}
              </span>
              {isOfflineFallback && (
                <span className="font-mono-tech rounded-full border border-[#C89B6E]/35 bg-[#C89B6E]/10 px-3 py-0.5 text-[10px] text-[#C89B6E]">
                  Dữ liệu Studio mẫu (API chưa kết nối)
                </span>
              )}
              {savedShareCode && (
                <span
                  data-testid="active-share-code"
                  className="font-mono-tech rounded-full border border-emerald-400/35 bg-emerald-400/10 px-3 py-0.5 text-[10px] text-emerald-300"
                >
                  ShareCode: {savedShareCode}
                </span>
              )}
            </div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#F4F1EB] sm:text-3xl">
              {catalog.productName}
            </h1>
            <p className="mt-1 text-sm text-[#9E9A91]">
              Giá kit nền {formatVnd(catalog.basePrice)} · Tổng giá build cộng theo linh kiện bạn chọn bên dưới.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {FLAGSHIP_STUDIO_TABS.map((tab) => {
              const active = tab.slug === catalog.productSlug;
              return (
                <Link
                  key={tab.slug}
                  href={`/studio-3d/${tab.slug}`}
                  prefetch={false}
                  className={`rounded-xl border px-3.5 py-2 text-left transition ${
                    active
                      ? "border-[#D84A2E] bg-[#D84A2E]/15 text-[#F4F1EB]"
                      : "border-white/10 bg-[#131317] text-[#9E9A91] hover:border-white/25 hover:text-[#F4F1EB]"
                  }`}
                >
                  <p className="font-heading text-xs font-semibold sm:text-sm">{tab.shortLabel}</p>
                  <p className="font-mono-tech text-[10px] opacity-80">{tab.categoryLabel}</p>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Main 2-Column Workbench */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Column: 3D Stage + Acoustic + AI Suggest */}
          <div className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:col-span-7">
            <Studio3DCanvas
              key={catalog.productSlug}
              modelType={catalog.model3DType}
              productName={catalog.productName}
              fallbackImageUrl={fallbackImageUrl}
              selectedOptionsByGroup={selectedOptionsByGroup}
              explodeFactor={explodeFactor}
              cameraPreset={cameraPreset}
              presetVersion={presetVersion}
              autoRotate={autoRotate}
              soundTestEnabled={soundEnabled}
              engravingText={engravingText}
              onModelClick={() => {
                if (soundEnabled) {
                  playSwitchSound(activeSoundProfile);
                }
              }}
              onPresetChange={handlePresetChange}
              onExplodeChange={setExplodeFactor}
              onToggleAutoRotate={() => setAutoRotate((v) => !v)}
            />

            {/* Acoustic Sound Test & AI Quick Assist Strip */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[11px] uppercase tracking-wider text-[#9E9A91]">
                    Sound Test Atelier
                  </span>
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((s) => !s)}
                    className={`font-mono-tech rounded-full border px-2.5 py-0.5 text-[10px] transition ${
                      soundEnabled
                        ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                        : "border-white/10 text-[#9E9A91]"
                    }`}
                  >
                    {soundEnabled ? "Âm thanh: BẬT" : "Âm thanh: TẮT"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="test-sound-btn"
                    onClick={() => playSwitchCadence(activeSoundProfile)}
                    className="rounded-xl bg-[#D84A2E] px-3.5 py-2 text-xs font-semibold text-[#F4F1EB] transition hover:bg-[#EA5A3D]"
                  >
                    Test Sound ({activeSoundProfile})
                  </button>
                  {(["thock", "clack", "creamy", "silent"] as const).map((profile) => (
                    <button
                      key={profile}
                      type="button"
                      onClick={() => playSwitchSound(profile)}
                      className={`font-mono-tech rounded-lg border px-2.5 py-1.5 text-[11px] capitalize transition ${
                        activeSoundProfile === profile
                          ? "border-[#C89B6E] bg-[#C89B6E]/15 text-[#F4F1EB]"
                          : "border-white/10 bg-white/[0.03] text-[#9E9A91] hover:text-[#F4F1EB]"
                      }`}
                    >
                      {profile}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[11px] uppercase tracking-wider text-[#9E9A91]">
                    AI Gear Advisor
                  </span>
                  {(catalog.model3DType === "KEYBOARD_75" || catalog.model3DType === "KEYBOARD_65") && (
                    <select
                      aria-label="Chất âm mong muốn"
                      value={aiTonePref}
                      onChange={(e) =>
                        setAiTonePref(e.target.value as "thock" | "clack" | "creamy" | "silent")
                      }
                      className="font-mono-tech rounded-lg border border-white/15 bg-[#0A0A0C] px-2 py-1 text-[11px] text-[#F4F1EB]"
                    >
                      <option value="thock">Vibe: Thock trầm</option>
                      <option value="clack">Vibe: Clack đanh</option>
                      <option value="creamy">Vibe: Creamy êm</option>
                      <option value="silent">Vibe: Silent văn phòng</option>
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="ai-suggest-build-btn"
                  disabled={isAiLoading}
                  onClick={() => void handleAiSuggestBuild()}
                  className="w-full rounded-xl border border-[#C89B6E]/45 bg-[#C89B6E]/15 px-4 py-2 text-xs font-semibold text-[#F4F1EB] transition hover:border-[#C89B6E] hover:bg-[#C89B6E]/25 disabled:opacity-50"
                >
                  {isAiLoading ? "AI đang phối cấu hình..." : "Gợi ý Build bằng AI"}
                </button>
              </div>
            </div>

            {aiMessage && (
              <div
                data-testid="ai-build-reason"
                className="rounded-2xl border border-[#C89B6E]/40 bg-[#C89B6E]/10 px-4 py-3 text-xs leading-relaxed text-[#F4F1EB]"
              >
                {aiMessage}
              </div>
            )}
          </div>

          {/* Right Column: Component Selector Groups + Validation + BOM + Actions */}
          <div className="min-w-0 space-y-5 lg:col-span-5">
            {/* Compatibility Errors & Warnings */}
            {effectivePricing.compatibilityErrors.length > 0 && (
              <div
                data-testid="compatibility-error-banner"
                className="rounded-2xl border border-[#D84A2E] bg-[#D84A2E]/15 p-4 text-sm text-[#F4F1EB]"
              >
                <p className="font-heading font-semibold text-[#EA5A3D]">
                  Cảnh báo xung đột linh kiện
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[#F4F1EB]/90">
                  {effectivePricing.compatibilityErrors.map((errMsg, idx) => (
                    <li key={idx}>{errMsg}</li>
                  ))}
                </ul>
              </div>
            )}

            {effectivePricing.warnings.length > 0 && (
              <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3.5 text-xs text-amber-200">
                {effectivePricing.warnings.map((w, idx) => (
                  <p key={idx}>{w}</p>
                ))}
              </div>
            )}

            {/* Component Groups */}
            <div className="space-y-4">
              {sortedGroups.map((group) => {
                const isTextGroup = group.selectionType.toUpperCase() === "TEXT_INPUT";
                const textCapableOption = group.options.find((opt) => {
                  const pbr = parsePbrJson(opt.pbrMaterialJson);
                  return Boolean(pbr.supportsText);
                });

                return (
                  <section
                    key={group.id}
                    className="rounded-2xl border border-white/10 bg-[#131317] p-4"
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h2 className="font-heading text-sm font-semibold text-[#F4F1EB]">
                        {group.label}
                      </h2>
                      <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#9E9A91]">
                        {group.isRequired ? "Bắt buộc" : "Tùy chọn"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {group.options.map((opt) => {
                        const isSelected = selectedCodes.some(
                          (c) => c.toLowerCase() === opt.code.toLowerCase(),
                        );
                        const outOfStock = opt.stockQty <= 0;

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`option-${opt.code}`}
                            disabled={outOfStock}
                            onClick={() => handleSelectOption(group, opt)}
                            className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                              isSelected
                                ? "border-[#D84A2E] bg-[#D84A2E]/12"
                                : "border-white/10 bg-[#0A0A0C]/65 hover:border-white/25"
                            } ${outOfStock ? "cursor-not-allowed opacity-45" : ""}`}
                          >
                            <span
                              className="mt-0.5 h-5 w-5 shrink-0 rounded-full border border-white/25"
                              style={{ backgroundColor: opt.swatchHex || "#232429" }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium leading-snug text-[#F4F1EB]">
                                {opt.name}
                              </p>
                              <div className="mt-1 flex items-center justify-between gap-2">
                                <span className="font-mono-tech text-[11px] text-[#C89B6E]">
                                  {opt.priceDelta === 0
                                    ? "Tiêu chuẩn"
                                    : `+${formatVnd(opt.priceDelta)}`}
                                </span>
                                <span className="font-mono-tech text-[10px] text-[#9E9A91]">
                                  {outOfStock ? "Hết hàng" : `Còn ${opt.stockQty}`}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {(isTextGroup ||
                      (textCapableOption &&
                        selectedCodes.some(
                          (c) => c.toLowerCase() === textCapableOption.code.toLowerCase(),
                        ))) && (
                      <div className="mt-3 border-t border-white/10 pt-3">
                        <label
                          htmlFor={`engraving-${group.groupKey}`}
                          className="font-mono-tech mb-1.5 block text-[11px] text-[#9E9A91]"
                        >
                          Nội dung khắc laser (tối đa 100 ký tự)
                        </label>
                        <input
                          id={`engraving-${group.groupKey}`}
                          type="text"
                          maxLength={100}
                          value={engravingText}
                          onChange={(e) => handleEngravingChange(e.target.value, textCapableOption)}
                          placeholder="Ví dụ: TRIS · 2026"
                          className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB] placeholder:text-[#9E9A91]/50 focus:border-[#D84A2E] focus:outline-none"
                        />
                      </div>
                    )}
                  </section>
                );
              })}
            </div>

            {/* BOM & Summary Checkout Box */}
            <div
              id="studio-bom-summary"
              className="rounded-2xl border border-white/15 bg-[#131317] p-5"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="font-heading text-sm font-semibold text-[#F4F1EB]">
                  Bảng kê cấu hình (BOM)
                </h2>
                <span className="font-mono-tech text-[11px] text-[#9E9A91]">
                  {isPricingSyncing ? "Đang đối soát..." : `${effectivePricing.bomItems.length} hạng mục`}
                </span>
              </div>

              <div className="max-h-52 space-y-2 overflow-y-auto border-y border-white/10 py-3 pr-1">
                <div className="flex items-center justify-between text-xs text-[#9E9A91]">
                  <span>Khung nền sản phẩm</span>
                  <span className="font-mono-tech text-[#F4F1EB]">
                    {formatVnd(effectivePricing.basePrice)}
                  </span>
                </div>
                {effectivePricing.bomItems.map((item) => (
                  <div
                    key={item.componentCode}
                    className="flex items-start justify-between gap-3 text-xs"
                  >
                    <span className="min-w-0 text-[#F4F1EB]/90">{item.componentName}</span>
                    <span className="font-mono-tech shrink-0 text-[#C89B6E]">
                      {item.priceDelta === 0 ? "0 ₫" : `+${formatVnd(item.priceDelta)}`}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-3">
                <div>
                  <p className="font-mono-tech text-[11px] uppercase tracking-wider text-[#9E9A91]">
                    Tổng giá Build hoàn chỉnh
                  </p>
                  <p className="font-mono-tech text-[11px] text-[#9E9A91]">
                    Lắp ráp tối đa: {effectivePricing.maxBuildableQty} bộ
                  </p>
                </div>
                <p
                  data-testid="studio-total-price"
                  className="font-heading text-2xl font-bold text-[#F4F1EB]"
                >
                  {formatVnd(effectivePricing.totalPrice)}
                </p>
              </div>

              {statusNotice && (
                <div
                  className={`mt-3 rounded-xl border px-3 py-2 text-xs ${
                    statusNotice.type === "success"
                      ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                      : statusNotice.type === "error"
                        ? "border-[#D84A2E]/60 bg-[#D84A2E]/15 text-[#F4F1EB]"
                        : "border-white/15 bg-white/[0.04] text-[#9E9A91]"
                  }`}
                >
                  {statusNotice.text}
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  data-testid="save-share-btn"
                  disabled={
                    isSaving || !effectivePricing.isValid || !effectivePricing.isInStock
                  }
                  onClick={() => void handleSaveAndShare()}
                  className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-[#F4F1EB] transition hover:border-white/30 hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isSaving ? "Đang lưu..." : "Lưu & Chia sẻ Build"}
                </button>

                <button
                  type="button"
                  data-testid="add-build-cart-btn"
                  disabled={
                    isAddingCart || !effectivePricing.isValid || !effectivePricing.isInStock
                  }
                  onClick={() => void handleAddBuildToCart()}
                  className="rounded-xl bg-[#D84A2E] px-4 py-2.5 text-xs font-semibold text-[#F4F1EB] transition hover:bg-[#EA5A3D] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isAddingCart ? "Đang thêm..." : "Thêm Build vào giỏ"}
                </button>
              </div>

              <Link
                href={bookingHref}
                prefetch={false}
                className="mt-2.5 flex w-full items-center justify-center rounded-xl border border-[#C89B6E]/40 bg-[#C89B6E]/10 px-4 py-2.5 text-xs font-semibold text-[#F4F1EB] transition hover:border-[#C89B6E] hover:bg-[#C89B6E]/20"
              >
                Đặt lịch trải nghiệm Build này tại Showroom
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Build Total Bar (390x844+) */}
      <div
        data-testid="studio-mobile-sticky-bar"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/15 bg-[#0A0A0C]/95 px-4 py-2.5 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <a href="#studio-bom-summary" className="min-w-0">
            <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#9E9A91]">
              Tổng build · Kit từ {formatVnd(catalog.basePrice)}
            </p>
            <p
              data-testid="studio-mobile-total-price"
              className="font-mono-tech text-base font-bold text-[#F4F1EB]"
            >
              {formatVnd(effectivePricing.totalPrice)}
            </p>
          </a>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href="#studio-bom-summary"
              className="rounded-full border border-white/15 bg-[#131317] px-3 py-2 text-[11px] font-medium text-[#F4F1EB]"
            >
              Xem BOM
            </a>
            <button
              type="button"
              disabled={isAddingCart || !effectivePricing.isValid || !effectivePricing.isInStock}
              onClick={() => void handleAddBuildToCart()}
              className="rounded-full bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] transition hover:bg-[#EA5A3D] disabled:opacity-45"
            >
              {isAddingCart ? "Đang thêm..." : "Thêm giỏ"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function mergeCodesWithDefaults(
  catalog: CustomizerCatalogDto,
  requestedCodes: string[],
): string[] {
  const validOptionByCode = new Map<
    string,
    { group: CustomComponentGroupDto; option: CustomComponentOptionDto }
  >();
  for (const g of catalog.groups) {
    for (const o of g.options) {
      validOptionByCode.set(o.code.toLowerCase(), { group: g, option: o });
    }
  }

  const chosenBySingleGroup = new Map<string, string>();
  const extraCodes: string[] = [];

  for (const raw of requestedCodes) {
    const found = validOptionByCode.get(raw.toLowerCase());
    if (!found) continue;
    if (found.group.selectionType.toUpperCase() === "SINGLE") {
      chosenBySingleGroup.set(found.group.groupKey, found.option.code);
    } else if (!extraCodes.includes(found.option.code)) {
      extraCodes.push(found.option.code);
    }
  }

  const result: string[] = [];
  const sortedGroups = [...catalog.groups].sort((a, b) => a.sortOrder - b.sortOrder);
  for (const g of sortedGroups) {
    if (g.selectionType.toUpperCase() === "SINGLE") {
      const picked = chosenBySingleGroup.get(g.groupKey);
      if (picked) {
        result.push(picked);
      } else if (g.isRequired && g.options.length > 0) {
        const def =
          g.options.find((o) => o.priceDelta === 0 && o.stockQty > 0) ?? g.options[0];
        if (def) result.push(def.code);
      }
    }
  }

  return [...result, ...extraCodes];
}
