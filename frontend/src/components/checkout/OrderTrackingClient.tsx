"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Mail,
  Package,
  QrCode,
  RefreshCw,
  Sliders,
  Truck,
  Zap,
} from "lucide-react";
import { CustomBuildDetailsDisclosure } from "@/components/shared/CustomBuildDetailsDisclosure";
import { ApiError, apiFetch, getOrCreateCartSessionId } from "@/lib/api-client";
import { useCartStore } from "@/stores/cart-store";
import { formatVnd } from "@/lib/format";
import {
  getOrderStatusInfo,
  getPaymentMethodLabel,
  getPaymentStatusInfo,
} from "@/lib/status-labels";
import type {
  OrderDto,
  OrderPaymentStatusDto,
  ReorderResultDto,
  SepayWebhookResultDto,
  TrackingTokenResponse,
} from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { StatusBadge } from "@/components/ui/SurfaceStates";

function getOrderTrackStorageKey(orderCode: string): string {
  return `gearvn_order_track_${orderCode.trim().toUpperCase()}`;
}

function readStoredTrackingToken(orderCode: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(getOrderTrackStorageKey(orderCode));
  } catch {
    return null;
  }
}

function storeTrackingToken(orderCode: string, token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(getOrderTrackStorageKey(orderCode), token);
  } catch {
    // Ignore storage restriction
  }
}

const STEPS = [
  { key: "PENDING", label: "Tiếp nhận" },
  { key: "CONFIRMED", label: "Đã xác nhận" },
  { key: "BUILDING_CUSTOM", label: "Lắp ráp 3D" },
  { key: "SHIPPING", label: "Đang giao" },
  { key: "DELIVERED", label: "Hoàn tất" },
];

export function OrderTrackingClient({ orderCode }: { orderCode: string }) {
  useSearchParams();

  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const fetchCart = useCartStore((s) => s.fetchCart);
  const openCartDrawer = useCartStore((s) => s.openDrawer);

  const [guestEmail, setGuestEmail] = useState("");
  const [trackingToken, setTrackingToken] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [requiresVerification, setRequiresVerification] = useState(false);
  const [notFoundError, setNotFoundError] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSimulatingSandbox, setIsSimulatingSandbox] = useState(false);
  const [sandboxSimError, setSandboxSimError] = useState<string | null>(null);
  const [sandboxTxSummary, setSandboxTxSummary] = useState<{
    externalTxId?: string | null;
    referenceCode?: string | null;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchOrder = useCallback(
    async (tokenOverride?: string | null) => {
      setIsLoading(true);
      setErrorMsg(null);
      setNotFoundError(false);
      setRequiresVerification(false);

      const effectiveToken = tokenOverride ?? trackingToken ?? readStoredTrackingToken(orderCode);
      const headers: Record<string, string> = {};
      if (effectiveToken) {
        headers["X-Order-Tracking-Token"] = effectiveToken;
      }

      try {
        const data = await apiFetch<OrderDto>(
          `/api/orders/${encodeURIComponent(orderCode)}`,
          { trackColdStart: false, headers },
        );
        setOrder(data);
        if (effectiveToken) {
          setTrackingToken(effectiveToken);
        }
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
          setErrorMsg("Không thể tải đơn hàng lúc này hoặc cần xác minh email đặt hàng.");
        }
        setIsLoading(false);
      }
    },
    [orderCode, trackingToken],
  );

  useEffect(() => {
    const stored = readStoredTrackingToken(orderCode);
    void fetchOrder(stored);
  }, [fetchOrder, orderCode, user?.id]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = guestEmail.trim();
    if (!cleanEmail) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const issued = await apiFetch<TrackingTokenResponse>(
        `/api/orders/${encodeURIComponent(orderCode)}/tracking-token`,
        {
          method: "POST",
          skipAuth: true,
          trackColdStart: false,
          body: JSON.stringify({ email: cleanEmail }),
        },
      );
      storeTrackingToken(orderCode, issued.trackingToken);
      setTrackingToken(issued.trackingToken);
      await fetchOrder(issued.trackingToken);
    } catch (err) {
      setRequiresVerification(true);
      setErrorMsg(
        err instanceof Error ? err.message : "Thông tin xác minh đơn hàng chưa chính xác.",
      );
      setIsLoading(false);
    }
  };

  const handleSimulateSandboxPayment = async () => {
    if (!order || isSimulatingSandbox) return;
    setIsSimulatingSandbox(true);
    setSandboxSimError(null);
    try {
      const simRes = await apiFetch<SepayWebhookResultDto>(
        "/api/payments/sandbox/simulate-success",
        {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ orderCode: order.orderCode }),
        },
      );
      setSandboxTxSummary({
        externalTxId: simRes.externalTxId,
        referenceCode: simRes.referenceCode,
      });

      const effectiveToken = trackingToken ?? readStoredTrackingToken(order.orderCode);
      const status = await apiFetch<OrderPaymentStatusDto>(
        `/api/orders/${order.orderCode}/payment-status`,
        {
          trackColdStart: false,
          skipAuth: !user,
          headers: effectiveToken ? { "X-Order-Tracking-Token": effectiveToken } : {},
        },
      );
      setOrder((prev) =>
        prev
          ? {
              ...prev,
              paymentStatus: status.paymentStatus,
              orderStatus: status.orderStatus,
              paidAt: status.paidAt,
              sepayTransactionId: simRes.externalTxId ?? prev.sepayTransactionId,
            }
          : prev,
      );
    } catch (err) {
      setSandboxSimError(
        err instanceof Error ? err.message : "Không thể mô phỏng thanh toán thử nghiệm.",
      );
    } finally {
      setIsSimulatingSandbox(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F6F5F2] px-4 py-20 text-center text-sm text-[#595962]">
        <div className="inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-[#C7381E]" />
          <span>Đang tải thông tin đơn hàng {orderCode}…</span>
        </div>
      </div>
    );
  }

  if (notFoundError) {
    return (
      <div className="min-h-screen bg-[#F6F5F2] px-4 py-20 text-center text-[#171719]">
        <div className="mx-auto max-w-lg rounded-2xl border border-[#171719]/10 bg-white p-8">
          <Package className="mx-auto mb-3 h-10 w-10 text-[#595962]" />
          <h1 className="font-heading text-2xl font-bold">
            Không tìm thấy đơn hàng {orderCode}
          </h1>
          <p className="mt-2 text-sm text-[#595962]">
            Hãy kiểm tra lại mã đơn hàng hoặc quay về danh mục sản phẩm GEARVN.
          </p>
          <Link
            href="/products"
            className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#C7381E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#AE2E17]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Về danh mục sản phẩm</span>
          </Link>
        </div>
      </div>
    );
  }

  if (requiresVerification || !order) {
    return (
      <div className="min-h-screen bg-[#F6F5F2] px-4 py-16 text-[#171719]">
        <div className="mx-auto max-w-lg rounded-2xl border border-[#171719]/12 bg-white p-6 sm:p-8">
          <p className="text-xs font-semibold text-[#C7381E]">Tra cứu đơn hàng</p>
          <h1 className="mt-1 font-heading text-2xl font-bold">{orderCode}</h1>
          <p className="mt-2 text-sm text-[#595962]">
            Nhập email bạn đã dùng khi đặt đơn hàng để xác minh quyền xem chi tiết.
          </p>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-[#B91C1C]/20 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#7F1D1D]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLookup} className="mt-5 space-y-3.5">
            <div className="relative">
              <label htmlFor="order-lookup-email" className="sr-only">
                Email đặt hàng
              </label>
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595962]" />
              <input
                id="order-lookup-email"
                type="email"
                required
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder="email@cuaban.vn"
                className="min-h-[46px] w-full rounded-xl border border-[#171719]/20 bg-white py-2.5 pl-10 pr-3 text-sm text-[#171719] focus:border-[#C7381E] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="min-h-[48px] w-full rounded-xl bg-[#C7381E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#AE2E17]"
            >
              Tra cứu đơn hàng
            </button>
          </form>

          {!user && (
            <button
              type="button"
              onClick={() => openAuthModal("login")}
              className="mt-4 w-full text-center text-xs text-[#595962] hover:text-[#171719]"
            >
              Hoặc <span className="font-semibold text-[#C7381E] underline">đăng nhập</span> nếu đơn thuộc tài khoản của bạn
            </button>
          )}
        </div>
      </div>
    );
  }

  const handleCustomerCancel = async () => {
    if (!order || actionBusy) return;
    setActionBusy(true);
    setActionNotice(null);
    setActionError(null);
    try {
      const effectiveToken = trackingToken ?? readStoredTrackingToken(order.orderCode);
      const updated = await apiFetch<OrderDto>(
        `/api/orders/${encodeURIComponent(order.orderCode)}/cancel`,
        {
          method: "POST",
          headers: effectiveToken ? { "X-Order-Tracking-Token": effectiveToken } : {},
          body: JSON.stringify({ reason: "Khách hàng hủy từ trang theo dõi đơn" }),
        },
      );
      setOrder(updated);
      setActionNotice("Đã hủy đơn hàng thành công. Tồn kho và lượt voucher đã được hoàn trả.");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không thể hủy đơn hàng này.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleReorder = async () => {
    if (!order || actionBusy) return;
    setActionBusy(true);
    setActionNotice(null);
    setActionError(null);
    try {
      const effectiveToken = trackingToken ?? readStoredTrackingToken(order.orderCode);
      const headers: Record<string, string> = {};
      if (effectiveToken) headers["X-Order-Tracking-Token"] = effectiveToken;
      const sess = getOrCreateCartSessionId();
      if (sess) headers["X-Cart-Session"] = sess;
      const res = await apiFetch<ReorderResultDto>(
        `/api/orders/${encodeURIComponent(order.orderCode)}/reorder`,
        {
          method: "POST",
          headers,
        },
      );
      await fetchCart();
      const notes: string[] = [];
      if (res.addedCount > 0) notes.push(`Đã thêm ${res.addedCount} sản phẩm vào giỏ hàng.`);
      if (res.skippedItems.length > 0) notes.push(`Bỏ qua: ${res.skippedItems.join("; ")}`);
      if (res.priceChangedItems.length > 0) notes.push(`Cập nhật giá: ${res.priceChangedItems.join("; ")}`);
      setActionNotice(notes.join(" ") || "Đã xử lý yêu cầu mua lại.");
      if (res.addedCount > 0) openCartDrawer();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không thể mua lại đơn hàng.");
    } finally {
      setActionBusy(false);
    }
  };

  const isTerminalCancel =
    order.orderStatus === "CANCELLED" || order.orderStatus === "RETURNED";
  const isPaymentFailedOrExpired =
    order.paymentStatus === "FAILED" || order.paymentStatus === "EXPIRED";
  const currentStepIdx = STEPS.findIndex((s) => s.key === order.orderStatus);

  const orderStatusInfo = getOrderStatusInfo(order.orderStatus);
  const payStatusInfo = getPaymentStatusInfo(order.paymentStatus);

  return (
    <div className="min-h-screen bg-[#F6F5F2] py-8 text-[#171719] sm:py-12">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <Link
          href="/products"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#595962] hover:text-[#171719]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại cửa hàng</span>
        </Link>

        <div className="rounded-2xl border border-[#171719]/12 bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#171719]/10 pb-5">
            <div>
              <p className="text-xs font-semibold text-[#C7381E]">Chi tiết đơn hàng</p>
              <h1 className="mt-1 font-heading text-2xl font-bold">
                <span className="font-mono-tech">{order.orderCode}</span>
              </h1>
              <p className="mt-1 text-xs text-[#595962]">
                Ngày tạo: {new Date(order.createdAt).toLocaleString("vi-VN")} ·{" "}
                {getPaymentMethodLabel(order.paymentMethod)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge info={orderStatusInfo} surface="light" />
              <StatusBadge info={payStatusInfo} surface="light" />
              <button
                type="button"
                onClick={() => void fetchOrder()}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#171719]/15 px-2.5 py-1 text-xs font-semibold text-[#595962] hover:text-[#171719]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Làm mới</span>
              </button>
              <button
                type="button"
                disabled={actionBusy}
                data-testid="order-reorder-btn"
                onClick={() => void handleReorder()}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#171719]/20 bg-[#F6F5F2] px-3 py-1 text-xs font-semibold text-[#171719] hover:border-[#C7381E] hover:text-[#C7381E] disabled:opacity-50"
              >
                Mua lại
              </button>
              {(order.orderStatus === "PENDING" || order.orderStatus === "CONFIRMED") && (
                <button
                  type="button"
                  disabled={actionBusy}
                  data-testid="order-cancel-btn"
                  onClick={() => void handleCustomerCancel()}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#B91C1C]/35 bg-[#FEF2F2] px-3 py-1 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] disabled:opacity-50"
                >
                  Hủy đơn hàng
                </button>
              )}
            </div>
          </div>

          {actionNotice && (
            <div className="mt-4 rounded-xl border border-[#15803D]/25 bg-[#F0FDF4] px-4 py-2.5 text-xs font-medium text-[#166534]">
              {actionNotice}
            </div>
          )}
          {actionError && (
            <div role="alert" className="mt-4 rounded-xl border border-[#B91C1C]/25 bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
              {actionError}
            </div>
          )}

          {/* Progress Stepper */}
          {!isTerminalCancel && (
            <div className="my-6 grid grid-cols-5 gap-2">
              {STEPS.map((step, idx) => {
                const completed = currentStepIdx >= idx;
                return (
                  <div key={step.key} className="space-y-1.5 text-center">
                    <div
                      className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                        completed
                          ? "bg-[#C7381E] text-white"
                          : "border border-[#171719]/20 bg-[#F6F5F2] text-[#595962]"
                      }`}
                    >
                      {completed ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                    </div>
                    <p
                      className={`text-[11px] font-semibold ${
                        completed ? "text-[#171719]" : "text-[#595962]"
                      }`}
                    >
                      {step.label}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Failed / Expired Payment Notice */}
          {isPaymentFailedOrExpired && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#B91C1C]/25 bg-[#FEF2F2] p-4 text-sm text-[#7F1D1D]">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" />
              <div className="space-y-1">
                <p className="font-bold">
                  {order.paymentStatus === "EXPIRED"
                    ? "Phiên thanh toán đã quá hạn"
                    : "Giao dịch thanh toán chưa thành công"}
                </p>
                <p className="text-xs leading-relaxed">
                  Nếu bạn đã chuyển khoản nhưng hệ thống chưa cập nhật, vui lòng giữ biên lai và xem{" "}
                  <Link href="/policies#payment-support" className="font-semibold underline">
                    hướng dẫn hỗ trợ thanh toán
                  </Link>
                  , hoặc tạo lại đơn hàng mới nếu chưa thực hiện giao dịch.
                </p>
              </div>
            </div>
          )}

          {/* Shipping & Payment Totals */}
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div className="rounded-xl border border-[#171719]/10 bg-[#F6F5F2] p-4">
              <h2 className="mb-2 flex items-center gap-2 font-heading text-sm font-bold">
                <Truck className="h-4 w-4 text-[#C7381E]" />
                <span>Địa chỉ nhận hàng</span>
              </h2>
              <p className="text-sm font-semibold text-[#171719]">
                {order.shippingAddress.receiverName}
              </p>
              <p className="font-mono-tech text-xs text-[#595962]">
                {order.shippingAddress.phone}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#595962]">
                {order.shippingAddress.streetDetail}, {order.shippingAddress.ward},{" "}
                {order.shippingAddress.district}, {order.shippingAddress.provinceCity}
              </p>
            </div>

            <div className="rounded-xl border border-[#171719]/10 bg-[#F6F5F2] p-4 text-sm">
              <h2 className="mb-2 font-heading text-sm font-bold">
                Tổng kết thanh toán
              </h2>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-[#595962]">
                  <span>Tạm tính</span>
                  <span className="tabular-price font-medium text-[#171719]">
                    {formatVnd(order.subtotal)}
                  </span>
                </div>
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-[#0F6E4A]">
                    <span>Giảm giá voucher</span>
                    <span className="tabular-price font-semibold">
                      -{formatVnd(order.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#595962]">
                  <span>Phí vận chuyển</span>
                  <span className="tabular-price font-medium text-[#171719]">
                    {order.shippingFee === 0 ? "Miễn phí" : formatVnd(order.shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#171719]/10 pt-2 text-sm font-bold">
                  <span>Tổng cộng</span>
                  <span className="tabular-price text-[#C7381E]">
                    {formatVnd(order.totalAmount)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Unpaid SePay QR */}
          {order.paymentMethod === "SEPAY_VIETQR" &&
            order.paymentStatus !== "PAID" &&
            !isPaymentFailedOrExpired &&
            order.orderStatus !== "CANCELLED" &&
            order.sepayQr && (
              <div className="mt-6 space-y-3 rounded-xl border border-[#C7381E]/30 bg-[#FFF7F5] p-4">
                {order.sepayQr.isSandbox && (
                  <div
                    data-testid="sepay-sandbox-badge"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-700/25 bg-amber-50 px-3 py-2 text-xs text-[#8A4F00]"
                  >
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <FlaskConical className="h-3.5 w-3.5" />
                      <span>Môi trường thử nghiệm SePay Sandbox</span>
                    </span>
                    <span>
                      STK ảo{" "}
                      <strong className="font-mono-tech">
                        {order.sepayQr.accountNumber || "0000000001"}
                      </strong>{" "}
                      — không trừ tiền thật.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-5">
                  <div className="rounded-xl border border-[#171719]/10 bg-white p-2.5">
                    <img
                      src={order.sepayQr.qrImageUrl}
                      alt="Mã QR SePay"
                      className="h-28 w-28 object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                    <p className="flex items-center gap-1.5 font-bold text-[#171719]">
                      <QrCode className="h-4 w-4 text-[#C7381E]" />
                      <span>Đơn hàng đang chờ thanh toán SePay VietQR</span>
                    </p>
                    <p className="text-[#595962]">
                      Ngân hàng:{" "}
                      <span className="font-mono-tech font-semibold text-[#171719]">
                        {order.sepayQr.bankCode} — {order.sepayQr.accountName} (
                        {order.sepayQr.accountNumber})
                      </span>
                    </p>
                    <p className="text-[#595962]">
                      Nội dung chuyển khoản:{" "}
                      <span className="font-mono-tech font-bold text-[#171719]">
                        {order.sepayQr.transferContent}
                      </span>
                    </p>
                    <p className="text-[#595962]">
                      Số tiền:{" "}
                      <span className="tabular-price font-bold text-[#C7381E]">
                        {formatVnd(order.sepayQr.amount)}
                      </span>
                    </p>
                  </div>
                </div>

                {order.sepayQr.isSandbox && (
                  <div className="space-y-2 border-t border-[#171719]/10 pt-3">
                    <button
                      type="button"
                      data-testid="sepay-sandbox-simulate-btn"
                      disabled={isSimulatingSandbox}
                      onClick={() => void handleSimulateSandboxPayment()}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#171719] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C7381E] disabled:opacity-60"
                    >
                      {isSimulatingSandbox ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Zap className="h-4 w-4" />
                      )}
                      <span>
                        {isSimulatingSandbox
                          ? "Đang gửi xác nhận thử nghiệm…"
                          : "Mô phỏng thanh toán thành công (Sandbox)"}
                      </span>
                    </button>
                    {sandboxSimError && (
                      <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                        {sandboxSimError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

          {order.paymentMethod === "SEPAY_VIETQR" && order.paymentStatus === "PAID" && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-emerald-700/20 bg-emerald-50 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F6E4A]" />
              <div className="space-y-1">
                <p className="font-heading text-sm font-bold text-[#0F6E4A]">
                  Thanh toán SePay VietQR đã được xác nhận
                </p>
                {(sandboxTxSummary?.externalTxId || order.sepayTransactionId) && (
                  <p
                    data-testid="sepay-tx-confirmation"
                    className="font-mono-tech text-xs text-[#0F6E4A]"
                  >
                    Mã giao dịch:{" "}
                    <strong>
                      {sandboxTxSummary?.referenceCode
                        ? `${sandboxTxSummary.referenceCode} (#${sandboxTxSummary.externalTxId ?? order.sepayTransactionId})`
                        : `#${sandboxTxSummary?.externalTxId ?? order.sepayTransactionId}`}
                    </strong>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Items */}
          <div className="mt-6">
            <h2 className="mb-3 font-heading text-base font-bold">
              Sản phẩm trong đơn ({order.items.length})
            </h2>
            <ul className="divide-y divide-[#171719]/10 rounded-xl border border-[#171719]/10 bg-[#F6F5F2]">
              {order.items.map((item) => {
                const isCustom = item.itemType === "CUSTOM_3D";
                return (
                  <li key={item.id} className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#171719]">
                            {isCustom && <Sliders className="h-3 w-3 text-[#C7381E]" />}
                            {isCustom ? "Cấu hình 3D" : "Bản tiêu chuẩn"}
                          </span>
                          <span className="font-mono-tech text-xs text-[#595962]">
                            {item.skuOrBuildCode}
                          </span>
                        </div>
                        <p className="mt-1 font-heading text-sm font-bold text-[#171719]">
                          {item.productNameSnapshot} × {item.quantity}
                        </p>
                      </div>
                      <p className="tabular-price text-sm font-bold text-[#171719]">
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
                        surface="light"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Real Status History Timeline */}
          {order.statusHistory && order.statusHistory.length > 0 && (
            <div data-testid="order-status-timeline" className="mt-6 border-t border-[#171719]/10 pt-5">
              <h2 className="mb-3 font-heading text-base font-bold">
                Lịch sử xử lý đơn hàng
              </h2>
              <ol className="space-y-2.5 border-l-2 border-[#C7381E]/30 pl-4 text-xs">
                {order.statusHistory.map((h, idx) => (
                  <li key={`${h.toStatus}-${idx}`} className="relative">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#C7381E]" />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#171719]">
                        {getOrderStatusInfo(h.toStatus).label}
                      </span>
                      <span className="font-mono-tech text-[#595962]">
                        {new Date(h.changedAt).toLocaleString("vi-VN")}
                      </span>
                    </div>
                    {h.note && <p className="mt-0.5 text-[#595962]">{h.note}</p>}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
