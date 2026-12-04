import { create } from "zustand";

interface ColdStartState {
  activeRequests: number;
  slowRequests: number;
  isWakingUp: boolean;
  lastError: string | null;
  beginRequest: () => void;
  markSlow: () => void;
  endRequest: (wasSlow: boolean, error?: string | null) => void;
  clearError: () => void;
}

export const useColdStartStore = create<ColdStartState>((set) => ({
  activeRequests: 0,
  slowRequests: 0,
  isWakingUp: false,
  lastError: null,

  beginRequest: () =>
    set((state) => ({
      activeRequests: state.activeRequests + 1,
    })),

  markSlow: () =>
    set((state) => {
      const slowRequests = state.slowRequests + 1;
      return {
        slowRequests,
        isWakingUp: slowRequests > 0,
      };
    }),

  endRequest: (wasSlow, error = null) =>
    set((state) => {
      const activeRequests = Math.max(0, state.activeRequests - 1);
      const slowRequests = wasSlow
        ? Math.max(0, state.slowRequests - 1)
        : state.slowRequests;
      return {
        activeRequests,
        slowRequests,
        isWakingUp: slowRequests > 0,
        lastError: error ?? state.lastError,
      };
    }),

  clearError: () => set({ lastError: null }),
}));
