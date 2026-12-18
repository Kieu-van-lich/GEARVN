"use client";

import { apiFetch } from "@/lib/api-client";
import type { AiFeedbackRequest, AiUserProfileDto } from "@/lib/types";

const PROFILE_STORAGE_KEY = "gearvn_ai_content_profile_v1";
const SESSION_STORAGE_KEY = "gearvn_ai_session_v1";

interface StoredProfile {
  preferredCategories: string[];
  viewedSlugs: string[];
  recentPrices: number[];
}

function getSessionId(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    let id = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!id) {
      id = `ses-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return "anon";
  }
}

function readStored(): StoredProfile {
  if (typeof window === "undefined") {
    return { preferredCategories: [], viewedSlugs: [], recentPrices: [] };
  }
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { preferredCategories: [], viewedSlugs: [], recentPrices: [] };
    const parsed = JSON.parse(raw) as Partial<StoredProfile>;
    return {
      preferredCategories: Array.isArray(parsed.preferredCategories)
        ? parsed.preferredCategories.slice(0, 6)
        : [],
      viewedSlugs: Array.isArray(parsed.viewedSlugs) ? parsed.viewedSlugs.slice(0, 12) : [],
      recentPrices: Array.isArray(parsed.recentPrices) ? parsed.recentPrices.slice(0, 10) : [],
    };
  } catch {
    return { preferredCategories: [], viewedSlugs: [], recentPrices: [] };
  }
}

function writeStored(data: StoredProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore private-mode storage errors
  }
}

export function recordProductViewSignal(slug: string, categorySlug?: string, price?: number): void {
  if (!slug) return;
  const current = readStored();
  const nextSlugs = [slug, ...current.viewedSlugs.filter((s) => s !== slug)].slice(0, 12);
  const nextCats = categorySlug
    ? [categorySlug, ...current.preferredCategories.filter((c) => c !== categorySlug)].slice(0, 5)
    : current.preferredCategories;
  const nextPrices =
    typeof price === "number" && price > 0
      ? [price, ...current.recentPrices].slice(0, 10)
      : current.recentPrices;
  writeStored({
    preferredCategories: nextCats,
    viewedSlugs: nextSlugs,
    recentPrices: nextPrices,
  });
}

export function getAiUserProfile(): AiUserProfileDto | undefined {
  const data = readStored();
  if (data.viewedSlugs.length === 0 && data.preferredCategories.length === 0) {
    return undefined;
  }
  let priceBand: { min: number; max: number } | undefined;
  if (data.recentPrices.length >= 2) {
    const min = Math.min(...data.recentPrices);
    const max = Math.max(...data.recentPrices);
    priceBand = { min: Math.floor(min * 0.8), max: Math.ceil(max * 1.2) };
  }
  return {
    preferredCategories: data.preferredCategories,
    viewedSlugs: data.viewedSlugs,
    preferredPriceBand: priceBand,
  };
}

/**
 * Non-blocking fire-and-forget behavioral / feedback signal emitter.
 * Never blocks checkout, cart, or navigation flows.
 */
export function sendAiSignalNonBlocking(payload: Omit<AiFeedbackRequest, "sessionId">): void {
  if (typeof window === "undefined") return;
  const body: AiFeedbackRequest = {
    ...payload,
    sessionId: getSessionId(),
  };
  void apiFetch("/api/ai/feedback", {
    method: "POST",
    skipAuth: true,
    trackColdStart: false,
    body: JSON.stringify(body),
  }).catch(() => {
    // Telemetry is strictly non-blocking
  });
}
