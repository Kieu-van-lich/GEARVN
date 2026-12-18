import { create } from "zustand";
import { apiFetch, getOrCreateCartSessionId } from "@/lib/api-client";
import type { CartDto } from "@/lib/types";

interface AddCartItemPayload {
  variantId?: string;
  savedConfigId?: string;
  shareCode?: string;
  quantity?: number;
}

interface CartState {
  cart: CartDto | null;
  isDrawerOpen: boolean;
  isLoading: boolean;
  pendingMessage: string | null;
  mutatingItemId: string | null;
  error: string | null;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
  clearError: () => void;
  fetchCart: () => Promise<void>;
  addItem: (payload: AddCartItemPayload, openOnSuccess?: boolean) => Promise<boolean>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  mergeAfterLogin: () => Promise<void>;
}

// In-flight deduplication guard so rapid double-clicks never post duplicate cart additions
let inFlightAddSignature: string | null = null;

export const useCartStore = create<CartState>((set, get) => ({
  cart: null,
  isDrawerOpen: false,
  isLoading: false,
  pendingMessage: null,
  mutatingItemId: null,
  error: null,

  openDrawer: () => set({ isDrawerOpen: true }),
  closeDrawer: () => set({ isDrawerOpen: false }),
  toggleDrawer: () => set((s) => ({ isDrawerOpen: !s.isDrawerOpen })),
  clearError: () => set({ error: null }),

  fetchCart: async () => {
    set({ isLoading: true, pendingMessage: "Đang tải giỏ hàng…", error: null });
    try {
      const cart = await apiFetch<CartDto>("/api/cart", { trackColdStart: false });
      set({ cart, isLoading: false, pendingMessage: null });
    } catch {
      set({ isLoading: false, pendingMessage: null });
    }
  },

  addItem: async (payload, openOnSuccess = true) => {
    const signature = JSON.stringify({
      v: payload.variantId ?? null,
      s: payload.savedConfigId ?? null,
      c: payload.shareCode ?? null,
      q: payload.quantity ?? 1,
    });
    if (inFlightAddSignature === signature) {
      return false;
    }
    inFlightAddSignature = signature;

    const prevCount = get().cart?.totalQuantity ?? 0;
    set({
      isLoading: true,
      pendingMessage: "Đang thêm sản phẩm vào giỏ…",
      error: null,
    });

    try {
      const cart = await apiFetch<CartDto>("/api/cart/items", {
        method: "POST",
        body: JSON.stringify({
          variantId: payload.variantId ?? null,
          savedConfigId: payload.savedConfigId ?? null,
          shareCode: payload.shareCode ?? null,
          quantity: payload.quantity ?? 1,
        }),
      });
      set({
        cart,
        isLoading: false,
        pendingMessage: null,
        isDrawerOpen: openOnSuccess ? true : get().isDrawerOpen,
      });
      return true;
    } catch (err) {
      // Reconcile cart state before asking the user to retry, in case the request succeeded before connection dropped
      try {
        const reconciled = await apiFetch<CartDto>("/api/cart", {
          trackColdStart: false,
        });
        if (reconciled.totalQuantity > prevCount) {
          set({
            cart: reconciled,
            isLoading: false,
            pendingMessage: null,
            error: null,
            isDrawerOpen: openOnSuccess ? true : get().isDrawerOpen,
          });
          return true;
        }
      } catch {
        // Ignore reconciliation error and surface friendly error message below
      }

      const message =
        err instanceof Error && !err.message.includes("Failed to fetch")
          ? err.message
          : "Không thể thêm sản phẩm vào giỏ lúc này. Vui lòng kiểm tra kết nối và thử lại.";
      set({ isLoading: false, pendingMessage: null, error: message });
      return false;
    } finally {
      if (inFlightAddSignature === signature) {
        inFlightAddSignature = null;
      }
    }
  },

  updateQuantity: async (itemId, quantity) => {
    if (get().mutatingItemId === itemId) return;
    set({
      isLoading: true,
      mutatingItemId: itemId,
      pendingMessage: "Đang cập nhật số lượng…",
      error: null,
    });
    try {
      const cart = await apiFetch<CartDto>(`/api/cart/items/${itemId}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity }),
      });
      set({ cart, isLoading: false, mutatingItemId: null, pendingMessage: null });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Không thể cập nhật số lượng lúc này.";
      set({ isLoading: false, mutatingItemId: null, pendingMessage: null, error: message });
    }
  },

  removeItem: async (itemId) => {
    if (get().mutatingItemId === itemId) return;
    set({
      isLoading: true,
      mutatingItemId: itemId,
      pendingMessage: "Đang xóa sản phẩm khỏi giỏ…",
      error: null,
    });
    try {
      await apiFetch<void>(`/api/cart/items/${itemId}`, {
        method: "DELETE",
      });
      const cart = await apiFetch<CartDto>("/api/cart", { trackColdStart: false });
      set({ cart, isLoading: false, mutatingItemId: null, pendingMessage: null });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Không thể xóa sản phẩm lúc này.";
      set({ isLoading: false, mutatingItemId: null, pendingMessage: null, error: message });
    }
  },

  mergeAfterLogin: async () => {
    set({ isLoading: true, pendingMessage: "Đang đồng bộ giỏ hàng…", error: null });
    try {
      const sessionToken = getOrCreateCartSessionId();
      const cart = await apiFetch<CartDto>("/api/cart/merge", {
        method: "POST",
        body: JSON.stringify({ sessionToken }),
        trackColdStart: false,
      });
      set({ cart, isLoading: false, pendingMessage: null });
    } catch {
      await get().fetchCart();
    }
  },
}));
