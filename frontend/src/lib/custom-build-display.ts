import { OFFLINE_CUSTOMIZER_CATALOGS } from "@/components/studio/offline-catalog";
import type {
  CustomBuildComponentSummaryDto,
  CustomizerCatalogDto,
} from "@/lib/types";

interface CatalogComponentLookupEntry {
  groupKey: string;
  groupLabel: string;
  componentCode: string;
  componentName: string;
  priceDelta: number;
  sortOrder: number;
}

let cachedOfflineLookup: Map<string, CatalogComponentLookupEntry> | null = null;

function getOfflineLookup(): Map<string, CatalogComponentLookupEntry> {
  if (cachedOfflineLookup) return cachedOfflineLookup;
  const map = new Map<string, CatalogComponentLookupEntry>();
  for (const catalog of Object.values(OFFLINE_CUSTOMIZER_CATALOGS)) {
    for (const group of catalog.groups) {
      for (const opt of group.options) {
        map.set(opt.code.toLowerCase(), {
          groupKey: group.groupKey,
          groupLabel: group.label,
          componentCode: opt.code,
          componentName: opt.name,
          priceDelta: opt.priceDelta,
          sortOrder: group.sortOrder,
        });
      }
    }
  }
  cachedOfflineLookup = map;
  return map;
}

export function buildCatalogLookup(
  catalog?: CustomizerCatalogDto | null,
): Map<string, CatalogComponentLookupEntry> {
  const map = new Map(getOfflineLookup());
  if (catalog) {
    for (const group of catalog.groups) {
      for (const opt of group.options) {
        map.set(opt.code.toLowerCase(), {
          groupKey: group.groupKey,
          groupLabel: group.label,
          componentCode: opt.code,
          componentName: opt.name,
          priceDelta: opt.priceDelta,
          sortOrder: group.sortOrder,
        });
      }
    }
  }
  return map;
}

export function extractCodesFromSnapshotJson(snapshotJson?: string | null): {
  codes: string[];
  engravingText: string | null;
} {
  if (!snapshotJson) return { codes: [], engravingText: null };
  try {
    const parsed = JSON.parse(snapshotJson) as unknown;
    const codes: string[] = [];
    const seen = new Set<string>();
    let engravingText: string | null = null;

    const visit = (node: unknown) => {
      if (!node) return;
      if (typeof node === "string") {
        const trimmed = node.trim();
        if (trimmed && !seen.has(trimmed.toLowerCase())) {
          seen.add(trimmed.toLowerCase());
          codes.push(trimmed);
        }
        return;
      }
      if (Array.isArray(node)) {
        for (const item of node) visit(item);
        return;
      }
      if (typeof node === "object") {
        for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
          const lower = k.toLowerCase();
          if (lower === "engravingtext" || lower === "text") {
            if (typeof v === "string" && v.trim()) {
              engravingText = v.trim();
            }
            continue;
          }
          visit(v);
        }
      }
    };

    visit(parsed);
    return { codes, engravingText };
  } catch {
    return { codes: [], engravingText: null };
  }
}

export function resolveReadableBuildComponents(params: {
  customComponents?: CustomBuildComponentSummaryDto[] | null;
  codes?: string[] | null;
  snapshotJson?: string | null;
  catalog?: CustomizerCatalogDto | null;
}): {
  components: CustomBuildComponentSummaryDto[];
  engravingText: string | null;
} {
  const { customComponents, codes, snapshotJson, catalog } = params;
  const parsedSnapshot = extractCodesFromSnapshotJson(snapshotJson);

  if (customComponents && customComponents.length > 0) {
    return {
      components: customComponents,
      engravingText: parsedSnapshot.engravingText,
    };
  }

  const lookup = buildCatalogLookup(catalog);
  const targetCodes = codes && codes.length > 0 ? codes : parsedSnapshot.codes;

  const resolved: Array<CatalogComponentLookupEntry> = [];
  const seen = new Set<string>();
  for (const raw of targetCodes) {
    const key = raw.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const hit = lookup.get(key);
    if (hit) {
      resolved.push(hit);
    }
  }

  resolved.sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    components: resolved.map((r) => ({
      groupKey: r.groupKey,
      groupLabel: r.groupLabel,
      componentCode: r.componentCode,
      componentName: r.componentName,
      priceDelta: r.priceDelta,
    })),
    engravingText: parsedSnapshot.engravingText,
  };
}

/**
 * Strip numeric prefixes like "01. " from group labels so compact UI lists read cleanly.
 */
export function cleanGroupLabel(label: string): string {
  return label.replace(/^\d+\.\s*/, "").trim();
}
