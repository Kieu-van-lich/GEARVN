"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  User as UserIcon,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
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

function getPasswordStrength(pwd: string): {
  score: number;
  label: string;
  color: string;
  checks: { len: boolean; upper: boolean; lower: boolean; digit: boolean };
} {
  const checks = {
    len: pwd.length >= 8,
    upper: /[A-Z]/.test(pwd),
    lower: /[a-z]/.test(pwd),
    digit: /\d/.test(pwd),
  };
  const score = [checks.len, checks.upper, checks.lower, checks.digit].filter(Boolean).length;
  if (score <= 1) return { score, label: "Yếu", color: "bg-[#DC2626]", checks };
  if (score === 2) return { score, label: "Trung bình", color: "bg-[#D97706]", checks };
  if (score === 3) return { score, label: "Khá", color: "bg-[#2563EB]", checks };
  return { score, label: "Mạnh", color: "bg-[#15803D]", checks };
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
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  // Forgot / Reset Password state
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [resetToken, setResetToken] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(isAuthModalOpen, dialogRef, closeAuthModal);

  const handleGoogleCredential = useCallback(
    (cred: string) => {
      void loginWithGoogle(cred);
    },
    [loginWithGoogle],
  );

  useEffect(() => {
    if (authModalTab !== "forgot") {
      setForgotMessage(null);
      setForgotError(null);
      setResetStep("request");
    }
  }, [authModalTab]);

  if (!isAuthModalOpen) {
    return null;
  }

  const strength = getPasswordStrength(authModalTab === "forgot" ? resetNewPassword : password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (authModalTab === "login") {
      await loginWithEmail(email.trim(), password);
    } else if (authModalTab === "register") {
      await register({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
      });
    } else if (resetStep === "request") {
      setForgotBusy(true);
      setForgotError(null);
      setForgotMessage(null);
      try {
        const res = await apiFetch<{ message: string }>("/api/auth/forgot-password", {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ email: email.trim() }),
        });
        setForgotMessage(
          res.message ||
            "Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu.",
        );
        setResetStep("confirm");
      } catch (err) {
        setForgotError(err instanceof Error ? err.message : "Không thể gửi yêu cầu lúc này.");
      } finally {
        setForgotBusy(false);
      }
    } else {
      setForgotBusy(true);
      setForgotError(null);
      setForgotMessage(null);
      try {
        const res = await apiFetch<{ message: string }>("/api/auth/reset-password", {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({
            token: resetToken.trim(),
            newPassword: resetNewPassword,
          }),
        });
        setForgotMessage(res.message || "Đặt lại mật khẩu thành công. Vui lòng đăng nhập.");
        setResetToken("");
        setResetNewPassword("");
        setTimeout(() => {
          setAuthModalTab("login");
        }, 1200);
      } catch (err) {
        setForgotError(err instanceof Error ? err.message : "Mã đặt lại không hợp lệ.");
      } finally {
        setForgotBusy(false);
      }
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
              {authModalTab === "login"
                ? "Đăng nhập tài khoản"
                : authModalTab === "register"
                  ? "Tạo tài khoản mới"
                  : "Quên mật khẩu"}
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
        {authModalTab !== "forgot" ? (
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
        ) : (
          <div className="mt-4 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => setAuthModalTab("login")}
              className="font-semibold text-[#C7381E] hover:underline"
            >
              ← Quay lại đăng nhập
            </button>
            <button
              type="button"
              onClick={() => setResetStep(resetStep === "request" ? "confirm" : "request")}
              className="font-medium text-[#595962] hover:text-[#171719]"
            >
              {resetStep === "request" ? "Đã có mã đặt lại?" : "Gửi lại mã"}
            </button>
          </div>
        )}

        {(error || forgotError) && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#B91C1C]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#7F1D1D]"
          >
            {forgotError ?? error}
          </div>
        )}

        {forgotMessage && (
          <div
            role="status"
            data-testid="auth-forgot-message"
            className="mt-4 flex items-start gap-2 rounded-xl border border-[#15803D]/30 bg-[#F0FDF4] px-3.5 py-2.5 text-xs font-medium text-[#166534]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{forgotMessage}</span>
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

          {(authModalTab !== "forgot" || resetStep === "request") && (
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
          )}

          {authModalTab === "forgot" && resetStep === "confirm" && (
            <>
              <div>
                <label
                  htmlFor="auth-reset-token"
                  className="mb-1 block text-xs font-semibold text-[#171719]"
                >
                  Mã đặt lại mật khẩu
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595962]" />
                  <input
                    id="auth-reset-token"
                    data-testid="auth-reset-token-input"
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Dán mã từ email"
                    className="min-h-[46px] w-full rounded-xl border border-[#171719]/20 bg-white py-2.5 pl-10 pr-3 font-mono-tech text-xs text-[#171719] placeholder:text-[#595962]/65 focus:border-[#C7381E] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="auth-reset-password"
                  className="mb-1 block text-xs font-semibold text-[#171719]"
                >
                  Mật khẩu mới
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595962]" />
                  <input
                    id="auth-reset-password"
                    data-testid="auth-reset-password-input"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[46px] w-full rounded-xl border border-[#171719]/20 bg-white py-2.5 pl-10 pr-10 text-sm text-[#171719] placeholder:text-[#595962]/65 focus:border-[#C7381E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    className="absolute right-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#595962] hover:bg-[#F6F5F2] hover:text-[#171719]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </>
          )}

          {authModalTab !== "forgot" && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="text-xs font-semibold text-[#171719]"
                >
                  Mật khẩu (tối thiểu 8 ký tự)
                </label>
                {authModalTab === "login" && (
                  <button
                    type="button"
                    data-testid="auth-forgot-link"
                    onClick={() => setAuthModalTab("forgot")}
                    className="text-xs font-medium text-[#C7381E] hover:underline"
                  >
                    Quên mật khẩu?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595962]" />
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete={authModalTab === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="min-h-[46px] w-full rounded-xl border border-[#171719]/20 bg-white py-2.5 pl-10 pr-10 text-sm text-[#171719] placeholder:text-[#595962]/65 focus:border-[#C7381E] focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="auth-password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#595962] hover:bg-[#F6F5F2] hover:text-[#171719]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {(authModalTab === "register" || (authModalTab === "forgot" && resetStep === "confirm")) &&
            (authModalTab === "forgot" ? resetNewPassword : password).length > 0 && (
              <div className="space-y-1.5 rounded-xl bg-[#F6F5F2] p-3 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#595962]">Độ mạnh mật khẩu</span>
                  <span className="font-semibold text-[#171719]">{strength.label}</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((idx) => (
                    <div
                      key={idx}
                      className={`h-1 rounded-full ${
                        idx <= strength.score ? strength.color : "bg-[#171719]/12"
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[#595962]">
                  Cần tối thiểu 8 ký tự gồm chữ hoa, chữ thường và chữ số.
                </p>
              </div>
            )}

          <button
            type="submit"
            disabled={isSubmitting || forgotBusy}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#AE2E17] disabled:opacity-60"
          >
            {(isSubmitting || forgotBusy) && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {authModalTab === "login"
                ? "Đăng nhập"
                : authModalTab === "register"
                  ? "Tạo tài khoản"
                  : resetStep === "request"
                    ? "Gửi hướng dẫn đặt lại"
                    : "Đặt lại mật khẩu"}
            </span>
          </button>
        </form>

        {/* Always-visible Google OAuth Section (both Login and Register tabs) */}
        {authModalTab !== "forgot" && (
          <>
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
          </>
        )}
      </div>
    </div>
  );
}
