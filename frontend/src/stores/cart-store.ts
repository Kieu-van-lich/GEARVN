import { create } from "zustand";
import { apiFetch, getOrCreateCartSessionId } from "@/lib/api-client";
import type { CartDto, CartItemDto } from "@/lib/types";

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
  lastRemovedItem: CartItemDto | null;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
  clearError: () => void;
  clearLastRemoved: () => void;
  fetchCart: () => Promise<void>;
  addItem: (payload: AddCartItemPayload, openOnSuccess?: boolean) => Promise<boolean>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  undoRemove: () => Promise<void>;
  mergeAfterLogin: () => Promise<void>;
}

// In-flight deduplication guard so rapid double-clicks never post duplicate cart additions
let inFlightAddSignature: string | null = null;
// Per-item sequence counter to discard out-of-order PATCH responses
const itemSeqMap = new Map<string, number>();

export const useCartStore = create<CartState>((set, get) => ({
  cart: null,
  isDrawerOpen: false,
  isLoading: false,
  pendingMessage: null,
  mutatingItemId: null,
  error: null,
  lastRemovedItem: null,

  openDrawer: () => set({ isDrawerOpen: true }),
  closeDrawer: () => set({ isDrawerOpen: false }),
  toggleDrawer: () => set((s) => ({ isDrawerOpen: !s.isDrawerOpen })),
  clearError: () => set({ error: null }),
  clearLastRemoved: () => set({ lastRemovedItem: null }),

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
    const prevCart = get().cart;
    const nextSeq = (itemSeqMap.get(itemId) ?? 0) + 1;
    itemSeqMap.set(itemId, nextSeq);

    // Optimistic preview for instant feedback when increasing/decreasing
    if (prevCart && quantity > 0) {
      const optimisticItems = prevCart.items.map((item) =>
        item.id === itemId
          ? { ...item, quantity, lineTotal: item.unitPrice * quantity }
          : item,
      );
      const validItems = optimisticItems.filter((i) => !i.isUnavailable);
      set({
        cart: {
          ...prevCart,
          items: optimisticItems,
          totalQuantity: validItems.reduce((acc, i) => acc + i.quantity, 0),
          subtotal: validItems.reduce((acc, i) => acc + i.lineTotal, 0),
        },
        mutatingItemId: itemId,
        pendingMessage: "Đang cập nhật số lượng…",
        error: null,
      });
    } else {
      set({
        mutatingItemId: itemId,
        pendingMessage: "Đang cập nhật số lượng…",
        error: null,
      });
    }

    try {
      const cart = await apiFetch<CartDto>(`/api/cart/items/${itemId}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity }),
      });
      // Ignore stale out-of-order response
      if (itemSeqMap.get(itemId) !== nextSeq) {
        return;
      }
      set({ cart, mutatingItemId: null, pendingMessage: null });
    } catch (err) {
      if (itemSeqMap.get(itemId) !== nextSeq) {
        return;
      }
      const message =
        err instanceof Error ? err.message : "Không thể cập nhật số lượng lúc này.";
      set({
        cart: prevCart,
        mutatingItemId: null,
        pendingMessage: null,
        error: message,
      });
    }
  },

  removeItem: async (itemId) => {
    if (get().mutatingItemId === itemId) return;
    const removedSnapshot = get().cart?.items.find((i) => i.id === itemId) ?? null;
    const prevCart = get().cart;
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
      set({
        cart,
        isLoading: false,
        mutatingItemId: null,
        pendingMessage: null,
        lastRemovedItem: removedSnapshot,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Không thể xóa sản phẩm lúc này.";
      set({
        cart: prevCart,
        isLoading: false,
        mutatingItemId: null,
        pendingMessage: null,
        error: message,
      });
    }
  },

  undoRemove: async () => {
    const item = get().lastRemovedItem;
    if (!item) return;
    set({ lastRemovedItem: null });
    await get().addItem(
      item.itemType === "CUSTOM_3D"
        ? {
            savedConfigId: item.savedConfigId ?? undefined,
            shareCode: item.savedConfigId ? undefined : item.shareCode ?? undefined,
            quantity: item.quantity,
          }
        : {
            variantId: item.variantId ?? undefined,
            quantity: item.quantity,
          },
      false,
    );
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
