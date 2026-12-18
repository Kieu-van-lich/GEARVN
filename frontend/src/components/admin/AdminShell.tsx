"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  BarChart3,
  Boxes,
  CalendarCheck2,
  Cpu,
  Lock,
  LogIn,
  Menu,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuthStore } from "@/stores/auth-store";

const ADMIN_NAV_ITEMS = [
  { href: "/admin", label: "Tổng quan KPI", shortLabel: "Tổng quan", icon: BarChart3 },
  {
    href: "/admin/products",
    label: "Sản phẩm & Linh kiện 3D",
    shortLabel: "Sản phẩm & 3D",
    icon: Boxes,
  },
  {
    href: "/admin/orders",
    label: "Đơn hàng & BOM Custom",
    shortLabel: "Đơn hàng",
    icon: PackageCheck,
  },
  {
    href: "/admin/bookings",
    label: "Lịch Showroom & QR",
    shortLabel: "Lịch hẹn",
    icon: CalendarCheck2,
  },
  {
    href: "/admin/ai-insights",
    label: "Thống kê AI & ML",
    shortLabel: "Thống kê AI",
    icon: Cpu,
  },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === "/admin") return pathname === "/admin";
    return pathname?.startsWith(href);
  };

  if (!isInitialized) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center bg-[#0A0A0C] px-4 text-sm text-[#9E9A91]">
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#131317] px-5 py-4">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-[#D84A2E]" />
          <span>Đang kiểm tra phiên đăng nhập Admin Atelier…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-[75vh] items-center justify-center bg-[#0A0A0C] px-4 py-12 text-[#F4F1EB]">
        <div
          data-testid="admin-auth-required"
          className="w-full max-w-md rounded-3xl border border-white/15 bg-[#131317] p-7 text-center"
        >
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#D84A2E]/40 bg-[#D84A2E]/15">
            <Lock className="h-6 w-6 text-[#EA5A3D]" />
          </div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#C89B6E]">
            RBAC Protected · Admin & Staff
          </p>
          <h1 className="font-heading mt-2 text-2xl font-bold">
            Yêu cầu đăng nhập Quản trị
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#9E9A91]">
            Vui lòng đăng nhập bằng tài khoản <span className="text-[#F4F1EB]">ADMIN</span> hoặc{" "}
            <span className="text-[#F4F1EB]">STAFF</span> để truy cập bảng điều khiển GEARVN Atelier.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              data-testid="admin-login-cta"
              onClick={() => openAuthModal("login")}
              className="inline-flex items-center gap-2 rounded-full bg-[#D84A2E] px-6 py-2.5 text-xs font-semibold text-[#F4F1EB] transition hover:bg-[#EA5A3D]"
            >
              <LogIn className="h-4 w-4" />
              <span>Đăng nhập ADMIN / STAFF</span>
            </button>
            <Link
              href="/"
              className="rounded-full border border-white/15 px-5 py-2.5 text-xs font-medium text-[#9E9A91] transition hover:border-white/30 hover:text-[#F4F1EB]"
            >
              Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isStaffOrAdmin = user.role === "ADMIN" || user.role === "STAFF";
  if (!isStaffOrAdmin) {
    return (
      <div className="flex min-h-[75vh] items-center justify-center bg-[#0A0A0C] px-4 py-12 text-[#F4F1EB]">
        <div
          data-testid="admin-forbidden"
          className="w-full max-w-lg rounded-3xl border border-[#D84A2E]/50 bg-[#131317] p-7 text-center"
        >
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#D84A2E]/50 bg-[#D84A2E]/15">
            <ShieldAlert className="h-7 w-7 text-[#EA5A3D]" />
          </div>
          <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#EA5A3D]">
            403 Forbidden
          </p>
          <h1 className="font-heading mt-2 text-2xl font-bold">
            Khu vực chỉ dành cho Quản trị viên & Kỹ thuật viên GEARVN
          </h1>
          <p className="mt-2 text-sm text-[#9E9A91]">
            Tài khoản hiện tại (<span className="text-[#F4F1EB]">{user.email}</span> · vai trò{" "}
            <span className="font-mono-tech text-[#C89B6E]">{user.role}</span>) không có quyền truy cập trang nội bộ.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="rounded-full bg-[#D84A2E] px-6 py-2.5 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
            >
              Quay về Trang chủ
            </Link>
            <Link
              href="/account"
              className="rounded-full border border-white/15 px-5 py-2.5 text-xs font-medium text-[#F4F1EB] hover:border-white/30"
            >
              Tài khoản của tôi
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isAdmin = user.role === "ADMIN";

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F4F1EB]">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:px-10 lg:py-8">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col gap-4 lg:flex">
          <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#D84A2E]" />
              <span className="font-mono-tech text-[11px] uppercase tracking-wider text-[#C89B6E]">
                {isAdmin ? "ADMIN · Toàn quyền" : "STAFF · Vận hành"}
              </span>
            </div>
            <p className="mt-2 truncate font-heading text-sm font-semibold">{user.fullName}</p>
            <p className="truncate text-xs text-[#9E9A91]">{user.email}</p>
          </div>

          <nav className="space-y-1.5 rounded-2xl border border-white/10 bg-[#131317] p-2.5">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[#D84A2E] text-[#F4F1EB]"
                      : "text-[#9E9A91] hover:bg-white/[0.04] hover:text-[#F4F1EB]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Mobile Header + Scrollable Tab Strip */}
        <div className="space-y-3 lg:hidden">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#131317] px-4 py-3">
            <div className="min-w-0">
              <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#C89B6E]">
                {isAdmin ? "ADMIN · Toàn quyền" : "STAFF · Chỉ xem SP"}
              </p>
              <p className="truncate font-heading text-sm font-semibold">{user.fullName}</p>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Mở menu quản trị"
              className="rounded-xl border border-white/15 bg-[#0A0A0C] p-2 text-[#F4F1EB]"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>

          {mobileNavOpen && (
            <nav className="grid grid-cols-1 gap-1.5 rounded-2xl border border-white/10 bg-[#131317] p-2.5">
              {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                      active ? "bg-[#D84A2E] text-[#F4F1EB]" : "text-[#9E9A91]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition ${
                    active
                      ? "border-[#D84A2E] bg-[#D84A2E]/15 text-[#F4F1EB]"
                      : "border-white/10 bg-[#131317] text-[#9E9A91]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{item.shortLabel}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Main Admin Workspace */}
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
