"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  Package,
  Search,
  Wrench,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import type {
  AdminOrderDetailDto,
  OrderItemDto,
  PagedResult,
  UpdateOrderStatusRequest,
} from "@/lib/types";

interface ParsedCustomSnapshot {
  componentCodes: string[];
  byGroup: Record<string, string | string[]>;
  engravingText?: string | null;
}

function parseCustomSnapshot(raw?: string | null): ParsedCustomSnapshot | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    const componentCodes = Array.isArray(obj.componentCodes)
      ? obj.componentCodes.map(String)
      : [];
    const byGroup: Record<string, string | string[]> = {};
    if (obj.byGroup && typeof obj.byGroup === "object") {
      for (const [k, v] of Object.entries(obj.byGroup as Record<string, unknown>)) {
        byGroup[k] = Array.isArray(v) ? v.map(String) : String(v ?? "");
      }
    }
    const engravingText =
      typeof obj.engravingText === "string" && obj.engravingText.trim()
        ? obj.engravingText.trim()
        : null;
    if (componentCodes.length === 0 && Object.keys(byGroup).length === 0 && !engravingText) {
      return null;
    }
    return { componentCodes, byGroup, engravingText };
  } catch {
    return null;
  }
}

function inferStudioSlug(item: OrderItemDto): string {
  const haystack = `${item.productNameSnapshot} ${item.skuOrBuildCode}`.toLowerCase();
  if (haystack.includes("arc")) return "gearvn-arc-01";
  if (haystack.includes("m1")) return "gearvn-m1-pro";
  return "gearvn-k75-pro";
}

const ORDER_STATUS_OPTIONS = [
  "PENDING",
  "CONFIRMED",
  "BUILDING_CUSTOM",
  "SHIPPING",
  "DELIVERED",
  "CANCELLED",
] as const;

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  BUILDING_CUSTOM: "Đang lắp ráp Custom 3D",
  SHIPPING: "Đang giao hàng",
  DELIVERED: "Đã giao hàng",
  CANCELLED: "Đã hủy",
  RETURNED: "Đã hoàn trả",
  NEW: "Tạo đơn",
};

function getOrderStatusLabel(status?: string | null): string {
  if (!status) return "";
  return ORDER_STATUS_LABELS[status.toUpperCase()] ?? status;
}

export function AdminOrdersClient() {
  const [ordersData, setOrdersData] = useState<PagedResult<AdminOrderDetailDto> | null>(null);
  const [orderStatusFilter, setOrderStatusFilter] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("");
  const [searchFilter, setSearchFilter] = useState("");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState<AdminOrderDetailDto | null>(null);
  const [isDrawerLoading, setIsDrawerLoading] = useState(false);
  const [nextStatus, setNextStatus] = useState("CONFIRMED");
  const [statusNote, setStatusNote] = useState("");
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  const loadOrders = useCallback(async () => {
    setIsLoading(true);
    try {
      const qs = new URLSearchParams();
      if (orderStatusFilter) qs.set("orderStatus", orderStatusFilter);
      if (paymentStatusFilter) qs.set("paymentStatus", paymentStatusFilter);
      if (searchFilter.trim()) qs.set("search", searchFilter.trim());
      qs.set("page", String(page));
      qs.set("pageSize", "12");

      const data = await apiFetch<PagedResult<AdminOrderDetailDto>>(
        `/api/admin/orders?${qs.toString()}`,
        { trackColdStart: true },
      );
      setOrdersData(data);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể tải danh sách đơn hàng.",
      });
    } finally {
      setIsLoading(false);
    }
  }, [orderStatusFilter, page, paymentStatusFilter, searchFilter]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const openOrderDrawer = async (orderId: string) => {
    setIsDrawerLoading(true);
    setFeedback(null);
    try {
      const detail = await apiFetch<AdminOrderDetailDto>(`/api/admin/orders/${orderId}`, {
        trackColdStart: false,
      });
      setSelectedOrder(detail);
      setNextStatus(detail.orderStatus);
      setStatusNote("");
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể tải chi tiết đơn hàng.",
      });
    } finally {
      setIsDrawerLoading(false);
    }
  };

  const handleUpdateOrderStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setIsUpdatingStatus(true);
    setFeedback(null);

    try {
      const payload: UpdateOrderStatusRequest = {
        toStatus: nextStatus,
        note: statusNote.trim() || null,
      };
      const updated = await apiFetch<AdminOrderDetailDto>(
        `/api/admin/orders/${selectedOrder.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
      );
      setSelectedOrder(updated);
      setFeedback({
        type: "success",
        text: `Đã cập nhật trạng thái đơn ${updated.orderCode} sang ${getOrderStatusLabel(updated.orderStatus)}.`,
      });
      await loadOrders();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể chuyển trạng thái đơn hàng.",
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#C89B6E]">
          Orders & Custom Assembly
        </p>
        <h1 className="font-heading text-2xl font-bold sm:text-3xl">
          Đơn hàng & Quy trình Lắp ráp Custom
        </h1>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#131317] p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#9E9A91]" />
          <input
            value={searchFilter}
            onChange={(e) => {
              setSearchFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm mã đơn, tên khách, email..."
            className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] py-2 pr-3 pl-8 text-xs text-[#F4F1EB]"
          />
        </div>

        <select
          value={orderStatusFilter}
          onChange={(e) => {
            setOrderStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
        >
          <option value="">Mọi trạng thái đơn</option>
          {ORDER_STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {getOrderStatusLabel(st)}
            </option>
          ))}
        </select>

        <select
          value={paymentStatusFilter}
          onChange={(e) => {
            setPaymentStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
        >
          <option value="">Mọi thanh toán</option>
          <option value="UNPAID">UNPAID</option>
          <option value="PAID">PAID</option>
          <option value="REFUNDED">REFUNDED</option>
        </select>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs ${
            feedback.type === "success"
              ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
              : "border-[#D84A2E]/60 bg-[#D84A2E]/15 text-[#F4F1EB]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Orders List */}
      <div className="space-y-2.5">
        {isLoading ? (
          <div className="py-10 text-center text-xs text-[#9E9A91]">
            Đang tải danh sách đơn hàng…
          </div>
        ) : (ordersData?.items ?? []).length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#131317] p-8 text-center text-xs text-[#9E9A91]">
            Không có đơn hàng nào khớp bộ lọc.
          </div>
        ) : (
          (ordersData?.items ?? []).map((order) => {
            const hasCustom = order.items.some((i) => i.itemType === "CUSTOM_3D");
            return (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131317] p-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tech text-sm font-bold text-[#F4F1EB]">
                      {order.orderCode}
                    </span>
                    <span className="font-mono-tech rounded-full bg-[#D84A2E]/20 px-2.5 py-0.5 text-[10px] text-[#EA5A3D]">
                      {getOrderStatusLabel(order.orderStatus)}
                    </span>
                    <span className="font-mono-tech rounded-full bg-white/10 px-2.5 py-0.5 text-[10px]">
                      {order.paymentMethod} · {order.paymentStatus}
                    </span>
                    {hasCustom && (
                      <span className="font-mono-tech rounded-full bg-[#C89B6E]/20 px-2.5 py-0.5 text-[10px] text-[#C89B6E]">
                        Có Build 3D
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#9E9A91]">
                    {order.shippingAddress.receiverName} · {order.shippingAddress.phone} ·{" "}
                    {order.items.length} sản phẩm
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-heading text-base font-bold text-[#F4F1EB]">
                    {formatVnd(order.totalAmount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void openOrderDrawer(order.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0A0A0C] px-3.5 py-2 text-xs font-semibold hover:border-[#D84A2E]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Chi tiết & BOM</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {(ordersData?.totalPages ?? 1) > 1 && (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs disabled:opacity-45"
          >
            Trước
          </button>
          <span className="font-mono-tech text-xs text-[#9E9A91]">
            Trang {page}/{ordersData?.totalPages ?? 1}
          </span>
          <button
            type="button"
            disabled={page >= (ordersData?.totalPages ?? 1)}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs disabled:opacity-45"
          >
            Sau
          </button>
        </div>
      )}

      {/* Detail & BOM Assembly Drawer */}
      {(selectedOrder || isDrawerLoading) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/75">
          <div className="h-full w-full max-w-2xl overflow-y-auto border-l border-white/15 bg-[#131317] p-6">
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#C89B6E]">
                  Chi tiết đơn hàng
                </p>
                <h2 className="font-heading text-xl font-bold">
                  {selectedOrder?.orderCode || "Đang tải..."}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Đóng chi tiết đơn hàng"
                className="rounded-xl border border-white/15 p-2 text-[#9E9A91] hover:text-[#F4F1EB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedOrder && (
              <div className="space-y-6">
                {/* Customer & Shipping */}
                <div className="grid grid-cols-1 gap-4 rounded-2xl border border-white/10 bg-[#0A0A0C]/70 p-4 text-xs sm:grid-cols-2">
                  <div>
                    <p className="font-mono-tech text-[10px] uppercase text-[#9E9A91]">
                      Khách nhận hàng
                    </p>
                    <p className="mt-1 font-semibold text-[#F4F1EB]">
                      {selectedOrder.shippingAddress.receiverName} ·{" "}
                      {selectedOrder.shippingAddress.phone}
                    </p>
                    <p className="mt-1 text-[#9E9A91]">
                      {selectedOrder.shippingAddress.streetDetail},{" "}
                      {selectedOrder.shippingAddress.ward}, {selectedOrder.shippingAddress.district},{" "}
                      {selectedOrder.shippingAddress.provinceCity}
                    </p>
                  </div>
                  <div className="space-y-1 text-right">
                    <p className="text-[#9E9A91]">Tạm tính: {formatVnd(selectedOrder.subtotal)}</p>
                    <p className="text-[#9E9A91]">
                      Giảm giá: -{formatVnd(selectedOrder.discountAmount)}
                    </p>
                    <p className="text-[#9E9A91]">
                      Phí vận chuyển: {formatVnd(selectedOrder.shippingFee)}
                    </p>
                    <p className="font-heading text-base font-bold text-[#EA5A3D]">
                      Tổng: {formatVnd(selectedOrder.totalAmount)}
                    </p>
                  </div>
                </div>

                {/* Items & BOM Assembly Specs */}
                <div className="space-y-3">
                  <h3 className="font-heading flex items-center gap-2 text-sm font-semibold">
                    <Package className="h-4 w-4 text-[#D84A2E]" />
                    <span>Danh sách sản phẩm & Bảng BOM lắp ráp</span>
                  </h3>

                  {selectedOrder.items.map((item) => {
                    const snapshot = parseCustomSnapshot(item.configSnapshotJson);
                    const isCustom = item.itemType === "CUSTOM_3D";
                    const studioSlug = inferStudioSlug(item);
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-white/10 bg-[#0A0A0C]/75 p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#F4F1EB]">
                              {item.productNameSnapshot} × {item.quantity}
                            </p>
                            <p className="font-mono-tech mt-0.5 text-[11px] text-[#9E9A91]">
                              {isCustom ? `ShareCode: ${item.skuOrBuildCode}` : `SKU: ${item.skuOrBuildCode}`}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono-tech font-semibold text-[#C89B6E]">
                              {formatVnd(item.lineTotal)}
                            </p>
                            {isCustom && item.skuOrBuildCode && (
                              <Link
                                href={`/studio-3d/${studioSlug}?build=${encodeURIComponent(item.skuOrBuildCode)}`}
                                className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#EA5A3D] hover:underline"
                              >
                                <span>Xem lại 3D</span>
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            )}
                          </div>
                        </div>

                        {snapshot && (
                          <div className="mt-3 rounded-xl border border-[#C89B6E]/30 bg-[#131317] p-3">
                            <p className="font-mono-tech mb-2 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#C89B6E]">
                              <Wrench className="h-3 w-3" />
                              <span>Bảng BOM lắp ráp tại xưởng</span>
                            </p>
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                              {Object.entries(snapshot.byGroup).map(([groupKey, codeVal]) => (
                                <div key={groupKey} className="flex justify-between gap-2 text-[11px]">
                                  <span className="text-[#9E9A91]">{groupKey}:</span>
                                  <span className="font-mono-tech text-[#F4F1EB]">
                                    {Array.isArray(codeVal) ? codeVal.join(", ") : codeVal}
                                  </span>
                                </div>
                              ))}
                            </div>
                            {snapshot.engravingText && (
                              <p className="font-mono-tech mt-2 border-t border-white/10 pt-2 text-[11px] text-[#EA5A3D]">
                                Khắc Laser: &ldquo;{snapshot.engravingText}&rdquo;
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Status Transition Form */}
                <form
                  onSubmit={(e) => void handleUpdateOrderStatus(e)}
                  className="space-y-3 rounded-2xl border border-white/15 bg-[#0A0A0C]/80 p-4"
                >
                  <h3 className="font-heading text-sm font-semibold">
                    Chuyển trạng thái đơn hàng
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#131317] px-3 py-2 text-xs text-[#F4F1EB]"
                    >
                      {ORDER_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {getOrderStatusLabel(st)}
                        </option>
                      ))}
                    </select>
                    <input
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Ghi chú nội bộ (tuỳ chọn)..."
                      className="rounded-xl border border-white/15 bg-[#131317] px-3 py-2 text-xs text-[#F4F1EB]"
                    />
                  </div>

                  {nextStatus === "CANCELLED" && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-400/50 bg-amber-400/10 p-3 text-xs text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Cảnh báo: Chuyển sang <strong>{getOrderStatusLabel("CANCELLED")}</strong> sẽ tự động hoàn kho nguyên tử toàn bộ biến thể và linh kiện 3D trên Backend!
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isUpdatingStatus}
                    className="rounded-xl bg-[#D84A2E] px-5 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D] disabled:opacity-50"
                  >
                    {isUpdatingStatus ? "Đang cập nhật..." : "Lưu trạng thái mới"}
                  </button>
                </form>

                {/* SePay Transactions & Status History */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-white/10 bg-[#0A0A0C]/70 p-4 text-xs">
                    <p className="font-heading mb-2 font-semibold">Giao dịch SePay</p>
                    {selectedOrder.paymentTransactions.length === 0 ? (
                      <p className="text-[#9E9A91]">Chưa ghi nhận giao dịch SePay.</p>
                    ) : (
                      <ul className="space-y-2">
                        {selectedOrder.paymentTransactions.map((tx) => (
                          <li key={tx.id} className="border-b border-white/5 pb-1.5">
                            <p className="font-mono-tech font-semibold text-emerald-300">
                              +{formatVnd(tx.transferAmount)} · {tx.externalTxId}
                            </p>
                            <p className="text-[11px] text-[#9E9A91]">{tx.content}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#0A0A0C]/70 p-4 text-xs">
                    <p className="font-heading mb-2 font-semibold">Lịch sử trạng thái</p>
                    {selectedOrder.statusHistories.length === 0 ? (
                      <p className="text-[#9E9A91]">Chưa có lịch sử chuyển đổi.</p>
                    ) : (
                      <ul className="space-y-2">
                        {selectedOrder.statusHistories.map((h) => (
                          <li key={h.id} className="border-b border-white/5 pb-1.5">
                            <p className="font-mono-tech font-semibold text-[#F4F1EB]">
                              {getOrderStatusLabel(h.fromStatus || "NEW")} →{" "}
                              {getOrderStatusLabel(h.toStatus)}
                            </p>
                            <p className="text-[11px] text-[#9E9A91]">
                              {h.changedBy || "System"} {h.note ? `· ${h.note}` : ""}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
