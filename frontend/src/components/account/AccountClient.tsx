"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  MapPin,
  Package,
  Sliders,
  CalendarClock,
  Plus,
  Trash2,
  Star,
  User as UserIcon,
  ShoppingBag,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { CustomBuildDetailsDisclosure } from "@/components/shared/CustomBuildDetailsDisclosure";
import { apiFetch } from "@/lib/api-client";
import { formatBookingDateTimeVi, formatVnd } from "@/lib/format";
import type {
  BookingDto,
  CreateAddressRequest,
  OrderDto,
  SavedConfigurationDto,
} from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";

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

  const loadTabData = useCallback(async (tab: AccountTab) => {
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
      // Fail quietly when backend unreachable
    } finally {
      setIsLoadingTab(false);
    }
  }, [user]);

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
      <div className="mx-auto max-w-4xl px-4 py-20 text-center text-sm text-[#9E9A91]">
        Đang tải thông tin tài khoản…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-[#131317]">
          <UserIcon className="h-6 w-6 text-[#D84A2E]" />
        </div>
        <h1 className="font-heading text-2xl font-bold text-[#F4F1EB]">
          Tài khoản GEARVN Atelier
        </h1>
        <p className="mt-2 text-sm text-[#9E9A91]">
          Đăng nhập để quản lý Sổ địa chỉ, theo dõi đơn hàng, bản build 3D đã lưu và lịch hẹn Showroom.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal("login")}
          className="mt-6 rounded-full bg-[#D84A2E] px-7 py-3 text-sm font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
        >
          Đăng nhập / Đăng ký
        </button>
      </div>
    );
  }

  const tabs: { id: AccountTab; label: string; icon: typeof MapPin }[] = [
    { id: "addresses", label: "Hồ sơ & Địa chỉ", icon: MapPin },
    { id: "orders", label: "Đơn hàng của tôi", icon: Package },
    { id: "builds", label: "Bản build 3D đã lưu", icon: Sliders },
    { id: "bookings", label: "Lịch hẹn Showroom", icon: CalendarClock },
  ];

  return (
    <div className="bg-[#0A0A0C] py-8 text-[#F4F1EB] sm:py-12">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* Profile Banner */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#131317] p-6">
          <div>
            <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#D84A2E]">
              {user.role} Account
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold">{user.fullName}</h1>
            <p className="text-sm text-[#9E9A91]">
              {user.email} {user.phone ? `· ${user.phone}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {user.isGoogleLinked && (
              <span className="font-mono-tech rounded-full border border-white/15 bg-[#0A0A0C] px-3 py-1 text-xs text-[#F4F1EB]">
                Google Linked
              </span>
            )}
            {(user.role === "ADMIN" || user.role === "STAFF") && (
              <Link
                href="/admin"
                prefetch={false}
                className="rounded-full border border-[#D84A2E]/60 bg-[#D84A2E]/15 px-4 py-1.5 text-xs font-semibold text-[#F4F1EB] hover:bg-[#D84A2E]/25"
              >
                Admin Portal
              </Link>
            )}
            <Link
              href="/studio-3d/gearvn-k75-pro"
              prefetch={false}
              className="rounded-full bg-[#D84A2E] px-4 py-1.5 text-xs font-semibold text-[#F4F1EB]"
            >
              Mở Studio 3D
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? "bg-[#D84A2E] text-[#F4F1EB]"
                    : "border border-white/15 bg-[#131317] text-[#9E9A91] hover:text-[#F4F1EB]"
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
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold">
                Sổ địa chỉ giao hàng ({user.addresses.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowAddrForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Thêm địa chỉ mới</span>
              </button>
            </div>

            {showAddrForm && (
              <form
                onSubmit={handleCreateAddress}
                className="grid gap-3 rounded-2xl border border-white/15 bg-[#131317] p-5 sm:grid-cols-2"
              >
                <input
                  required
                  placeholder="Tên người nhận"
                  value={addrForm.receiverName}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, receiverName: e.target.value })
                  }
                  className="rounded-lg border border-white/15 bg-[#0A0A0C] px-3 py-2 text-sm text-[#F4F1EB]"
                />
                <input
                  required
                  placeholder="Số điện thoại"
                  value={addrForm.phone}
                  onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                  className="rounded-lg border border-white/15 bg-[#0A0A0C] px-3 py-2 text-sm text-[#F4F1EB]"
                />
                <input
                  required
                  placeholder="Tỉnh / Thành phố"
                  value={addrForm.provinceCity}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, provinceCity: e.target.value })
                  }
                  className="rounded-lg border border-white/15 bg-[#0A0A0C] px-3 py-2 text-sm text-[#F4F1EB]"
                />
                <input
                  required
                  placeholder="Quận / Huyện"
                  value={addrForm.district}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, district: e.target.value })
                  }
                  className="rounded-lg border border-white/15 bg-[#0A0A0C] px-3 py-2 text-sm text-[#F4F1EB]"
                />
                <input
                  required
                  placeholder="Phường / Xã"
                  value={addrForm.ward}
                  onChange={(e) => setAddrForm({ ...addrForm, ward: e.target.value })}
                  className="rounded-lg border border-white/15 bg-[#0A0A0C] px-3 py-2 text-sm text-[#F4F1EB]"
                />
                <input
                  required
                  placeholder="Địa chỉ chi tiết (số nhà, đường)"
                  value={addrForm.streetDetail}
                  onChange={(e) =>
                    setAddrForm({ ...addrForm, streetDetail: e.target.value })
                  }
                  className="rounded-lg border border-white/15 bg-[#0A0A0C] px-3 py-2 text-sm text-[#F4F1EB]"
                />
                <label className="flex items-center gap-2 text-xs text-[#9E9A91] sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={addrForm.isDefault}
                    onChange={(e) =>
                      setAddrForm({ ...addrForm, isDefault: e.target.checked })
                    }
                    className="accent-[#D84A2E]"
                  />
                  <span>Đặt làm địa chỉ mặc định</span>
                </label>
                <div className="flex gap-2 sm:col-span-2">
                  <button
                    type="submit"
                    disabled={addrSubmitting}
                    className="rounded-full bg-[#D84A2E] px-5 py-2 text-xs font-semibold text-[#F4F1EB]"
                  >
                    {addrSubmitting ? "Đang lưu..." : "Lưu địa chỉ"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddrForm(false)}
                    className="rounded-full border border-white/15 px-4 py-2 text-xs text-[#9E9A91]"
                  >
                    Hủy
                  </button>
                </div>
              </form>
            )}

            {user.addresses.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#131317] p-6 text-sm text-[#9E9A91]">
                Bạn chưa lưu địa chỉ giao hàng nào.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {user.addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131317] p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-heading text-sm font-semibold">
                          {addr.receiverName} · {addr.phone}
                        </p>
                        {addr.isDefault && (
                          <span className="font-mono-tech rounded-full bg-[#D84A2E]/20 px-2.5 py-0.5 text-[10px] font-semibold text-[#E46045]">
                            Mặc định
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-[#9E9A91]">
                        {addr.streetDetail}, {addr.ward}, {addr.district}, {addr.provinceCity}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-3 border-t border-white/10 pt-3">
                      {!addr.isDefault && (
                        <button
                          type="button"
                          onClick={() => void handleSetDefaultAddress(addr.id)}
                          className="inline-flex items-center gap-1 text-xs text-[#9E9A91] hover:text-[#F4F1EB]"
                        >
                          <Star className="h-3.5 w-3.5" />
                          <span>Đặt mặc định</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteAddress(addr.id)}
                        className="ml-auto inline-flex items-center gap-1 text-xs text-[#9E9A91] hover:text-[#D84A2E]"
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
              <div className="flex items-center gap-2 py-8 text-sm text-[#9E9A91]">
                <Loader2 className="h-4 w-4 animate-spin text-[#D84A2E]" />
                <span>Đang tải lịch sử đơn hàng…</span>
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#131317] p-6 text-sm text-[#9E9A91]">
                Bạn chưa có đơn hàng nào.
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="space-y-3 rounded-2xl border border-white/10 bg-[#131317] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech text-sm font-bold text-[#F4F1EB]">
                          {ord.orderCode}
                        </span>
                        <span className="font-mono-tech rounded-full bg-white/10 px-2.5 py-0.5 text-[10px]">
                          {ord.orderStatus}
                        </span>
                        <span className="font-mono-tech rounded-full bg-[#D84A2E]/20 px-2.5 py-0.5 text-[10px] text-[#E46045]">
                          {ord.paymentStatus}
                        </span>
                      </div>
                      <p className="text-xs text-[#9E9A91]">
                        {ord.items.length} sản phẩm ·{" "}
                        {new Date(ord.createdAt).toLocaleDateString("vi-VN")}
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className="font-mono-tech text-base font-bold text-[#F4F1EB]">
                        {formatVnd(ord.totalAmount)}
                      </span>
                      <Link
                        href={`/orders/${ord.orderCode}`}
                        className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-medium hover:border-[#D84A2E]"
                      >
                        <span>Chi tiết</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>

                  {ord.items.length > 0 && (
                    <ul className="divide-y divide-white/10 border-t border-white/10 pt-2">
                      {ord.items.map((item) => {
                        const isCustom = item.itemType === "CUSTOM_3D";
                        return (
                          <li key={item.id} className="py-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[#F4F1EB]">
                                {item.productNameSnapshot} × {item.quantity}{" "}
                                <span className="font-mono-tech text-[#9E9A91]">
                                  ({item.skuOrBuildCode})
                                </span>
                              </span>
                              <span className="font-mono-tech text-[#F4F1EB]">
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

        {/* Tab 3: Saved 3D Builds */}
        {activeTab === "builds" && (
          <div className="space-y-3">
            {isLoadingTab ? (
              <div className="flex items-center gap-2 py-8 text-sm text-[#9E9A91]">
                <Loader2 className="h-4 w-4 animate-spin text-[#D84A2E]" />
                <span>Đang tải bản build 3D…</span>
              </div>
            ) : builds.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#131317] p-6 text-sm text-[#9E9A91]">
                Bạn chưa lưu cấu hình Custom 3D nào.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {builds.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131317] p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech rounded bg-[#D84A2E]/20 px-2 py-0.5 text-xs font-semibold text-[#E46045]">
                          {b.shareCode}
                        </span>
                        <span className="font-mono-tech text-sm font-bold">
                          {formatVnd(b.computedPrice)}
                        </span>
                      </div>
                      <h3 className="mt-2 font-heading text-base font-semibold">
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
                      />
                    </div>

                    <div className="mt-4 flex gap-2 border-t border-white/10 pt-3">
                      <Link
                        href={`/studio-3d/${b.productSlug}?build=${b.shareCode}`}
                        prefetch={false}
                        className="flex-1 rounded-full border border-white/15 px-3 py-2 text-center text-xs font-medium hover:border-[#D84A2E]"
                      >
                        Mở lại Studio 3D
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          void addCartItem({ shareCode: b.shareCode, quantity: 1 })
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB]"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>Mua ngay</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Showroom Bookings */}
        {activeTab === "bookings" && (
          <div className="space-y-3">
            {isLoadingTab ? (
              <div className="flex items-center gap-2 py-8 text-sm text-[#9E9A91]">
                <Loader2 className="h-4 w-4 animate-spin text-[#D84A2E]" />
                <span>Đang tải lịch hẹn Showroom…</span>
              </div>
            ) : bookings.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#131317] p-6 text-sm text-[#9E9A91]">
                <span>Bạn chưa có lịch hẹn trải nghiệm Showroom nào.</span>
                <Link
                  href="/booking"
                  prefetch={false}
                  className="rounded-full bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
                >
                  Đặt lịch trải nghiệm
                </Link>
              </div>
            ) : (
              bookings.map((bk) => (
                <div
                  key={bk.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#131317] p-5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-sm font-bold">
                        {bk.bookingCode}
                      </span>
                      <span className="font-mono-tech rounded-full bg-[#D84A2E]/20 px-2.5 py-0.5 text-[10px] text-[#E46045]">
                        {bk.status}
                      </span>
                    </div>
                    <p className="text-sm font-medium">
                      {bk.showroomName} — {bk.stationName}
                    </p>
                    <p className="font-mono-tech text-xs text-[#9E9A91]">
                      {formatBookingDateTimeVi(bk.bookingDate, bk.timeSlot)} · {bk.items.length} thiết bị
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/booking?code=${encodeURIComponent(bk.bookingCode)}`}
                      prefetch={false}
                      className="rounded-full bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
                    >
                      Xem vé / Đổi giờ
                    </Link>
                    <Link
                      href="/booking"
                      prefetch={false}
                      className="rounded-full border border-white/15 px-4 py-2 text-xs font-medium hover:border-[#D84A2E]"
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
