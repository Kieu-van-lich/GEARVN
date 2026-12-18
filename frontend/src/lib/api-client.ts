import { useColdStartStore } from "@/stores/cold-start-store";

const TOKEN_STORAGE_KEY = "gearvn_access_token";
const REFRESH_TOKEN_STORAGE_KEY = "gearvn_refresh_token";
const CART_SESSION_KEY = "gearvn_cart_session_id";
const COLD_START_THRESHOLD_MS = 2500;

const NO_REFRESH_PATHS = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/google",
  "/api/auth/refresh",
  "/api/auth/logout",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
];

let refreshInFlight: Promise<string | null> | null = null;

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return "http://localhost:5015";
}

export function getStoredAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAccessToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction errors
  }
}

export function getStoredRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredRefreshToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction errors
  }
}

export function clearStoredAuthTokens(): void {
  setStoredAccessToken(null);
  setStoredRefreshToken(null);
}

function generateUuidV4(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getOrCreateCartSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    let existing = window.localStorage.getItem(CART_SESSION_KEY);
    if (!existing) {
      existing = generateUuidV4();
      window.localStorage.setItem(CART_SESSION_KEY, existing);
    }
    return existing;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  status: number;
  payload: unknown;
  errorCode?: string;
  fieldErrors?: Record<string, string>;

  constructor(status: number, message: string, payload?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
    if (payload && typeof payload === "object") {
      const obj = payload as { errorCode?: unknown; fieldErrors?: unknown };
      if (typeof obj.errorCode === "string") {
        this.errorCode = obj.errorCode;
      }
      if (obj.fieldErrors && typeof obj.fieldErrors === "object") {
        this.fieldErrors = obj.fieldErrors as Record<string, string>;
      }
    }
  }
}

async function tryRefreshAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return null;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        clearStoredAuthTokens();
        return null;
      }

      const data = (await res.json()) as {
        accessToken?: string;
        refreshToken?: string | null;
      };
      if (!data.accessToken) {
        clearStoredAuthTokens();
        return null;
      }

      setStoredAccessToken(data.accessToken);
      if (data.refreshToken) {
        setStoredRefreshToken(data.refreshToken);
      }
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export interface ApiFetchOptions extends RequestInit {
  skipAuth?: boolean;
  trackColdStart?: boolean;
  _retriedAfterRefresh?: boolean;
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const {
    skipAuth = false,
    trackColdStart = true,
    _retriedAfterRefresh = false,
    headers: customHeaders,
    ...rest
  } = options;

  const isBrowser = typeof window !== "undefined";
  const shouldTrack = isBrowser && trackColdStart;
  const coldStartStore = useColdStartStore.getState();

  const headers = new Headers(customHeaders);
  if (rest.body && !(rest.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (isBrowser) {
    if (!skipAuth) {
      const token = getStoredAccessToken();
      if (token && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    }

    const sessionId = getOrCreateCartSessionId();
    if (sessionId && !headers.has("X-Cart-Session")) {
      headers.set("X-Cart-Session", sessionId);
    }
  }

  let markedSlow = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  if (shouldTrack) {
    coldStartStore.beginRequest();
    timer = setTimeout(() => {
      markedSlow = true;
      useColdStartStore.getState().markSlow();
    }, COLD_START_THRESHOLD_MS);
  }

  const normalizedPath = path.startsWith("http")
    ? path
    : `${getApiBaseUrl()}${path.startsWith("/") ? "" : "/"}${path}`;

  const pathOnly = normalizedPath.toLowerCase();
  const canAttemptRefresh =
    isBrowser &&
    !skipAuth &&
    !_retriedAfterRefresh &&
    Boolean(getStoredRefreshToken()) &&
    !NO_REFRESH_PATHS.some((p) => pathOnly.includes(p));

  try {
    const response = await fetch(normalizedPath, {
      ...rest,
      headers,
    });

    if (response.status === 401 && canAttemptRefresh) {
      const newToken = await tryRefreshAccessToken();
      if (shouldTrack) {
        if (timer) clearTimeout(timer);
        useColdStartStore.getState().endRequest(markedSlow, null);
      }
      if (newToken) {
        const retryHeaders = new Headers(customHeaders);
        retryHeaders.set("Authorization", `Bearer ${newToken}`);
        return apiFetch<T>(path, {
          ...rest,
          skipAuth,
          trackColdStart,
          headers: retryHeaders,
          _retriedAfterRefresh: true,
        });
      }
    }

    if (response.status === 204) {
      if (shouldTrack) {
        if (timer) clearTimeout(timer);
        useColdStartStore.getState().endRequest(markedSlow, null);
      }
      return undefined as T;
    }

    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }

    if (!response.ok) {
      const errObj = parsed as { error?: string; message?: string; title?: string } | null;
      const message =
        errObj?.error ??
        errObj?.message ??
        errObj?.title ??
        `Yêu cầu thất bại (${response.status}).`;

      if (shouldTrack) {
        if (timer) clearTimeout(timer);
        useColdStartStore.getState().endRequest(markedSlow, null);
      }
      throw new ApiError(response.status, message, parsed);
    }

    if (shouldTrack) {
      if (timer) clearTimeout(timer);
      useColdStartStore.getState().endRequest(markedSlow, null);
    }

    return parsed as T;
  } catch (err) {
    if (shouldTrack) {
      if (timer) clearTimeout(timer);
      const errMessage = err instanceof Error ? err.message : "Lỗi kết nối máy chủ.";
      useColdStartStore.getState().endRequest(markedSlow, err instanceof ApiError ? null : errMessage);
    }
    throw err;
  }
}
