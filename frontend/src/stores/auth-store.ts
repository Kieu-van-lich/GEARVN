import { create } from "zustand";
import {
  ApiError,
  apiFetch,
  clearStoredAuthTokens,
  getStoredAccessToken,
  getStoredRefreshToken,
  setStoredAccessToken,
  setStoredRefreshToken,
} from "@/lib/api-client";
import type { AuthResponse, UserProfileDto } from "@/lib/types";
import { useCartStore } from "@/stores/cart-store";
import { useWishlistStore } from "@/stores/wishlist-store";

export type AuthModalTab = "login" | "register" | "forgot";

interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
}

interface AuthState {
  accessToken: string | null;
  user: UserProfileDto | null;
  isInitialized: boolean;
  isSubmitting: boolean;
  isAuthModalOpen: boolean;
  authModalTab: AuthModalTab;
  error: string | null;
  openAuthModal: (tab?: AuthModalTab) => void;
  closeAuthModal: () => void;
  setAuthModalTab: (tab: AuthModalTab) => void;
  clearError: () => void;
  hydrateAuth: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<boolean>;
  register: (payload: RegisterPayload) => Promise<boolean>;
  loginWithGoogle: (idToken: string) => Promise<boolean>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  isInitialized: false,
  isSubmitting: false,
  isAuthModalOpen: false,
  authModalTab: "login",
  error: null,

  openAuthModal: (tab = "login") =>
    set({ isAuthModalOpen: true, authModalTab: tab, error: null }),

  closeAuthModal: () => set({ isAuthModalOpen: false, error: null }),

  setAuthModalTab: (tab) => set({ authModalTab: tab, error: null }),

  clearError: () => set({ error: null }),

  hydrateAuth: async () => {
    const token = getStoredAccessToken();
    const refresh = getStoredRefreshToken();
    if (!token && !refresh) {
      set({ accessToken: null, user: null, isInitialized: true });
      return;
    }

    set({ accessToken: token });
    try {
      const profile = await apiFetch<UserProfileDto>("/api/auth/me", {
        trackColdStart: false,
      });
      set({
        accessToken: getStoredAccessToken(),
        user: profile,
        isInitialized: true,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearStoredAuthTokens();
        set({ accessToken: null, user: null, isInitialized: true });
      } else {
        set({ isInitialized: true });
      }
    }
  },

  loginWithEmail: async (email, password) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await apiFetch<AuthResponse>("/api/auth/login", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email, password }),
      });
      setStoredAccessToken(res.accessToken);
      if (res.refreshToken) {
        setStoredRefreshToken(res.refreshToken);
      }
      set({
        accessToken: res.accessToken,
        user: res.user,
        isSubmitting: false,
        isAuthModalOpen: false,
        error: null,
      });
      await useCartStore.getState().mergeAfterLogin();
      await useWishlistStore.getState().mergeAfterLogin();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Đăng nhập thất bại.";
      set({ isSubmitting: false, error: message });
      return false;
    }
  },

  register: async (payload) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await apiFetch<AuthResponse>("/api/auth/register", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify(payload),
      });
      setStoredAccessToken(res.accessToken);
      if (res.refreshToken) {
        setStoredRefreshToken(res.refreshToken);
      }
      set({
        accessToken: res.accessToken,
        user: res.user,
        isSubmitting: false,
        isAuthModalOpen: false,
        error: null,
      });
      await useCartStore.getState().mergeAfterLogin();
      await useWishlistStore.getState().mergeAfterLogin();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Đăng ký tài khoản thất bại.";
      set({ isSubmitting: false, error: message });
      return false;
    }
  },

  loginWithGoogle: async (idToken) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await apiFetch<AuthResponse>("/api/auth/google", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ idToken }),
      });
      setStoredAccessToken(res.accessToken);
      if (res.refreshToken) {
        setStoredRefreshToken(res.refreshToken);
      }
      set({
        accessToken: res.accessToken,
        user: res.user,
        isSubmitting: false,
        isAuthModalOpen: false,
        error: null,
      });
      await useCartStore.getState().mergeAfterLogin();
      await useWishlistStore.getState().mergeAfterLogin();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Đăng nhập Google thất bại.";
      set({ isSubmitting: false, error: message });
      return false;
    }
  },

  logout: async () => {
    const refreshToken = getStoredRefreshToken();
    try {
      await apiFetch("/api/auth/logout", {
        method: "POST",
        skipAuth: false,
        trackColdStart: false,
        body: JSON.stringify({ refreshToken: refreshToken ?? "" }),
      });
    } catch {
      // Best-effort server revoke
    }
    clearStoredAuthTokens();
    set({ accessToken: null, user: null, error: null });
    await useCartStore.getState().fetchCart();
  },
}));
