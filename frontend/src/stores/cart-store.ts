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

export const useCartStore = create<CartState>((set, get) => ({
  cart: null,
  isDrawerOpen: false,
  isLoading: false,
  error: null,

  openDrawer: () => set({ isDrawerOpen: true }),
  closeDrawer: () => set({ isDrawerOpen: false }),
  toggleDrawer: () => set((s) => ({ isDrawerOpen: !s.isDrawerOpen })),
  clearError: () => set({ error: null }),

  fetchCart: async () => {
    set({ isLoading: true, error: null });
    try {
      const cart = await apiFetch<CartDto>("/api/cart", { trackColdStart: false });
      set({ cart, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  addItem: async (payload, openOnSuccess = true) => {
    set({ isLoading: true, error: null });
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
        isDrawerOpen: openOnSuccess ? true : get().isDrawerOpen,
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể thêm sản phẩm vào giỏ hàng.";
      set({ isLoading: false, error: message });
      return false;
    }
  },

  updateQuantity: async (itemId, quantity) => {
    set({ isLoading: true, error: null });
    try {
      const cart = await apiFetch<CartDto>(`/api/cart/items/${itemId}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity }),
      });
      set({ cart, isLoading: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể cập nhật số lượng.";
      set({ isLoading: false, error: message });
    }
  },

  removeItem: async (itemId) => {
    set({ isLoading: true, error: null });
    try {
      await apiFetch<void>(`/api/cart/items/${itemId}`, {
        method: "DELETE",
      });
      await get().fetchCart();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể xóa sản phẩm.";
      set({ isLoading: false, error: message });
    }
  },

  mergeAfterLogin: async () => {
    set({ isLoading: true, error: null });
    try {
      const sessionToken = getOrCreateCartSessionId();
      const cart = await apiFetch<CartDto>("/api/cart/merge", {
        method: "POST",
        body: JSON.stringify({ sessionToken }),
        trackColdStart: false,
      });
      set({ cart, isLoading: false });
    } catch {
      await get().fetchCart();
    }
  },
}));
