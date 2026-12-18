import { create } from "zustand";
import { apiFetch, getStoredAccessToken } from "@/lib/api-client";
import type { WishlistItemDto } from "@/lib/types";

const GUEST_WISHLIST_KEY = "gearvn_wishlist_slugs";

function readGuestSlugs(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_WISHLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === "string")
      : [];
  } catch {
    return [];
  }
}

function writeGuestSlugs(slugs: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(slugs));
  } catch {
    // Ignore storage errors
  }
}

interface WishlistState {
  items: WishlistItemDto[];
  guestSlugs: string[];
  isLoading: boolean;
  initWishlist: () => Promise<void>;
  mergeAfterLogin: () => Promise<void>;
  toggleWishlist: (productId: string, productSlug: string, variantId?: string) => Promise<void>;
  removeWishlistItem: (productId: string, productSlug: string) => Promise<void>;
  isWishlisted: (productSlug: string) => boolean;
}

export const useWishlistStore = create<WishlistState>((set, get) => ({
  items: [],
  guestSlugs: [],
  isLoading: false,

  initWishlist: async () => {
    const guestSlugs = readGuestSlugs();
    set({ guestSlugs });
    if (getStoredAccessToken()) {
      set({ isLoading: true });
      try {
        const items = await apiFetch<WishlistItemDto[]>("/api/wishlist", {
          trackColdStart: false,
        });
        set({ items: Array.isArray(items) ? items : [], isLoading: false });
      } catch {
        set({ isLoading: false });
      }
    }
  },

  mergeAfterLogin: async () => {
    const localSlugs = readGuestSlugs();
    try {
      const items = await apiFetch<WishlistItemDto[]>("/api/wishlist/merge", {
        method: "POST",
        trackColdStart: false,
        body: JSON.stringify({ productSlugs: localSlugs }),
      });
      writeGuestSlugs([]);
      set({ items: Array.isArray(items) ? items : [], guestSlugs: [] });
    } catch {
      await get().initWishlist();
    }
  },

  toggleWishlist: async (productId, productSlug, variantId) => {
    const normSlug = productSlug.trim().toLowerCase();
    if (!getStoredAccessToken()) {
      const current = readGuestSlugs();
      const next = current.includes(normSlug)
        ? current.filter((s) => s !== normSlug)
        : [normSlug, ...current].slice(0, 50);
      writeGuestSlugs(next);
      set({ guestSlugs: next });
      return;
    }

    const exists = get().items.some((i) => i.productSlug.toLowerCase() === normSlug);
    if (exists) {
      await get().removeWishlistItem(productId, productSlug);
    } else {
      const items = await apiFetch<WishlistItemDto[]>("/api/wishlist/items", {
        method: "POST",
        trackColdStart: false,
        body: JSON.stringify({ productId, productSlug, variantId: variantId ?? null }),
      });
      set({ items: Array.isArray(items) ? items : [] });
    }
  },

  removeWishlistItem: async (productId, productSlug) => {
    const normSlug = productSlug.trim().toLowerCase();
    if (!getStoredAccessToken()) {
      const next = readGuestSlugs().filter((s) => s !== normSlug);
      writeGuestSlugs(next);
      set({ guestSlugs: next });
      return;
    }

    const items = await apiFetch<WishlistItemDto[]>(`/api/wishlist/items/${productId}`, {
      method: "DELETE",
      trackColdStart: false,
    });
    set({ items: Array.isArray(items) ? items : [] });
  },

  isWishlisted: (productSlug) => {
    const norm = productSlug.trim().toLowerCase();
    if (getStoredAccessToken()) {
      return get().items.some((i) => i.productSlug.toLowerCase() === norm);
    }
    return get().guestSlugs.includes(norm);
  },
}));
