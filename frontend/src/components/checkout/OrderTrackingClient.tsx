"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
  Package,
  QrCode,
  Sparkles,
  Truck,
} from "lucide-react";
import { CustomBuildDetailsDisclosure } from "@/components/shared/CustomBuildDetailsDisclosure";
import { ApiError, apiFetch } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import type { OrderDto } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";

const STEPS = [
  { key: "PENDING", label: "Tiếp nhận" },
  { key: "CONFIRMED", label: "Đã xác nhận" },
  { key: "BUILDING_CUSTOM", label: "Chế tác 3D" },
  { key: "SHIPPING", label: "Đang giao" },
  { key: "DELIVERED", label: "Hoàn tất" },
];

export function OrderTrackingClient({ orderCode }: { orderCode: string }) {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") ?? "";

  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);

  const [guestEmail, setGuestEmail] = useState(initialEmail);
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [requiresVerification, setRequiresVerification] = useState(false);
  const [notFoundError, setNotFoundError] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchOrder = useCallback(
    async (emailOverride?: string) => {
      setIsLoading(true);
      setErrorMsg(null);
      setNotFoundError(false);
      setRequiresVerification(false);

      const email = (emailOverride ?? guestEmail).trim();
      const qs = email ? `?guestEmail=${encodeURIComponent(email)}` : "";

      try {
        const data = await apiFetch<OrderDto>(`/api/orders/${orderCode}${qs}`, {
          trackColdStart: false,
        });
        setOrder(data);
        setIsLoading(false);
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.status === 404) {
            setNotFoundError(true);
          } else if (err.status === 401 || err.status === 403) {
            setRequiresVerification(true);
            setErrorMsg(err.message);
          } else {
            setErrorMsg(err.message);
          }
        } else {
          setRequiresVerification(true);
          setErrorMsg("Máy chủ đơn hàng hiện chưa sẵn sàng hoặc cần xác nhận email.");
        }
        setIsLoading(false);
      }
    },
    [orderCode, guestEmail],
  );

  useEffect(() => {
    void fetchOrder(initialEmail);
  }, [fetchOrder, initialEmail, user?.id]);

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    void fetchOrder(guestEmail);
  };

  if (isLoading) {
    return (
      <div className="mx-auto flex max-w-3xl items-center justify-center gap-2 px-4 py-20 text-sm text-[#9E9A91]">
        <Loader2 className="h-4 w-4 animate-spin text-[#D84A2E]" />
        <span>Đang tải thông tin đơn hàng {orderCode}…</span>
      </div>
    );
  }

  if (notFoundError) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <Package className="mx-auto mb-3 h-10 w-10 text-[#9E9A91]" />
        <h1 className="font-heading text-2xl font-bold text-[#F4F1EB]">
          Không tìm thấy đơn hàng {orderCode}
        </h1>
        <p className="mt-2 text-sm text-[#9E9A91]">
          Kiểm tra lại mã đơn hàng hoặc quay về danh mục sản phẩm GEARVN.
        </p>
        <Link
          href="/products"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#D84A2E] px-6 py-2.5 text-sm font-semibold text-[#F4F1EB]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Về danh mục</span>
        </Link>
      </div>
    );
  }

  if (requiresVerification || !order) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-2xl border border-white/15 bg-[#131317] p-6 text-[#F4F1EB] sm:p-8">
          <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#D84A2E]">
            Tra cứu đơn hàng
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold">{orderCode}</h1>
          <p className="mt-2 text-sm text-[#9E9A91]">
            Nhập email bạn đã dùng khi đặt đơn hàng để xác minh quyền xem chi tiết.
          </p>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-white/10 bg-[#0A0A0C] px-3.5 py-2.5 text-xs text-[#9E9A91]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLookup} className="mt-5 space-y-3.5">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9E9A91]" />
              <input
                type="email"
                required
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder="email@cuaban.vn"
                className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] py-2.5 pl-9 pr-3 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-full bg-[#D84A2E] px-5 py-2.5 text-sm font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
            >
              Tra cứu đơn hàng
            </button>
          </form>

          {!user && (
            <button
              type="button"
              onClick={() => openAuthModal("login")}
              className="mt-4 w-full text-center text-xs text-[#9E9A91] hover:text-[#F4F1EB]"
            >
              Hoặc <span className="text-[#D84A2E] underline">đăng nhập</span> nếu đơn thuộc tài khoản của bạn
            </button>
          )}
        </div>
      </div>
    );
  }

  const isTerminalCancel =
    order.orderStatus === "CANCELLED" || order.orderStatus === "RETURNED";
  const currentStepIdx = STEPS.findIndex((s) => s.key === order.orderStatus);

  return (
    <div className="bg-[#0A0A0C] py-8 text-[#F4F1EB] sm:py-12">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <Link
          href="/products"
          className="mb-5 inline-flex items-center gap-1.5 text-xs text-[#9E9A91] hover:text-[#F4F1EB]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại cửa hàng</span>
        </Link>

        <div className="rounded-2xl border border-white/15 bg-[#131317] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#D84A2E]">
                Chi tiết đơn hàng
              </p>
              <h1 className="mt-1 font-heading text-2xl font-bold">
                {order.orderCode}
              </h1>
              <p className="mt-1 text-xs text-[#9E9A91]">
                Ngày tạo: {new Date(order.createdAt).toLocaleString("vi-VN")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="font-mono-tech rounded-full border border-white/15 bg-[#0A0A0C] px-3 py-1 text-xs font-semibold">
                {order.orderStatus}
              </span>
              <span
                className={`font-mono-tech rounded-full px-3 py-1 text-xs font-semibold ${
                  order.paymentStatus === "PAID"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-[#D84A2E]/20 text-[#E46045]"
                }`}
              >
                {order.paymentMethod} · {order.paymentStatus}
              </span>
            </div>
          </div>

          {/* Progress Stepper */}
          {!isTerminalCancel && (
            <div className="my-6 grid grid-cols-5 gap-2">
              {STEPS.map((step, idx) => {
                const completed = currentStepIdx >= idx;
                return (
                  <div key={step.key} className="space-y-1.5 text-center">
                    <div
                      className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                        completed
                          ? "bg-[#D84A2E] text-[#F4F1EB]"
                          : "border border-white/15 bg-[#0A0A0C] text-[#9E9A91]"
                      }`}
                    >
                      {completed ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                    </div>
                    <p
                      className={`text-[11px] font-medium ${
                        completed ? "text-[#F4F1EB]" : "text-[#9E9A91]"
                      }`}
                    >
                      {step.label}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Shipping & Payment Grid */}
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#0A0A0C] p-4">
              <h2 className="mb-2 flex items-center gap-2 font-heading text-sm font-semibold">
                <Truck className="h-4 w-4 text-[#D84A2E]" />
                <span>Địa chỉ nhận hàng</span>
              </h2>
              <p className="text-sm font-medium">{order.shippingAddress.receiverName}</p>
              <p className="font-mono-tech text-xs text-[#9E9A91]">
                {order.shippingAddress.phone}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#9E9A91]">
                {order.shippingAddress.streetDetail}, {order.shippingAddress.ward},{" "}
                {order.shippingAddress.district}, {order.shippingAddress.provinceCity}
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0A0A0C] p-4 text-sm">
              <h2 className="mb-2 font-heading text-sm font-semibold">
                Tổng kết thanh toán
              </h2>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-[#9E9A91]">
                  <span>Tạm tính</span>
                  <span className="font-mono-tech text-[#F4F1EB]">
                    {formatVnd(order.subtotal)}
                  </span>
                </div>
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Giảm giá voucher</span>
                    <span className="font-mono-tech">
                      -{formatVnd(order.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#9E9A91]">
                  <span>Phí vận chuyển</span>
                  <span className="font-mono-tech text-[#F4F1EB]">
                    {order.shippingFee === 0 ? "Miễn phí" : formatVnd(order.shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-bold">
                  <span>Tổng cộng</span>
                  <span className="font-mono-tech text-[#D84A2E]">
                    {formatVnd(order.totalAmount)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Unpaid SePay QR */}
          {order.paymentMethod === "SEPAY_VIETQR" &&
            order.paymentStatus !== "PAID" &&
            order.sepayQr && (
              <div className="mt-6 flex flex-wrap items-center gap-5 rounded-xl border border-[#D84A2E]/40 bg-[#D84A2E]/10 p-4">
                <div className="rounded-xl bg-[#F5F2EC] p-2">
                  <img
                    src={order.sepayQr.qrImageUrl}
                    alt="QR SePay"
                    className="h-28 w-28 object-contain"
                  />
                </div>
                <div className="space-y-1 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-[#F4F1EB]">
                    <QrCode className="h-4 w-4 text-[#D84A2E]" />
                    <span>Đơn hàng đang chờ thanh toán SePay VietQR</span>
                  </p>
                  <p className="text-[#9E9A91]">
                    Nội dung chuyển khoản:{" "}
                    <span className="font-mono-tech font-bold text-[#F4F1EB]">
                      {order.sepayQr.transferContent}
                    </span>
                  </p>
                  <p className="text-[#9E9A91]">
                    Số tiền:{" "}
                    <span className="font-mono-tech font-bold text-[#D84A2E]">
                      {formatVnd(order.sepayQr.amount)}
                    </span>
                  </p>
                </div>
              </div>
            )}

          {/* Items */}
          <div className="mt-6">
            <h2 className="mb-3 font-heading text-base font-bold">
              Sản phẩm trong đơn ({order.items.length})
            </h2>
            <ul className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0A0A0C]">
              {order.items.map((item) => {
                const isCustom = item.itemType === "CUSTOM_3D";
                return (
                  <li key={item.id} className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px]">
                            {isCustom && (
                              <Sparkles className="h-2.5 w-2.5 text-[#D84A2E]" />
                            )}
                            {isCustom ? "Custom 3D" : item.itemType}
                          </span>
                          <span className="font-mono-tech text-xs text-[#9E9A91]">
                            {item.skuOrBuildCode}
                          </span>
                        </div>
                        <p className="mt-1 font-heading text-sm font-semibold">
                          {item.productNameSnapshot} × {item.quantity}
                        </p>
                      </div>
                      <p className="font-mono-tech text-sm font-bold">
                        {formatVnd(item.lineTotal)}
                      </p>
                    </div>
                    {isCustom && (
                      <CustomBuildDetailsDisclosure
                        buildCode={item.skuOrBuildCode}
                        productSlug={item.productSlug}
                        customComponents={item.customComponents}
                        snapshotJson={item.configSnapshotJson}
                        engravingText={item.engravingText}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
