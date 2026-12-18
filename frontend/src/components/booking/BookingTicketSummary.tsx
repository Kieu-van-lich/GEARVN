"use client";

import {
  ArrowRight,
  Box,
  Calendar,
  ChevronDown,
  ChevronUp,
  Headphones,
  Keyboard,
  Loader2,
  MapPin,
  Mouse,
  Wrench,
} from "lucide-react";
import styles from "./BookingPage.module.css";

export interface BookingSummaryProps {
  wizardStep: 1 | 2 | 3 | 4;
  showroomLabel: string;
  stationType: string;
  stationLabel: string;
  selectedGearNames: string[];
  hasPrefilledGear?: boolean;
  shareCode?: string | null;
  formattedDateTime: string | null;
  slotDurationMin: number;
  canProceed: boolean;
  isSubmitting: boolean;
  mobileExpanded: boolean;
  onToggleMobileExpand: () => void;
  onEditStep: (step: 1 | 2 | 3) => void;
  onPrimaryAction: () => void;
}

const STATION_LIFESTYLE_IMAGE: Record<string, string> = {
  ACOUSTIC_ROOM: "/images/products/gearvn-arc-01/04-lifestyle.webp",
  MOUSE_ARENA: "/images/products/gearvn-m2-ergo/04-warm-sunlight.webp",
  KEYBOARD_LAB: "/images/products/gearvn-k65-he/04-sunlight.webp",
};

function StationSummaryIcon({ stationType }: { stationType: string }) {
  switch (stationType.toUpperCase()) {
    case "ACOUSTIC_ROOM":
      return <Headphones className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#8E5C48]" aria-hidden="true" />;
    case "MOUSE_ARENA":
      return <Mouse className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#8E5C48]" aria-hidden="true" />;
    case "KEYBOARD_LAB":
      return <Keyboard className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#8E5C48]" aria-hidden="true" />;
    default:
      return <Wrench className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#8E5C48]" aria-hidden="true" />;
  }
}

function getStepPrimaryCta(step: 1 | 2 | 3 | 4, isSubmitting: boolean): {
  label: string;
  testId: string;
} {
  switch (step) {
    case 1:
      return { label: "Chọn thiết bị", testId: "step1-next-btn" };
    case 2:
      return { label: "Chọn ngày & giờ", testId: "step2-next-btn" };
    case 3:
      return { label: "Xem lại lịch hẹn", testId: "step3-next-btn" };
    case 4:
      return {
        label: isSubmitting ? "Đang giữ suất…" : "Xác nhận đặt lịch & Nhận QR",
        testId: "submit-booking-btn",
      };
  }
}

export function BookingTicketSummary({
  wizardStep,
  showroomLabel,
  stationType,
  stationLabel,
  selectedGearNames,
  hasPrefilledGear = false,
  shareCode,
  formattedDateTime,
  slotDurationMin,
  canProceed,
  isSubmitting,
  mobileExpanded,
  onToggleMobileExpand,
  onEditStep,
  onPrimaryAction,
}: BookingSummaryProps) {
  const heroPhoto =
    STATION_LIFESTYLE_IMAGE[stationType.toUpperCase()] ??
    STATION_LIFESTYLE_IMAGE.KEYBOARD_LAB;
  const cta = getStepPrimaryCta(wizardStep, isSubmitting);
  const showGearValue =
    selectedGearNames.length > 0 && (wizardStep >= 2 || hasPrefilledGear);
  const showDateValue = Boolean(formattedDateTime) && wizardStep >= 3;

  return (
    <>
      <aside
        aria-label="Tóm tắt lịch hẹn của bạn"
        data-testid="booking-summary-ticket"
        className={
          mobileExpanded || wizardStep === 4
            ? styles.ticketDesktopWrapExpanded
            : styles.ticketDesktopWrap
        }
      >
        <div className={styles.ticket}>
          {/* Top Lifestyle Photo Banner */}
          <div
            className={styles.ticketPhoto}
            style={{
              backgroundImage: `linear-gradient(0deg, rgba(15, 12, 9, 0.86), rgba(15, 12, 9, 0.06) 90%), url(${heroPhoto})`,
            }}
          >
            <h2 className="font-heading text-[22px] font-bold tracking-tight text-white drop-shadow-sm sm:text-[24px]">
              Lịch hẹn của bạn
            </h2>
          </div>

          {/* Real-time Summary Details */}
          <div className="grid gap-[18px] px-[22px] pb-[20px] pt-[20px]" aria-live="polite">
            {/* Showroom */}
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#8E5C48]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="text-[12px] text-[#69655F]">Showroom</div>
                <div className="text-[14px] font-semibold text-[#1A1917]">
                  {showroomLabel || "Chưa chọn"}
                </div>
              </div>
              {wizardStep > 1 && (
                <button
                  type="button"
                  data-testid="summary-edit-showroom"
                  onClick={() => onEditStep(1)}
                  className="self-center px-1.5 py-1 text-[12px] font-medium text-[#A9371F] hover:underline"
                >
                  Sửa
                </button>
              )}
            </div>

            {/* Station */}
            <div className="flex items-start gap-3">
              <StationSummaryIcon stationType={stationType} />
              <div className="min-w-0 flex-1">
                <div className="text-[12px] text-[#69655F]">Trạm trải nghiệm</div>
                <div className="text-[14px] font-semibold text-[#1A1917]">
                  {stationLabel || "Chưa chọn"}
                </div>
              </div>
              {wizardStep > 1 && (
                <button
                  type="button"
                  data-testid="summary-edit-station"
                  onClick={() => onEditStep(1)}
                  className="self-center px-1.5 py-1 text-[12px] font-medium text-[#A9371F] hover:underline"
                >
                  Sửa
                </button>
              )}
            </div>

            {/* Equipment */}
            <div className="flex items-start gap-3">
              <Box className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#8E5C48]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="text-[12px] text-[#69655F]">Thiết bị</div>
                {showGearValue ? (
                  <div className="space-y-0.5 text-[14px] font-semibold leading-snug text-[#1A1917]">
                    {selectedGearNames.map((name) => (
                      <div key={name} className="break-words">
                        {name}
                      </div>
                    ))}
                    {shareCode && (
                      <span className="font-mono-tech mt-1 inline-block rounded bg-[#FFF5EF] px-1.5 py-0.5 text-[11px] font-semibold text-[#BB4024]">
                        Build 3D: {shareCode}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="text-[14px] font-normal text-[#857F78]">Chưa chọn</div>
                )}
              </div>
              {wizardStep > 2 && (
                <button
                  type="button"
                  data-testid="summary-edit-gear"
                  onClick={() => onEditStep(2)}
                  className="self-center px-1.5 py-1 text-[12px] font-medium text-[#A9371F] hover:underline"
                >
                  Sửa
                </button>
              )}
            </div>

            {/* Date & Time */}
            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#8E5C48]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="text-[12px] text-[#69655F]">Ngày &amp; giờ</div>
                {showDateValue && formattedDateTime ? (
                  <div className="font-mono-tech text-[13px] font-semibold text-[#1A1917]">
                    {formattedDateTime}
                  </div>
                ) : (
                  <div className="text-[14px] font-normal text-[#857F78]">Chưa chọn</div>
                )}
              </div>
              {wizardStep > 3 && (
                <button
                  type="button"
                  data-testid="summary-edit-datetime"
                  onClick={() => onEditStep(3)}
                  className="self-center px-1.5 py-1 text-[12px] font-medium text-[#A9371F] hover:underline"
                >
                  Sửa
                </button>
              )}
            </div>
          </div>

          {/* Ticket Tear Line with Side Notches */}
          <div className={styles.ticketTear} aria-hidden="true" />

          {/* Cost & Primary Action */}
          <div className="px-[22px] pb-[22px] pt-[18px]">
            <div className="mb-4 flex items-center justify-between text-[13px]">
              <span className="text-[#1A1917]">{slotDurationMin} phút trải nghiệm</span>
              <span className="font-semibold text-[#186244]">Miễn phí</span>
            </div>

            <button
              type="button"
              data-testid={cta.testId}
              disabled={!canProceed || isSubmitting}
              onClick={onPrimaryAction}
              className={styles.primaryAction}
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              <span>{cta.label}</span>
              {!isSubmitting && <ArrowRight className="h-4 w-4 shrink-0" />}
            </button>

            <p className="mt-3 text-[12px] leading-relaxed text-[#726E69]">
              Đổi hoặc hủy miễn phí trước giờ hẹn ít nhất 2 tiếng.
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Sticky Bottom Action Bar (<= 920px) */}
      <div className={styles.mobileBar} data-testid="booking-mobile-bar">
        <button
          type="button"
          onClick={onToggleMobileExpand}
          aria-expanded={mobileExpanded || wizardStep === 4}
          data-testid="booking-mobile-summary-toggle"
          className="min-w-0 text-left"
        >
          <span className="flex items-center gap-1 text-[13px] font-semibold text-[#1A1917]">
            <span>{mobileExpanded ? "Thu gọn" : "Lịch hẹn"}</span>
            {mobileExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 text-[#BB4024]" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-[#BB4024]" />
            )}
          </span>
          <span className="block max-w-[40vw] truncate text-[11px] text-[#69655F]">
            {showroomLabel} · {stationLabel}
          </span>
        </button>

        <button
          type="button"
          data-testid={`mobile-${cta.testId}`}
          disabled={!canProceed || isSubmitting}
          onClick={onPrimaryAction}
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-[10px] bg-[#BB4024] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#9F321B] disabled:cursor-not-allowed disabled:bg-[#D9D5CE] disabled:text-[#6A655F]"
        >
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          <span className="whitespace-nowrap">
            {wizardStep === 4 && !isSubmitting ? "Xác nhận & Nhận QR" : cta.label}
          </span>
          {!isSubmitting && <ArrowRight className="h-4 w-4 shrink-0" />}
        </button>
      </div>
    </>
  );
}
