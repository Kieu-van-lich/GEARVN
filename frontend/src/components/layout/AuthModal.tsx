"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, Lock, Mail, Phone, RefreshCw, User as UserIcon, X } from "lucide-react";
import { useAuthStore } from "@/stores/auth-store";
import { useDialogFocusTrap } from "@/components/ui/useDialogFocusTrap";

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || "";
const HAS_GOOGLE_CLIENT_ID = Boolean(GOOGLE_CLIENT_ID);
const GSI_SCRIPT_SRC = "https://accounts.google.com/gsi/client";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: Record<string, unknown>,
          ) => void;
        };
      };
    };
  }
}

// Module-level singleton guard so google.accounts.id.initialize() runs AT MOST ONCE per app lifecycle
let gsiInitializedForClientId: string | null = null;
let activeCredentialCallback: ((credential: string) => void) | null = null;

function ensureGsiInitialized(clientId: string): boolean {
  const gsiId = window.google?.accounts?.id;
  if (!gsiId) return false;
  if (gsiInitializedForClientId !== clientId) {
    gsiId.initialize({
      client_id: clientId,
      callback: (response) => {
        if (response.credential) {
          activeCredentialCallback?.(response.credential);
        }
      },
    });
    gsiInitializedForClientId = clientId;
  }
  return true;
}

function ensureGsiScriptRequested(forceReload = false): void {
  if (typeof document === "undefined") return;
  const existing = document.querySelector<HTMLScriptElement>(
    `script[src^="${GSI_SCRIPT_SRC}"]`,
  );
  if (existing && !forceReload) return;
  if (existing && forceReload) {
    existing.remove();
  }
  const script = document.createElement("script");
  script.src = GSI_SCRIPT_SRC;
  script.async = true;
  script.defer = true;
  document.head.appendChild(script);
}

function computeGoogleButtonWidth(containerWidth: number): number {
  const safeWidth = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 300;
  return Math.min(340, Math.max(240, Math.floor(safeWidth)));
}

function GoogleMarkIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.76H1.4v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.39 14.34A7.2 7.2 0 0 1 5.01 12c0-.81.14-1.6.38-2.34V6.57H1.4a12 12 0 0 0 0 10.86l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.4 6.57l3.99 3.09A7.18 7.18 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

type GsiLoadStatus = "loading" | "ready" | "error";

function SingletonGoogleSignInButton({
  clientId,
  onCredential,
}: {
  clientId: string;
  onCredential: (credential: string) => void;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonContainerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<GsiLoadStatus>("loading");
  const [retrySeq, setRetrySeq] = useState(0);

  useEffect(() => {
    activeCredentialCallback = onCredential;
    return () => {
      if (activeCredentialCallback === onCredential) {
        activeCredentialCallback = null;
      }
    };
  }, [onCredential]);

  useEffect(() => {
    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    setStatus("loading");
    ensureGsiScriptRequested(retrySeq > 0);

    const mountButton = () => {
      if (cancelled || !buttonContainerRef.current) return false;
      if (!ensureGsiInitialized(clientId)) return false;

      const measuredWidth = wrapperRef.current?.clientWidth ?? 300;
      const buttonWidth = computeGoogleButtonWidth(measuredWidth);

      buttonContainerRef.current.innerHTML = "";
      window.google?.accounts?.id?.renderButton(buttonContainerRef.current, {
        theme: "outline",
        shape: "rectangular",
        size: "large",
        text: "continue_with",
        width: buttonWidth,
        locale: "vi",
      });
      setStatus("ready");
      return true;
    };

    if (!mountButton()) {
      let attempts = 0;
      pollTimer = setInterval(() => {
        attempts += 1;
        if (mountButton()) {
          if (pollTimer) clearInterval(pollTimer);
        } else if (attempts >= 30) {
          if (pollTimer) clearInterval(pollTimer);
          if (!cancelled) {
            setStatus("error");
          }
        }
      }, 200);
    }

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [clientId, retrySeq]);

  return (
    <div ref={wrapperRef} className="w-full">
      <div
        ref={buttonContainerRef}
        data-testid="google-signin-button-slot"
        className={`flex min-h-[44px] w-full items-center justify-center overflow-hidden ${
          status === "ready" ? "" : "hidden"
        }`}
      />

      {status === "loading" && (
        <div
          data-testid="google-signin-loading"
          role="status"
          aria-live="polite"
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#171719]/15 bg-[#F6F5F2] px-4 py-2.5 text-xs font-medium text-[#595962]"
        >
          <Loader2 className="h-4 w-4 animate-spin text-[#C7381E]" />
          <span>Đang tải nút đăng nhập Google…</span>
        </div>
      )}

      {status === "error" && (
        <div
          data-testid="google-signin-error"
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#171719]/15 bg-[#F6F5F2] px-3.5 py-2.5 text-xs text-[#171719]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <GoogleMarkIcon />
            <span className="leading-snug text-[#595962]">
              Không thể tải dịch vụ đăng nhập Google. Vui lòng kiểm tra kết nối hoặc trình chặn quảng cáo.
            </span>
          </div>
          <button
            type="button"
            data-testid="google-signin-retry-btn"
            onClick={() => setRetrySeq((n) => n + 1)}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-[#171719]/20 bg-white px-3 py-1 text-xs font-semibold text-[#171719] transition-colors hover:border-[#C7381E] hover:text-[#C7381E]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Thử tải lại</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function AuthModal() {
  const isAuthModalOpen = useAuthStore((s) => s.isAuthModalOpen);
  const authModalTab = useAuthStore((s) => s.authModalTab);
  const isSubmitting = useAuthStore((s) => s.isSubmitting);
  const error = useAuthStore((s) => s.error);
  const closeAuthModal = useAuthStore((s) => s.closeAuthModal);
  const setAuthModalTab = useAuthStore((s) => s.setAuthModalTab);
  const loginWithEmail = useAuthStore((s) => s.loginWithEmail);
  const register = useAuthStore((s) => s.register);
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(isAuthModalOpen, dialogRef, closeAuthModal);

  const handleGoogleCredential = useCallback(
    (cred: string) => {
      void loginWithGoogle(cred);
    },
    [loginWithGoogle],
  );

  if (!isAuthModalOpen) {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (authModalTab === "login") {
      await loginWithEmail(email.trim(), password);
    } else {
      await register({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Tài khoản GEARVN Atelier"
        data-testid="auth-modal"
        tabIndex={-1}
        className="relative z-10 max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-[#171719]/15 bg-white p-5 text-[#171719] shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#C7381E]">GEARVN Atelier</p>
            <h2 className="mt-1 font-heading text-xl font-bold">
              {authModalTab === "login" ? "Đăng nhập tài khoản" : "Tạo tài khoản mới"}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            data-testid="auth-modal-close"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#171719]/15 text-[#595962] hover:border-[#171719] hover:text-[#171719]"
            aria-label="Đóng hộp thoại tài khoản"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div
          className="mt-5 grid grid-cols-2 rounded-xl border border-[#171719]/12 bg-[#F6F5F2] p-1"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            data-testid="auth-tab-login"
            aria-selected={authModalTab === "login"}
            onClick={() => setAuthModalTab("login")}
            className={`min-h-[40px] rounded-lg py-2 text-sm font-semibold transition-colors ${
              authModalTab === "login"
                ? "bg-[#171719] text-white"
                : "text-[#595962] hover:text-[#171719]"
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            role="tab"
            data-testid="auth-tab-register"
            aria-selected={authModalTab === "register"}
            onClick={() => setAuthModalTab("register")}
            className={`min-h-[40px] rounded-lg py-2 text-sm font-semibold transition-colors ${
              authModalTab === "register"
                ? "bg-[#171719] text-white"
                : "text-[#595962] hover:text-[#171719]"
            }`}
          >
            Đăng ký
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#B91C1C]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#7F1D1D]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {authModalTab === "register" && (
            <>
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="mb-1 block text-xs font-semibold text-[#171719]"
                >
                  Họ và tên
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595962]" />
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Minh Quân"
                    className="min-h-[46px] w-full rounded-xl border border-[#171719]/20 bg-white py-2.5 pl-10 pr-3 text-sm text-[#171719] placeholder:text-[#595962]/65 focus:border-[#C7381E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-phone"
                  className="mb-1 block text-xs font-semibold text-[#171719]"
                >
                  Số điện thoại (tùy chọn)
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595962]" />
                  <input
                    id="auth-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0901234567"
                    className="min-h-[46px] w-full rounded-xl border border-[#171719]/20 bg-white py-2.5 pl-10 pr-3 text-sm text-[#171719] placeholder:text-[#595962]/65 focus:border-[#C7381E] focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1 block text-xs font-semibold text-[#171719]"
            >
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595962]" />
              <input
                id="auth-email"
                data-autofocus
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@cuaban.vn"
                className="min-h-[46px] w-full rounded-xl border border-[#171719]/20 bg-white py-2.5 pl-10 pr-3 text-sm text-[#171719] placeholder:text-[#595962]/65 focus:border-[#C7381E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1 block text-xs font-semibold text-[#171719]"
            >
              Mật khẩu (tối thiểu 8 ký tự)
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595962]" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={authModalTab === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="min-h-[46px] w-full rounded-xl border border-[#171719]/20 bg-white py-2.5 pl-10 pr-3 text-sm text-[#171719] placeholder:text-[#595962]/65 focus:border-[#C7381E] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17] disabled:opacity-60"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{authModalTab === "login" ? "Đăng nhập" : "Tạo tài khoản"}</span>
          </button>
        </form>

        {/* Always-visible Google OAuth Section (both Login and Register tabs) */}
        <div
          data-testid="auth-google-divider"
          className="my-4 flex items-center gap-3"
        >
          <div className="h-px flex-1 bg-[#171719]/12" />
          <span className="text-xs font-medium text-[#595962]">Hoặc</span>
          <div className="h-px flex-1 bg-[#171719]/12" />
        </div>

        {HAS_GOOGLE_CLIENT_ID ? (
          <SingletonGoogleSignInButton
            clientId={GOOGLE_CLIENT_ID}
            onCredential={handleGoogleCredential}
          />
        ) : (
          <div
            data-testid="google-signin-fallback-notice"
            className="rounded-xl border border-[#171719]/12 bg-[#F6F5F2] px-4 py-3 text-left"
          >
            <div className="flex items-center gap-2.5">
              <GoogleMarkIcon />
              <p className="text-xs font-semibold text-[#171719]">
                Đăng nhập nhanh bằng Google
              </p>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#595962]">
              Tính năng sẽ kích hoạt ngay khi bổ sung biến môi trường{" "}
              <code className="font-mono-tech break-all rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#171719] ring-1 ring-[#171719]/10">
                NEXT_PUBLIC_GOOGLE_CLIENT_ID
              </code>{" "}
              trong <code className="font-mono-tech text-[11px] text-[#171719]">frontend/.env.local</code>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
