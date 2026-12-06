"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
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
  FlaskConical,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { CustomBuildDetailsDisclosure } from "@/components/shared/CustomBuildDetailsDisclosure";
import { apiFetch, getOrCreateCartSessionId } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import type {
  CreateOrderRequest,
  OrderDto,
  OrderPaymentStatusDto,
  SepayWebhookResultDto,
  ShippingAddressDto,
  VoucherValidationDto,
} from "@/lib/types";
import {
  getDistrictSuggestions,
  getWardSuggestions,
  VN_PROVINCES,
} from "@/lib/vn-addresses";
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

type CheckoutFieldKey =
  | "guestEmail"
  | "receiverName"
  | "phone"
  | "provinceCity"
  | "district"
  | "ward"
  | "streetDetail";

type CheckoutFieldErrors = Partial<Record<CheckoutFieldKey, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^(0|\+?84)[0-9\s.-]{8,13}$/;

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
  const [fieldErrors, setFieldErrors] = useState<CheckoutFieldErrors>({});

  const [voucherCodeInput, setVoucherCodeInput] = useState("");
  const [activeVoucherCode, setActiveVoucherCode] = useState<string | null>(null);
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherValidationDto | null>(null);
  const [isValidatingVoucher, setIsValidatingVoucher] = useState(false);

  const voucherReqSeqRef = useRef(0);
  const voucherAbortRef = useRef<AbortController | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderDto | null>(null);
  const [livePaymentStatus, setLivePaymentStatus] = useState<OrderPaymentStatusDto | null>(null);
  const [copiedContent, setCopiedContent] = useState(false);
  const [isSimulatingSandbox, setIsSimulatingSandbox] = useState(false);
  const [sandboxSimError, setSandboxSimError] = useState<string | null>(null);
  const [sandboxTxSummary, setSandboxTxSummary] = useState<{
    externalTxId?: string | null;
    referenceCode?: string | null;
  } | null>(null);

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

  const items = cart?.items ?? [];
  const subtotal = cart?.subtotal ?? 0;

  const districtSuggestions = useMemo(
    () => getDistrictSuggestions(address.provinceCity),
    [address.provinceCity],
  );
  const wardSuggestions = useMemo(
    () => getWardSuggestions(address.provinceCity, address.district),
    [address.provinceCity, address.district],
  );

  // Centralized voucher validation with sequence guard + AbortController
  const validateVoucherAgainstSubtotal = useCallback(
    async (code: string, targetSubtotal: number) => {
      const normalized = code.trim().toUpperCase();
      voucherAbortRef.current?.abort();

      if (!normalized || targetSubtotal <= 0) {
        voucherReqSeqRef.current += 1;
        setIsValidatingVoucher(false);
        setAppliedVoucher(null);
        if (targetSubtotal <= 0) {
          setActiveVoucherCode(null);
        }
        return;
      }

      const seq = ++voucherReqSeqRef.current;
      const controller = new AbortController();
      voucherAbortRef.current = controller;
      setIsValidatingVoucher(true);

      try {
        const res = await apiFetch<VoucherValidationDto>("/api/vouchers/validate", {
          method: "POST",
          skipAuth: true,
          trackColdStart: false,
          signal: controller.signal,
          body: JSON.stringify({ code: normalized, subtotal: targetSubtotal }),
        });

        if (seq !== voucherReqSeqRef.current) return;
        setAppliedVoucher(res);
      } catch (err) {
        if (controller.signal.aborted || seq !== voucherReqSeqRef.current) return;
        setAppliedVoucher({
          isValid: false,
          code: normalized,
          discountAmount: 0,
          message: err instanceof Error ? err.message : "Không thể kiểm tra mã giảm giá.",
        });
      } finally {
        if (seq === voucherReqSeqRef.current) {
          setIsValidatingVoucher(false);
        }
      }
    },
    [],
  );

  // Auto re-validate active voucher whenever subtotal changes (CartDrawer +/-/remove)
  useEffect(() => {
    if (!activeVoucherCode) return;
    if (subtotal <= 0) {
      voucherAbortRef.current?.abort();
      voucherReqSeqRef.current += 1;
      setActiveVoucherCode(null);
      setAppliedVoucher(null);
      setIsValidatingVoucher(false);
      return;
    }

    void validateVoucherAgainstSubtotal(activeVoucherCode, subtotal);
  }, [activeVoucherCode, subtotal, validateVoucherAgainstSubtotal]);

  // Cleanup pending voucher request on unmount
  useEffect(() => {
    return () => {
      voucherAbortRef.current?.abort();
    };
  }, []);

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
      setFieldErrors((prev) => ({
        ...prev,
        receiverName: undefined,
        phone: undefined,
        provinceCity: undefined,
        district: undefined,
        ward: undefined,
        streetDetail: undefined,
      }));
    }
  };

  const handleApplyVoucher = async (codeToTest?: string) => {
    const normalized = (codeToTest ?? voucherCodeInput).trim().toUpperCase();
    if (!normalized) return;
    setVoucherCodeInput(normalized);
    if (activeVoucherCode === normalized) {
      await validateVoucherAgainstSubtotal(normalized, subtotal);
    } else {
      setActiveVoucherCode(normalized);
    }
  };

  const handleClearVoucher = () => {
    voucherAbortRef.current?.abort();
    voucherReqSeqRef.current += 1;
    setActiveVoucherCode(null);
    setAppliedVoucher(null);
    setVoucherCodeInput("");
    setIsValidatingVoucher(false);
  };

  const validateSingleField = (field: CheckoutFieldKey, value: string): string | undefined => {
    const trimmed = value.trim();
    switch (field) {
      case "guestEmail":
        if (user) return undefined;
        if (!trimmed) return "Vui lòng nhập email để nhận thông báo đơn hàng.";
        if (!EMAIL_PATTERN.test(trimmed)) return "Định dạng email chưa hợp lệ.";
        return undefined;
      case "receiverName":
        if (!trimmed) return "Vui lòng nhập họ tên người nhận.";
        return undefined;
      case "phone":
        if (!trimmed) return "Vui lòng nhập số điện thoại liên hệ.";
        if (!PHONE_PATTERN.test(trimmed)) return "Số điện thoại Việt Nam chưa đúng định dạng (VD: 0901234567).";
        return undefined;
      case "provinceCity":
        if (!trimmed) return "Vui lòng nhập hoặc chọn Tỉnh / Thành phố.";
        return undefined;
      case "district":
        if (!trimmed) return "Vui lòng nhập hoặc chọn Quận / Huyện.";
        return undefined;
      case "ward":
        if (!trimmed) return "Vui lòng nhập hoặc chọn Phường / Xã.";
        return undefined;
      case "streetDetail":
        if (!trimmed) return "Vui lòng nhập số nhà, tên đường cụ thể.";
        return undefined;
    }
  };

  const validateAllFields = (): CheckoutFieldErrors => {
    const next: CheckoutFieldErrors = {};
    const pairs: Array<[CheckoutFieldKey, string]> = [
      ["guestEmail", guestEmail],
      ["receiverName", address.receiverName],
      ["phone", address.phone],
      ["provinceCity", address.provinceCity],
      ["district", address.district],
      ["ward", address.ward],
      ["streetDetail", address.streetDetail],
    ];
    for (const [k, v] of pairs) {
      const err = validateSingleField(k, v);
      if (err) next[k] = err;
    }
    return next;
  };

  const handleFieldBlur = (field: CheckoutFieldKey, value: string) => {
    const err = validateSingleField(field, value);
    setFieldErrors((prev) => ({ ...prev, [field]: err }));
  };

  const updateAddressField = (field: keyof ShippingAddressDto, value: string) => {
    setAddress((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({
        ...prev,
        [field]: validateSingleField(field, value),
      }));
    }
  };

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const errors = validateAllFields();
    setFieldErrors(errors);
    const firstErrorKey = Object.keys(errors)[0] as CheckoutFieldKey | undefined;
    if (firstErrorKey) {
      const idMap: Record<CheckoutFieldKey, string> = {
        guestEmail: "checkout-guest-email",
        receiverName: "checkout-receiver-name",
        phone: "checkout-phone",
        provinceCity: "checkout-province",
        district: "checkout-district",
        ward: "checkout-ward",
        streetDetail: "checkout-street",
      };
      const el = document.getElementById(idMap[firstErrorKey]);
      el?.focus();
      setSubmitError("Vui lòng kiểm tra và điền đầy đủ các trường thông tin giao hàng bắt buộc.");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: CreateOrderRequest = {
        shippingAddress: {
          receiverName: address.receiverName.trim(),
          phone: address.phone.trim(),
          provinceCity: address.provinceCity.trim(),
          district: address.district.trim(),
          ward: address.ward.trim(),
          streetDetail: address.streetDetail.trim(),
        },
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

  const handleSimulateSandboxPayment = async () => {
    if (!createdOrder || isSimulatingSandbox) return;
    setIsSimulatingSandbox(true);
    setSandboxSimError(null);
    try {
      const simRes = await apiFetch<SepayWebhookResultDto>(
        "/api/payments/sandbox/simulate-success",
        {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ orderCode: createdOrder.orderCode }),
        },
      );
      setSandboxTxSummary({
        externalTxId: simRes.externalTxId,
        referenceCode: simRes.referenceCode,
      });

      const status = await apiFetch<OrderPaymentStatusDto>(
        `/api/orders/${createdOrder.orderCode}/payment-status`,
        { trackColdStart: false, skipAuth: true },
      );
      setLivePaymentStatus(status);
      setCreatedOrder((prev) =>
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
        err instanceof Error
          ? err.message
          : "Không thể mô phỏng thanh toán SePay Sandbox.",
      );
    } finally {
      setIsSimulatingSandbox(false);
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
          !isPaid &&
          createdOrder.orderStatus !== "CANCELLED" ? (
            <div className="mt-6 space-y-4">
              {createdOrder.sepayQr.isSandbox && (
                <div
                  data-testid="sepay-sandbox-badge"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
                >
                  <span className="font-mono-tech inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-amber-300">
                    <FlaskConical className="h-4 w-4" />
                    <span>CHẾ ĐỘ THỬ NGHIỆM · SEPAY SANDBOX</span>
                  </span>
                  <span className="text-amber-100/85">
                    Dùng tài khoản ảo{" "}
                    <strong className="font-mono-tech text-amber-200">
                      {createdOrder.sepayQr.accountNumber || "0000000001"}
                    </strong>{" "}
                    — không trừ tiền thật.
                  </span>
                </div>
              )}

              <div className="grid items-center gap-6 sm:grid-cols-12">
                <div className="space-y-3 sm:col-span-5">
                  <div className="flex justify-center rounded-2xl bg-[#F5F2EC] p-4">
                    <img
                      src={createdOrder.sepayQr.qrImageUrl}
                      alt={`QR thanh toán ${createdOrder.orderCode}`}
                      className="h-56 w-56 object-contain"
                    />
                  </div>

                  {createdOrder.sepayQr.isSandbox && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        data-testid="sepay-sandbox-simulate-btn"
                        disabled={isSimulatingSandbox}
                        onClick={() => void handleSimulateSandboxPayment()}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-[#0A0A0C] transition-colors hover:bg-amber-400 disabled:opacity-60"
                      >
                        {isSimulatingSandbox ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Zap className="h-4 w-4" />
                        )}
                        <span>
                          {isSimulatingSandbox
                            ? "Đang gửi webhook giả lập..."
                            : "Mô phỏng thanh toán thành công"}
                        </span>
                      </button>
                      {sandboxSimError && (
                        <p
                          role="alert"
                          className="rounded-lg border border-red-400/35 bg-red-500/15 px-3 py-2 text-xs text-red-200"
                        >
                          {sandboxSimError}
                        </p>
                      )}
                    </div>
                  )}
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
                  <p className="text-xs text-[#9E9A91]">
                    Gặp sự cố khi chuyển khoản?{" "}
                    <Link
                      href="/policies#payment-support"
                      className="text-[#EA5A3D] underline-offset-4 hover:underline"
                    >
                      Xem hướng dẫn hỗ trợ thanh toán
                    </Link>
                    .
                  </p>
                </div>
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
                {isPaid && (sandboxTxSummary?.externalTxId || createdOrder.sepayTransactionId) && (
                  <p
                    data-testid="sepay-tx-confirmation"
                    className="font-mono-tech pt-1 text-xs text-emerald-200"
                  >
                    Mã giao dịch{createdOrder.sepayQr?.isSandbox ? " giả lập (Sandbox)" : ""}:{" "}
                    <strong>
                      {sandboxTxSummary?.referenceCode
                        ? `${sandboxTxSummary.referenceCode} (#${sandboxTxSummary.externalTxId ?? createdOrder.sepayTransactionId})`
                        : `#${sandboxTxSummary?.externalTxId ?? createdOrder.sepayTransactionId}`}
                    </strong>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Order Total Breakdown */}
          <div className="mt-5 rounded-xl border border-white/10 bg-[#0A0A0C] p-4 text-xs">
            <div className="flex justify-between text-[#9E9A91]">
              <span>Tạm tính</span>
              <span className="font-mono-tech text-[#F4F1EB]">{formatVnd(createdOrder.subtotal)}</span>
            </div>
            {createdOrder.discountAmount > 0 && (
              <div className="mt-1 flex justify-between text-emerald-400">
                <span>Giảm giá voucher</span>
                <span className="font-mono-tech">-{formatVnd(createdOrder.discountAmount)}</span>
              </div>
            )}
            <div className="mt-1 flex justify-between text-[#9E9A91]">
              <span>Phí vận chuyển</span>
              <span className="font-mono-tech text-[#F4F1EB]">
                {createdOrder.shippingFee === 0 ? "Miễn phí" : formatVnd(createdOrder.shippingFee)}
              </span>
            </div>
            <div className="mt-2 flex justify-between border-t border-white/10 pt-2 text-sm font-bold">
              <span>Tổng thanh toán</span>
              <span className="font-mono-tech text-[#D84A2E]">{formatVnd(createdOrder.totalAmount)}</span>
            </div>
          </div>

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

        <form onSubmit={handlePlaceOrder} noValidate className="grid gap-8 lg:grid-cols-12">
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
                    <label
                      htmlFor="checkout-guest-email"
                      className="mb-1 block text-xs text-[#9E9A91]"
                    >
                      Email nhận thông báo đơn hàng *
                    </label>
                    <input
                      id="checkout-guest-email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={guestEmail}
                      onChange={(e) => {
                        setGuestEmail(e.target.value);
                        if (fieldErrors.guestEmail) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            guestEmail: validateSingleField("guestEmail", e.target.value),
                          }));
                        }
                      }}
                      onBlur={(e) => handleFieldBlur("guestEmail", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.guestEmail)}
                      aria-describedby={
                        fieldErrors.guestEmail ? "checkout-guest-email-error" : undefined
                      }
                      placeholder="khachhang@gearvn.vn"
                      className={`w-full rounded-lg border bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:outline-none ${
                        fieldErrors.guestEmail
                          ? "border-[#D84A2E] focus:border-[#EA5A3D]"
                          : "border-white/15 focus:border-[#D84A2E]"
                      }`}
                    />
                    {fieldErrors.guestEmail && (
                      <p
                        id="checkout-guest-email-error"
                        role="alert"
                        className="mt-1 text-xs text-[#EA5A3D]"
                      >
                        {fieldErrors.guestEmail}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="checkout-receiver-name"
                    className="mb-1 block text-xs text-[#9E9A91]"
                  >
                    Tên người nhận *
                  </label>
                  <input
                    id="checkout-receiver-name"
                    name="receiverName"
                    type="text"
                    required
                    autoComplete="name"
                    value={address.receiverName}
                    onChange={(e) => updateAddressField("receiverName", e.target.value)}
                    onBlur={(e) => handleFieldBlur("receiverName", e.target.value)}
                    aria-invalid={Boolean(fieldErrors.receiverName)}
                    aria-describedby={
                      fieldErrors.receiverName ? "checkout-receiver-name-error" : undefined
                    }
                    placeholder="Nguyễn Văn A"
                    className={`w-full rounded-lg border bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:outline-none ${
                      fieldErrors.receiverName
                        ? "border-[#D84A2E] focus:border-[#EA5A3D]"
                        : "border-white/15 focus:border-[#D84A2E]"
                    }`}
                  />
                  {fieldErrors.receiverName && (
                    <p
                      id="checkout-receiver-name-error"
                      role="alert"
                      className="mt-1 text-xs text-[#EA5A3D]"
                    >
                      {fieldErrors.receiverName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="mb-1 block text-xs text-[#9E9A91]"
                  >
                    Số điện thoại *
                  </label>
                  <input
                    id="checkout-phone"
                    name="phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    inputMode="tel"
                    value={address.phone}
                    onChange={(e) => updateAddressField("phone", e.target.value)}
                    onBlur={(e) => handleFieldBlur("phone", e.target.value)}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    aria-describedby={fieldErrors.phone ? "checkout-phone-error" : undefined}
                    placeholder="0901234567"
                    className={`w-full rounded-lg border bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:outline-none ${
                      fieldErrors.phone
                        ? "border-[#D84A2E] focus:border-[#EA5A3D]"
                        : "border-white/15 focus:border-[#D84A2E]"
                    }`}
                  />
                  {fieldErrors.phone && (
                    <p
                      id="checkout-phone-error"
                      role="alert"
                      className="mt-1 text-xs text-[#EA5A3D]"
                    >
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-province"
                    className="mb-1 block text-xs text-[#9E9A91]"
                  >
                    Tỉnh / Thành phố *
                  </label>
                  <input
                    id="checkout-province"
                    name="provinceCity"
                    type="text"
                    required
                    list="vn-province-suggestions"
                    autoComplete="address-level1"
                    value={address.provinceCity}
                    onChange={(e) => updateAddressField("provinceCity", e.target.value)}
                    onBlur={(e) => handleFieldBlur("provinceCity", e.target.value)}
                    aria-invalid={Boolean(fieldErrors.provinceCity)}
                    aria-describedby={
                      fieldErrors.provinceCity ? "checkout-province-error" : undefined
                    }
                    placeholder="Chọn hoặc nhập Tỉnh/Thành..."
                    className={`w-full rounded-lg border bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:outline-none ${
                      fieldErrors.provinceCity
                        ? "border-[#D84A2E] focus:border-[#EA5A3D]"
                        : "border-white/15 focus:border-[#D84A2E]"
                    }`}
                  />
                  <datalist id="vn-province-suggestions">
                    {VN_PROVINCES.map((prov) => (
                      <option key={prov} value={prov} />
                    ))}
                  </datalist>
                  {fieldErrors.provinceCity && (
                    <p
                      id="checkout-province-error"
                      role="alert"
                      className="mt-1 text-xs text-[#EA5A3D]"
                    >
                      {fieldErrors.provinceCity}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-district"
                    className="mb-1 block text-xs text-[#9E9A91]"
                  >
                    Quận / Huyện *
                  </label>
                  <input
                    id="checkout-district"
                    name="district"
                    type="text"
                    required
                    list="vn-district-suggestions"
                    autoComplete="address-level2"
                    value={address.district}
                    onChange={(e) => updateAddressField("district", e.target.value)}
                    onBlur={(e) => handleFieldBlur("district", e.target.value)}
                    aria-invalid={Boolean(fieldErrors.district)}
                    aria-describedby={
                      fieldErrors.district ? "checkout-district-error" : undefined
                    }
                    placeholder="Chọn hoặc nhập Quận/Huyện..."
                    className={`w-full rounded-lg border bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:outline-none ${
                      fieldErrors.district
                        ? "border-[#D84A2E] focus:border-[#EA5A3D]"
                        : "border-white/15 focus:border-[#D84A2E]"
                    }`}
                  />
                  <datalist id="vn-district-suggestions">
                    {districtSuggestions.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                  {fieldErrors.district && (
                    <p
                      id="checkout-district-error"
                      role="alert"
                      className="mt-1 text-xs text-[#EA5A3D]"
                    >
                      {fieldErrors.district}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-ward"
                    className="mb-1 block text-xs text-[#9E9A91]"
                  >
                    Phường / Xã *
                  </label>
                  <input
                    id="checkout-ward"
                    name="ward"
                    type="text"
                    required
                    list="vn-ward-suggestions"
                    autoComplete="address-level3"
                    value={address.ward}
                    onChange={(e) => updateAddressField("ward", e.target.value)}
                    onBlur={(e) => handleFieldBlur("ward", e.target.value)}
                    aria-invalid={Boolean(fieldErrors.ward)}
                    aria-describedby={fieldErrors.ward ? "checkout-ward-error" : undefined}
                    placeholder="Chọn hoặc nhập Phường/Xã..."
                    className={`w-full rounded-lg border bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:outline-none ${
                      fieldErrors.ward
                        ? "border-[#D84A2E] focus:border-[#EA5A3D]"
                        : "border-white/15 focus:border-[#D84A2E]"
                    }`}
                  />
                  <datalist id="vn-ward-suggestions">
                    {wardSuggestions.map((w) => (
                      <option key={w} value={w} />
                    ))}
                  </datalist>
                  {fieldErrors.ward && (
                    <p
                      id="checkout-ward-error"
                      role="alert"
                      className="mt-1 text-xs text-[#EA5A3D]"
                    >
                      {fieldErrors.ward}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-street"
                    className="mb-1 block text-xs text-[#9E9A91]"
                  >
                    Số nhà, tên đường *
                  </label>
                  <input
                    id="checkout-street"
                    name="streetDetail"
                    type="text"
                    required
                    autoComplete="street-address"
                    value={address.streetDetail}
                    onChange={(e) => updateAddressField("streetDetail", e.target.value)}
                    onBlur={(e) => handleFieldBlur("streetDetail", e.target.value)}
                    aria-invalid={Boolean(fieldErrors.streetDetail)}
                    aria-describedby={
                      fieldErrors.streetDetail ? "checkout-street-error" : undefined
                    }
                    placeholder="142 Nguyễn Thị Minh Khai"
                    className={`w-full rounded-lg border bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:outline-none ${
                      fieldErrors.streetDetail
                        ? "border-[#D84A2E] focus:border-[#EA5A3D]"
                        : "border-white/15 focus:border-[#D84A2E]"
                    }`}
                  />
                  {fieldErrors.streetDetail && (
                    <p
                      id="checkout-street-error"
                      role="alert"
                      className="mt-1 text-xs text-[#EA5A3D]"
                    >
                      {fieldErrors.streetDetail}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-note"
                    className="mb-1 block text-xs text-[#9E9A91]"
                  >
                    Ghi chú đơn hàng
                  </label>
                  <input
                    id="checkout-note"
                    name="note"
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

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0A0A0C]/70 px-3.5 py-2.5 text-xs text-[#9E9A91]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#D84A2E]" />
                  <span>Cần hỗ trợ thanh toán, vận chuyển hoặc đổi trả?</span>
                </span>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href="/policies#payment-support"
                    className="font-medium text-[#EA5A3D] hover:underline"
                  >
                    Hỗ trợ thanh toán
                  </Link>
                  <Link
                    href="/policies#shipping"
                    className="hover:text-[#F4F1EB] hover:underline"
                  >
                    Vận chuyển
                  </Link>
                  <Link
                    href="/policies#returns"
                    className="hover:text-[#F4F1EB] hover:underline"
                  >
                    Đổi trả &amp; Bảo hành
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Right Order Summary */}
          <div className="lg:col-span-5">
            <div className="sticky top-20 rounded-2xl border border-white/10 bg-[#131317] p-5 sm:p-6">
              <h2 className="font-heading text-lg font-bold">
                Tóm tắt đơn hàng ({cart?.totalQuantity ?? 0})
              </h2>

              <ul className="mt-4 max-h-80 divide-y divide-white/10 overflow-y-auto pr-1">
                {items.map((item) => {
                  const isCustom = item.itemType === "CUSTOM_3D";
                  return (
                    <li key={item.id} className="py-3 text-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium leading-snug text-[#F4F1EB]">
                            {item.productName}
                          </p>
                          <p className="font-mono-tech mt-0.5 text-xs text-[#9E9A91]">
                            {isCustom
                              ? `Custom 3D · ${item.skuOrBuildCode}`
                              : item.variantName}{" "}
                            × {item.quantity}
                          </p>
                        </div>
                        <span className="font-mono-tech shrink-0 font-semibold text-[#F4F1EB]">
                          {formatVnd(item.lineTotal)}
                        </span>
                      </div>

                      {isCustom && (
                        <CustomBuildDetailsDisclosure
                          buildCode={item.skuOrBuildCode}
                          productSlug={item.productSlug}
                          customComponents={item.customComponents}
                          snapshotJson={item.customSnapshotJson}
                          engravingText={item.engravingText}
                          compact
                        />
                      )}
                    </li>
                  );
                })}
              </ul>

              {/* Voucher Input */}
              <div className="mt-4 border-t border-white/10 pt-4">
                <label
                  htmlFor="checkout-voucher-code"
                  className="sr-only"
                >
                  Mã giảm giá
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Ticket className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9E9A91]" />
                    <input
                      id="checkout-voucher-code"
                      type="text"
                      value={voucherCodeInput}
                      onChange={(e) => setVoucherCodeInput(e.target.value)}
                      placeholder="Nhập mã voucher..."
                      className="w-full rounded-lg border border-white/15 bg-[#0A0A0C] py-2 pl-9 pr-3 text-xs uppercase text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isValidatingVoucher}
                    onClick={() => void handleApplyVoucher()}
                    className="rounded-lg border border-white/20 bg-[#1B1B21] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:border-[#D84A2E] disabled:opacity-60"
                  >
                    {isValidatingVoucher ? "..." : "Áp dụng"}
                  </button>
                  {activeVoucherCode && (
                    <button
                      type="button"
                      onClick={handleClearVoucher}
                      aria-label="Gỡ mã giảm giá"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#0A0A0C] text-[#9E9A91] hover:border-[#D84A2E] hover:text-[#F4F1EB]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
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

                {isValidatingVoucher && activeVoucherCode && (
                  <p className="mt-2 text-xs text-[#9E9A91]">
                    Đang tính lại mã {activeVoucherCode} theo giỏ hàng hiện tại…
                  </p>
                )}

                {appliedVoucher && !isValidatingVoucher && (
                  <p
                    data-testid="voucher-status-message"
                    className={`mt-2 text-xs ${
                      appliedVoucher.isValid ? "text-emerald-400" : "text-[#EA5A3D]"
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
                  <span data-testid="checkout-subtotal" className="font-mono-tech text-[#F4F1EB]">
                    {formatVnd(subtotal)}
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Giảm giá ({appliedVoucher?.code})</span>
                    <span data-testid="checkout-discount" className="font-mono-tech">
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
                  <span
                    data-testid="checkout-total"
                    className="font-mono-tech text-xl text-[#D84A2E]"
                  >
                    {formatVnd(estimatedTotal)}
                  </span>
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-[#D84A2E]/50 bg-[#D84A2E]/15 p-3 text-xs text-[#F4F1EB]"
                >
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || isValidatingVoucher}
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
