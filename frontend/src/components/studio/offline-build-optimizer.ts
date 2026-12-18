import { evaluateConfigurationLocally } from "./offline-catalog";
import { formatVnd } from "@/lib/format";
import type {
  AiOptimizedBuildDto,
  AiSuggest3DBuildResponse,
  CustomComponentGroupDto,
  CustomComponentOptionDto,
  CustomizerCatalogDto,
} from "@/lib/types";

export interface OfflineStudioOptimizeInput {
  budgetVnd: number;
  optimizationMode: string;
  soundPreference?: string | null;
  selectedCodes?: string[];
  lockedCodes?: string[];
  currentTotalPrice?: number;
}

function buildBidirectionalIncompat(
  catalog: CustomizerCatalogDto,
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const addEdge = (a: string, b: string) => {
    const al = a.toLowerCase();
    const bl = b.toLowerCase();
    if (!map.has(al)) map.set(al, new Set());
    if (!map.has(bl)) map.set(bl, new Set());
    map.get(al)!.add(bl);
    map.get(bl)!.add(al);
  };

  for (const grp of catalog.groups) {
    for (const opt of grp.options) {
      if (!opt.compatibilityRulesJson) continue;
      try {
        const parsed = JSON.parse(opt.compatibilityRulesJson) as {
          incompatibleWith?: string[];
        };
        if (Array.isArray(parsed.incompatibleWith)) {
          for (const target of parsed.incompatibleWith) {
            if (typeof target === "string" && target.trim()) {
              addEdge(opt.code, target.trim());
            }
          }
        }
      } catch {
        // Ignore malformed compatibility JSON
      }
    }
  }
  return map;
}

function isCompatibleWithChosen(
  code: string,
  chosenLower: Set<string>,
  incompatMap: Map<string, Set<string>>,
): boolean {
  const conflicts = incompatMap.get(code.toLowerCase());
  if (!conflicts || chosenLower.size === 0) return true;
  for (const c of chosenLower) {
    if (conflicts.has(c)) return false;
  }
  return true;
}

export function verifyBuildPreservesLocks(
  catalog: CustomizerCatalogDto,
  candidateCodes: string[],
  lockedCodes: string[],
): { ok: boolean; conflictingCodes: string[]; reason?: string } {
  const optionByCode = new Map<
    string,
    { group: CustomComponentGroupDto; option: CustomComponentOptionDto }
  >();
  for (const g of catalog.groups) {
    for (const o of g.options) {
      optionByCode.set(o.code.toLowerCase(), { group: g, option: o });
    }
  }

  const candidateLower = new Set(candidateCodes.map((c) => c.trim().toLowerCase()));
  const missingLocks: string[] = [];
  for (const raw of lockedCodes) {
    const low = raw.trim().toLowerCase();
    if (!low) continue;
    const found = optionByCode.get(low);
    if (!found || !candidateLower.has(low)) {
      missingLocks.push(raw);
    }
  }

  if (missingLocks.length > 0) {
    return {
      ok: false,
      conflictingCodes: missingLocks,
      reason: `Phương án không giữ nguyên linh kiện đã khóa (${missingLocks.join(", ")}). Vui lòng tính lại gợi ý AI.`,
    };
  }

  const evalRes = evaluateConfigurationLocally(catalog, candidateCodes);
  if (!evalRes.isValid) {
    return {
      ok: false,
      conflictingCodes: missingLocks,
      reason: evalRes.compatibilityErrors[0] ?? "Cấu hình có xung đột tương thích linh kiện.",
    };
  }

  return { ok: true, conflictingCodes: [] };
}

interface SearchState {
  score: number;
  total: number;
  codes: string[];
}

function searchBestBuild(
  catalog: CustomizerCatalogDto,
  requiredGroups: CustomComponentGroupDto[],
  incompatMap: Map<string, Set<string>>,
  lockedByGroup: Map<string, CustomComponentOptionDto>,
  {
    budgetVnd,
    mode,
    soundPref,
    currentCodesLower,
    enforceBudget,
  }: {
    budgetVnd: number;
    mode: string;
    soundPref: string | null;
    currentCodesLower: Set<string>;
    enforceBudget: boolean;
  },
): SearchState | null {
  const pools: { group: CustomComponentGroupDto; options: CustomComponentOptionDto[] }[] = [];

  for (const grp of requiredGroups) {
    const locked = lockedByGroup.get(grp.groupKey);
    if (locked) {
      pools.push({ group: grp, options: [locked] });
      continue;
    }
    let opts = grp.options.filter((o) => o.stockQty > 0);
    if (opts.length === 0) opts = [...grp.options];
    if (opts.length === 0) return null;
    pools.push({ group: grp, options: opts });
  }

  const minSuffix = new Array<number>(pools.length + 1).fill(0);
  for (let i = pools.length - 1; i >= 0; i--) {
    const minDelta = Math.min(...pools[i].options.map((o) => o.priceDelta));
    minSuffix[i] = minSuffix[i + 1] + minDelta;
  }

  let beam: SearchState[] = [{ score: 0, total: catalog.basePrice, codes: [] }];

  for (let idx = 0; idx < pools.length; idx++) {
    const { group, options } = pools[idx];
    const minD = Math.min(...options.map((o) => o.priceDelta));
    const maxD = Math.max(...options.map((o) => o.priceDelta));
    const span = Math.max(1, maxD - minD);
    const nextBeam: SearchState[] = [];

    for (const st of beam) {
      const chosenLower = new Set(st.codes.map((c) => c.toLowerCase()));
      for (const opt of options) {
        if (!isCompatibleWithChosen(opt.code, chosenLower, incompatMap)) continue;
        const nextTotal = st.total + opt.priceDelta;
        if (enforceBudget && budgetVnd > 0 && nextTotal + minSuffix[idx + 1] > budgetVnd) {
          continue;
        }

        let sc = 0;
        const optSound = (opt.soundProfile ?? "").trim().toLowerCase();
        if (soundPref) {
          if (optSound === soundPref) {
            sc += mode === "sound" ? 4.2 : 3.0;
          } else if (
            soundPref === "silent" &&
            (optSound === "creamy" || optSound === "balanced") &&
            (group.groupKey === "plate" || group.groupKey === "switchType")
          ) {
            sc += 1.4;
          }
        }
        if (currentCodesLower.has(opt.code.toLowerCase())) {
          sc += mode === "preserve" ? 3.2 : 0.35;
        }
        const normCost = (opt.priceDelta - minD) / span;
        if (mode === "budget") {
          sc += (1.0 - normCost) * 3.0;
        } else if (mode === "performance" || mode === "aesthetic") {
          sc += normCost * 0.8;
        } else {
          sc += (1.0 - normCost) * 0.65;
        }

        nextBeam.push({
          score: st.score + sc,
          total: nextTotal,
          codes: [...st.codes, opt.code],
        });
      }
    }

    if (nextBeam.length === 0) return null;

    nextBeam.sort((a, b) => {
      const scoreDiff = Math.round(b.score * 1e6) - Math.round(a.score * 1e6);
      if (scoreDiff !== 0) return scoreDiff;
      if (mode === "budget" && a.total !== b.total) return a.total - b.total;
      return a.codes.join(",").localeCompare(b.codes.join(","));
    });
    beam = nextBeam.slice(0, 128);
  }

  return beam[0] ?? null;
}

function toBuildDto(
  catalog: CustomizerCatalogDto,
  codes: string[],
  {
    tier,
    label,
    budgetVnd,
    soundPref,
    currentCodesLower,
    currentTotalPrice,
    lockedCodes,
  }: {
    tier: string;
    label: string;
    budgetVnd: number;
    soundPref: string | null;
    currentCodesLower: Set<string>;
    currentTotalPrice?: number;
    lockedCodes: string[];
  },
): AiOptimizedBuildDto {
  const evalRes = evaluateConfigurationLocally(catalog, codes);
  const changed = codes.filter((c) => !currentCodesLower.has(c.toLowerCase()));
  const diff = budgetVnd > 0 ? evalRes.totalPrice - budgetVnd : 0;

  const reasons: string[] = [];
  const tradeoffs: string[] = [];

  if (soundPref) {
    const matched = evalRes.bomItems.filter(
      (b) => (b.soundProfile ?? "").trim().toLowerCase() === soundPref,
    );
    if (matched.length > 0) {
      reasons.push(
        `Chọn ${matched.slice(0, 2).map((m) => m.componentName).join(", ")} khớp chất âm ${soundPref}.`,
      );
    } else {
      tradeoffs.push(
        `${catalog.productName} hiện không có linh kiện chuyên biệt cho chất âm '${soundPref}'; chọn phương án êm và cân bằng nhất.`,
      );
    }
  }

  if (lockedCodes.length > 0) {
    reasons.push(`Giữ nguyên ${lockedCodes.length} linh kiện bạn đã khóa.`);
  }

  if (budgetVnd > 0) {
    if (diff <= 0) {
      reasons.push(
        `Tổng giá ${formatVnd(evalRes.totalPrice)} nằm gọn trong ngân sách (còn dư ${formatVnd(budgetVnd - evalRes.totalPrice)}).`,
      );
    } else {
      tradeoffs.push(
        `Tổng giá ${formatVnd(evalRes.totalPrice)} vượt ngân sách ${formatVnd(diff)}.`,
      );
    }
  }

  if (!evalRes.isInStock) {
    tradeoffs.push("Một số linh kiện trong phương án này hiện tạm hết hàng.");
  }

  if (reasons.length === 0) {
    reasons.push(`Tổ hợp linh kiện tương thích cho ${catalog.productName}.`);
  }

  return {
    tier,
    label,
    productSlug: catalog.productSlug,
    componentCodes: codes,
    changedComponentCodes: changed,
    basePrice: evalRes.basePrice,
    componentsTotal: evalRes.componentsTotal,
    configurationTotal: evalRes.totalPrice,
    priceDeltaFromCurrent:
      typeof currentTotalPrice === "number" ? evalRes.totalPrice - currentTotalPrice : null,
    budgetStatus: budgetVnd <= 0 ? "no_budget" : diff <= 0 ? "within_budget" : "exceeded",
    budgetDifference: diff,
    compatible: evalRes.isValid,
    inStock: evalRes.isInStock,
    reasons,
    tradeoffs,
    bomItems: evalRes.bomItems.map((b) => ({
      groupKey: b.groupKey,
      groupLabel: b.groupLabel,
      componentCode: b.componentCode,
      componentName: b.componentName,
      priceDelta: b.priceDelta,
      stockQty: b.stockQty,
      soundProfile: b.soundProfile ?? null,
    })),
  };
}

/**
 * Layer-3 Constraint-Based Offline Studio 3D Optimizer.
 * Guarantees locked components, bidirectional compatibility, required BOM groups,
 * true minRequiredBudget, and strict budget bounds even when Python/Backend is offline.
 */
export function buildOfflineStudioPreview(
  catalog: CustomizerCatalogDto,
  input: OfflineStudioOptimizeInput,
): AiSuggest3DBuildResponse {
  const isKeyboard =
    catalog.model3DType === "KEYBOARD_75" || catalog.model3DType === "KEYBOARD_65";
  const soundPref = isKeyboard && input.soundPreference ? input.soundPreference.trim().toLowerCase() : null;
  const mode = (input.optimizationMode || "balanced").trim().toLowerCase();
  const budgetVnd = Math.max(0, input.budgetVnd || 0);
  const lockedCodes = (input.lockedCodes ?? []).map((c) => c.trim()).filter(Boolean);
  const currentCodesLower = new Set(
    (input.selectedCodes ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean),
  );

  const requiredGroups = [...catalog.groups]
    .filter((g) => g.isRequired)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const byCode = new Map<
    string,
    { group: CustomComponentGroupDto; option: CustomComponentOptionDto }
  >();
  for (const g of catalog.groups) {
    for (const o of g.options) {
      byCode.set(o.code.toLowerCase(), { group: g, option: o });
    }
  }

  const incompatMap = buildBidirectionalIncompat(catalog);
  const lockedByGroup = new Map<string, CustomComponentOptionDto>();
  const lockedLowerSet = new Set<string>();

  for (const code of lockedCodes) {
    const low = code.toLowerCase();
    const pair = byCode.get(low);
    if (!pair) {
      return {
        source: "studio-offline-preview",
        modelVersion: "offline-constraint-v2.0",
        isFallback: true,
        status: "invalid_component",
        productSlug: catalog.productSlug,
        productName: catalog.productName,
        compatible: false,
        summaryReason: `Linh kiện đã khóa '${code}' không thuộc cấu hình ${catalog.productName}.`,
        builds: [],
        conflictingComponentCodes: [code],
      };
    }

    const prevInGroup = lockedByGroup.get(pair.group.groupKey);
    if (prevInGroup && prevInGroup.code.toLowerCase() !== low) {
      return {
        source: "studio-offline-preview",
        modelVersion: "offline-constraint-v2.0",
        isFallback: true,
        status: "incompatible_locks",
        productSlug: catalog.productSlug,
        productName: catalog.productName,
        compatible: false,
        summaryReason: `Bạn đang khóa 2 linh kiện trong cùng nhóm '${pair.group.label}': '${prevInGroup.name}' và '${pair.option.name}'. Vui lòng mở khóa một trong hai.`,
        builds: [],
        conflictingComponentCodes: [prevInGroup.code, pair.option.code],
      };
    }

    if (!isCompatibleWithChosen(pair.option.code, lockedLowerSet, incompatMap)) {
      const conflicts = incompatMap.get(low) ?? new Set<string>();
      const conflictList = [...lockedLowerSet].filter((c) => conflicts.has(c));
      const conflictNames = conflictList
        .map((c) => byCode.get(c)?.option.name || c)
        .join(", ");
      return {
        source: "studio-offline-preview",
        modelVersion: "offline-constraint-v2.0",
        isFallback: true,
        status: "incompatible_locks",
        productSlug: catalog.productSlug,
        productName: catalog.productName,
        compatible: false,
        summaryReason: `Linh kiện khóa '${pair.option.name}' xung đột tương thích với '${conflictNames}'. Không thể ghép chung — vui lòng mở khóa một trong hai.`,
        builds: [],
        conflictingComponentCodes: [...conflictList, pair.option.code],
      };
    }

    lockedByGroup.set(pair.group.groupKey, pair.option);
    lockedLowerSet.add(low);
  }

  // Compute exact minimum valid compatible build respecting locked components
  const minState = searchBestBuild(catalog, requiredGroups, incompatMap, lockedByGroup, {
    budgetVnd: 0,
    mode: "budget",
    soundPref: null,
    currentCodesLower: new Set(),
    enforceBudget: false,
  });

  if (!minState) {
    return {
      source: "studio-offline-preview",
      modelVersion: "offline-constraint-v2.0",
      isFallback: true,
      status: "incompatible_locks",
      productSlug: catalog.productSlug,
      productName: catalog.productName,
      compatible: false,
      summaryReason: `Không tìm thấy tổ hợp tương thích nào cho ${catalog.productName} khi giữ nguyên các linh kiện đang khóa.`,
      builds: [],
      conflictingComponentCodes: lockedCodes,
    };
  }

  const minRequiredBudget = minState.total;

  if (budgetVnd > 0 && minRequiredBudget > budgetVnd) {
    const upgradeDto = toBuildDto(catalog, minState.codes, {
      tier: "upgrade",
      label: "Phương án tối thiểu hợp lệ (vượt ngân sách)",
      budgetVnd,
      soundPref,
      currentCodesLower,
      currentTotalPrice: input.currentTotalPrice,
      lockedCodes,
    });
    return {
      source: "studio-offline-preview",
      modelVersion: "offline-constraint-v2.0",
      isFallback: true,
      status: "budget_exceeded",
      productSlug: catalog.productSlug,
      productName: catalog.productName,
      compatible: true,
      summaryReason: `Ngân sách ${formatVnd(budgetVnd)} chưa đủ cho cấu hình hoàn chỉnh gồm đủ linh kiện bắt buộc của ${catalog.productName} (tối thiểu ${formatVnd(minRequiredBudget)}).`,
      builds: [],
      upgradeBuild: upgradeDto,
      minRequiredBudget,
      conflictingComponentCodes: [],
    };
  }

  const builds: AiOptimizedBuildDto[] = [];
  const seenSigs = new Set<string>();

  const primaryState = searchBestBuild(catalog, requiredGroups, incompatMap, lockedByGroup, {
    budgetVnd,
    mode,
    soundPref,
    currentCodesLower,
    enforceBudget: true,
  });

  if (primaryState) {
    const dto = toBuildDto(catalog, primaryState.codes, {
      tier: "recommended",
      label: "Phương án phù hợp nhất",
      budgetVnd,
      soundPref,
      currentCodesLower,
      currentTotalPrice: input.currentTotalPrice,
      lockedCodes,
    });
    builds.push(dto);
    seenSigs.add(primaryState.codes.join("|"));
  }

  const budgetState = searchBestBuild(catalog, requiredGroups, incompatMap, lockedByGroup, {
    budgetVnd,
    mode: "budget",
    soundPref,
    currentCodesLower,
    enforceBudget: true,
  });
  if (budgetState && !seenSigs.has(budgetState.codes.join("|"))) {
    builds.push(
      toBuildDto(catalog, budgetState.codes, {
        tier: "budget",
        label: "Phương án tiết kiệm",
        budgetVnd,
        soundPref,
        currentCodesLower,
        currentTotalPrice: input.currentTotalPrice,
        lockedCodes,
      }),
    );
  }

  const primaryBuild = builds[0] ?? null;
  return {
    source: "studio-offline-preview",
    modelVersion: "offline-constraint-v2.0",
    isFallback: true,
    status: primaryBuild ? "ok" : "no_valid_build",
    productSlug: catalog.productSlug,
    productName: catalog.productName,
    compatible: true,
    summaryReason: primaryBuild
      ? `Hệ thống đang dùng bộ tối ưu dự phòng tại chỗ cho ${catalog.productName} (${formatVnd(primaryBuild.configurationTotal)}, tương thích 100%).`
      : `Không tìm thấy cấu hình phù hợp trong ngân sách ${formatVnd(budgetVnd)}.`,
    recommendedBuild: primaryBuild,
    builds,
    minRequiredBudget,
    conflictingComponentCodes: [],
  };
}
