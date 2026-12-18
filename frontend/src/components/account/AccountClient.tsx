"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Loader2,
  MapPin,
  Package,
  Plus,
  ShoppingBag,
  Sliders,
  Star,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { CustomBuildDetailsDisclosure } from "@/components/shared/CustomBuildDetailsDisclosure";
import { apiFetch } from "@/lib/api-client";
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
  SavedConfigurationDto,
} from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { StatusBadge } from "@/components/ui/SurfaceStates";

type AccountTab = "addresses" | "orders" | "builds" | "bookings";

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
  const addCartItem = useCartStore((s) => s.addItem);

  const [activeTab, setActiveTab] = useState<AccountTab>("addresses");
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [builds, setBuilds] = useState<SavedConfigurationDto[]>([]);
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [isLoadingTab, setIsLoadingTab] = useState(false);

  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrForm, setAddrForm] = useState<CreateAddressRequest>(EMPTY_ADDR);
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
        }
      } catch {
        // Keep current state cleanly if backend unreachable
      } finally {
        setIsLoadingTab(false);
      }
    },
    [user],
  );

  useEffect(() => {
    if (user && activeTab !== "addresses") {
      void loadTabData(activeTab);
    }
  }, [user, activeTab, loadTabData]);

  const handleCreateAddress = async (e: FormEvent) => {
    e.preventDefault();
    setAddrSubmitting(true);
    try {
      await apiFetch("/api/auth/addresses", {
        method: "POST",
        body: JSON.stringify(addrForm),
      });
      setAddrForm(EMPTY_ADDR);
      setShowAddrForm(false);
      await hydrateAuth();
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
    { id: "builds", label: "Cấu hình 3D đã lưu", icon: Sliders },
    { id: "bookings", label: "Lịch hẹn Showroom", icon: CalendarClock },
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
                onClick={() => setShowAddrForm((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#C7381E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#AE2E17]"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm địa chỉ mới</span>
              </button>
            </div>

            {showAddrForm && (
              <form
                onSubmit={handleCreateAddress}
                className="grid gap-4 rounded-2xl border border-[#171719]/12 bg-white p-5 sm:grid-cols-2"
              >
                {[
                  { id: "addr-name", label: "Tên người nhận *", key: "receiverName" as const, placeholder: "Nguyễn Minh Quân" },
                  { id: "addr-phone", label: "Số điện thoại *", key: "phone" as const, placeholder: "0901234567" },
                  { id: "addr-prov", label: "Tỉnh / Thành phố *", key: "provinceCity" as const, placeholder: "TP. Hồ Chí Minh" },
                  { id: "addr-dist", label: "Quận / Huyện *", key: "district" as const, placeholder: "Quận 1" },
                  { id: "addr-ward", label: "Phường / Xã *", key: "ward" as const, placeholder: "Phường Bến Nghé" },
                  { id: "addr-street", label: "Số nhà, tên đường *", key: "streetDetail" as const, placeholder: "142 Nguyễn Thị Minh Khai" },
                ].map((f) => (
                  <div key={f.id}>
                    <label htmlFor={f.id} className="mb-1 block text-xs font-semibold text-[#171719]">
                      {f.label}
                    </label>
                    <input
                      id={f.id}
                      required
                      placeholder={f.placeholder}
                      value={addrForm[f.key]}
                      onChange={(e) => setAddrForm({ ...addrForm, [f.key]: e.target.value })}
                      className="min-h-[44px] w-full rounded-xl border border-[#171719]/20 bg-white px-3.5 py-2 text-sm text-[#171719]"
                    />
                  </div>
                ))}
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
                    {addrSubmitting ? "Đang lưu…" : "Lưu địa chỉ"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddrForm(false)}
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
      </div>
    </div>
  );
}
