"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  Check,
  Loader2,
  QrCode,
  Truck,
  Ticket,
  ShoppingBag,
  ArrowRight,
  Clock,
} from "lucide-react";
import { apiFetch, getOrCreateCartSessionId } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import type {
  CreateOrderRequest,
  OrderDto,
  OrderPaymentStatusDto,
  ShippingAddressDto,
  VoucherValidationDto,
} from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";

const INITIAL_ADDRESS: ShippingAddressDto = {
  receiverName: "",
  phone: "",
  provinceCity: "",
  district: "",
  ward: "",
  streetDetail: "",
};

export function CheckoutClient() {
  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const cart = useCartStore((s) => s.cart);
  const fetchCart = useCartStore((s) => s.fetchCart);

  const [address, setAddress] = useState<ShippingAddressDto>(INITIAL_ADDRESS);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [guestEmail, setGuestEmail] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "SEPAY_VIETQR">("SEPAY_VIETQR");
  const [note, setNote] = useState("");

  const [voucherCodeInput, setVoucherCodeInput] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherValidationDto | null>(null);
  const [isValidatingVoucher, setIsValidatingVoucher] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderDto | null>(null);
  const [livePaymentStatus, setLivePaymentStatus] = useState<OrderPaymentStatusDto | null>(null);
  const [copiedContent, setCopiedContent] = useState(false);

  // Auto-fill default saved address when logged in
  useEffect(() => {
    if (user?.addresses && user.addresses.length > 0 && !selectedAddressId) {
      const def = user.addresses.find((a) => a.isDefault) ?? user.addresses[0];
      setSelectedAddressId(def.id);
      setAddress({
        receiverName: def.receiverName,
        phone: def.phone,
        provinceCity: def.provinceCity,
        district: def.district,
        ward: def.ward,
        streetDetail: def.streetDetail,
      });
    }
  }, [user, selectedAddressId]);

  // SePay VietQR 3-second polling until PAID
  useEffect(() => {
    if (
      !createdOrder ||
      createdOrder.paymentMethod !== "SEPAY_VIETQR" ||
      livePaymentStatus?.paymentStatus === "PAID" ||
      createdOrder.paymentStatus === "PAID"
    ) {
      return;
    }

    const poll = async () => {
      try {
        const status = await apiFetch<OrderPaymentStatusDto>(
          `/api/orders/${createdOrder.orderCode}/payment-status`,
          { trackColdStart: false, skipAuth: true },
        );
        setLivePaymentStatus(status);
      } catch {
        // Ignore transient poll errors
      }
    };

    const interval = setInterval(() => {
      void poll();
    }, 3000);

    return () => clearInterval(interval);
  }, [createdOrder, livePaymentStatus?.paymentStatus]);

  const items = cart?.items ?? [];
  const subtotal = cart?.subtotal ?? 0;
  const discountAmount = appliedVoucher?.isValid ? appliedVoucher.discountAmount : 0;
  const shippingFee = subtotal >= 1_000_000 || subtotal === 0 ? 0 : 30_000;
  const estimatedTotal = Math.max(0, subtotal - discountAmount + shippingFee);

  const handleSelectSavedAddress = (addrId: string) => {
    setSelectedAddressId(addrId);
    const found = user?.addresses.find((a) => a.id === addrId);
    if (found) {
      setAddress({
        receiverName: found.receiverName,
        phone: found.phone,
        provinceCity: found.provinceCity,
        district: found.district,
        ward: found.ward,
        streetDetail: found.streetDetail,
      });
    }
  };

  const handleApplyVoucher = async (codeToTest?: string) => {
    const code = (codeToTest ?? voucherCodeInput).trim();
    if (!code) return;
    setVoucherCodeInput(code);
    setIsValidatingVoucher(true);
    try {
      const res = await apiFetch<VoucherValidationDto>("/api/vouchers/validate", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ code, subtotal }),
      });
      setAppliedVoucher(res);
    } catch (err) {
      setAppliedVoucher({
        isValid: false,
        code,
        discountAmount: 0,
        message: err instanceof Error ? err.message : "Không thể kiểm tra mã giảm giá.",
      });
    } finally {
      setIsValidatingVoucher(false);
    }
  };

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const payload: CreateOrderRequest = {
        shippingAddress: address,
        guestEmail: user ? null : guestEmail.trim(),
        paymentMethod,
        voucherCode: appliedVoucher?.isValid ? appliedVoucher.code : null,
        note: note.trim() || null,
        sessionToken: getOrCreateCartSessionId(),
      };

      const order = await apiFetch<OrderDto>("/api/orders", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setCreatedOrder(order);
      await fetchCart();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Không thể tạo đơn hàng. Vui lòng kiểm tra lại thông tin.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyTransferContent = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedContent(true);
      setTimeout(() => setCopiedContent(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  // State 1: Order Placed Confirmation / SePay QR Screen
  if (createdOrder) {
    const isPaid =
      (livePaymentStatus?.paymentStatus ?? createdOrder.paymentStatus) === "PAID";
    const orderDetailUrl = `/orders/${createdOrder.orderCode}${
      createdOrder.guestEmail
        ? `?email=${encodeURIComponent(createdOrder.guestEmail)}`
        : ""
    }`;

    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-white/15 bg-[#131317] p-6 text-[#F4F1EB] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#D84A2E]">
                Đơn hàng GEARVN đã khởi tạo
              </p>
              <h1 className="mt-1 font-heading text-2xl font-bold">
                Mã đơn: {createdOrder.orderCode}
              </h1>
            </div>
            <span
              className={`font-mono-tech rounded-full px-3.5 py-1 text-xs font-semibold ${
                isPaid
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-[#D84A2E]/20 text-[#E46045]"
              }`}
            >
              {isPaid ? "ĐÃ THANH TOÁN" : createdOrder.paymentStatus}
            </span>
          </div>

          {createdOrder.paymentMethod === "SEPAY_VIETQR" &&
          createdOrder.sepayQr &&
          !isPaid ? (
            <div className="mt-6 grid items-center gap-6 sm:grid-cols-12">
              <div className="flex justify-center rounded-2xl bg-[#F5F2EC] p-4 sm:col-span-5">
                <img
                  src={createdOrder.sepayQr.qrImageUrl}
                  alt={`QR thanh toán ${createdOrder.orderCode}`}
                  className="h-56 w-56 object-contain"
                />
              </div>

              <div className="space-y-4 sm:col-span-7">
                <div className="flex items-center gap-2 text-sm text-[#D84A2E]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="font-medium">
                    Đang chờ xác nhận chuyển khoản SePay VietQR (tự động kiểm tra mỗi 3s)…
                  </span>
                </div>

                <div className="space-y-2 rounded-xl border border-white/10 bg-[#0A0A0C] p-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#9E9A91]">Ngân hàng</span>
                    <span className="font-mono-tech font-semibold">
                      {createdOrder.sepayQr.bankCode} — {createdOrder.sepayQr.accountName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9E9A91]">Số tài khoản</span>
                    <span className="font-mono-tech font-semibold">
                      {createdOrder.sepayQr.accountNumber || "Chưa cấu hình STK"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9E9A91]">Số tiền</span>
                    <span className="font-mono-tech font-bold text-[#D84A2E]">
                      {formatVnd(createdOrder.sepayQr.amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <span className="text-[#9E9A91]">Nội dung CK</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyTransferContent(
                          createdOrder.sepayQr!.transferContent,
                        )
                      }
                      className="font-mono-tech inline-flex items-center gap-1.5 rounded-lg bg-[#1B1B21] px-2.5 py-1 text-xs font-semibold text-[#F4F1EB] hover:bg-[#D84A2E]"
                    >
                      <span>{createdOrder.sepayQr.transferContent}</span>
                      {copiedContent ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <p className="flex items-center gap-1.5 text-xs text-[#9E9A91]">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Hệ thống sẽ tự động xác nhận ngay khi nhận đủ số tiền.</span>
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div className="space-y-1">
                <p className="font-heading text-base font-semibold text-emerald-300">
                  {isPaid
                    ? "Thanh toán thành công!"
                    : "Đặt hàng COD thành công!"}
                </p>
                <p className="text-xs leading-relaxed text-[#F4F1EB]/90">
                  {isPaid
                    ? "Khoản thanh toán SePay VietQR đã được xác nhận. Đơn hàng đã chuyển sang trạng thái CONFIRMED."
                    : "Đội ngũ GEARVN sẽ liên hệ xác nhận và chuẩn bị đơn hàng của bạn trong thời gian sớm nhất."}
                </p>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-white/10 pt-5">
            <Link
              href="/products"
              className="rounded-full border border-white/15 px-5 py-2.5 text-xs font-medium text-[#9E9A91] hover:text-[#F4F1EB]"
            >
              Tiếp tục mua sắm
            </Link>
            <Link
              href={orderDetailUrl}
              className="inline-flex items-center gap-2 rounded-full bg-[#D84A2E] px-6 py-2.5 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
            >
              <span>Theo dõi đơn hàng</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // State 2: Empty Cart Guard
  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-white/10 bg-[#131317]">
          <ShoppingBag className="h-6 w-6 text-[#9E9A91]" />
        </div>
        <h1 className="font-heading text-2xl font-bold text-[#F4F1EB]">
          Giỏ hàng của bạn đang trống
        </h1>
        <p className="mt-2 text-sm text-[#9E9A91]">
          Hãy chọn sản phẩm Gaming Gear hoặc phối bản build 3D trước khi tiến hành thanh toán.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/products"
            className="rounded-full bg-[#D84A2E] px-6 py-2.5 text-sm font-semibold text-[#F4F1EB]"
          >
            Khám phá sản phẩm
          </Link>
          <Link
            href="/studio-3d/gearvn-k75-pro"
            prefetch={false}
            className="rounded-full border border-white/20 px-6 py-2.5 text-sm font-medium text-[#F4F1EB]"
          >
            Mở Studio 3D
          </Link>
        </div>
      </div>
    );
  }

  // State 3: Active Checkout Form
  return (
    <div className="bg-[#0A0A0C] py-8 text-[#F4F1EB] sm:py-12">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="mb-8 border-b border-white/10 pb-5">
          <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#D84A2E]">
            GEARVN Checkout
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold sm:text-3xl">
            Thanh toán đơn hàng
          </h1>
        </div>

        <form onSubmit={handlePlaceOrder} className="grid gap-8 lg:grid-cols-12">
          {/* Left Form */}
          <div className="space-y-6 lg:col-span-7">
            {/* Address Book Shortcut or Guest Email */}
            <div className="rounded-2xl border border-white/10 bg-[#131317] p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-bold">
                  1. Thông tin giao hàng
                </h2>
                {!user && (
                  <button
                    type="button"
                    onClick={() => openAuthModal("login")}
                    className="text-xs font-medium text-[#D84A2E] hover:underline"
                  >
                    Đăng nhập để chọn Sổ địa chỉ
                  </button>
                )}
              </div>

              {user && user.addresses.length > 0 && (
                <div className="mb-5 space-y-2">
                  <p className="text-xs text-[#9E9A91]">Chọn nhanh từ Sổ địa chỉ:</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {user.addresses.map((addr) => {
                      const active = addr.id === selectedAddressId;
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => handleSelectSavedAddress(addr.id)}
                          className={`rounded-xl border p-3 text-left text-xs transition-colors ${
                            active
                              ? "border-[#D84A2E] bg-[#D84A2E]/15"
                              : "border-white/10 bg-[#0A0A0C] hover:border-white/25"
                          }`}
                        >
                          <p className="font-semibold text-[#F4F1EB]">
                            {addr.receiverName} · {addr.phone}
                          </p>
                          <p className="mt-1 truncate text-[#9E9A91]">
                            {addr.streetDetail}, {addr.ward}, {addr.district}, {addr.provinceCity}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {!user && (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-[#9E9A91]">
                      Email nhận thông báo đơn hàng *
                    </label>
                    <input
                      type="email"
                      required
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="khachhang@gearvn.vn"
                      className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs text-[#9E9A91]">
                    Tên người nhận *
                  </label>
                  <input
                    type="text"
                    required
                    value={address.receiverName}
                    onChange={(e) =>
                      setAddress({ ...address, receiverName: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#9E9A91]">
                    Số điện thoại *
                  </label>
                  <input
                    type="tel"
                    required
                    value={address.phone}
                    onChange={(e) =>
                      setAddress({ ...address, phone: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#9E9A91]">
                    Tỉnh / Thành phố *
                  </label>
                  <input
                    type="text"
                    required
                    value={address.provinceCity}
                    onChange={(e) =>
                      setAddress({ ...address, provinceCity: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#9E9A91]">
                    Quận / Huyện *
                  </label>
                  <input
                    type="text"
                    required
                    value={address.district}
                    onChange={(e) =>
                      setAddress({ ...address, district: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#9E9A91]">
                    Phường / Xã *
                  </label>
                  <input
                    type="text"
                    required
                    value={address.ward}
                    onChange={(e) =>
                      setAddress({ ...address, ward: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#9E9A91]">
                    Số nhà, tên đường *
                  </label>
                  <input
                    type="text"
                    required
                    value={address.streetDetail}
                    onChange={(e) =>
                      setAddress({ ...address, streetDetail: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[#9E9A91]">
                    Ghi chú đơn hàng
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Giao giờ hành chính, gọi trước khi đến..."
                    className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Payment Method */}
            <div className="rounded-2xl border border-white/10 bg-[#131317] p-5 sm:p-6">
              <h2 className="mb-4 font-heading text-lg font-bold">
                2. Phương thức thanh toán
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("SEPAY_VIETQR")}
                  className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                    paymentMethod === "SEPAY_VIETQR"
                      ? "border-[#D84A2E] bg-[#D84A2E]/15"
                      : "border-white/10 bg-[#0A0A0C] hover:border-white/25"
                  }`}
                >
                  <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-[#D84A2E]" />
                  <div>
                    <p className="text-sm font-semibold">SePay VietQR 24/7</p>
                    <p className="mt-1 text-xs text-[#9E9A91]">
                      Quét mã QR ngân hàng, đối soát tự động tức thì.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod("COD")}
                  className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                    paymentMethod === "COD"
                      ? "border-[#D84A2E] bg-[#D84A2E]/15"
                      : "border-white/10 bg-[#0A0A0C] hover:border-white/25"
                  }`}
                >
                  <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#D84A2E]" />
                  <div>
                    <p className="text-sm font-semibold">Thanh toán khi nhận hàng (COD)</p>
                    <p className="mt-1 text-xs text-[#9E9A91]">
                      Kiểm tra ngoại quan hàng hóa trước khi thanh toán.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Right Order Summary */}
          <div className="lg:col-span-5">
            <div className="sticky top-20 rounded-2xl border border-white/10 bg-[#131317] p-5 sm:p-6">
              <h2 className="font-heading text-lg font-bold">
                Tóm tắt đơn hàng ({cart?.totalQuantity ?? 0})
              </h2>

              <ul className="mt-4 max-h-64 divide-y divide-white/10 overflow-y-auto">
                {items.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-[#F4F1EB]">
                        {item.productName}
                      </p>
                      <p className="font-mono-tech text-xs text-[#9E9A91]">
                        {item.itemType === "CUSTOM_3D" ? "Custom 3D" : item.variantName} × {item.quantity}
                      </p>
                    </div>
                    <span className="font-mono-tech font-semibold text-[#F4F1EB]">
                      {formatVnd(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>

              {/* Voucher Input */}
              <div className="mt-4 border-t border-white/10 pt-4">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Ticket className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9E9A91]" />
                    <input
                      type="text"
                      value={voucherCodeInput}
                      onChange={(e) => setVoucherCodeInput(e.target.value)}
                      placeholder="Nhập mã voucher..."
                      className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] py-2 pl-9 pr-3 text-xs text-[#F4F1EB] uppercase focus:border-[#D84A2E] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isValidatingVoucher}
                    onClick={() => void handleApplyVoucher()}
                    className="rounded-lg border border-white/20 bg-[#1B1B21] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:border-[#D84A2E]"
                  >
                    {isValidatingVoucher ? "..." : "Áp dụng"}
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {["GEARVN10", "CHAOHE300"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => void handleApplyVoucher(preset)}
                      className="font-mono-tech rounded border border-white/10 bg-[#0A0A0C] px-2 py-0.5 text-[10px] text-[#9E9A91] hover:border-[#D84A2E] hover:text-[#F4F1EB]"
                    >
                      Dùng {preset}
                    </button>
                  ))}
                </div>

                {appliedVoucher && (
                  <p
                    className={`mt-2 text-xs ${
                      appliedVoucher.isValid ? "text-emerald-400" : "text-[#D84A2E]"
                    }`}
                  >
                    {appliedVoucher.message}
                  </p>
                )}
              </div>

              {/* Totals */}
              <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-sm">
                <div className="flex justify-between text-[#9E9A91]">
                  <span>Tạm tính</span>
                  <span className="font-mono-tech text-[#F4F1EB]">
                    {formatVnd(subtotal)}
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Giảm giá ({appliedVoucher?.code})</span>
                    <span className="font-mono-tech">
                      -{formatVnd(discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#9E9A91]">
                  <span>Phí vận chuyển</span>
                  <span className="font-mono-tech text-[#F4F1EB]">
                    {shippingFee === 0 ? "Miễn phí" : formatVnd(shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-3 text-base font-bold">
                  <span>Tổng thanh toán</span>
                  <span className="font-mono-tech text-xl text-[#D84A2E]">
                    {formatVnd(estimatedTotal)}
                  </span>
                </div>
              </div>

              {submitError && (
                <div className="mt-4 rounded-xl border border-[#D84A2E]/50 bg-[#D84A2E]/15 p-3 text-xs text-[#F4F1EB]">
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#D84A2E] px-6 py-3.5 text-sm font-semibold text-[#F4F1EB] transition-colors hover:bg-[#EA5A3D] disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {paymentMethod === "SEPAY_VIETQR"
                    ? "Tạo đơn & Hiện mã QR SePay"
                    : "Đặt hàng COD"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
