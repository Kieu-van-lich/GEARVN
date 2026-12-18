"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FlaskConical,
  Loader2,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  Truck,
  X,
  Zap,
} from "lucide-react";
import { CustomBuildDetailsDisclosure } from "@/components/shared/CustomBuildDetailsDisclosure";
import { apiFetch, getOrCreateCartSessionId } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { resolveCartItemImage } from "@/lib/variant-media";
import { getPaymentStatusInfo } from "@/lib/status-labels";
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
import { StatusBadge } from "@/components/ui/SurfaceStates";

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
  const submitLockRef = useRef(false);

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

  const validateVoucherAgainstSubtotal = useCallback(
    async (code: string, targetSubtotal: number) => {
      const normalized = code.trim().toUpperCase();
      voucherAbortRef.current?.abort();

      if (!normalized || targetSubtotal <= 0) {
        voucherReqSeqRef.current += 1;
        setIsValidatingVoucher(false);
        setAppliedVoucher(null);
        if (targetSubtotal <= 0) setActiveVoucherCode(null);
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
        if (seq === voucherReqSeqRef.current) setIsValidatingVoucher(false);
      }
    },
    [],
  );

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

  useEffect(() => {
    return () => voucherAbortRef.current?.abort();
  }, []);

  // Poll payment status from backend — never infer PAID from client actions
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
        // Ignore transient polling errors
      }
    };

    const interval = setInterval(() => void poll(), 3000);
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
        if (!trimmed) return "Vui lòng nhập email để nhận mã đơn hàng và hóa đơn.";
        if (!EMAIL_PATTERN.test(trimmed)) return "Định dạng email chưa hợp lệ.";
        return undefined;
      case "receiverName":
        if (!trimmed) return "Vui lòng nhập họ và tên người nhận.";
        return undefined;
      case "phone":
        if (!trimmed) return "Vui lòng nhập số điện thoại nhận hàng.";
        if (!PHONE_PATTERN.test(trimmed)) return "Số điện thoại chưa đúng định dạng (ví dụ: 0901234567).";
        return undefined;
      case "provinceCity":
        if (!trimmed) return "Vui lòng chọn hoặc nhập Tỉnh / Thành phố.";
        return undefined;
      case "district":
        if (!trimmed) return "Vui lòng chọn hoặc nhập Quận / Huyện.";
        return undefined;
      case "ward":
        if (!trimmed) return "Vui lòng chọn hoặc nhập Phường / Xã.";
        return undefined;
      case "streetDetail":
        if (!trimmed) return "Vui lòng nhập số nhà và tên đường.";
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
    setFieldErrors((prev) => ({ ...prev, [field]: validateSingleField(field, value) }));
  };

  const updateAddressField = (field: keyof ShippingAddressDto, value: string) => {
    setAddress((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: validateSingleField(field, value) }));
    }
  };

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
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
      document.getElementById(idMap[firstErrorKey])?.focus();
      setSubmitError("Vui lòng kiểm tra và điền đủ các trường được đánh dấu đỏ.");
      return;
    }

    submitLockRef.current = true;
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
        err instanceof Error && !err.message.includes("Failed to fetch")
          ? err.message
          : "Không thể tạo đơn hàng lúc này. Dữ liệu bạn nhập vẫn được giữ nguyên — hãy thử lại sau giây lát.",
      );
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleCopyTransferContent = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedContent(true);
      setTimeout(() => setCopiedContent(false), 2000);
    } catch {}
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
        err instanceof Error ? err.message : "Không thể mô phỏng thanh toán thử nghiệm.",
      );
    } finally {
      setIsSimulatingSandbox(false);
    }
  };

  const inputClass = (hasErr: boolean) =>
    `min-h-[46px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#171719] placeholder:text-[#595962]/65 focus:outline-none ${
      hasErr
        ? "border-[#B91C1C] bg-[#FEF2F2]/40 focus:border-[#B91C1C]"
        : "border-[#171719]/20 focus:border-[#C7381E]"
    }`;

  // State 1: Created Order / SePay QR
  if (createdOrder) {
    const currentPayStatus =
      livePaymentStatus?.paymentStatus ?? createdOrder.paymentStatus;
    const isPaid = currentPayStatus === "PAID";
    const payStatusInfo = getPaymentStatusInfo(currentPayStatus);
    const orderDetailUrl = `/orders/${encodeURIComponent(createdOrder.orderCode)}${
      createdOrder.guestEmail
        ? `?email=${encodeURIComponent(createdOrder.guestEmail)}`
        : ""
    }`;

    return (
      <div className="min-h-screen bg-[#F6F5F2] py-10 text-[#171719] sm:py-14">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="rounded-2xl border border-[#171719]/12 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#171719]/10 pb-5">
              <div>
                <p className="text-xs font-semibold text-[#C7381E]">
                  Đơn hàng đã được tiếp nhận
                </p>
                <h1 className="mt-1 font-heading text-2xl font-bold">
                  Mã đơn: <span className="font-mono-tech">{createdOrder.orderCode}</span>
                </h1>
              </div>
              <StatusBadge info={payStatusInfo} surface="light" />
            </div>

            {createdOrder.paymentMethod === "SEPAY_VIETQR" &&
            createdOrder.sepayQr &&
            !isPaid &&
            createdOrder.orderStatus !== "CANCELLED" ? (
              <div className="mt-6 space-y-4">
                {createdOrder.sepayQr.isSandbox && (
                  <div
                    data-testid="sepay-sandbox-badge"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-700/25 bg-amber-50 px-4 py-3 text-xs text-[#8A4F00]"
                  >
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <FlaskConical className="h-4 w-4" />
                      <span>Môi trường thử nghiệm SePay Sandbox</span>
                    </span>
                    <span>
                      Tài khoản ảo{" "}
                      <strong className="font-mono-tech">
                        {createdOrder.sepayQr.accountNumber || "0000000001"}
                      </strong>{" "}
                      — không trừ tiền thật.
                    </span>
                  </div>
                )}

                <div className="grid items-center gap-6 sm:grid-cols-12">
                  <div className="space-y-3 sm:col-span-5">
                    <div className="flex justify-center rounded-2xl border border-[#171719]/10 bg-[#F6F5F2] p-4">
                      <img
                        src={createdOrder.sepayQr.qrImageUrl}
                        alt={`Mã QR thanh toán đơn ${createdOrder.orderCode}`}
                        className="h-52 w-52 object-contain"
                      />
                    </div>

                    {createdOrder.sepayQr.isSandbox && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          data-testid="sepay-sandbox-simulate-btn"
                          disabled={isSimulatingSandbox}
                          onClick={() => void handleSimulateSandboxPayment()}
                          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#171719] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#C7381E] disabled:opacity-60"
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
                          <p
                            role="alert"
                            className="rounded-lg border border-[#B91C1C]/25 bg-[#FEF2F2] px-3 py-2 text-xs text-[#7F1D1D]"
                          >
                            {sandboxSimError}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-4 sm:col-span-7">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#C7381E]">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Đang chờ xác nhận chuyển khoản VietQR…</span>
                    </div>

                    <div className="space-y-2.5 rounded-xl border border-[#171719]/12 bg-[#F6F5F2] p-4 text-sm">
                      <div className="flex justify-between gap-2">
                        <span className="text-[#595962]">Ngân hàng</span>
                        <span className="font-mono-tech font-semibold text-[#171719]">
                          {createdOrder.sepayQr.bankCode} — {createdOrder.sepayQr.accountName}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#595962]">Số tài khoản</span>
                        <span className="font-mono-tech font-semibold text-[#171719]">
                          {createdOrder.sepayQr.accountNumber || "Đang cập nhật"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#595962]">Số tiền</span>
                        <span className="tabular-price font-bold text-[#C7381E]">
                          {formatVnd(createdOrder.sepayQr.amount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#171719]/10 pt-2.5">
                        <span className="text-[#595962]">Nội dung chuyển khoản</span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyTransferContent(
                              createdOrder.sepayQr!.transferContent,
                            )
                          }
                          className="font-mono-tech inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#171719]/15 bg-white px-3 py-1 text-xs font-bold text-[#171719] hover:border-[#C7381E] hover:text-[#C7381E]"
                        >
                          <span>{createdOrder.sepayQr.transferContent}</span>
                          {copiedContent ? (
                            <Check className="h-3.5 w-3.5 text-[#0F6E4A]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <p className="flex items-center gap-1.5 text-xs text-[#595962]">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Hệ thống tự động kiểm tra giao dịch mỗi 3 giây và chỉ xác nhận thanh toán khi nhận phản hồi từ máy chủ.
                      </span>
                    </p>
                    <p className="text-xs text-[#595962]">
                      Cần hỗ trợ giao dịch?{" "}
                      <Link
                        href="/policies#payment-support"
                        className="font-semibold text-[#C7381E] hover:underline"
                      >
                        Xem hướng dẫn hỗ trợ thanh toán
                      </Link>
                      .
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 flex items-start gap-3 rounded-xl border border-emerald-700/20 bg-emerald-50 p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F6E4A]" />
                <div className="space-y-1">
                  <p className="font-heading text-base font-bold text-[#0F6E4A]">
                    {isPaid ? "Thanh toán thành công" : "Đặt hàng COD thành công"}
                  </p>
                  <p className="text-sm text-[#171719]">
                    {isPaid
                      ? "Khoản chuyển khoản VietQR đã được xác nhận. Đơn hàng đang được chuẩn bị."
                      : "Nhân viên GEARVN sẽ liên hệ xác nhận địa chỉ và thời gian giao hàng."}
                  </p>
                  {isPaid &&
                    (sandboxTxSummary?.externalTxId || createdOrder.sepayTransactionId) && (
                      <p
                        data-testid="sepay-tx-confirmation"
                        className="font-mono-tech pt-1 text-xs text-[#0F6E4A]"
                      >
                        Mã giao dịch:{" "}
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

            <div className="mt-5 space-y-1.5 rounded-xl border border-[#171719]/10 bg-[#F6F5F2] p-4 text-sm">
              <div className="flex justify-between text-[#595962]">
                <span>Tạm tính</span>
                <span className="tabular-price font-medium text-[#171719]">
                  {formatVnd(createdOrder.subtotal)}
                </span>
              </div>
              {createdOrder.discountAmount > 0 && (
                <div className="flex justify-between text-[#0F6E4A]">
                  <span>Giảm giá mã ưu đãi</span>
                  <span className="tabular-price font-semibold">
                    -{formatVnd(createdOrder.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#595962]">
                <span>Phí vận chuyển</span>
                <span className="tabular-price font-medium text-[#171719]">
                  {createdOrder.shippingFee === 0
                    ? "Miễn phí"
                    : formatVnd(createdOrder.shippingFee)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#171719]/10 pt-2.5 text-base font-bold">
                <span>Tổng thanh toán</span>
                <span className="tabular-price text-[#C7381E]">
                  {formatVnd(createdOrder.totalAmount)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-[#171719]/10 pt-5">
              <Link
                href="/products"
                className="inline-flex min-h-[46px] items-center rounded-xl border border-[#171719]/20 px-5 py-2.5 text-sm font-semibold text-[#171719] hover:border-[#171719]"
              >
                Tiếp tục mua sắm
              </Link>
              <Link
                href={orderDetailUrl}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#C7381E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#AE2E17]"
              >
                <span>Theo dõi đơn hàng</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // State 2: Empty Cart
  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#F6F5F2] px-4 py-20 text-center text-[#171719]">
        <div className="mx-auto max-w-lg rounded-2xl border border-[#171719]/10 bg-white p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F6F5F2] text-[#595962]">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <h1 className="font-heading text-2xl font-bold">Giỏ hàng của bạn đang trống</h1>
          <p className="mt-2 text-sm text-[#595962]">
            Chọn sản phẩm trong danh mục hoặc tự phối bản dựng trong Studio 3D trước khi thanh toán.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/products"
              className="inline-flex min-h-[48px] items-center rounded-xl bg-[#C7381E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#AE2E17]"
            >
              Khám phá sản phẩm
            </Link>
            <Link
              href="/studio-3d/gearvn-k75-pro"
              prefetch={false}
              className="inline-flex min-h-[48px] items-center rounded-xl border border-[#171719]/20 px-6 py-2.5 text-sm font-semibold text-[#171719]"
            >
              Mở Studio 3D
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // State 3: Active Checkout Form (Warm Light Surface, 2-column Desktop)
  return (
    <div className="min-h-screen bg-[#F6F5F2] py-8 text-[#171719] sm:py-12">
      <div className="atelier-container">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#171719]/10 pb-5">
          <div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#595962] hover:text-[#171719]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quay lại mua sắm</span>
            </Link>
            <h1 className="mt-2 font-heading type-section text-[#171719]">
              Thanh toán đơn hàng
            </h1>
          </div>
          <p className="text-xs text-[#595962]">
            Bảo mật đơn hàng · Hỗ trợ COD &amp; chuyển khoản VietQR
          </p>
        </div>

        <form onSubmit={handlePlaceOrder} noValidate className="grid gap-8 lg:grid-cols-12">
          {/* LEFT: Shipping + Payment */}
          <div className="space-y-6 lg:col-span-7">
            <section className="rounded-2xl border border-[#171719]/10 bg-white p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-bold">
                  1. Thông tin nhận hàng
                </h2>
                {!user && (
                  <button
                    type="button"
                    onClick={() => openAuthModal("login")}
                    className="text-xs font-semibold text-[#C7381E] hover:underline"
                  >
                    Đăng nhập để chọn sổ địa chỉ
                  </button>
                )}
              </div>

              {user && user.addresses.length > 0 && (
                <div className="mb-5 space-y-2">
                  <p className="text-xs font-semibold text-[#595962]">
                    Chọn nhanh từ sổ địa chỉ đã lưu:
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {user.addresses.map((addr) => {
                      const active = addr.id === selectedAddressId;
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => handleSelectSavedAddress(addr.id)}
                          className={`rounded-xl border p-3.5 text-left text-xs transition-colors ${
                            active
                              ? "border-[#C7381E] bg-[#FFF7F5]"
                              : "border-[#171719]/15 bg-[#F6F5F2] hover:border-[#171719]/35"
                          }`}
                        >
                          <p className="font-semibold text-[#171719]">
                            {addr.receiverName} · {addr.phone}
                          </p>
                          <p className="mt-1 truncate text-[#595962]">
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
                      className="mb-1.5 block text-xs font-semibold text-[#171719]"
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
                      placeholder="khachhang@email.vn"
                      className={inputClass(Boolean(fieldErrors.guestEmail))}
                    />
                    {fieldErrors.guestEmail && (
                      <p
                        id="checkout-guest-email-error"
                        role="alert"
                        className="mt-1 text-xs font-medium text-[#B91C1C]"
                      >
                        {fieldErrors.guestEmail}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="checkout-receiver-name"
                    className="mb-1.5 block text-xs font-semibold text-[#171719]"
                  >
                    Họ tên người nhận *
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
                    placeholder="Nguyễn Minh Quân"
                    className={inputClass(Boolean(fieldErrors.receiverName))}
                  />
                  {fieldErrors.receiverName && (
                    <p
                      id="checkout-receiver-name-error"
                      role="alert"
                      className="mt-1 text-xs font-medium text-[#B91C1C]"
                    >
                      {fieldErrors.receiverName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="mb-1.5 block text-xs font-semibold text-[#171719]"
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
                    className={inputClass(Boolean(fieldErrors.phone))}
                  />
                  {fieldErrors.phone && (
                    <p
                      id="checkout-phone-error"
                      role="alert"
                      className="mt-1 text-xs font-medium text-[#B91C1C]"
                    >
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-province"
                    className="mb-1.5 block text-xs font-semibold text-[#171719]"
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
                    placeholder="TP. Hồ Chí Minh"
                    className={inputClass(Boolean(fieldErrors.provinceCity))}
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
                      className="mt-1 text-xs font-medium text-[#B91C1C]"
                    >
                      {fieldErrors.provinceCity}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-district"
                    className="mb-1.5 block text-xs font-semibold text-[#171719]"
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
                    placeholder="Quận 1"
                    className={inputClass(Boolean(fieldErrors.district))}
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
                      className="mt-1 text-xs font-medium text-[#B91C1C]"
                    >
                      {fieldErrors.district}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-ward"
                    className="mb-1.5 block text-xs font-semibold text-[#171719]"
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
                    placeholder="Phường Bến Nghé"
                    className={inputClass(Boolean(fieldErrors.ward))}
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
                      className="mt-1 text-xs font-medium text-[#B91C1C]"
                    >
                      {fieldErrors.ward}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-street"
                    className="mb-1.5 block text-xs font-semibold text-[#171719]"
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
                    className={inputClass(Boolean(fieldErrors.streetDetail))}
                  />
                  {fieldErrors.streetDetail && (
                    <p
                      id="checkout-street-error"
                      role="alert"
                      className="mt-1 text-xs font-medium text-[#B91C1C]"
                    >
                      {fieldErrors.streetDetail}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-note"
                    className="mb-1.5 block text-xs font-semibold text-[#171719]"
                  >
                    Ghi chú giao hàng (tùy chọn)
                  </label>
                  <input
                    id="checkout-note"
                    name="note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Giao giờ hành chính, gọi trước khi đến..."
                    className={inputClass(false)}
                  />
                </div>
              </div>
            </section>

            {/* Payment Method */}
            <section className="rounded-2xl border border-[#171719]/10 bg-white p-5 sm:p-6">
              <h2 className="mb-4 font-heading text-lg font-bold">
                2. Phương thức thanh toán
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={paymentMethod === "SEPAY_VIETQR"}
                  onClick={() => setPaymentMethod("SEPAY_VIETQR")}
                  className={`flex min-h-[84px] items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                    paymentMethod === "SEPAY_VIETQR"
                      ? "border-[#C7381E] bg-[#FFF7F5] ring-1 ring-[#C7381E]"
                      : "border-[#171719]/15 bg-white hover:border-[#171719]/35"
                  }`}
                >
                  <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-[#C7381E]" />
                  <div>
                    <p className="text-sm font-bold text-[#171719]">Chuyển khoản VietQR (SePay)</p>
                    <p className="mt-1 text-xs text-[#595962]">
                      Quét mã QR ngân hàng 24/7, tự động đối soát theo mã đơn.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  aria-pressed={paymentMethod === "COD"}
                  onClick={() => setPaymentMethod("COD")}
                  className={`flex min-h-[84px] items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                    paymentMethod === "COD"
                      ? "border-[#C7381E] bg-[#FFF7F5] ring-1 ring-[#C7381E]"
                      : "border-[#171719]/15 bg-white hover:border-[#171719]/35"
                  }`}
                >
                  <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#C7381E]" />
                  <div>
                    <p className="text-sm font-bold text-[#171719]">Thanh toán khi nhận hàng (COD)</p>
                    <p className="mt-1 text-xs text-[#595962]">
                      Kiểm tra ngoại quan hàng hóa trước khi thanh toán.
                    </p>
                  </div>
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F6F5F2] px-4 py-3 text-xs text-[#595962]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#C7381E]" />
                  <span>Cần xem quy định vận chuyển, đổi trả hoặc hỗ trợ giao dịch?</span>
                </span>
                <div className="flex flex-wrap gap-3 font-semibold text-[#171719]">
                  <Link href="/policies#payment-support" className="text-[#C7381E] hover:underline">
                    Hỗ trợ thanh toán
                  </Link>
                  <Link href="/policies#shipping" className="hover:underline">
                    Vận chuyển
                  </Link>
                  <Link href="/policies#returns" className="hover:underline">
                    Đổi trả
                  </Link>
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT: Sticky Order Summary */}
          <div className="lg:col-span-5">
            <div className="sticky top-20 rounded-2xl border border-[#171719]/10 bg-white p-5 sm:p-6">
              <h2 className="font-heading text-lg font-bold">
                Tóm tắt đơn hàng ({cart?.totalQuantity ?? 0})
              </h2>

              <ul className="mt-4 max-h-80 divide-y divide-[#171719]/10 overflow-y-auto pr-1">
                {items.map((item) => {
                  const isCustom = item.itemType === "CUSTOM_3D";
                  const media = resolveCartItemImage(item);
                  return (
                    <li key={item.id} className="py-3.5 text-sm">
                      <div className="flex items-start gap-3">
                        <img
                          src={media.imageUrl}
                          alt={media.altText}
                          className="h-14 w-16 shrink-0 rounded-lg border border-[#171719]/10 bg-[#ECEAE4] object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold leading-snug text-[#171719]">
                            {item.productName}
                          </p>
                          <p className="mt-0.5 text-xs text-[#595962]">
                            {isCustom
                              ? `Cấu hình 3D · ${item.skuOrBuildCode}`
                              : item.variantName}{" "}
                            × {item.quantity}
                          </p>
                        </div>
                        <span className="tabular-price shrink-0 font-bold text-[#171719]">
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
                          surface="light"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>

              {/* Voucher */}
              <div className="mt-4 border-t border-[#171719]/10 pt-4">
                <label htmlFor="checkout-voucher-code" className="mb-1.5 block text-xs font-semibold text-[#595962]">
                  Mã ưu đãi
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Ticket className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595962]" />
                    <input
                      id="checkout-voucher-code"
                      type="text"
                      value={voucherCodeInput}
                      onChange={(e) => setVoucherCodeInput(e.target.value)}
                      placeholder="Nhập mã giảm giá..."
                      className="min-h-[42px] w-full rounded-xl border border-[#171719]/20 bg-white py-2 pl-9 pr-3 text-xs font-semibold uppercase text-[#171719] focus:border-[#C7381E] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isValidatingVoucher}
                    onClick={() => void handleApplyVoucher()}
                    className="min-h-[42px] rounded-xl border border-[#171719]/20 bg-[#F6F5F2] px-4 py-2 text-xs font-semibold text-[#171719] hover:border-[#C7381E] disabled:opacity-60"
                  >
                    {isValidatingVoucher ? "Đang kiểm..." : "Áp dụng"}
                  </button>
                  {activeVoucherCode && (
                    <button
                      type="button"
                      onClick={handleClearVoucher}
                      aria-label="Gỡ mã giảm giá"
                      className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[#171719]/15 text-[#595962] hover:text-[#B91C1C]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {isValidatingVoucher && activeVoucherCode && (
                  <p className="mt-2 text-xs text-[#595962]">
                    Đang tính lại mã {activeVoucherCode}…
                  </p>
                )}

                {appliedVoucher && !isValidatingVoucher && (
                  <p
                    data-testid="voucher-status-message"
                    className={`mt-2 text-xs font-medium ${
                      appliedVoucher.isValid ? "text-[#0F6E4A]" : "text-[#B91C1C]"
                    }`}
                  >
                    {appliedVoucher.message}
                  </p>
                )}
              </div>

              {/* Totals */}
              <div className="mt-4 space-y-2 border-t border-[#171719]/10 pt-4 text-sm">
                <div className="flex justify-between text-[#595962]">
                  <span>Tạm tính</span>
                  <span data-testid="checkout-subtotal" className="tabular-price font-medium text-[#171719]">
                    {formatVnd(subtotal)}
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-[#0F6E4A]">
                    <span>Giảm giá ({appliedVoucher?.code})</span>
                    <span data-testid="checkout-discount" className="tabular-price font-semibold">
                      -{formatVnd(discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#595962]">
                  <span>Phí vận chuyển</span>
                  <span className="tabular-price font-medium text-[#171719]">
                    {shippingFee === 0 ? "Miễn phí" : formatVnd(shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#171719]/10 pt-3 text-base font-bold">
                  <span>Tổng thanh toán</span>
                  <span
                    data-testid="checkout-total"
                    aria-live="polite"
                    className="tabular-price font-heading text-xl text-[#C7381E]"
                  >
                    {formatVnd(estimatedTotal)}
                  </span>
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-[#B91C1C]/25 bg-[#FEF2F2] p-3.5 text-xs font-medium text-[#7F1D1D]"
                >
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                data-testid="checkout-submit-btn"
                disabled={isSubmitting || isValidatingVoucher}
                className="mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#C7381E] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#AE2E17] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {isSubmitting
                    ? "Đang tạo đơn hàng…"
                    : paymentMethod === "SEPAY_VIETQR"
                      ? "Tạo đơn & hiện mã VietQR"
                      : "Xác nhận đặt hàng COD"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
