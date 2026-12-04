"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  CalendarClock,
  CheckSquare,
  ExternalLink,
  QrCode,
  Square,
  Unlock,
} from "lucide-react";
import { getVietnamDateIso, OFFLINE_SHOWROOMS } from "@/components/booking/offline-showrooms";
import { apiFetch } from "@/lib/api-client";
import type {
  BlockedSlotDto,
  BookingDto,
  CheckInQrRequest,
  CreateBlockedSlotRequest,
  PagedResult,
  ShowroomDto,
  UpdateBookingItemPreparedRequest,
  UpdateBookingStatusRequest,
} from "@/lib/types";

const BOOKING_STATUS_OPTIONS = [
  "PENDING",
  "CONFIRMED",
  "CHECKED_IN",
  "COMPLETED",
  "NO_SHOW",
  "CANCELLED",
] as const;

const SLOT_TIMES = ["09:30", "11:00", "12:30", "14:00", "15:30", "17:00", "18:30"] as const;

export function AdminBookingsClient() {
  const todayVn = useMemo(() => getVietnamDateIso(0), []);

  const [showrooms, setShowrooms] = useState<ShowroomDto[]>(OFFLINE_SHOWROOMS);
  const [filterShowroomId, setFilterShowroomId] = useState("");
  const [filterStationId, setFilterStationId] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState(todayVn);
  const [filterDateTo, setFilterDateTo] = useState(getVietnamDateIso(7));
  const [bookingsData, setBookingsData] = useState<PagedResult<BookingDto> | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // QR Check-in
  const [qrInput, setQrInput] = useState("");
  const [isCheckingIn, setIsCheckingIn] = useState(false);

  // Block Slot
  const [blockShowroomId, setBlockShowroomId] = useState(OFFLINE_SHOWROOMS[0].id);
  const [blockStationId, setBlockStationId] = useState(OFFLINE_SHOWROOMS[0].stations[0].id);
  const [blockDate, setBlockDate] = useState(todayVn);
  const [blockTimeSlot, setBlockTimeSlot] = useState<string>("12:30");
  const [blockReason, setBlockReason] = useState("Bảo trì thiết bị định kỳ");
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlotDto[]>([]);
  const [isBlocking, setIsBlocking] = useState(false);

  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    async function loadShowrooms() {
      try {
        const data = await apiFetch<ShowroomDto[]>("/api/showrooms", { trackColdStart: false });
        if (active && Array.isArray(data) && data.length > 0) {
          setShowrooms(data);
          setBlockShowroomId(data[0].id);
          if (data[0].stations[0]) setBlockStationId(data[0].stations[0].id);
        }
      } catch {
        // Keep OFFLINE_SHOWROOMS cleanly
      }
    }
    void loadShowrooms();
    return () => {
      active = false;
    };
  }, []);

  const filterStations = useMemo(() => {
    if (!filterShowroomId) return showrooms.flatMap((s) => s.stations);
    return showrooms.find((s) => s.id === filterShowroomId)?.stations ?? [];
  }, [filterShowroomId, showrooms]);

  const blockStations = useMemo(
    () => showrooms.find((s) => s.id === blockShowroomId)?.stations ?? [],
    [blockShowroomId, showrooms],
  );

  const loadBookings = useCallback(async () => {
    setIsLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterShowroomId) qs.set("showroomId", filterShowroomId);
      if (filterStationId) qs.set("stationId", filterStationId);
      if (filterStatus) qs.set("status", filterStatus);
      if (filterDateFrom) qs.set("dateFrom", filterDateFrom);
      if (filterDateTo) qs.set("dateTo", filterDateTo);
      qs.set("page", "1");
      qs.set("pageSize", "20");

      const data = await apiFetch<PagedResult<BookingDto>>(
        `/api/admin/bookings?${qs.toString()}`,
        { trackColdStart: true },
      );
      setBookingsData(data);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể tải danh sách lịch Showroom.",
      });
    } finally {
      setIsLoading(false);
    }
  }, [filterDateFrom, filterDateTo, filterShowroomId, filterStationId, filterStatus]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const handleCheckInQr = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = qrInput.trim();
    if (!raw) return;

    setIsCheckingIn(true);
    setFeedback(null);
    try {
      const upper = raw.toUpperCase();
      const payload: CheckInQrRequest = upper.startsWith("BK-")
        ? { bookingCode: upper }
        : { qrToken: raw };
      const checked = await apiFetch<BookingDto>("/api/admin/bookings/check-in-qr", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setQrInput("");
      setFeedback({
        type: "success",
        text: `Check-in thành công cho khách ${checked.guestName} (${checked.bookingCode}) tại ${checked.stationName}.`,
      });
      await loadBookings();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Check-in QR thất bại.",
      });
    } finally {
      setIsCheckingIn(false);
    }
  };

  const handleToggleItemPrepared = async (
    bookingId: string,
    itemId: string,
    nextChecked: boolean,
  ) => {
    setFeedback(null);
    try {
      const payload: UpdateBookingItemPreparedRequest = { preparedChecked: nextChecked };
      await apiFetch(`/api/admin/bookings/${bookingId}/items/${itemId}/prepared`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setBookingsData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((b) =>
            b.id === bookingId
              ? {
                  ...b,
                  items: b.items.map((it) =>
                    it.id === itemId ? { ...it, preparedChecked: nextChecked } : it,
                  ),
                }
              : b,
          ),
        };
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể cập nhật checklist chuẩn bị.",
      });
    }
  };

  const handleUpdateBookingStatus = async (bookingId: string, status: string) => {
    setFeedback(null);
    try {
      const payload: UpdateBookingStatusRequest = { status };
      const updated = await apiFetch<BookingDto>(`/api/admin/bookings/${bookingId}/status`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setFeedback({
        type: "success",
        text: `Đã chuyển lịch ${updated.bookingCode} sang ${updated.status}.`,
      });
      await loadBookings();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể cập nhật trạng thái lịch hẹn.",
      });
    }
  };

  const handleBlockSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockStationId) return;
    setIsBlocking(true);
    setFeedback(null);
    try {
      const payload: CreateBlockedSlotRequest = {
        blockedDate: blockDate,
        timeSlot: blockTimeSlot,
        reason: blockReason.trim() || null,
      };
      const created = await apiFetch<BlockedSlotDto>(
        `/api/admin/stations/${blockStationId}/block-slot`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );
      setBlockedSlots((prev) => [created, ...prev]);
      setFeedback({
        type: "success",
        text: `Đã khóa khung giờ ${created.timeSlot} ngày ${created.blockedDate} tại ${created.stationName}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể khóa khung giờ.",
      });
    } finally {
      setIsBlocking(false);
    }
  };

  const handleUnblockSlot = async (blockedSlotId: string) => {
    setFeedback(null);
    try {
      await apiFetch<void>(`/api/admin/stations/blocked-slots/${blockedSlotId}`, {
        method: "DELETE",
      });
      setBlockedSlots((prev) => prev.filter((s) => s.id !== blockedSlotId));
      setFeedback({ type: "success", text: "Đã mở khóa khung giờ thành công." });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể mở khóa khung giờ.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#C89B6E]">
          Showroom Operations
        </p>
        <h1 className="font-heading text-2xl font-bold sm:text-3xl">
          Lịch Showroom, Prep Checklist & Khóa Slot
        </h1>
      </div>

      {/* Quick QR Check-In Bar */}
      <form
        onSubmit={(e) => void handleCheckInQr(e)}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#C89B6E]/35 bg-[#131317] p-4"
      >
        <QrCode className="h-5 w-5 shrink-0 text-[#C89B6E]" />
        <input
          value={qrInput}
          onChange={(e) => setQrInput(e.target.value)}
          placeholder="Quét qrToken hoặc nhập mã Booking (vd: BK-XXXXXX) để Check-in nhanh..."
          className="min-w-[220px] flex-1 rounded-xl border border-white/15 bg-[#0A0A0C] px-3.5 py-2 text-xs text-[#F4F1EB]"
        />
        <button
          type="submit"
          disabled={isCheckingIn}
          className="rounded-xl bg-[#D84A2E] px-5 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D] disabled:opacity-50"
        >
          {isCheckingIn ? "Đang check-in..." : "Check-in QR"}
        </button>
      </form>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-white/10 bg-[#131317] p-4 sm:grid-cols-2 lg:grid-cols-5">
        <select
          value={filterShowroomId}
          onChange={(e) => {
            setFilterShowroomId(e.target.value);
            setFilterStationId("");
          }}
          className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
        >
          <option value="">Tất cả Showroom</option>
          {showrooms.map((sr) => (
            <option key={sr.id} value={sr.id}>
              {sr.name}
            </option>
          ))}
        </select>

        <select
          value={filterStationId}
          onChange={(e) => setFilterStationId(e.target.value)}
          className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
        >
          <option value="">Tất cả Station</option>
          {filterStations.map((st) => (
            <option key={st.id} value={st.id}>
              {st.name}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={filterDateFrom}
          onChange={(e) => setFilterDateFrom(e.target.value)}
          className="font-mono-tech rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
        />
        <input
          type="date"
          value={filterDateTo}
          onChange={(e) => setFilterDateTo(e.target.value)}
          className="font-mono-tech rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
        />

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
        >
          <option value="">Mọi trạng thái</option>
          {BOOKING_STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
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

      {/* Bookings & Prep Checklist Cards */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="py-10 text-center text-xs text-[#9E9A91]">
            Đang tải lịch hẹn Showroom…
          </div>
        ) : (bookingsData?.items ?? []).length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#131317] p-8 text-center text-xs text-[#9E9A91]">
            Không có lịch hẹn nào trong khoảng thời gian đã chọn.
          </div>
        ) : (
          (bookingsData?.items ?? []).map((bk) => (
            <div
              key={bk.id}
              className="space-y-3 rounded-2xl border border-white/10 bg-[#131317] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tech text-sm font-bold text-[#F4F1EB]">
                      {bk.bookingCode}
                    </span>
                    <span className="font-mono-tech rounded-full bg-[#D84A2E]/20 px-2.5 py-0.5 text-[10px] text-[#EA5A3D]">
                      {bk.status}
                    </span>
                    <span className="font-mono-tech text-xs text-[#C89B6E]">
                      {bk.bookingDate} · {bk.timeSlot}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#9E9A91]">
                    Khách: <span className="text-[#F4F1EB]">{bk.guestName}</span> ({bk.guestPhone}) ·{" "}
                    {bk.showroomName} — {bk.stationName}
                  </p>
                  {bk.setupNotes && (
                    <p className="mt-1 text-xs text-amber-200/90">
                      Ghi chú setup: {bk.setupNotes}
                    </p>
                  )}
                </div>

                <select
                  aria-label={`Đổi trạng thái ${bk.bookingCode}`}
                  value={bk.status}
                  onChange={(e) => void handleUpdateBookingStatus(bk.id, e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-1.5 text-xs text-[#F4F1EB]"
                >
                  {BOOKING_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* Prep Checklist */}
              <div className="rounded-xl border border-white/5 bg-[#0A0A0C]/70 p-3">
                <p className="font-mono-tech mb-2 text-[10px] uppercase tracking-wider text-[#9E9A91]">
                  Prep Checklist Thiết bị ({bk.items.filter((i) => i.preparedChecked).length}/
                  {bk.items.length})
                </p>
                <div className="space-y-1.5">
                  {bk.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void handleToggleItemPrepared(bk.id, item.id, !item.preparedChecked)
                        }
                        className="inline-flex items-center gap-2 text-left"
                      >
                        {item.preparedChecked ? (
                          <CheckSquare className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Square className="h-4 w-4 text-[#9E9A91]" />
                        )}
                        <span
                          className={
                            item.preparedChecked ? "text-emerald-300 line-through" : "text-[#F4F1EB]"
                          }
                        >
                          {item.productName}
                          {item.variantName ? ` (${item.variantName})` : ""}
                        </span>
                      </button>

                      {item.shareCode && (
                        <Link
                          href={`/studio-3d/${item.productSlug}?build=${encodeURIComponent(item.shareCode)}`}
                          className="font-mono-tech inline-flex items-center gap-1 rounded bg-[#C89B6E]/20 px-2 py-0.5 text-[10px] text-[#C89B6E] hover:underline"
                        >
                          <span>3D: {item.shareCode}</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Block / Unblock Maintenance Slot Panel */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#131317] p-5">
        <div className="flex items-center gap-2">
          <Ban className="h-4 w-4 text-[#EA5A3D]" />
          <h2 className="font-heading text-base font-semibold">
            Khóa / Mở khóa khung giờ bảo trì (Block Slot)
          </h2>
        </div>

        <form
          onSubmit={(e) => void handleBlockSlot(e)}
          className="grid grid-cols-1 gap-3 sm:grid-cols-5"
        >
          <select
            value={blockShowroomId}
            onChange={(e) => {
              const id = e.target.value;
              setBlockShowroomId(id);
              const firstSt = showrooms.find((s) => s.id === id)?.stations[0];
              if (firstSt) setBlockStationId(firstSt.id);
            }}
            className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
          >
            {showrooms.map((sr) => (
              <option key={sr.id} value={sr.id}>
                {sr.name}
              </option>
            ))}
          </select>

          <select
            value={blockStationId}
            onChange={(e) => setBlockStationId(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
          >
            {blockStations.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            min={todayVn}
            value={blockDate}
            onChange={(e) => setBlockDate(e.target.value)}
            className="font-mono-tech rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
          />

          <select
            value={blockTimeSlot}
            onChange={(e) => setBlockTimeSlot(e.target.value)}
            className="font-mono-tech rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
          >
            {SLOT_TIMES.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <input
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Lý do..."
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
            />
            <button
              type="submit"
              disabled={isBlocking}
              className="shrink-0 rounded-xl bg-[#D84A2E] px-3.5 py-2 text-xs font-semibold text-[#F4F1EB]"
            >
              Khóa
            </button>
          </div>
        </form>

        {blockedSlots.length > 0 && (
          <div className="space-y-2 border-t border-white/10 pt-3">
            <p className="font-mono-tech flex items-center gap-1.5 text-[10px] uppercase text-[#9E9A91]">
              <CalendarClock className="h-3.5 w-3.5" />
              <span>Slot vừa khóa trong phiên ({blockedSlots.length})</span>
            </p>
            <div className="space-y-2">
              {blockedSlots.map((bs) => (
                <div
                  key={bs.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0A0A0C]/75 px-3.5 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#F4F1EB]">{bs.stationName}</span> ·{" "}
                    <span className="font-mono-tech text-[#EA5A3D]">
                      {bs.blockedDate} {bs.timeSlot}
                    </span>
                    {bs.reason && <span className="ml-2 text-[#9E9A91]">({bs.reason})</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleUnblockSlot(bs.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-400/10"
                  >
                    <Unlock className="h-3 w-3" />
                    <span>Mở khóa</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
