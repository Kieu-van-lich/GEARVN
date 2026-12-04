"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X, Loader2, Mail, Lock, User as UserIcon, Phone } from "lucide-react";
import { useAuthStore } from "@/stores/auth-store";

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || "";
const HAS_GOOGLE_CLIENT_ID = Boolean(GOOGLE_CLIENT_ID);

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

function SingletonGoogleSignInButton({
  clientId,
  onCredential,
}: {
  clientId: string;
  onCredential: (credential: string) => void;
}) {
  const buttonContainerRef = useRef<HTMLDivElement>(null);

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

    const mountButton = () => {
      if (cancelled || !buttonContainerRef.current) return false;
      if (!ensureGsiInitialized(clientId)) return false;

      buttonContainerRef.current.innerHTML = "";
      window.google?.accounts?.id?.renderButton(buttonContainerRef.current, {
        theme: "filled_black",
        shape: "pill",
        size: "large",
        text: "continue_with",
        width: 280,
      });
      return true;
    };

    if (!mountButton()) {
      let attempts = 0;
      pollTimer = setInterval(() => {
        attempts += 1;
        if (mountButton() || attempts > 30) {
          if (pollTimer) clearInterval(pollTimer);
        }
      }, 200);
    }

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [clientId]);

  return (
    <div
      ref={buttonContainerRef}
      data-testid="google-signin-button-slot"
      className="flex min-h-[42px] justify-center"
    />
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tài khoản GEARVN"
      data-testid="auth-modal"
    >
      <button
        type="button"
        onClick={closeAuthModal}
        className="fixed inset-0 bg-black/75 backdrop-blur-sm"
        aria-label="Đóng hộp thoại đăng nhập"
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/15 bg-[#131317] p-6 text-[#F4F1EB] shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#D84A2E]">
              GEARVN Atelier ID
            </p>
            <h2 className="mt-1 font-heading text-xl font-bold">
              {authModalTab === "login" ? "Đăng nhập tài khoản" : "Tạo tài khoản mới"}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            data-testid="auth-modal-close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-[#9E9A91] hover:border-white/35 hover:text-[#F4F1EB]"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="mt-5 grid grid-cols-2 rounded-xl border border-white/10 bg-[#0A0A0C] p-1">
          <button
            type="button"
            onClick={() => setAuthModalTab("login")}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              authModalTab === "login"
                ? "bg-[#D84A2E] text-[#F4F1EB]"
                : "text-[#9E9A91] hover:text-[#F4F1EB]"
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => setAuthModalTab("register")}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              authModalTab === "register"
                ? "bg-[#D84A2E] text-[#F4F1EB]"
                : "text-[#9E9A91] hover:text-[#F4F1EB]"
            }`}
          >
            Đăng ký
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-[#D84A2E]/50 bg-[#D84A2E]/15 px-3 py-2.5 text-xs text-[#F4F1EB]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {authModalTab === "register" && (
            <>
              <div>
                <label htmlFor="auth-fullname" className="mb-1 block text-xs font-medium text-[#9E9A91]">
                  Họ và tên
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9E9A91]" />
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Minh Quân"
                    className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] py-2 pl-9 pr-3 text-sm text-[#F4F1EB] placeholder:text-[#9E9A91]/50 focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-phone" className="mb-1 block text-xs font-medium text-[#9E9A91]">
                  Số điện thoại (tùy chọn)
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9E9A91]" />
                  <input
                    id="auth-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0901234567"
                    className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] py-2 pl-9 pr-3 text-sm text-[#F4F1EB] placeholder:text-[#9E9A91]/50 focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-medium text-[#9E9A91]">
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9E9A91]" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="gamer@gearvn.vn"
                className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] py-2 pl-9 pr-3 text-sm text-[#F4F1EB] placeholder:text-[#9E9A91]/50 focus:border-[#D84A2E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-1 block text-xs font-medium text-[#9E9A91]">
              Mật khẩu (tối thiểu 8 ký tự)
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9E9A91]" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={authModalTab === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] py-2 pl-9 pr-3 text-sm text-[#F4F1EB] placeholder:text-[#9E9A91]/50 focus:border-[#D84A2E] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#D84A2E] px-5 py-2.5 text-sm font-semibold text-[#F4F1EB] transition-colors hover:bg-[#EA5A3D] disabled:opacity-60"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{authModalTab === "login" ? "Đăng nhập" : "Đăng ký ngay"}</span>
          </button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/10" />
          <span className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#9E9A91]">
            Hoặc
          </span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        {HAS_GOOGLE_CLIENT_ID ? (
          <SingletonGoogleSignInButton
            clientId={GOOGLE_CLIENT_ID}
            onCredential={(cred) => {
              void loginWithGoogle(cred);
            }}
          />
        ) : (
          <p className="rounded-lg border border-white/10 bg-[#0A0A0C] px-3 py-2 text-center text-xs text-[#9E9A91]">
            Đăng nhập nhanh bằng Google sẽ kích hoạt khi cấu hình biến môi trường{" "}
            <code className="font-mono-tech text-[#F4F1EB]">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code>.
          </p>
        )}
      </div>
    </div>
  );
}
