"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Info,
  Loader2,
  Lock,
  Minimize2,
  Maximize2,
  RotateCcw,
  Share2,
  ShoppingBag,
  Sparkles,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { CameraPreset } from "@/components/studio/Studio3DCanvas";
import {
  buildOfflineStudioPreview,
  verifyBuildPreservesLocks,
} from "@/components/studio/offline-build-optimizer";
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
import { formatVnd } from "@/lib/format";
import { resolveStudioPreviewMedia } from "@/lib/variant-media";
import type {
  AiOptimizedBuildDto,
  AiSuggest3DBuildRequest,
  AiSuggest3DBuildResponse,
  CalculatePriceRequest,
  CalculatePriceResponse,
  CustomComponentGroupDto,
  CustomComponentOptionDto,
  CustomizerCatalogDto,
  SaveConfigurationRequest,
  SavedConfigurationDto,
} from "@/lib/types";
import { sendAiSignalNonBlocking } from "@/components/ai/user-profile";
import { useCartStore } from "@/stores/cart-store";

const Studio3DCanvas = dynamic(
  () => import("@/components/studio/Studio3DCanvas").then((mod) => mod.Studio3DCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[330px] w-full items-center justify-center rounded-2xl border border-white/12 bg-[#19191C] sm:h-[430px] lg:h-[520px]">
        <p className="text-sm text-[#B1B1B8]">Đang chuẩn bị khung xem sản phẩm…</p>
      </div>
    ),
  },
);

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
    "obsidian-vermilion": ["hp-m-obsidian", "hp-r-vermilion"],
    "gvn-arc01-obs": ["hp-m-obsidian", "hp-r-vermilion"],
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

interface StudioStepDef {
  id: string;
  stepNumber: number;
  title: string;
  subtitle: string;
  groupKeys: string[];
  isReviewStep?: boolean;
}

/**
 * Gom 7 nhóm K-75 thành đúng 5 bước dễ hiểu theo Prompt.md 3.5;
 * giữ cấu trúc phù hợp với dữ liệu thực cho K-65 HE, ARC-01, M1 Pro và mẫu khác.
 */
function buildStudioSteps(catalog: CustomizerCatalogDto): StudioStepDef[] {
  const sorted = [...catalog.groups].sort((a, b) => a.sortOrder - b.sortOrder);
  const keySet = new Set(sorted.map((g) => g.groupKey));

  if (catalog.productSlug.toLowerCase() === "gearvn-k75-pro") {
    return [
      {
        id: "step-1-case",
        stepNumber: 1,
        title: "Vỏ & tạ đáy",
        subtitle: "Chọn vật liệu vỏ nhôm CNC, Titanium hoặc Polycarbonate",
        groupKeys: ["caseFinish"].filter((k) => keySet.has(k)),
      },
      {
        id: "step-2-feel",
        stepNumber: 2,
        title: "Tấm định vị & switch",
        subtitle: "Quyết định cảm giác gõ và chất âm bàn phím",
        groupKeys: ["plate", "switchType"].filter((k) => keySet.has(k)),
      },
      {
        id: "step-3-keycaps",
        stepNumber: 3,
        title: "Keycap ký tự, chức năng & điểm nhấn",
        subtitle: "Phối màu phím chính, phím chức năng và phím Esc nổi bật",
        groupKeys: ["keycapAlpha", "keycapMod", "keycapAccent"].filter((k) => keySet.has(k)),
      },
      {
        id: "step-4-services",
        stepNumber: 4,
        title: "Dịch vụ tùy chọn",
        subtitle: "Cân chỉnh switch thủ công và khắc laser cá nhân hóa",
        groupKeys: ["services"].filter((k) => keySet.has(k)),
      },
      {
        id: "step-5-review",
        stepNumber: 5,
        title: "Kiểm tra cấu hình & tổng tiền",
        subtitle: "Đối chiếu bảng kê linh kiện, giá nền và khoản cộng thêm",
        groupKeys: [],
        isReviewStep: true,
      },
    ];
  }

  if (catalog.productSlug.toLowerCase() === "gearvn-k65-he") {
    return [
      {
        id: "k65-1",
        stepNumber: 1,
        title: "Vỏ CNC 65%",
        subtitle: "Chọn màu hoàn thiện khung nhôm Top-Mount",
        groupKeys: ["caseFinish"].filter((k) => keySet.has(k)),
      },
      {
        id: "k65-2",
        stepNumber: 2,
        title: "Plate & Switch từ tính",
        subtitle: "Chọn độ cứng plate và switch Hall Effect Rapid Trigger",
        groupKeys: ["plate", "switchType"].filter((k) => keySet.has(k)),
      },
      {
        id: "k65-3",
        stepNumber: 3,
        title: "Keycap & cụm điều hướng",
        subtitle: "Chọn bộ keycap PBT và phím nhấn",
        groupKeys: ["keycapAlpha", "keycapAccent"].filter((k) => keySet.has(k)),
      },
      {
        id: "k65-4",
        stepNumber: 4,
        title: "Hiệu chuẩn & khắc tên",
        subtitle: "Tùy chọn cân chỉnh Deadzone 0.1mm và khắc laser",
        groupKeys: ["services"].filter((k) => keySet.has(k)),
      },
      {
        id: "k65-5",
        stepNumber: 5,
        title: "Kiểm tra cấu hình & tổng tiền",
        subtitle: "Xem toàn bộ linh kiện đã chọn và tổng chi phí",
        groupKeys: [],
        isReviewStep: true,
      },
    ];
  }

  // Generic tailored steps for ARC-01, M1 Pro, or any backend customizable product
  const steps: StudioStepDef[] = sorted.map((g, idx) => ({
    id: `step-${g.groupKey}`,
    stepNumber: idx + 1,
    title: g.label.replace(/^\d+\.\s*/, "").trim(),
    subtitle: g.isRequired ? "Lựa chọn bắt buộc" : "Lựa chọn bổ sung",
    groupKeys: [g.groupKey],
  }));

  steps.push({
    id: "step-review",
    stepNumber: steps.length + 1,
    title: "Kiểm tra cấu hình & tổng tiền",
    subtitle: "Đối chiếu bảng kê linh kiện trước khi đặt mua",
    groupKeys: [],
    isReviewStep: true,
  });

  return steps;
}

const SOUND_LABELS: Record<string, string> = {
  thock: "Trầm ấm (Thock)",
  clack: "Đanh rõ (Clack)",
  creamy: "Mượt êm (Creamy)",
  silent: "Yên tĩnh (Silent)",
};

export function Studio3DClient({ slug }: { slug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const addCartItem = useCartStore((s) => s.addItem);

  const buildParam = searchParams.get("build");
  const codesParam = searchParams.get("codes");
  const variantParam = searchParams.get("variant");
  const toneParam = searchParams.get("tone");
  const budgetParam = searchParams.get("budget");

  const [catalog, setCatalog] = useState<CustomizerCatalogDto | null>(() =>
    findOfflineCatalog(slug),
  );
  const [unsupportedSlug, setUnsupportedSlug] = useState<boolean>(
    () => findOfflineCatalog(slug) === null,
  );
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

  const [openStepIndex, setOpenStepIndex] = useState<number>(0);
  const [compactMobileStage, setCompactMobileStage] = useState(false);

  const [explodeFactor, setExplodeFactor] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("hero");
  const [presetVersion, setPresetVersion] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [aiTonePref, setAiTonePref] = useState<"thock" | "clack" | "creamy" | "silent">(() => {
    const normalized = toneParam?.trim().toLowerCase();
    if (
      normalized === "thock" ||
      normalized === "clack" ||
      normalized === "creamy" ||
      normalized === "silent"
    ) {
      return normalized;
    }
    return "thock";
  });
  const [aiMode, setAiMode] = useState<string>("balanced");
  const [aiBudgetVnd, setAiBudgetVnd] = useState<number>(() => {
    const parsed = budgetParam ? Number(budgetParam) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    const initial = findOfflineCatalog(slug);
    return Math.max((initial?.basePrice ?? 3_500_000) + 2_500_000, 6_000_000);
  });
  const [lockedCodes, setLockedCodes] = useState<string[]>([]);
  const [aiBuildResponse, setAiBuildResponse] = useState<AiSuggest3DBuildResponse | null>(null);
  const [lastAiPreviewKey, setLastAiPreviewKey] = useState<string>("");
  const [selectedAiBuildIdx, setSelectedAiBuildIdx] = useState<number>(0);
  const [previousAiSnapshot, setPreviousAiSnapshot] = useState<{
    codes: string[];
    locked: string[];
    engraving: string;
  } | null>(null);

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
  const catalogSeqRef = useRef(0);
  const pricingSeqRef = useRef(0);
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      disposeSoundEngine();
    };
  }, []);

  // Load catalog + restore ?build=, ?codes=, or ?variant= with sequence & abort race guard
  useEffect(() => {
    const seq = ++catalogSeqRef.current;
    const controller = new AbortController();

    async function loadStudio() {
      dirtyAfterSaveRef.current = false;
      setIsCatalogLoading(true);
      setStatusNotice(null);
      setAiMessage(null);
      setAiBuildResponse(null);
      setLastAiPreviewKey("");
      setSelectedAiBuildIdx(0);
      setPreviousAiSnapshot(null);
      setLockedCodes([]);
      setServerPricing(null);
      setOpenStepIndex(0);

      let resolvedCatalog: CustomizerCatalogDto | null = findOfflineCatalog(slug);
      let usedOffline = false;

      try {
        const apiCatalog = await apiFetch<CustomizerCatalogDto>(
          `/api/customizer/${encodeURIComponent(slug)}`,
          { trackColdStart: true, signal: controller.signal },
        );
        if (controller.signal.aborted || seq !== catalogSeqRef.current) return;
        resolvedCatalog = apiCatalog;
        setUnsupportedSlug(false);
      } catch {
        if (controller.signal.aborted || seq !== catalogSeqRef.current) return;
        const offline = findOfflineCatalog(slug);
        if (!offline) {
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

      if (controller.signal.aborted || seq !== catalogSeqRef.current) return;

      setCatalog(resolvedCatalog);
      setIsOfflineFallback(usedOffline);

      let initialCodes = getDefaultSelectedCodes(resolvedCatalog);
      let initialEngraving = "";
      let restoredShareCode: string | null = null;
      let restoredId: string | null = null;

      if (buildParam) {
        try {
          const saved = await apiFetch<SavedConfigurationDto>(
            `/api/customizer/configurations/${encodeURIComponent(buildParam)}`,
            { trackColdStart: false, signal: controller.signal },
          );
          if (
            !controller.signal.aborted &&
            seq === catalogSeqRef.current &&
            saved.productSlug.toLowerCase() === resolvedCatalog.productSlug.toLowerCase()
          ) {
            initialCodes = saved.selectedComponentCodes;
            initialEngraving = saved.engravingText || "";
            restoredShareCode = saved.shareCode;
            restoredId = saved.id;
            setStatusNotice({
              type: "info",
              text: `Đã phục hồi cấu hình chia sẻ ${saved.shareCode}.`,
            });
          }
        } catch {
          if (!controller.signal.aborted && seq === catalogSeqRef.current) {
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

      if (controller.signal.aborted || seq !== catalogSeqRef.current) return;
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
    return () => controller.abort();
  }, [slug, buildParam, codesParam, variantParam]);

  // 0ms client-side pricing & compatibility mirror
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

  // Debounced server BOM reconciliation with AbortController + sequence guard
  useEffect(() => {
    if (!catalog || isCatalogLoading || isOfflineFallback) return;
    const seq = ++pricingSeqRef.current;
    const controller = new AbortController();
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
          signal: controller.signal,
        });
        if (!controller.signal.aborted && seq === pricingSeqRef.current) {
          setServerPricing(res);
        }
      } catch {
        if (!controller.signal.aborted && seq === pricingSeqRef.current) {
          setServerPricing(null);
        }
      } finally {
        if (!controller.signal.aborted && seq === pricingSeqRef.current) {
          setIsPricingSyncing(false);
        }
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [catalog, selectedCodes, engravingText, isCatalogLoading, isOfflineFallback]);

  const effectivePricing = serverPricing ?? localPricing;

  const selectedOptionsByGroup = useMemo(() => {
    if (!catalog) return {};
    const codeSet = new Set(selectedCodes.map((c) => c.toLowerCase()));
    const map: Record<string, CustomComponentOptionDto | undefined> = {};
    for (const group of catalog.groups) {
      const match = group.options.find((opt) => codeSet.has(opt.code.toLowerCase()));
      if (match) map[group.groupKey] = match;
    }
    return map;
  }, [catalog, selectedCodes]);

  const groupsByKey = useMemo(() => {
    const map: Record<string, CustomComponentGroupDto> = {};
    if (catalog) {
      for (const g of catalog.groups) map[g.groupKey] = g;
    }
    return map;
  }, [catalog]);

  const steps = useMemo(() => (catalog ? buildStudioSteps(catalog) : []), [catalog]);

  const previewMediaBundle = useMemo(
    () =>
      resolveStudioPreviewMedia(
        catalog?.productSlug ?? slug,
        selectedOptionsByGroup,
      ),
    [catalog?.productSlug, slug, selectedOptionsByGroup],
  );

  const isKeyboard =
    catalog?.model3DType === "KEYBOARD_75" || catalog?.model3DType === "KEYBOARD_65";

  const activeSoundProfile = useMemo(() => {
    const switchProfile = selectedOptionsByGroup.switchType?.soundProfile;
    const plateProfile = selectedOptionsByGroup.plate?.soundProfile;
    return normalizeSoundProfile(switchProfile, plateProfile);
  }, [selectedOptionsByGroup.switchType, selectedOptionsByGroup.plate]);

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

        const exists = prev.some((c) => c.toLowerCase() === option.code.toLowerCase());
        if (exists) {
          return prev.filter((c) => c.toLowerCase() !== option.code.toLowerCase());
        }
        return [...prev, option.code];
      });
    },
    [catalog],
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

  // Sync URL ?tone= and ?budget= updates cleanly when navigating from AI Advisor
  useEffect(() => {
    const normalized = toneParam?.trim().toLowerCase();
    if (
      normalized === "thock" ||
      normalized === "clack" ||
      normalized === "creamy" ||
      normalized === "silent"
    ) {
      setAiTonePref(normalized);
    }
    const parsedBudget = budgetParam ? Number(budgetParam) : NaN;
    if (Number.isFinite(parsedBudget) && parsedBudget > 0) {
      setAiBudgetVnd(parsedBudget);
    } else if (catalog) {
      setAiBudgetVnd(Math.max(catalog.basePrice + 2_500_000, 6_000_000));
    }
  }, [budgetParam, catalog, toneParam]);

  const optionNameByCode = useMemo(() => {
    const map: Record<string, { name: string; groupLabel: string; priceDelta: number }> = {};
    if (!catalog) return map;
    for (const g of catalog.groups) {
      const cleanGroup = g.label.replace(/^\d+\.\s*/, "");
      for (const opt of g.options) {
        map[opt.code.toLowerCase()] = {
          name: opt.name,
          groupLabel: cleanGroup,
          priceDelta: opt.priceDelta,
        };
      }
    }
    return map;
  }, [catalog]);

  const toggleLockCode = useCallback((code: string) => {
    setLockedCodes((prev) => {
      const exists = prev.some((c) => c.toLowerCase() === code.toLowerCase());
      if (exists) return prev.filter((c) => c.toLowerCase() !== code.toLowerCase());
      return [...prev, code];
    });
  }, []);

  const currentAiPreviewKey = useMemo(
    () =>
      JSON.stringify({
        slug: catalog?.productSlug ?? "",
        aiMode,
        aiTonePref: isKeyboard ? aiTonePref : "",
        aiBudgetVnd,
        lockedCodes: [...lockedCodes].map((c) => c.toLowerCase()).sort(),
      }),
    [aiBudgetVnd, aiMode, aiTonePref, catalog?.productSlug, isKeyboard, lockedCodes],
  );

  const isAiPreviewStale = Boolean(
    aiBuildResponse && lastAiPreviewKey && lastAiPreviewKey !== currentAiPreviewKey,
  );

  const handleAiSuggestBuild = useCallback(async () => {
    if (!catalog) return;
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    setIsAiLoading(true);
    setStatusNotice(null);
    setAiMessage(null);

    const requestKey = currentAiPreviewKey;

    try {
      const categorySlug =
        catalog.model3DType === "HEADPHONE_ARC"
          ? "tai-nghe"
          : catalog.model3DType === "MOUSE_PRO"
            ? "chuot-gaming"
            : "ban-phim-co";

      const req: AiSuggest3DBuildRequest = {
        productSlug: catalog.productSlug,
        categorySlug,
        soundPreference: isKeyboard ? aiTonePref : null,
        budgetVnd: aiBudgetVnd,
        selectedComponentCodes: selectedCodes,
        lockedComponentCodes: lockedCodes,
        optimizationMode: aiMode,
        preserveSelectedComponents: lockedCodes.length > 0 || aiMode === "preserve",
      };

      const res = await apiFetch<AiSuggest3DBuildResponse>("/api/ai/suggest-3d-build", {
        method: "POST",
        body: JSON.stringify(req),
        trackColdStart: false,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      // Final Tier-3 client-side lock check (BUG 10): NEVER surface a remote build that drops any locked component
      if (res.builds && res.builds.length > 0 && lockedCodes.length > 0) {
        const verifiedBuilds = res.builds.filter((b) =>
          verifyBuildPreservesLocks(catalog, b.componentCodes, lockedCodes).ok,
        );
        if (verifiedBuilds.length === 0) {
          const localSafe = buildOfflineStudioPreview(catalog, {
            budgetVnd: aiBudgetVnd,
            optimizationMode: aiMode,
            soundPreference: isKeyboard ? aiTonePref : null,
            selectedCodes,
            lockedCodes,
            currentTotalPrice: effectivePricing.totalPrice,
          });
          setAiBuildResponse(localSafe);
          setLastAiPreviewKey(requestKey);
          setSelectedAiBuildIdx(0);
          setAiMessage(localSafe.summaryReason);
          return;
        }
        res.builds = verifiedBuilds;
        res.recommendedBuild = verifiedBuilds[0];
      }

      setAiBuildResponse(res);
      setLastAiPreviewKey(requestKey);
      setSelectedAiBuildIdx(0);
      setAiMessage(
        res.summaryReason ||
          (res.builds.length > 0
            ? "Đã tạo phương án phối linh kiện. Xem trước thay đổi và bấm Áp dụng khi ưng ý."
            : "Không tìm thấy cấu hình phù hợp với tiêu chí hiện tại."),
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const offlinePreview = buildOfflineStudioPreview(catalog, {
        budgetVnd: aiBudgetVnd,
        optimizationMode: aiMode,
        soundPreference: isKeyboard ? aiTonePref : null,
        selectedCodes,
        lockedCodes,
        currentTotalPrice: effectivePricing.totalPrice,
      });
      setAiBuildResponse(offlinePreview);
      setLastAiPreviewKey(requestKey);
      setSelectedAiBuildIdx(0);
      setAiMessage(offlinePreview.summaryReason);
    } finally {
      if (!controller.signal.aborted) setIsAiLoading(false);
    }
  }, [
    aiBudgetVnd,
    aiMode,
    aiTonePref,
    catalog,
    currentAiPreviewKey,
    effectivePricing.totalPrice,
    isKeyboard,
    lockedCodes,
    selectedCodes,
  ]);

  const handleApplyAiBuild = useCallback(
    (build: AiOptimizedBuildDto) => {
      if (!catalog || !build.compatible || isAiPreviewStale) return;
      if (build.productSlug.toLowerCase() !== catalog.productSlug.toLowerCase()) {
        setStatusNotice({
          type: "error",
          text: "Phương án không khớp sản phẩm hiện tại. Vui lòng tính lại gợi ý AI.",
        });
        return;
      }

      const merged = mergeCodesWithDefaults(catalog, build.componentCodes);
      const lockCheck = verifyBuildPreservesLocks(catalog, merged, lockedCodes);
      if (!lockCheck.ok) {
        setStatusNotice({
          type: "error",
          text: lockCheck.reason || "Phương án không giữ nguyên linh kiện đã khóa.",
        });
        return;
      }

      setPreviousAiSnapshot({
        codes: [...selectedCodes],
        locked: [...lockedCodes],
        engraving: engravingText,
      });
      setSelectedCodes(merged);
      setSavedShareCode(null);
      setSavedConfigId(null);
      dirtyAfterSaveRef.current = true;
      setStatusNotice({
        type: "success",
        text: `Đã áp dụng phương án "${build.label}" (${formatVnd(build.configurationTotal)}). Bạn có thể bấm Hoàn tác bất cứ lúc nào.`,
      });
      sendAiSignalNonBlocking({
        productSlug: catalog.productSlug,
        modelVersion: aiBuildResponse?.modelVersion ?? undefined,
        catalogVersion: aiBuildResponse?.catalogVersion ?? undefined,
        feedbackType: "studio_build_apply",
        signalType: "studio_build_apply",
      });
    },
    [
      aiBuildResponse?.catalogVersion,
      aiBuildResponse?.modelVersion,
      catalog,
      engravingText,
      isAiPreviewStale,
      lockedCodes,
      selectedCodes,
    ],
  );

  const handleUndoAiBuild = useCallback(() => {
    if (!previousAiSnapshot) return;
    setSelectedCodes(previousAiSnapshot.codes);
    setLockedCodes(previousAiSnapshot.locked);
    setEngravingText(previousAiSnapshot.engraving);
    setPreviousAiSnapshot(null);
    setSavedShareCode(null);
    setSavedConfigId(null);
    dirtyAfterSaveRef.current = true;
    setStatusNotice({
      type: "info",
      text: "Đã hoàn tác chính xác cấu hình, màu sắc, tổng giá và trạng thái khóa trước khi áp dụng AI.",
    });
  }, [previousAiSnapshot]);

  const saveConfigurationToServer = useCallback(async (): Promise<SavedConfigurationDto | null> => {
    if (!catalog) return null;
    const payload: SaveConfigurationRequest = {
      productSlug: catalog.productSlug,
      selectedComponentCodes: selectedCodes,
      engravingText: engravingText.trim() || null,
      previewImageUrl: previewMediaBundle.primary.imageUrl || null,
    };

    const saved = await apiFetch<SavedConfigurationDto>("/api/customizer/configurations", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    setSavedConfigId(saved.id);
    setSavedShareCode(saved.shareCode);
    dirtyAfterSaveRef.current = false;

    const url = `/studio-3d/${encodeURIComponent(catalog.productSlug)}?build=${encodeURIComponent(saved.shareCode)}`;
    router.replace(url, { scroll: false });
    return saved;
  }, [catalog, engravingText, previewMediaBundle.primary.imageUrl, router, selectedCodes]);

  const handleSaveAndShare = useCallback(async () => {
    if (!catalog || !effectivePricing.isValid || !effectivePricing.isInStock || isSaving) return;
    setIsSaving(true);
    setStatusNotice(null);

    try {
      const saved = await saveConfigurationToServer();
      if (!saved) return;

      const shareUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/studio-3d/${encodeURIComponent(catalog.productSlug)}?build=${encodeURIComponent(saved.shareCode)}`
          : `/studio-3d/${catalog.productSlug}?build=${saved.shareCode}`;

      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl).catch(() => {});
      }

      setStatusNotice({
        type: "success",
        text: `Đã lưu mã cấu hình ${saved.shareCode} và sao chép liên kết chia sẻ.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Không thể lưu cấu hình lên máy chủ lúc này.";
      setStatusNotice({
        type: "error",
        text:
          msg.includes("fetch") || msg.includes("Failed")
            ? "Không thể kết nối máy chủ để lưu mã chia sẻ lúc này. Vui lòng thử lại."
            : msg,
      });
    } finally {
      setIsSaving(false);
    }
  }, [
    catalog,
    effectivePricing.isInStock,
    effectivePricing.isValid,
    isSaving,
    saveConfigurationToServer,
  ]);

  const handleAddBuildToCart = useCallback(async () => {
    if (!effectivePricing.isValid || !effectivePricing.isInStock || isAddingCart) return;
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
          text: `Đã thêm cấu hình ${targetShareCode || ""} vào giỏ hàng.`,
        });
      } else {
        setStatusNotice({
          type: "error",
          text: "Không thể thêm cấu hình vào giỏ lúc này. Vui lòng thử lại.",
        });
      }
    } catch {
      setStatusNotice({
        type: "error",
        text: "Không thể đồng bộ cấu hình vào giỏ hàng lúc này. Vui lòng thử lại sau giây lát.",
      });
    } finally {
      setIsAddingCart(false);
    }
  }, [
    addCartItem,
    effectivePricing.isInStock,
    effectivePricing.isValid,
    isAddingCart,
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

  const summarizeStepSelection = useCallback(
    (step: StudioStepDef): string => {
      if (step.isReviewStep) {
        return `${effectivePricing.bomItems.length} hạng mục · ${formatVnd(effectivePricing.totalPrice)}`;
      }
      const names: string[] = [];
      for (const gk of step.groupKeys) {
        const group = groupsByKey[gk];
        if (!group) continue;
        const chosen = group.options.filter((opt) =>
          selectedCodes.some((c) => c.toLowerCase() === opt.code.toLowerCase()),
        );
        for (const opt of chosen) names.push(opt.name);
      }
      if (names.length === 0) return "Chưa chọn (tùy chọn)";
      return names.join(" · ");
    },
    [effectivePricing.bomItems.length, effectivePricing.totalPrice, groupsByKey, selectedCodes],
  );

  if (isCatalogLoading && !catalog) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center bg-[#0D0D0F] px-4 text-[#F5F5F7]">
        <div className="flex items-center gap-3">
          <Loader2 className="h-5 w-5 animate-spin text-[#F05A3E]" />
          <p className="text-sm text-[#B1B1B8]">Đang tải cấu hình Studio 3D…</p>
        </div>
      </div>
    );
  }

  if (unsupportedSlug || !catalog) {
    return (
      <div className="min-h-screen bg-[#0D0D0F] px-4 py-14 text-[#F5F5F7]">
        <div
          data-testid="studio-unsupported-state"
          className="mx-auto max-w-2xl rounded-2xl border border-white/12 bg-[#19191C] p-6 sm:p-8"
        >
          <p className="text-xs font-semibold text-[#F05A3E]">GEARVN Studio 3D</p>
          <h1 className="mt-2 font-heading text-2xl font-bold">
            Sản phẩm này không hỗ trợ tùy chỉnh 3D
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#B1B1B8]">
            Mẫu <span className="font-mono-tech text-[#F5F5F7]">{slug}</span> là sản phẩm hoàn thiện sẵn. Bạn có thể xem chi tiết sản phẩm hoặc mở 1 trong 4 mẫu hỗ trợ Studio 3D bên dưới.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={`/products/${encodeURIComponent(slug)}`}
              prefetch={false}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#AE2E17]"
            >
              Xem chi tiết sản phẩm
            </Link>
            <Link
              href="/products"
              prefetch={false}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F5F5F7]"
            >
              Quay lại danh mục
            </Link>
          </div>

          <div className="mt-8 border-t border-white/10 pt-5">
            <p className="mb-3 text-xs font-semibold text-[#B1B1B8]">
              4 mẫu hỗ trợ Studio 3D
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {FLAGSHIP_STUDIO_TABS.map((tab) => (
                <Link
                  key={tab.slug}
                  href={`/studio-3d/${tab.slug}`}
                  prefetch={false}
                  className="rounded-xl border border-white/12 bg-[#0D0D0F] px-4 py-3 hover:border-[#E3482B]"
                >
                  <p className="font-heading text-sm font-bold text-[#F5F5F7]">
                    {tab.shortLabel}
                  </p>
                  <p className="text-xs text-[#B1B1B8]">{tab.categoryLabel}</p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const canPurchase =
    effectivePricing.isValid && effectivePricing.isInStock && !isAddingCart;

  const activeAiBuild =
    aiBuildResponse && aiBuildResponse.builds.length > 0
      ? (aiBuildResponse.builds[selectedAiBuildIdx] ?? aiBuildResponse.builds[0])
      : null;
  const activeAiChangedCodes = activeAiBuild
    ? activeAiBuild.componentCodes.filter(
        (c) => !selectedCodes.some((s) => s.toLowerCase() === c.toLowerCase()),
      )
    : [];
  const activeAiDeltaFromCurrent = activeAiBuild
    ? activeAiBuild.configurationTotal - effectivePricing.totalPrice
    : 0;
  const activeAiRemainingBudget = activeAiBuild
    ? aiBudgetVnd - activeAiBuild.configurationTotal
    : 0;

  return (
    <div className="min-h-screen bg-[#0D0D0F] pb-32 text-[#F5F5F7] lg:pb-12">
      <div className="atelier-container py-4 sm:py-6">
        {/* Compact Studio Header + Single-row Model Switcher */}
        <div className="mb-5 flex flex-col gap-3 border-b border-white/10 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl font-bold tracking-tight text-[#F5F5F7] sm:text-2xl">
                {catalog.productName}
              </h1>
              {savedShareCode && (
                <span
                  data-testid="active-share-code"
                  className="font-mono-tech rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300"
                >
                  Mã: {savedShareCode}
                </span>
              )}
              {isOfflineFallback && (
                <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">
                  Dữ liệu xem trước
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#B1B1B8] sm:text-sm">
              Khung nền{" "}
              <span className="tabular-price font-semibold text-[#F5F5F7]">
                {formatVnd(catalog.basePrice)}
              </span>{" "}
              · cộng từng linh kiện tùy chọn
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FLAGSHIP_STUDIO_TABS.map((tab) => {
              const active = tab.slug === catalog.productSlug;
              return (
                <Link
                  key={tab.slug}
                  href={`/studio-3d/${tab.slug}`}
                  prefetch={false}
                  className={`min-h-[40px] shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#E3482B] bg-[#C7381E] text-white"
                      : "border-white/12 bg-[#19191C] text-[#B1B1B8] hover:border-white/30 hover:text-[#F5F5F7]"
                  }`}
                >
                  {tab.shortLabel}
                </Link>
              );
            })}
          </div>
        </div>

        {/* MAIN WORKBENCH: 65% Stage (8 cols) / 35% Controls (4 cols) on Desktop */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* LEFT ~65%: Sticky Stage + Sound Test + AI Config */}
          <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-span-8">
            <div className="flex items-center justify-between lg:hidden">
              <span className="text-xs font-medium text-[#B1B1B8]">
                Khung xem {previewMediaBundle.primary.colorName || catalog.productName}
              </span>
              <button
                type="button"
                onClick={() => setCompactMobileStage((v) => !v)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#19191C] px-3 py-1 text-xs font-medium text-[#F5F5F7]"
              >
                {compactMobileStage ? (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Mở rộng khung xem</span>
                  </>
                ) : (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>Thu gọn khung xem</span>
                  </>
                )}
              </button>
            </div>

            <Studio3DCanvas
              key={catalog.productSlug}
              modelType={catalog.model3DType}
              productName={catalog.productName}
              previewMedia={previewMediaBundle.primary}
              gallery2D={previewMediaBundle.gallery}
              selectedOptionsByGroup={selectedOptionsByGroup}
              explodeFactor={explodeFactor}
              cameraPreset={cameraPreset}
              presetVersion={presetVersion}
              autoRotate={autoRotate}
              soundTestEnabled={soundEnabled}
              engravingText={engravingText}
              compactMobile={compactMobileStage}
              onModelClick={() => {
                if (soundEnabled && isKeyboard) {
                  playSwitchSound(activeSoundProfile);
                }
              }}
              onPresetChange={handlePresetChange}
              onExplodeChange={setExplodeFactor}
              onToggleAutoRotate={() => setAutoRotate((v) => !v)}
            />

            {/* Acoustic Sound Test (Keyboards) + AI Config Assist */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {isKeyboard && (
                <div className="rounded-2xl border border-white/10 bg-[#19191C] p-4">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F5F5F7]">
                      Nghe thử âm gõ
                    </span>
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      aria-pressed={soundEnabled}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0D0D0F] px-2.5 py-1 text-xs text-[#B1B1B8] hover:text-[#F5F5F7]"
                    >
                      {soundEnabled ? (
                        <>
                          <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Đang bật</span>
                        </>
                      ) : (
                        <>
                          <VolumeX className="h-3.5 w-3.5" />
                          <span>Đang tắt</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="test-sound-btn"
                      onClick={() => playSwitchCadence(activeSoundProfile)}
                      className="min-h-[40px] rounded-xl bg-[#C7381E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#AE2E17]"
                    >
                      Nghe thử · {SOUND_LABELS[activeSoundProfile] ?? activeSoundProfile}
                    </button>
                    {(["thock", "clack", "creamy", "silent"] as const).map((profile) => (
                      <button
                        key={profile}
                        type="button"
                        onClick={() => playSwitchSound(profile)}
                        className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                          activeSoundProfile === profile
                            ? "border-[#E3482B] bg-[#E3482B]/15 text-[#F5F5F7]"
                            : "border-white/12 bg-[#0D0D0F] text-[#B1B1B8] hover:text-[#F5F5F7]"
                        }`}
                      >
                        {profile}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div
                data-testid="studio-ai-optimizer"
                className={`rounded-2xl border border-white/10 bg-[#19191C] p-4 ${
                  isKeyboard ? "" : "sm:col-span-2"
                }`}
              >
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5F5F7]">
                    <Cpu className="h-3.5 w-3.5 text-[#F05A3E]" />
                    <span>Tối ưu cấu hình bằng AI</span>
                  </span>
                  {previousAiSnapshot && (
                    <button
                      type="button"
                      data-testid="studio-ai-undo-btn"
                      onClick={handleUndoAiBuild}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Hoàn tác</span>
                    </button>
                  )}
                </div>

                {/* Device-aware controls */}
                <div className="mb-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="studio-ai-mode"
                      className="mb-1 block text-[11px] text-[#B1B1B8]"
                    >
                      Mục tiêu tối ưu
                    </label>
                    <select
                      id="studio-ai-mode"
                      data-testid="studio-ai-mode-select"
                      value={aiMode}
                      onChange={(e) => setAiMode(e.target.value)}
                      className="min-h-[34px] w-full rounded-lg border border-white/15 bg-[#0D0D0F] px-2.5 py-1 text-xs text-[#F5F5F7]"
                    >
                      <option value="balanced">Cân bằng hiệu năng & giá</option>
                      <option value="budget">Tối ưu tiết kiệm</option>
                      <option value="performance">
                        {catalog.model3DType === "HEADPHONE_ARC"
                          ? "Ưu tiên âm thanh Studio"
                          : "Ưu tiên hiệu năng cao"}
                      </option>
                      {isKeyboard && <option value="sound">Tối ưu theo chất âm chọn</option>}
                      <option value="aesthetic">Hoàn thiện cao cấp</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="studio-ai-budget"
                      className="mb-1 block text-[11px] text-[#B1B1B8]"
                    >
                      Ngân sách tối đa (VNĐ)
                    </label>
                    <input
                      id="studio-ai-budget"
                      data-testid="studio-ai-budget-input"
                      type="number"
                      min={100000}
                      max={30000000}
                      step={100000}
                      value={aiBudgetVnd}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) setAiBudgetVnd(val);
                      }}
                      className="tabular-price min-h-[34px] w-full rounded-lg border border-white/15 bg-[#0D0D0F] px-2.5 py-1 text-xs text-[#F5F5F7]"
                    />
                  </div>
                </div>

                {isKeyboard && (
                  <div className="mb-2.5">
                    <label
                      htmlFor="studio-ai-tone"
                      className="mb-1 block text-[11px] text-[#B1B1B8]"
                    >
                      Chất âm mong muốn
                    </label>
                    <select
                      id="studio-ai-tone"
                      aria-label="Chọn gu âm thanh mong muốn"
                      data-testid="studio-ai-tone-select"
                      value={aiTonePref}
                      onChange={(e) =>
                        setAiTonePref(
                          e.target.value as "thock" | "clack" | "creamy" | "silent",
                        )
                      }
                      className="min-h-[34px] w-full rounded-lg border border-white/15 bg-[#0D0D0F] px-2.5 py-1 text-xs text-[#F5F5F7]"
                    >
                      <option value="thock">Trầm ấm (Thock)</option>
                      <option value="clack">Đanh rõ (Clack)</option>
                      <option value="creamy">Mượt êm (Creamy)</option>
                      <option value="silent">Yên tĩnh (Silent)</option>
                    </select>
                  </div>
                )}

                {lockedCodes.length > 0 && (
                  <div className="mb-2.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0D0F] px-2.5 py-2">
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#B1B1B8]">
                      <Lock className="h-3 w-3 text-[#F05A3E]" />
                      Đang giữ nguyên:
                    </span>
                    {lockedCodes.map((code) => {
                      const info = optionNameByCode[code.toLowerCase()];
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => toggleLockCode(code)}
                          title="Bấm để bỏ khóa"
                          className="inline-flex items-center gap-1 rounded-md border border-[#E3482B]/40 bg-[#E3482B]/15 px-2 py-0.5 text-[11px] font-medium text-[#F5F5F7]"
                        >
                          <span>{info?.name ?? code}</span>
                          <X className="h-3 w-3 text-[#F05A3E]" />
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  data-testid="ai-suggest-build-btn"
                  disabled={isAiLoading}
                  onClick={() => void handleAiSuggestBuild()}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[#E3482B]/60 bg-[#0D0D0F] px-4 py-2 text-xs font-semibold text-[#F5F5F7] transition-colors hover:bg-[#C7381E] hover:text-white disabled:opacity-50"
                >
                  {isAiLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Đang phân tích tổ hợp linh kiện…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-[#F05A3E]" />
                      <span>Xem trước gợi ý AI (không tự ghi đè)</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* AI Build Preview Panel — Preview BEFORE Apply + Diff + Undo */}
            {aiBuildResponse && (
              <div
                data-testid="studio-ai-preview"
                className="rounded-2xl border border-[#E3482B]/40 bg-[#19191C] p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="inline-flex items-center gap-1.5 font-semibold text-[#F5F5F7]">
                      <Sparkles className="h-3.5 w-3.5 text-[#F05A3E]" />
                      <span>Xem trước phương án phối linh kiện AI</span>
                    </p>
                    <p
                      data-testid="ai-build-reason"
                      className="mt-1 leading-relaxed text-[#B1B1B8]"
                    >
                      {aiBuildResponse.summaryReason || aiMessage}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Đóng xem trước AI"
                    onClick={() => setAiBuildResponse(null)}
                    className="rounded-lg border border-white/15 p-1.5 text-[#B1B1B8] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {(aiBuildResponse.isFallback ||
                  aiBuildResponse.source === "mock-rule-v1" ||
                  aiBuildResponse.source === "studio-offline-preview") && (
                  <div
                    data-testid="studio-ai-fallback-notice"
                    className="mt-2.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-[11px] text-[#B1B1B8]"
                  >
                    Hệ thống đang sử dụng gợi ý dự phòng dựa trên thông tin linh kiện hiện có.
                  </div>
                )}

                {isAiPreviewStale && (
                  <div
                    data-testid="studio-ai-stale-banner"
                    className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-200"
                  >
                    <span>
                      Bạn vừa thay đổi khóa linh kiện hoặc tiêu chí — vui lòng tính lại trước khi áp dụng.
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleAiSuggestBuild()}
                      className="rounded-lg bg-[#C7381E] px-2.5 py-1 font-semibold text-white hover:bg-[#AE2E17]"
                    >
                      Tính lại ngay
                    </button>
                  </div>
                )}

                {!activeAiBuild ? (
                  <div className="mt-3 rounded-xl border border-amber-400/35 bg-amber-500/12 p-3 text-amber-200">
                    <p className="font-semibold">
                      {aiBuildResponse.status === "incompatible_locks"
                        ? "Các linh kiện đang khóa không thể ghép tương thích."
                        : `Chưa tìm thấy tổ hợp tương thích trong ngân sách ${formatVnd(aiBudgetVnd)}.`}
                    </p>
                    {aiBuildResponse.conflictingComponentCodes &&
                      aiBuildResponse.conflictingComponentCodes.length > 0 && (
                        <p className="mt-1 text-[11px] text-amber-100/90">
                          Linh kiện liên quan:{" "}
                          {aiBuildResponse.conflictingComponentCodes
                            .map((c) => optionNameByCode[c.toLowerCase()]?.name || c)
                            .join(" · ")}
                        </p>
                      )}
                    {aiBuildResponse.status !== "incompatible_locks" &&
                      aiBuildResponse.minRequiredBudget && (
                        <button
                          type="button"
                          onClick={() => setAiBudgetVnd(aiBuildResponse.minRequiredBudget!)}
                          className="mt-2 rounded-lg border border-amber-300/40 bg-black/25 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-black/40"
                        >
                          Đặt ngân sách tối thiểu {formatVnd(aiBuildResponse.minRequiredBudget)}
                        </button>
                      )}
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    {/* Build tier tabs */}
                    {aiBuildResponse.builds.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {aiBuildResponse.builds.map((b, idx) => (
                          <button
                            key={`${b.tier}-${idx}`}
                            type="button"
                            onClick={() => setSelectedAiBuildIdx(idx)}
                            className={`min-h-[32px] rounded-lg border px-3 py-1 text-[11px] font-semibold transition-colors ${
                              selectedAiBuildIdx === idx
                                ? "border-[#E3482B] bg-[#C7381E] text-white"
                                : "border-white/12 bg-[#0D0D0F] text-[#B1B1B8] hover:text-white"
                            }`}
                          >
                            {b.label} · {formatVnd(b.configurationTotal)}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Price & Budget metrics */}
                    <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#0D0D0F] p-3 sm:grid-cols-3">
                      <div>
                        <p className="text-[11px] text-[#B1B1B8]">Tổng sau áp dụng</p>
                        <p className="tabular-price mt-0.5 text-sm font-bold text-[#F5F5F7]">
                          {formatVnd(activeAiBuild.configurationTotal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#B1B1B8]">Chênh so với hiện tại</p>
                        <p
                          className={`tabular-price mt-0.5 text-sm font-bold ${
                            activeAiDeltaFromCurrent <= 0 ? "text-emerald-300" : "text-amber-200"
                          }`}
                        >
                          {activeAiDeltaFromCurrent === 0
                            ? "Không đổi"
                            : `${activeAiDeltaFromCurrent > 0 ? "+" : "-"}${formatVnd(Math.abs(activeAiDeltaFromCurrent))}`}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#B1B1B8]">So với ngân sách</p>
                        <p
                          className={`tabular-price mt-0.5 text-sm font-bold ${
                            activeAiRemainingBudget >= 0 ? "text-emerald-300" : "text-[#F05A3E]"
                          }`}
                        >
                          {activeAiRemainingBudget >= 0
                            ? `Còn dư ${formatVnd(activeAiRemainingBudget)}`
                            : `Vượt ${formatVnd(Math.abs(activeAiRemainingBudget))}`}
                        </p>
                      </div>
                    </div>

                    {/* Highlight changed components */}
                    <div className="rounded-xl border border-white/10 bg-[#0D0D0F] p-3">
                      <p className="mb-1.5 text-[11px] font-semibold text-[#F5F5F7]">
                        {activeAiChangedCodes.length > 0
                          ? `Linh kiện sẽ thay đổi (${activeAiChangedCodes.length})`
                          : "Cấu hình hiện tại đã khớp phương án này"}
                      </p>
                      {activeAiChangedCodes.length > 0 && (
                        <ul className="space-y-1">
                          {activeAiChangedCodes.map((code) => {
                            const info = optionNameByCode[code.toLowerCase()];
                            const bomItem = activeAiBuild.bomItems?.find(
                              (b) => b.componentCode.toLowerCase() === code.toLowerCase(),
                            );
                            return (
                              <li
                                key={code}
                                className="flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="text-[#F5F5F7]">
                                  • {bomItem?.componentName || info?.name || code}
                                </span>
                                <span className="tabular-price shrink-0 text-[#F05A3E]">
                                  {(bomItem?.priceDelta ?? info?.priceDelta ?? 0) === 0
                                    ? "Tiêu chuẩn"
                                    : `+${formatVnd(bomItem?.priceDelta ?? info?.priceDelta ?? 0)}`}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    {activeAiBuild.reasons?.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-[#D8D8DF]">
                        {activeAiBuild.reasons.slice(0, 3).map((r, i) => (
                          <li key={i}>✓ {r}</li>
                        ))}
                      </ul>
                    )}

                    {activeAiBuild.tradeoffs?.length > 0 && (
                      <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                        {activeAiBuild.tradeoffs.map((t, i) => (
                          <p key={i}>• Lưu ý: {t}</p>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        data-testid="studio-ai-apply-btn"
                        disabled={!activeAiBuild.compatible || isAiPreviewStale}
                        onClick={() => handleApplyAiBuild(activeAiBuild)}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AE2E17] disabled:opacity-45"
                      >
                        <Check className="h-4 w-4" />
                        <span>Áp dụng cấu hình này</span>
                      </button>
                      {previousAiSnapshot && (
                        <button
                          type="button"
                          data-testid="studio-ai-undo-preview-btn"
                          onClick={handleUndoAiBuild}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-[#0D0D0F] px-3.5 py-2 text-xs font-semibold text-[#F5F5F7] hover:border-amber-400"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Hoàn tác</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {aiMessage && !aiBuildResponse && (
              <div
                data-testid="ai-build-reason"
                className="rounded-xl border border-white/15 bg-[#19191C] px-4 py-3 text-xs leading-relaxed text-[#F5F5F7]"
              >
                {aiMessage}
              </div>
            )}
          </div>

          {/* RIGHT ~35%: Collapsible Step Controls + Permanently Pinned Total & CTA */}
          <div className="min-w-0 lg:sticky lg:top-20 lg:col-span-4 lg:flex lg:max-h-[calc(100vh-11.25rem)] lg:flex-col lg:overflow-hidden lg:rounded-2xl lg:border lg:border-white/12 lg:bg-[#19191C]">
            {/* Scrollable Steps Area (normal page flow on mobile; inner scroll on desktop so bottom summary is always visible) */}
            <div className="space-y-3 lg:flex-1 lg:overflow-y-auto lg:p-4">
              {/* Compatibility Errors */}
              {effectivePricing.compatibilityErrors.length > 0 && (
                <div
                  data-testid="compatibility-error-banner"
                  role="alert"
                  className="rounded-xl border border-[#E3482B] bg-[#E3482B]/15 p-3.5 text-xs text-[#F5F5F7]"
                >
                  <p className="flex items-center gap-1.5 font-semibold text-[#F05A3E]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Cấu hình có linh kiện chưa tương thích</span>
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[#F5F5F7]/90">
                    {effectivePricing.compatibilityErrors.map((errMsg, idx) => (
                      <li key={idx}>{errMsg}</li>
                    ))}
                  </ul>
                </div>
              )}

              {effectivePricing.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-500/12 p-3 text-xs text-amber-200">
                  {effectivePricing.warnings.map((w, idx) => (
                    <p key={idx}>{w}</p>
                  ))}
                </div>
              )}

              {/* Accordion Steps (5 steps on K-75, tailored on other models) */}
              {steps.map((step, idx) => {
                const isOpen = openStepIndex === idx;
                const summary = summarizeStepSelection(step);

                return (
                  <section
                    key={step.id}
                    data-testid={`studio-step-${step.stepNumber}`}
                    className={`rounded-2xl border transition-colors ${
                      isOpen
                        ? "border-[#E3482B]/60 bg-[#141417]"
                        : "border-white/10 bg-[#141417]/75"
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      data-testid={`studio-step-toggle-${step.stepNumber}`}
                      onClick={() => setOpenStepIndex(isOpen ? -1 : idx)}
                      className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`font-mono-tech mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                            isOpen
                              ? "bg-[#C7381E] text-white"
                              : "bg-white/10 text-[#B1B1B8]"
                          }`}
                        >
                          {step.stepNumber}
                        </span>
                        <div className="min-w-0">
                          <h2 className="font-heading text-sm font-bold text-[#F5F5F7]">
                            {step.title}
                          </h2>
                          <p className="mt-0.5 truncate text-xs text-[#B1B1B8]">
                            {summary}
                          </p>
                        </div>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-[#B1B1B8]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#B1B1B8]" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="space-y-4 border-t border-white/10 px-4 pb-4 pt-3.5">
                        <p className="text-xs text-[#B1B1B8]">{step.subtitle}</p>

                        {/* Step 5 / Review Step: Full BOM Breakdown */}
                        {step.isReviewStep ? (
                          <div id="studio-bom-summary" className="space-y-3">
                            <div className="space-y-2 rounded-xl border border-white/10 bg-[#0D0D0F] p-3.5 text-xs">
                              <div className="flex items-center justify-between text-[#B1B1B8]">
                                <span>Khung nền sản phẩm</span>
                                <span className="tabular-price font-semibold text-[#F5F5F7]">
                                  {formatVnd(effectivePricing.basePrice)}
                                </span>
                              </div>
                              {effectivePricing.bomItems.map((item) => (
                                <div
                                  key={item.componentCode}
                                  className="flex items-start justify-between gap-3 border-t border-white/8 pt-2"
                                >
                                  <div className="min-w-0">
                                    <p className="text-[11px] text-[#B1B1B8]">
                                      {item.groupLabel.replace(/^\d+\.\s*/, "")}
                                    </p>
                                    <p className="font-medium text-[#F5F5F7]">
                                      {item.componentName}
                                    </p>
                                  </div>
                                  <span className="tabular-price shrink-0 font-semibold text-[#F5F5F7]">
                                    {item.priceDelta === 0
                                      ? "Tiêu chuẩn"
                                      : `+${formatVnd(item.priceDelta)}`}
                                  </span>
                                </div>
                              ))}
                              {engravingText.trim() && (
                                <div className="flex items-center justify-between border-t border-white/8 pt-2">
                                  <span className="text-[#B1B1B8]">Nội dung khắc laser</span>
                                  <span className="font-mono-tech font-semibold text-[#F5F5F7]">
                                    &ldquo;{engravingText.trim()}&rdquo;
                                  </span>
                                </div>
                              )}
                            </div>

                            {catalog.productSlug === "gearvn-k75-pro" && (
                              <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs leading-relaxed text-[#B1B1B8]">
                                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F05A3E]" />
                                <p>
                                  Bảng giá Studio 3D tính từ khung nền{" "}
                                  <span className="tabular-price text-[#F5F5F7]">
                                    {formatVnd(catalog.basePrice)}
                                  </span>{" "}
                                  cộng riêng từng linh kiện bạn chọn (vỏ hoàn thiện Studio, plate, 82 switch, keycap) để lắp thành bộ hoàn chỉnh — độc lập với giá bộ kit barebone đóng gói sẵn ở trang chi tiết.
                                </p>
                              </div>
                            )}

                            <Link
                              href={bookingHref}
                              prefetch={false}
                              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-[#0D0D0F] px-4 py-2 text-xs font-semibold text-[#F5F5F7] transition-colors hover:border-[#E3482B]"
                            >
                              <CalendarClock className="h-4 w-4 text-[#F05A3E]" />
                              <span>Đặt lịch thử cấu hình này tại Showroom</span>
                            </Link>
                          </div>
                        ) : (
                          step.groupKeys.map((gk) => {
                            const group = groupsByKey[gk];
                            if (!group) return null;
                            const isTextGroup =
                              group.selectionType.toUpperCase() === "TEXT_INPUT";
                            const textCapableOption = group.options.find((opt) =>
                              Boolean(parsePbrJson(opt.pbrMaterialJson).supportsText),
                            );

                            return (
                              <div key={group.id} className="space-y-2">
                                {step.groupKeys.length > 1 && (
                                  <div className="flex items-center justify-between">
                                    <h3 className="text-xs font-semibold text-[#F5F5F7]">
                                      {group.label.replace(/^\d+\.\s*/, "")}
                                    </h3>
                                    <span className="text-[11px] text-[#B1B1B8]">
                                      {group.isRequired ? "Bắt buộc" : "Tùy chọn"}
                                    </span>
                                  </div>
                                )}

                                <div className="grid grid-cols-1 gap-2">
                                  {group.options.map((opt) => {
                                    const isSelected = selectedCodes.some(
                                      (c) => c.toLowerCase() === opt.code.toLowerCase(),
                                    );
                                    const isLocked = lockedCodes.some(
                                      (c) => c.toLowerCase() === opt.code.toLowerCase(),
                                    );
                                    const outOfStock = opt.stockQty <= 0;

                                    return (
                                      <div
                                        key={opt.id}
                                        className={`flex min-h-[52px] items-center gap-2 rounded-xl border transition-colors ${
                                          isSelected
                                            ? "border-[#E3482B] bg-[#E3482B]/14"
                                            : "border-white/10 bg-[#0D0D0F]/75 hover:border-white/25"
                                        } ${outOfStock ? "opacity-45" : ""}`}
                                      >
                                        <button
                                          type="button"
                                          data-testid={`option-${opt.code}`}
                                          disabled={outOfStock}
                                          aria-pressed={isSelected}
                                          onClick={() => handleSelectOption(group, opt)}
                                          className={`flex flex-1 items-center gap-3 p-3 text-left ${
                                            outOfStock ? "cursor-not-allowed" : ""
                                          }`}
                                        >
                                          <span
                                            className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/25"
                                            style={{ backgroundColor: opt.swatchHex || "#232429" }}
                                          >
                                            {isSelected && (
                                              <Check className="h-3.5 w-3.5 text-white drop-shadow" />
                                            )}
                                          </span>

                                          <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold leading-snug text-[#F5F5F7]">
                                              {opt.name}
                                            </p>
                                            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px]">
                                              <span
                                                className={`tabular-price font-semibold ${
                                                  opt.priceDelta === 0
                                                    ? "text-[#B1B1B8]"
                                                    : "text-[#F05A3E]"
                                                }`}
                                              >
                                                {opt.priceDelta === 0
                                                  ? "Tiêu chuẩn"
                                                  : `+${formatVnd(opt.priceDelta)}`}
                                              </span>
                                              <span className="font-mono-tech text-[#B1B1B8]">
                                                {outOfStock ? "Hết hàng" : `Còn ${opt.stockQty}`}
                                              </span>
                                            </div>
                                          </div>
                                        </button>
                                        {isSelected && !outOfStock && (
                                          <button
                                            type="button"
                                            data-testid={`lock-component-${opt.code}`}
                                            aria-label={
                                              isLocked
                                                ? `Bỏ khóa ${opt.name}`
                                                : `Khóa ${opt.name} khi AI tối ưu`
                                            }
                                            aria-pressed={isLocked}
                                            title={
                                              isLocked
                                                ? "Đang khóa khi AI gợi ý — bấm để mở"
                                                : "Giữ linh kiện này khi AI gợi ý"
                                            }
                                            onClick={() => toggleLockCode(opt.code)}
                                            className={`mr-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                              isLocked
                                                ? "border-[#E3482B] bg-[#C7381E] text-white"
                                                : "border-white/15 bg-[#0D0D0F] text-[#B1B1B8] hover:text-white"
                                            }`}
                                          >
                                            {isLocked ? (
                                              <Lock className="h-3.5 w-3.5" />
                                            ) : (
                                              <Unlock className="h-3.5 w-3.5" />
                                            )}
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>

                                {(isTextGroup ||
                                  (textCapableOption &&
                                    selectedCodes.some(
                                      (c) =>
                                        c.toLowerCase() ===
                                        textCapableOption.code.toLowerCase(),
                                    ))) && (
                                  <div className="pt-2">
                                    <label
                                      htmlFor={`engraving-${group.groupKey}`}
                                      className="mb-1.5 block text-xs text-[#B1B1B8]"
                                    >
                                      Nội dung khắc laser (tối đa 100 ký tự)
                                    </label>
                                    <input
                                      id={`engraving-${group.groupKey}`}
                                      type="text"
                                      maxLength={100}
                                      value={engravingText}
                                      onChange={(e) =>
                                        handleEngravingChange(
                                          e.target.value,
                                          textCapableOption,
                                        )
                                      }
                                      placeholder="Ví dụ: GEARVN · 2026"
                                      className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0D0D0F] px-3 py-2 text-xs text-[#F5F5F7] placeholder:text-[#B1B1B8]/55 focus:border-[#E3482B] focus:outline-none"
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}

                        {/* Step Navigation */}
                        {idx < steps.length - 1 && (
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={() => setOpenStepIndex(idx + 1)}
                              className="min-h-[38px] rounded-lg border border-white/15 bg-[#0D0D0F] px-3.5 py-1.5 text-xs font-semibold text-[#F5F5F7] hover:border-[#E3482B]"
                            >
                              Tiếp theo: Bước {idx + 2} →
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>

            {/* PINNED DESKTOP SUMMARY & CTA FOOTER (Always visible inside right column) */}
            <div
              data-testid="studio-desktop-summary"
              className="mt-4 rounded-2xl border border-white/12 bg-[#19191C] p-4 lg:mt-0 lg:rounded-none lg:border-0 lg:border-t lg:border-white/12 lg:bg-[#141417]"
            >
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#B1B1B8]">
                    Tổng cấu hình ({effectivePricing.bomItems.length} linh kiện)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#B1B1B8]">
                    {isPricingSyncing
                      ? "Đang đối soát giá…"
                      : !effectivePricing.isValid
                        ? "Cần sửa lỗi tương thích"
                        : !effectivePricing.isInStock
                          ? "Có linh kiện hết hàng"
                          : `Hợp lệ · Lắp được tối đa ${effectivePricing.maxBuildableQty} bộ`}
                  </p>
                </div>
                <p
                  data-testid="studio-total-price"
                  aria-live="polite"
                  className="tabular-price font-heading text-2xl font-bold text-[#F5F5F7]"
                >
                  {formatVnd(effectivePricing.totalPrice)}
                </p>
              </div>

              {statusNotice && (
                <div
                  role="status"
                  className={`mt-3 rounded-xl border px-3 py-2 text-xs ${
                    statusNotice.type === "success"
                      ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                      : statusNotice.type === "error"
                        ? "border-[#E3482B]/60 bg-[#E3482B]/15 text-[#F5F5F7]"
                        : "border-white/15 bg-white/5 text-[#B1B1B8]"
                  }`}
                >
                  {statusNotice.text}
                </div>
              )}

              <div className="mt-3 space-y-2">
                <button
                  type="button"
                  data-testid="add-build-cart-btn"
                  disabled={!canPurchase}
                  onClick={() => void handleAddBuildToCart()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isAddingCart ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Đang thêm cấu hình vào giỏ…</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4" />
                      <span>Thêm cấu hình vào giỏ</span>
                    </>
                  )}
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="save-share-btn"
                    disabled={
                      isSaving || !effectivePricing.isValid || !effectivePricing.isInStock
                    }
                    onClick={() => void handleSaveAndShare()}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#0D0D0F] px-3 py-2 text-xs font-semibold text-[#F5F5F7] transition-colors hover:border-white/35 disabled:opacity-45"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>{isSaving ? "Đang lưu…" : "Lưu & chia sẻ"}</span>
                  </button>

                  <Link
                    href={bookingHref}
                    prefetch={false}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#0D0D0F] px-3 py-2 text-xs font-semibold text-[#F5F5F7] transition-colors hover:border-[#E3482B]"
                  >
                    <CalendarClock className="h-3.5 w-3.5 text-[#F05A3E]" />
                    <span>Đặt lịch thử</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MOBILE STICKY BOTTOM BAR WITH SAFE AREA */}
      <div
        data-testid="studio-mobile-sticky-bar"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-white/12 bg-[#0D0D0F]/96 px-4 pt-3 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setOpenStepIndex(steps.length - 1)}
            className="min-w-0 text-left"
          >
            <p className="text-[11px] text-[#B1B1B8]">
              {!effectivePricing.isValid ? "Cấu hình chưa hợp lệ" : "Tổng cấu hình"}
            </p>
            <p
              data-testid="studio-mobile-total-price"
              className="tabular-price text-lg font-bold text-[#F5F5F7]"
            >
              {formatVnd(effectivePricing.totalPrice)}
            </p>
          </button>

          <button
            type="button"
            disabled={!canPurchase}
            onClick={() => void handleAddBuildToCart()}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17] disabled:opacity-45"
          >
            {isAddingCart ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShoppingBag className="h-4 w-4" />
            )}
            <span>{isAddingCart ? "Đang thêm…" : "Thêm cấu hình vào giỏ"}</span>
          </button>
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
