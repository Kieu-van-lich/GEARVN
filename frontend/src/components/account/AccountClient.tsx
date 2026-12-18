"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Heart,
  Loader2,
  LogOut,
  MailCheck,
  MapPin,
  MonitorSmartphone,
  Pencil,
  Package,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Star,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { CustomBuildDetailsDisclosure } from "@/components/shared/CustomBuildDetailsDisclosure";
import { VietnamAddressPicker } from "@/components/shared/VietnamAddressPicker";
import { validateShippingAddressFields } from "@/lib/vn-addresses";
import { apiFetch, getStoredRefreshToken } from "@/lib/api-client";
import { formatBookingDateTimeVi, formatVnd } from "@/lib/format";
import {
  getBookingStatusInfo,
  getOrderStatusInfo,
  getPaymentStatusInfo,
  getUserRoleLabel,
} from "@/lib/status-labels";
import type {
  BookingDto,
  CreateAddressRequest,
  OrderDto,
  ReturnWarrantyDto,
  SavedConfigurationDto,
  UserSessionDto,
} from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { useWishlistStore } from "@/stores/wishlist-store";
import { StatusBadge } from "@/components/ui/SurfaceStates";

type AccountTab = "addresses" | "orders" | "wishlist" | "returns" | "builds" | "bookings" | "sessions";

const EMPTY_ADDR: CreateAddressRequest = {
  receiverName: "",
  phone: "",
  provinceCity: "",
  district: "",
  ward: "",
  streetDetail: "",
  isDefault: false,
};

export function AccountClient() {
  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const hydrateAuth = useAuthStore((s) => s.hydrateAuth);
  const logout = useAuthStore((s) => s.logout);
  const addCartItem = useCartStore((s) => s.addItem);
  const wishlistItems = useWishlistStore((s) => s.items);
  const initWishlist = useWishlistStore((s) => s.initWishlist);
  const removeWishlistItem = useWishlistStore((s) => s.removeWishlistItem);

  const [activeTab, setActiveTab] = useState<AccountTab>("addresses");
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [builds, setBuilds] = useState<SavedConfigurationDto[]>([]);
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnWarrantyDto[]>([]);
  const [sessions, setSessions] = useState<UserSessionDto[]>([]);
  const [isLoadingTab, setIsLoadingTab] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [verifyErr, setVerifyErr] = useState<string | null>(null);
  const [verifyTokenInput, setVerifyTokenInput] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [sessionActionMsg, setSessionActionMsg] = useState<string | null>(null);

  const [showAddrForm, setShowAddrForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrForm, setAddrForm] = useState<CreateAddressRequest>(EMPTY_ADDR);
  const [addrFieldErrors, setAddrFieldErrors] = useState<Partial<Record<keyof CreateAddressRequest, string>>>({});
  const [addrFormError, setAddrFormError] = useState<string | null>(null);
  const [addrSubmitting, setAddrSubmitting] = useState(false);

  const loadTabData = useCallback(
    async (tab: AccountTab) => {
      if (!user || tab === "addresses") return;
      setIsLoadingTab(true);
      try {
        if (tab === "orders") {
          const data = await apiFetch<OrderDto[]>("/api/orders/my", {
            trackColdStart: false,
          });
          setOrders(data);
        } else if (tab === "builds") {
          const data = await apiFetch<SavedConfigurationDto[]>(
            "/api/customizer/configurations/my",
            { trackColdStart: false },
          );
          setBuilds(data);
        } else if (tab === "bookings") {
          const data = await apiFetch<BookingDto[]>("/api/bookings/my", {
            trackColdStart: false,
          });
          setBookings(data);
        } else if (tab === "wishlist") {
          await initWishlist();
        } else if (tab === "returns") {
          const data = await apiFetch<ReturnWarrantyDto[]>("/api/orders/returns/my", {
            trackColdStart: false,
          });
          setReturnsList(Array.isArray(data) ? data : []);
        } else if (tab === "sessions") {
          const refresh = getStoredRefreshToken();
          const data = await apiFetch<UserSessionDto[]>("/api/auth/sessions", {
            trackColdStart: false,
            headers: refresh ? { "X-Refresh-Token": refresh } : {},
          });
          setSessions(Array.isArray(data) ? data : []);
        }
      } catch {
        // Keep current state cleanly if backend unreachable
      } finally {
        setIsLoadingTab(false);
      }
    },
    [user, initWishlist],
  );

  useEffect(() => {
    if (user && activeTab !== "addresses") {
      void loadTabData(activeTab);
    }
  }, [user, activeTab, loadTabData]);

  const handleSaveAddress = async (e: FormEvent) => {
    e.preventDefault();
    setAddrFormError(null);
    const errors = validateShippingAddressFields(addrForm, {
      allowTwoTierWithoutDistrict: !addrForm.district.trim(),
    });
    setAddrFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setAddrFormError("Vui lòng kiểm tra các trường địa chỉ được đánh dấu đỏ.");
      return;
    }

    setAddrSubmitting(true);
    try {
      const endpoint = editingAddressId
        ? `/api/auth/addresses/${editingAddressId}`
        : "/api/auth/addresses";
      const method = editingAddressId ? "PUT" : "POST";
      await apiFetch(endpoint, {
        method,
        body: JSON.stringify(addrForm),
      });
      setAddrForm(EMPTY_ADDR);
      setEditingAddressId(null);
      setAddrFieldErrors({});
      setShowAddrForm(false);
      await hydrateAuth();
    } catch (err) {
      setAddrFormError(
        err instanceof Error ? err.message : "Không thể lưu địa chỉ lúc này.",
      );
    } finally {
      setAddrSubmitting(false);
    }
  };

  const handleSetDefaultAddress = async (addrId: string) => {
    const existing = user?.addresses.find((a) => a.id === addrId);
    if (!existing) return;
    await apiFetch(`/api/auth/addresses/${addrId}`, {
      method: "PUT",
      body: JSON.stringify({
        receiverName: existing.receiverName,
        phone: existing.phone,
        provinceCity: existing.provinceCity,
        district: existing.district,
        ward: existing.ward,
        streetDetail: existing.streetDetail,
        isDefault: true,
      }),
    });
    await hydrateAuth();
  };

  const handleDeleteAddress = async (addrId: string) => {
    await apiFetch(`/api/auth/addresses/${addrId}`, { method: "DELETE" });
    await hydrateAuth();
  };

  const handleResendVerification = async () => {
    setVerifyBusy(true);
    setVerifyMsg(null);
    setVerifyErr(null);
    try {
      const res = await apiFetch<{ message: string }>("/api/auth/resend-verification", {
        method: "POST",
      });
      setVerifyMsg(res.message || "Đã gửi lại email xác thực.");
    } catch (err) {
      setVerifyErr(err instanceof Error ? err.message : "Không thể gửi email xác thực.");
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleConfirmVerifyEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifyTokenInput.trim()) return;
    setVerifyBusy(true);
    setVerifyMsg(null);
    setVerifyErr(null);
    try {
      const res = await apiFetch<{ message: string }>("/api/auth/verify-email", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ token: verifyTokenInput.trim() }),
      });
      setVerifyMsg(res.message || "Email đã được xác thực.");
      setVerifyTokenInput("");
      await hydrateAuth();
    } catch (err) {
      setVerifyErr(err instanceof Error ? err.message : "Mã xác thực không hợp lệ.");
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setSessionActionMsg(null);
    await apiFetch(`/api/auth/sessions/${sessionId}`, { method: "DELETE" });
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    setSessionActionMsg("Đã thu hồi phiên đăng nhập.");
  };

  const handleLogoutAllSessions = async () => {
    await apiFetch("/api/auth/logout-all", { method: "POST" });
    await logout();
  };

  if (!isInitialized) {
    return (
      <div className="min-h-screen bg-[#F6F5F2] px-4 py-20 text-center text-sm text-[#595962]">
        Đang tải thông tin tài khoản…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F6F5F2] px-4 py-20 text-center text-[#171719]">
        <div className="mx-auto max-w-lg rounded-2xl border border-[#171719]/10 bg-white p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F6F5F2] text-[#C7381E]">
            <UserIcon className="h-6 w-6" />
          </div>
          <h1 className="font-heading text-2xl font-bold">
            Tài khoản GEARVN Atelier
          </h1>
          <p className="mt-2 text-sm text-[#595962]">
            Đăng nhập để quản lý sổ địa chỉ, theo dõi đơn hàng, cấu hình 3D đã lưu và lịch hẹn Showroom.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="mt-6 min-h-[48px] rounded-xl bg-[#C7381E] px-7 py-3 text-sm font-semibold text-white hover:bg-[#AE2E17]"
          >
            Đăng nhập / Đăng ký
          </button>
        </div>
      </div>
    );
  }

  const tabs: { id: AccountTab; label: string; icon: typeof MapPin }[] = [
    { id: "addresses", label: "Hồ sơ & Địa chỉ", icon: MapPin },
    { id: "orders", label: "Đơn hàng của tôi", icon: Package },
    { id: "wishlist", label: "Yêu thích", icon: Heart },
    { id: "returns", label: "Đổi trả / Bảo hành", icon: RotateCcw },
    { id: "builds", label: "Cấu hình 3D đã lưu", icon: Sliders },
    { id: "bookings", label: "Lịch hẹn Showroom", icon: CalendarClock },
    { id: "sessions", label: "Phiên đăng nhập", icon: MonitorSmartphone },
  ];

  return (
    <div className="min-h-screen bg-[#F6F5F2] py-8 text-[#171719] sm:py-12">
      <div className="atelier-container">
        {/* Profile Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#171719]/10 bg-white p-6">
          <div>
            <p className="text-xs font-semibold text-[#C7381E]">
              {getUserRoleLabel(user.role)}
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold">{user.fullName}</h1>
            <p className="text-sm text-[#595962]">
              {user.email} {user.phone ? `· ${user.phone}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user.emailVerified === false ? (
              <span
                data-testid="email-unverified-badge"
                className="rounded-lg border border-[#D97706]/30 bg-[#FFFBEB] px-3 py-1.5 text-xs font-semibold text-[#92400E]"
              >
                Chưa xác thực email
              </span>
            ) : (
              <span
                data-testid="email-verified-badge"
                className="inline-flex items-center gap-1 rounded-lg border border-[#15803D]/25 bg-[#F0FDF4] px-3 py-1.5 text-xs font-semibold text-[#166534]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Email đã xác thực
              </span>
            )}
            {user.isGoogleLinked && (
              <span className="rounded-lg border border-[#171719]/15 bg-[#F6F5F2] px-3 py-1.5 text-xs font-semibold text-[#171719]">
                Đã liên kết Google
              </span>
            )}
            {(user.role === "ADMIN" || user.role === "STAFF") && (
              <Link
                href="/admin"
                prefetch={false}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-[#C7381E]/40 bg-[#FFF7F5] px-4 py-1.5 text-xs font-semibold text-[#C7381E] hover:bg-[#FFF1EE]"
              >
                Cổng quản trị
              </Link>
            )}
            <Link
              href="/studio-3d/gearvn-k75-pro"
              prefetch={false}
              className="inline-flex min-h-[40px] items-center rounded-xl bg-[#C7381E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#AE2E17]"
            >
              Mở Studio 3D
            </Link>
          </div>
        </div>

        {/* Email Verification Callout when unverified */}
        {user.emailVerified === false && (
          <div className="mb-6 rounded-2xl border border-[#D97706]/30 bg-[#FFFBEB] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" />
                <div>
                  <p className="text-sm font-bold text-[#92400E]">Xác thực địa chỉ email</p>
                  <p className="mt-0.5 text-xs text-[#92400E]/90">
                    Bấm gửi lại mã xác thực hoặc dán mã đã nhận vào ô bên dưới.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => void handleResendVerification()}
                className="min-h-[38px] rounded-xl bg-[#B45309] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#92400E] disabled:opacity-60"
              >
                Gửi lại email xác thực
              </button>
            </div>
            <form onSubmit={handleConfirmVerifyEmail} className="mt-3 flex flex-wrap gap-2">
              <input
                type="text"
                value={verifyTokenInput}
                onChange={(e) => setVerifyTokenInput(e.target.value)}
                placeholder="Dán mã xác thực email..."
                className="min-h-[38px] flex-1 rounded-xl border border-[#D97706]/35 bg-white px-3 font-mono-tech text-xs text-[#171719] focus:border-[#B45309] focus:outline-none"
              />
              <button
                type="submit"
                disabled={verifyBusy || !verifyTokenInput.trim()}
                className="min-h-[38px] rounded-xl border border-[#B45309] bg-white px-4 py-1.5 text-xs font-semibold text-[#B45309] hover:bg-[#FEF3C7] disabled:opacity-50"
              >
                Xác nhận mã
              </button>
            </form>
            {verifyMsg && <p className="mt-2 text-xs font-medium text-[#166534]">{verifyMsg}</p>}
            {verifyErr && <p className="mt-2 text-xs font-medium text-[#B91C1C]">{verifyErr}</p>}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap gap-2" role="tablist">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-[#171719] text-white"
                    : "border border-[#171719]/15 bg-white text-[#595962] hover:text-[#171719]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Addresses */}
        {activeTab === "addresses" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-heading text-lg font-bold">
                Sổ địa chỉ giao hàng ({user.addresses.length})
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingAddressId(null);
                  setAddrForm(EMPTY_ADDR);
                  setAddrFieldErrors({});
                  setAddrFormError(null);
                  setShowAddrForm((v) => !v);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#C7381E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#AE2E17]"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm địa chỉ mới</span>
              </button>
            </div>

            {showAddrForm && (
              <form
                onSubmit={handleSaveAddress}
                noValidate
                className="grid gap-4 rounded-2xl border border-[#171719]/12 bg-white p-5 sm:grid-cols-2"
              >
                {addrFormError && (
                  <p role="alert" className="rounded-xl border border-[#B91C1C]/20 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#7F1D1D] sm:col-span-2">
                    {addrFormError}
                  </p>
                )}
                <div>
                  <label htmlFor="addr-name" className="mb-1.5 block text-xs font-semibold text-[#171719]">
                    Tên người nhận *
                  </label>
                  <input
                    id="addr-name"
                    required
                    placeholder="Nguyễn Minh Quân"
                    value={addrForm.receiverName}
                    onChange={(e) => setAddrForm({ ...addrForm, receiverName: e.target.value })}
                    className={`min-h-[46px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#171719] focus:outline-none ${
                      addrFieldErrors.receiverName ? "border-[#B91C1C]" : "border-[#171719]/20 focus:border-[#C7381E]"
                    }`}
                  />
                  {addrFieldErrors.receiverName && (
                    <p role="alert" className="mt-1 text-xs font-medium text-[#B91C1C]">
                      {addrFieldErrors.receiverName}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="addr-phone" className="mb-1.5 block text-xs font-semibold text-[#171719]">
                    Số điện thoại *
                  </label>
                  <input
                    id="addr-phone"
                    type="tel"
                    required
                    placeholder="0901234567"
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                    className={`min-h-[46px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#171719] focus:outline-none ${
                      addrFieldErrors.phone ? "border-[#B91C1C]" : "border-[#171719]/20 focus:border-[#C7381E]"
                    }`}
                  />
                  {addrFieldErrors.phone && (
                    <p role="alert" className="mt-1 text-xs font-medium text-[#B91C1C]">
                      {addrFieldErrors.phone}
                    </p>
                  )}
                </div>
                <VietnamAddressPicker
                  idPrefix="addr"
                  value={addrForm}
                  onChange={(next) => {
                    setAddrForm({ ...addrForm, ...next });
                    setAddrFieldErrors((prev) => ({
                      ...prev,
                      provinceCity: undefined,
                      district: undefined,
                      ward: undefined,
                    }));
                  }}
                  errors={addrFieldErrors}
                />
                <label className="flex items-center gap-2 text-sm text-[#171719] sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={addrForm.isDefault}
                    onChange={(e) =>
                      setAddrForm({ ...addrForm, isDefault: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#C7381E]"
                  />
                  <span>Đặt làm địa chỉ mặc định</span>
                </label>
                <div className="flex gap-2.5 sm:col-span-2">
                  <button
                    type="submit"
                    disabled={addrSubmitting}
                    className="min-h-[44px] rounded-xl bg-[#C7381E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#AE2E17]"
                  >
                    {addrSubmitting ? "Đang lưu…" : editingAddressId ? "Cập nhật địa chỉ" : "Lưu địa chỉ"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddrForm(false);
                      setEditingAddressId(null);
                    }}
                    className="min-h-[44px] rounded-xl border border-[#171719]/20 px-4 py-2 text-sm font-semibold text-[#595962]"
                  >
                    Hủy
                  </button>
                </div>
              </form>
            )}

            {user.addresses.length === 0 ? (
              <div className="rounded-2xl border border-[#171719]/10 bg-white p-6 text-sm text-[#595962]">
                Bạn chưa lưu địa chỉ giao hàng nào.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {user.addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#171719]/10 bg-white p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-heading text-sm font-bold">
                          {addr.receiverName} · {addr.phone}
                        </p>
                        {addr.isDefault && (
                          <span className="rounded-md bg-[#FFF1EE] px-2.5 py-0.5 text-xs font-semibold text-[#C7381E]">
                            Mặc định
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm text-[#595962]">
                        {addr.streetDetail}, {addr.ward}, {addr.district}, {addr.provinceCity}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-3 border-t border-[#171719]/10 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAddressId(addr.id);
                          setAddrForm({
                            receiverName: addr.receiverName,
                            phone: addr.phone,
                            provinceCity: addr.provinceCity,
                            district: addr.district,
                            ward: addr.ward,
                            streetDetail: addr.streetDetail,
                            isDefault: addr.isDefault,
                          });
                          setAddrFieldErrors({});
                          setAddrFormError(null);
                          setShowAddrForm(true);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#595962] hover:text-[#171719]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Sửa</span>
                      </button>
                      {!addr.isDefault && (
                        <button
                          type="button"
                          onClick={() => void handleSetDefaultAddress(addr.id)}
                          className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#595962] hover:text-[#171719]"
                        >
                          <Star className="h-3.5 w-3.5" />
                          <span>Đặt mặc định</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteAddress(addr.id)}
                        className="ml-auto inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#595962] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: My Orders */}
        {activeTab === "orders" && (
          <div className="space-y-3">
            {isLoadingTab ? (
              <div className="flex items-center gap-2 py-8 text-sm text-[#595962]">
                <Loader2 className="h-4 w-4 animate-spin text-[#C7381E]" />
                <span>Đang tải lịch sử đơn hàng…</span>
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-2xl border border-[#171719]/10 bg-white p-6 text-sm text-[#595962]">
                Bạn chưa có đơn hàng nào.
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="space-y-3 rounded-2xl border border-[#171719]/10 bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tech text-sm font-bold">
                          {ord.orderCode}
                        </span>
                        <StatusBadge info={getOrderStatusInfo(ord.orderStatus)} surface="light" />
                        <StatusBadge info={getPaymentStatusInfo(ord.paymentStatus)} surface="light" />
                      </div>
                      <p className="text-xs text-[#595962]">
                        {ord.items.length} sản phẩm ·{" "}
                        {new Date(ord.createdAt).toLocaleDateString("vi-VN")}
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className="tabular-price font-heading text-base font-bold">
                        {formatVnd(ord.totalAmount)}
                      </span>
                      <Link
                        href={`/orders/${encodeURIComponent(ord.orderCode)}`}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#171719]/20 px-3.5 py-1.5 text-xs font-semibold hover:border-[#C7381E] hover:text-[#C7381E]"
                      >
                        <span>Chi tiết</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>

                  {ord.items.length > 0 && (
                    <ul className="divide-y divide-[#171719]/8 border-t border-[#171719]/10 pt-2">
                      {ord.items.map((item) => {
                        const isCustom = item.itemType === "CUSTOM_3D";
                        return (
                          <li key={item.id} className="py-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#171719]">
                                {item.productNameSnapshot} × {item.quantity}{" "}
                                <span className="font-mono-tech font-normal text-[#595962]">
                                  ({item.skuOrBuildCode})
                                </span>
                              </span>
                              <span className="tabular-price font-semibold">
                                {formatVnd(item.lineTotal)}
                              </span>
                            </div>
                            {isCustom && (
                              <CustomBuildDetailsDisclosure
                                buildCode={item.skuOrBuildCode}
                                productSlug={item.productSlug}
                                customComponents={item.customComponents}
                                snapshotJson={item.configSnapshotJson}
                                engravingText={item.engravingText}
                                compact
                                surface="light"
                              />
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab 3: Saved Builds */}
        {activeTab === "builds" && (
          <div className="space-y-3">
            {isLoadingTab ? (
              <div className="flex items-center gap-2 py-8 text-sm text-[#595962]">
                <Loader2 className="h-4 w-4 animate-spin text-[#C7381E]" />
                <span>Đang tải cấu hình 3D…</span>
              </div>
            ) : builds.length === 0 ? (
              <div className="rounded-2xl border border-[#171719]/10 bg-white p-6 text-sm text-[#595962]">
                Bạn chưa lưu cấu hình Studio 3D nào.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {builds.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#171719]/10 bg-white p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech rounded-md bg-[#FFF1EE] px-2.5 py-0.5 text-xs font-semibold text-[#C7381E]">
                          {b.shareCode}
                        </span>
                        <span className="tabular-price font-heading text-base font-bold">
                          {formatVnd(b.computedPrice)}
                        </span>
                      </div>
                      <h3 className="mt-2 font-heading text-base font-bold">
                        {b.productName}
                      </h3>
                      <CustomBuildDetailsDisclosure
                        buildCode={b.shareCode}
                        productSlug={b.productSlug}
                        customComponents={b.pricing?.bomItems?.map((line) => ({
                          groupKey: line.groupKey,
                          groupLabel: line.groupLabel,
                          componentCode: line.componentCode,
                          componentName: line.componentName,
                          priceDelta: line.priceDelta,
                        }))}
                        snapshotJson={b.selectedComponentsJson}
                        engravingText={b.engravingText}
                        compact
                        surface="light"
                      />
                    </div>

                    <div className="mt-4 flex gap-2 border-t border-[#171719]/10 pt-3">
                      <Link
                        href={`/studio-3d/${encodeURIComponent(b.productSlug)}?build=${encodeURIComponent(b.shareCode)}`}
                        prefetch={false}
                        className="flex min-h-[42px] flex-1 items-center justify-center rounded-xl border border-[#171719]/20 px-3 py-2 text-xs font-semibold hover:border-[#C7381E]"
                      >
                        Mở lại Studio 3D
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          void addCartItem({ shareCode: b.shareCode, quantity: 1 })
                        }
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#C7381E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AE2E17]"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>Thêm vào giỏ</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Bookings */}
        {activeTab === "bookings" && (
          <div className="space-y-3">
            {isLoadingTab ? (
              <div className="flex items-center gap-2 py-8 text-sm text-[#595962]">
                <Loader2 className="h-4 w-4 animate-spin text-[#C7381E]" />
                <span>Đang tải lịch hẹn Showroom…</span>
              </div>
            ) : bookings.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#171719]/10 bg-white p-6 text-sm text-[#595962]">
                <span>Bạn chưa có lịch hẹn trải nghiệm Showroom nào.</span>
                <Link
                  href="/booking"
                  prefetch={false}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-[#C7381E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#AE2E17]"
                >
                  Đặt lịch trải nghiệm
                </Link>
              </div>
            ) : (
              bookings.map((bk) => (
                <div
                  key={bk.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#171719]/10 bg-white p-5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-sm font-bold">
                        {bk.bookingCode}
                      </span>
                      <StatusBadge info={getBookingStatusInfo(bk.status)} surface="light" />
                    </div>
                    <p className="text-sm font-semibold">
                      {bk.showroomName} — {bk.stationName}
                    </p>
                    <p className="font-mono-tech text-xs text-[#595962]">
                      {formatBookingDateTimeVi(bk.bookingDate, bk.timeSlot)} ·{" "}
                      {bk.items.length} thiết bị
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/booking?code=${encodeURIComponent(bk.bookingCode)}`}
                      prefetch={false}
                      className="inline-flex min-h-[42px] items-center rounded-xl bg-[#C7381E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AE2E17]"
                    >
                      Xem vé / Đổi giờ
                    </Link>
                    <Link
                      href="/booking"
                      prefetch={false}
                      className="inline-flex min-h-[42px] items-center rounded-xl border border-[#171719]/20 px-4 py-2 text-xs font-semibold hover:border-[#171719]"
                    >
                      Đặt lịch thêm
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
        {/* Tab: Wishlist */}
        {activeTab === "wishlist" && (
          <div className="space-y-3" data-testid="account-wishlist-tab">
            {wishlistItems.length === 0 ? (
              <div className="rounded-2xl border border-[#171719]/10 bg-white p-6 text-sm text-[#595962]">
                Chưa có sản phẩm yêu thích nào. Nhấn biểu tượng trái tim trên trang sản phẩm để lưu lại.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {wishlistItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#171719]/10 bg-white p-4"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/products/${encodeURIComponent(item.productSlug)}`}
                        className="block truncate font-heading text-sm font-bold text-[#171719] hover:text-[#C7381E]"
                      >
                        {item.productName}
                      </Link>
                      <p className="tabular-price mt-0.5 text-xs font-semibold text-[#C7381E]">
                        {formatVnd(item.effectivePrice)}
                      </p>
                      <p className="text-[11px] text-[#595962]">
                        {item.stockQty > 0 ? `Còn ${item.stockQty} sản phẩm` : "Tạm hết hàng"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {item.variantId && item.stockQty > 0 && (
                        <button
                          type="button"
                          onClick={() => void addCartItem({ variantId: item.variantId!, quantity: 1 }, true)}
                          className="rounded-lg bg-[#C7381E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AE2E17]"
                        >
                          Thêm giỏ
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void removeWishlistItem(item.productId, item.productSlug)}
                        aria-label={`Bỏ thích ${item.productName}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#171719]/15 text-[#595962] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab: Returns & Warranty */}
        {activeTab === "returns" && (
          <div className="space-y-3" data-testid="account-returns-tab">
            {isLoadingTab ? (
              <div className="flex items-center gap-2 py-8 text-sm text-[#595962]">
                <Loader2 className="h-4 w-4 animate-spin text-[#C7381E]" />
                <span>Đang tải yêu cầu đổi trả / bảo hành…</span>
              </div>
            ) : returnsList.length === 0 ? (
              <div className="rounded-2xl border border-[#171719]/10 bg-white p-6 text-sm text-[#595962]">
                Bạn chưa có yêu cầu đổi trả hoặc bảo hành nào.
              </div>
            ) : (
              returnsList.map((rw) => (
                <div
                  key={rw.id}
                  className="rounded-2xl border border-[#171719]/10 bg-white p-5 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tech font-bold text-[#171719]">
                      {rw.orderCode} · {rw.requestType === "RETURN" ? "Đổi trả" : "Bảo hành"}
                    </span>
                    <span className="rounded-md bg-[#F6F5F2] px-2.5 py-0.5 text-xs font-semibold text-[#171719]">
                      {rw.status}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold">{rw.productName}</p>
                  <p className="mt-0.5 text-xs text-[#595962]">Lý do: {rw.reason}</p>
                  {rw.resolutionNote && (
                    <p className="mt-1 text-xs font-medium text-[#0F6E4A]">
                      Phản hồi: {rw.resolutionNote}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab 5: Active Login Sessions */}
        {activeTab === "sessions" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#171719]/10 bg-white p-5">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C7381E]" />
                <div>
                  <h2 className="font-heading text-base font-bold">Thiết bị &amp; phiên đăng nhập</h2>
                  <p className="text-xs text-[#595962]">
                    Thu hồi quyền truy cập trên các thiết bị bạn không còn sử dụng.
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="logout-all-sessions-btn"
                onClick={() => void handleLogoutAllSessions()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] px-4 py-2 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Đăng xuất tất cả thiết bị
              </button>
            </div>

            {sessionActionMsg && (
              <p className="rounded-xl border border-[#15803D]/25 bg-[#F0FDF4] px-4 py-2.5 text-xs font-medium text-[#166534]">
                {sessionActionMsg}
              </p>
            )}

            {isLoadingTab ? (
              <div className="flex items-center gap-2 py-8 text-sm text-[#595962]">
                <Loader2 className="h-4 w-4 animate-spin text-[#C7381E]" />
                <span>Đang tải danh sách phiên đăng nhập…</span>
              </div>
            ) : sessions.length === 0 ? (
              <div className="rounded-2xl border border-[#171719]/10 bg-white p-6 text-sm text-[#595962]">
                Không tìm thấy phiên đăng nhập nào đang hoạt động.
              </div>
            ) : (
              <div className="space-y-3">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    data-testid={`session-item-${s.id}`}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#171719]/10 bg-white p-5"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#171719]">
                          {s.deviceName || "Thiết bị không xác định"}
                          {s.browser ? ` · ${s.browser}` : ""}
                        </span>
                        {s.isCurrent && (
                          <span className="rounded-md bg-[#15803D] px-2 py-0.5 text-[10px] font-semibold text-white">
                            Phiên hiện tại
                          </span>
                        )}
                      </div>
                      <p className="font-mono-tech text-xs text-[#595962]">
                        IP: {s.ipAddress || "N/A"} · Hoạt động gần nhất:{" "}
                        {new Date(s.lastActiveAt).toLocaleString("vi-VN")}
                      </p>
                    </div>
                    {!s.isCurrent && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeSession(s.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#171719]/20 px-3.5 py-1.5 text-xs font-semibold text-[#171719] hover:border-[#B91C1C] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Thu hồi
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
