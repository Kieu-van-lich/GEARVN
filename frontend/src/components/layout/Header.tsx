"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShoppingBag,
  User,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { QuickSearchModal } from "@/components/layout/QuickSearchModal";

export function Header() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const logout = useAuthStore((s) => s.logout);

  const cart = useCartStore((s) => s.cart);
  const openDrawer = useCartStore((s) => s.openDrawer);

  const totalQty = cart?.totalQuantity ?? 0;
  const isStaffOrAdmin = user?.role === "ADMIN" || user?.role === "STAFF";

  const navItems = [
    { href: "/", label: "Trang chủ" },
    { href: "/products", label: "Sản phẩm" },
    { href: "/studio-3d/gearvn-k75-pro", label: "Studio 3D" },
    { href: "/booking", label: "Đặt lịch Showroom" },
    ...(isStaffOrAdmin ? [{ href: "/admin", label: "Admin" }] : []),
  ];

  // Preserve QuickSearch via Ctrl/Cmd+K & close mobile drawer on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMobileMenuOpen(false);
        setSearchOpen(true);
      } else if (e.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    const onOpenSearchEvent = () => {
      setMobileMenuOpen(false);
      setSearchOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("gearvn:open-quick-search", onOpenSearchEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("gearvn:open-quick-search", onOpenSearchEvent);
    };
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return Boolean(pathname?.startsWith(href.split("/").slice(0, 2).join("/")));
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0A0A0C]/88 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-10">
          {/* Brand Mark — Original GEARVN [ATELIER] */}
          <Link
            href="/"
            className="group flex items-baseline gap-2.5 focus-visible:rounded-md"
            aria-label="GEARVN Trang chủ"
          >
            <span className="font-heading text-xl font-bold tracking-[0.14em] text-[#F4F1EB] transition-colors group-hover:text-[#D84A2E]">
              GEARVN
            </span>
            <span className="font-mono-tech hidden rounded border border-white/15 px-1.5 py-0.5 text-[10px] uppercase tracking-[0.2em] text-[#9E9A91] sm:inline-block">
              Atelier
            </span>
          </Link>

          {/* Desktop Nav — Original Centered Navigation */}
          <nav
            className="hidden items-center gap-7 md:flex"
            aria-label="Điều hướng chính"
          >
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={`relative text-sm font-medium transition-colors ${
                    active
                      ? "text-[#F4F1EB]"
                      : "text-[#9E9A91] hover:text-[#F4F1EB]"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    {item.href.startsWith("/studio-3d") && (
                      <Sparkles className="h-3.5 w-3.5 text-[#D84A2E]" />
                    )}
                    {item.href === "/admin" && (
                      <ShieldCheck className="h-3.5 w-3.5 text-[#D84A2E]" />
                    )}
                    {item.label}
                  </span>
                  {active && (
                    <span className="absolute -bottom-[21px] left-0 right-0 h-[2px] bg-[#D84A2E]" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Actions — Original Pill Cart & Auth */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={openDrawer}
              data-testid="header-cart-button"
              className="relative inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#131317] px-3 py-1.5 text-xs font-medium text-[#F4F1EB] transition-colors hover:border-[#D84A2E]/60 hover:bg-[#1B1B21] sm:px-3.5 sm:text-sm"
              aria-label={`Mở giỏ hàng (${totalQty} sản phẩm)`}
            >
              <ShoppingBag className="h-4 w-4 text-[#D84A2E]" />
              <span className="hidden sm:inline">Giỏ hàng</span>
              <span
                data-testid="header-cart-count"
                className="font-mono-tech inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#D84A2E] px-1.5 py-0.5 text-[11px] font-semibold text-[#F4F1EB]"
              >
                {totalQty}
              </span>
            </button>

            {user ? (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href="/account"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#131317] px-3.5 py-1.5 text-xs font-medium text-[#F4F1EB] transition-colors hover:border-white/30"
                >
                  <User className="h-3.5 w-3.5 text-[#D84A2E]" />
                  <span className="max-w-[120px] truncate">{user.fullName}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 text-[#9E9A91] transition-colors hover:border-[#D84A2E]/60 hover:text-[#F4F1EB]"
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                data-testid="header-auth-button"
                className="hidden items-center gap-2 rounded-full border border-white/15 bg-[#131317] px-3.5 py-1.5 text-xs font-medium text-[#F4F1EB] transition-colors hover:border-[#D84A2E]/60 hover:bg-[#1B1B21] sm:inline-flex sm:text-sm"
              >
                <User className="h-4 w-4 text-[#9E9A91]" />
                <span>Đăng nhập</span>
              </button>
            )}

            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#131317] text-[#F4F1EB] md:hidden"
              aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-white/10 bg-[#0A0A0C] px-4 py-4 md:hidden">
            <nav
              className="flex flex-col gap-2"
              aria-label="Điều hướng di động"
            >
              {navItems.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-[#1B1B21] text-[#F4F1EB]"
                        : "text-[#9E9A91] hover:bg-[#131317] hover:text-[#F4F1EB]"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {item.href.startsWith("/studio-3d") && (
                        <Sparkles className="h-3.5 w-3.5 text-[#D84A2E]" />
                      )}
                      {item.href === "/admin" && (
                        <ShieldCheck className="h-3.5 w-3.5 text-[#D84A2E]" />
                      )}
                      <span>{item.label}</span>
                    </span>
                    {active && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D84A2E]" />
                    )}
                  </Link>
                );
              })}

              <div className="mt-2 border-t border-white/10 pt-3">
                {user ? (
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href="/account"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 text-sm font-medium text-[#F4F1EB]"
                    >
                      <User className="h-4 w-4 text-[#D84A2E]" />
                      <span>{user.fullName}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void logout();
                      }}
                      className="rounded-md border border-white/15 px-3 py-1.5 text-xs text-[#9E9A91]"
                    >
                      Đăng xuất
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openAuthModal("login");
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D84A2E] px-4 py-2.5 text-sm font-semibold text-[#F4F1EB]"
                  >
                    <User className="h-4 w-4" />
                    <span>Đăng nhập / Đăng ký</span>
                  </button>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>

      <QuickSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
    </>
  );
}
