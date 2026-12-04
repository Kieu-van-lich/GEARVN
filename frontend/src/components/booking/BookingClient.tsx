"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MapPin,
  Search,
  Sparkles,
  Wrench,
  XCircle,
} from "lucide-react";
import { QrTicketSvg } from "@/components/booking/QrTicketSvg";
import {
  type ExperienceProductOption,
  generateOfflineAvailability,
  getStationTypeLabel,
  getVietnamDateIso,
  isValidUuid,
  OFFLINE_EXPERIENCE_PRODUCTS,
  OFFLINE_SHOWROOMS,
  pickPreferredStation,
} from "@/components/booking/offline-showrooms";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  cleanGroupLabel,
  resolveReadableBuildComponents,
} from "@/lib/custom-build-display";
import {
  formatBookingDateTimeVi,
  getFallbackProductImage,
} from "@/lib/format";
import type {
  BookingDto,
  CancelBookingRequest,
  CreateBookingItemRequest,
  CreateBookingRequest,
  CustomizerCatalogDto,
  PagedResult,
  ProductSummaryDto,
  RescheduleBookingRequest,
  SavedConfigurationDto,
  ShowroomDto,
  StationAvailabilityResponse,
} from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";

type BookingTabMode = "new" | "lookup";
type WizardStep = 1 | 2 | 3 | 4;

interface SelectableGearItem extends ExperienceProductOption {
  productId?: string | null;
}

const STEP_LABELS: { step: WizardStep; label: string }[] = [
  { step: 1, label: "Showroom & Trạm" },
  { step: 2, label: "Thiết bị & Build" },
  { step: 3, label: "Ngày & Giờ" },
  { step: 4, label: "Xác nhận & QR" },
];

export function BookingClient() {
  const searchParams = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);

  const productParam = searchParams.get("product")?.trim() || "";
  const variantParam = searchParams.get("variant")?.trim() || "";
  const buildParam = searchParams.get("build")?.trim() || "";
  const codesParam = searchParams.get("codes")?.trim() || "";
  const codeParam = searchParams.get("code")?.trim() || "";

  const parsedCodes = useMemo(
    () =>
      codesParam
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean),
    [codesParam],
  );

  const [activeTab, setActiveTab] = useState<BookingTabMode>(codeParam ? "lookup" : "new");
  const [wizardStep, setWizardStep] = useState<WizardStep>(1);

  // Showrooms & stations
  const [showrooms, setShowrooms] = useState<ShowroomDto[]>(OFFLINE_SHOWROOMS);
  const [isOfflineShowrooms, setIsOfflineShowrooms] = useState(false);
  const [selectedShowroomId, setSelectedShowroomId] = useState<string>(OFFLINE_SHOWROOMS[0].id);
  const [selectedStationId, setSelectedStationId] = useState<string>(() => {
    const preferred = pickPreferredStation(OFFLINE_SHOWROOMS[0], productParam);
    return preferred?.id || OFFLINE_SHOWROOMS[0].stations[0].id;
  });

  // Step 2: Experienceable items + optional 3D build context
  const [gearCatalog, setGearCatalog] = useState<SelectableGearItem[]>(OFFLINE_EXPERIENCE_PRODUCTS);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(() => {
    if (productParam) return [productParam];
    return [OFFLINE_EXPERIENCE_PRODUCTS[0].slug];
  });
  const [savedBuild, setSavedBuild] = useState<SavedConfigurationDto | null>(null);
  const [buildCatalog, setBuildCatalog] = useState<CustomizerCatalogDto | null>(null);
  const [buildLoadNote, setBuildLoadNote] = useState<string | null>(null);

  // Step 3: Date & Slots
  const todayVn = useMemo(() => getVietnamDateIso(0), []);
  const tomorrowVn = useMemo(() => getVietnamDateIso(1), []);
  const maxDateVn = useMemo(() => getVietnamDateIso(30), []);

  const [bookingDate, setBookingDate] = useState<string>(tomorrowVn);
  const [availability, setAvailability] = useState<StationAvailabilityResponse | null>(null);
  const [isOfflineAvailability, setIsOfflineAvailability] = useState(false);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>("14:00");
  const [suggestedSlots, setSuggestedSlots] = useState<string[]>([]);

  // Step 4: Guest details & Ticket confirmation (keep setupNotes empty for customer's own request)
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [setupNotes, setSetupNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<BookingDto | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Tab 2: Lookup / Reschedule / Cancel
  const [lookupCode, setLookupCode] = useState(codeParam);
  const [lookupPhone, setLookupPhone] = useState("");
  const [lookupEmail, setLookupEmail] = useState("");
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [foundBooking, setFoundBooking] = useState<BookingDto | null>(null);

  const [rescheduleDate, setRescheduleDate] = useState(tomorrowVn);
  const [rescheduleAvailability, setRescheduleAvailability] =
    useState<StationAvailabilityResponse | null>(null);
  const [rescheduleTimeSlot, setRescheduleTimeSlot] = useState("14:00");
  const [rescheduleSuggestions, setRescheduleSuggestions] = useState<string[]>([]);
  const [cancelReason, setCancelReason] = useState("");
  const [manageFeedback, setManageFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isManaging, setIsManaging] = useState(false);

  // Pre-fill auth user details cleanly when available
  useEffect(() => {
    if (!user) return;
    setGuestName((prev) => prev || user.fullName || "");
    setGuestPhone((prev) => prev || user.phone || "");
    setGuestEmail((prev) => prev || user.email || "");
    setLookupEmail((prev) => prev || user.email || "");
  }, [user]);

  // Load Showrooms from backend with clean offline fallback
  useEffect(() => {
    let active = true;

    async function loadShowrooms() {
      try {
        const list = await apiFetch<ShowroomDto[]>("/api/showrooms", { trackColdStart: true });
        if (!active || !Array.isArray(list) || list.length === 0) return;

        setShowrooms(list);
        setIsOfflineShowrooms(false);
        const firstShowroom = list[0];
        setSelectedShowroomId(firstShowroom.id);
        const preferred = pickPreferredStation(firstShowroom, productParam);
        if (preferred) setSelectedStationId(preferred.id);
      } catch {
        if (!active) return;
        setShowrooms(OFFLINE_SHOWROOMS);
        setIsOfflineShowrooms(true);
      }
    }

    void loadShowrooms();
    return () => {
      active = false;
    };
  }, [productParam]);

  // Load Experienceable products + optional ?build=SHARE_CODE
  useEffect(() => {
    let active = true;

    async function loadProductsAndBuild() {
      try {
        const paged = await apiFetch<PagedResult<ProductSummaryDto>>(
          "/api/products?pageSize=20",
          { trackColdStart: false },
        );
        if (active && paged?.items) {
          const expItems: SelectableGearItem[] = paged.items
            .filter((p) => p.isExperienceable)
            .map((p) => ({
              productId: p.id,
              slug: p.slug,
              name: p.name,
              categorySlug: p.categorySlug,
              stationType:
                p.categorySlug === "tai-nghe"
                  ? "ACOUSTIC_ROOM"
                  : p.categorySlug === "chuot-gaming"
                    ? "MOUSE_ARENA"
                    : "KEYBOARD_LAB",
              shortSpec: p.shortDesc || p.categoryName,
              imageUrl: getFallbackProductImage(p.slug, p.primaryImageUrl),
            }));

          if (expItems.length > 0) {
            setGearCatalog(expItems);
          }
        }
      } catch {
        // Keep OFFLINE_EXPERIENCE_PRODUCTS cleanly
      }

      if (buildParam) {
        try {
          const cfg = await apiFetch<SavedConfigurationDto>(
            `/api/customizer/configurations/${encodeURIComponent(buildParam)}`,
            { trackColdStart: false },
          );
          if (!active) return;
          setSavedBuild(cfg);
          setSelectedSlugs((prev) =>
            prev.includes(cfg.productSlug) ? prev : [cfg.productSlug, ...prev].slice(0, 3),
          );
          try {
            const cat = await apiFetch<CustomizerCatalogDto>(
              `/api/customizer/${encodeURIComponent(cfg.productSlug)}`,
              { trackColdStart: false, skipAuth: true },
            );
            if (active) setBuildCatalog(cat);
          } catch {
            // Offline catalog fallback handles mapping smoothly
          }
        } catch {
          if (active) {
            setBuildLoadNote(
              `Đang giữ mã tham chiếu ${buildParam} (chưa tải được chi tiết BOM từ máy chủ).`,
            );
          }
        }
      } else if (parsedCodes.length > 0 && productParam) {
        try {
          const cat = await apiFetch<CustomizerCatalogDto>(
            `/api/customizer/${encodeURIComponent(productParam)}`,
            { trackColdStart: false, skipAuth: true },
          );
          if (active) setBuildCatalog(cat);
        } catch {
          // Offline catalog fallback handles mapping smoothly
        }
      }
    }

    void loadProductsAndBuild();
    return () => {
      active = false;
    };
  }, [buildParam, parsedCodes.length, productParam]);

  const readableBuildSummary = useMemo(() => {
    if (!savedBuild && parsedCodes.length === 0) {
      return { components: [], engravingText: null as string | null };
    }
    const bomComponents =
      savedBuild?.pricing?.bomItems?.map((line) => ({
        groupKey: line.groupKey,
        groupLabel: line.groupLabel,
        componentCode: line.componentCode,
        componentName: line.componentName,
        priceDelta: line.priceDelta,
      })) ?? null;

    return resolveReadableBuildComponents({
      customComponents: bomComponents,
      codes: savedBuild?.selectedComponentCodes ?? parsedCodes,
      snapshotJson: savedBuild?.selectedComponentsJson ?? null,
      catalog: buildCatalog,
    });
  }, [buildCatalog, parsedCodes, savedBuild]);

  // Ensure productParam always appears selectable even if filtered from catalog
  const selectableCatalog = useMemo(() => {
    if (!productParam || gearCatalog.some((g) => g.slug === productParam)) {
      return gearCatalog;
    }
    return [
      {
        slug: productParam,
        name: productParam.toUpperCase(),
        categorySlug: "gear",
        stationType: "KEYBOARD_LAB" as const,
        shortSpec: "Thiết bị trải nghiệm từ liên kết sản phẩm",
        imageUrl: getFallbackProductImage(productParam, null),
      },
      ...gearCatalog,
    ];
  }, [gearCatalog, productParam]);

  const activeShowroom = useMemo(
    () => showrooms.find((s) => s.id === selectedShowroomId) ?? showrooms[0],
    [showrooms, selectedShowroomId],
  );

  const activeStation = useMemo(
    () =>
      activeShowroom?.stations.find((st) => st.id === selectedStationId) ??
      activeShowroom?.stations[0],
    [activeShowroom, selectedStationId],
  );

  // Load real-time availability for Step 3
  useEffect(() => {
    if (!activeShowroom || !activeStation) return;
    let active = true;

    async function fetchSlots() {
      setIsLoadingSlots(true);
      setSuggestedSlots([]);
      try {
        const res = await apiFetch<StationAvailabilityResponse>(
          `/api/bookings/availability?stationId=${encodeURIComponent(activeStation.id)}&date=${encodeURIComponent(bookingDate)}&showroomId=${encodeURIComponent(activeShowroom.id)}`,
          { trackColdStart: false },
        );
        if (!active) return;
        setAvailability(res);
        setIsOfflineAvailability(false);
        const firstOpen = res.slots.find((s) => !s.isBlocked && s.availableSpots > 0);
        if (firstOpen) {
          setSelectedTimeSlot((prev) =>
            res.slots.some(
              (s) => s.timeSlot === prev && !s.isBlocked && s.availableSpots > 0,
            )
              ? prev
              : firstOpen.timeSlot,
          );
        }
      } catch {
        if (!active) return;
        const offline = generateOfflineAvailability(activeShowroom, activeStation, bookingDate);
        setAvailability(offline);
        setIsOfflineAvailability(true);
        const firstOpen = offline.slots.find((s) => !s.isBlocked && s.availableSpots > 0);
        if (firstOpen) {
          setSelectedTimeSlot((prev) =>
            offline.slots.some(
              (s) => s.timeSlot === prev && !s.isBlocked && s.availableSpots > 0,
            )
              ? prev
              : firstOpen.timeSlot,
          );
        }
      } finally {
        if (active) setIsLoadingSlots(false);
      }
    }

    void fetchSlots();
    return () => {
      active = false;
    };
  }, [activeShowroom, activeStation, bookingDate]);

  // Load availability when rescheduling inside Tab 2
  useEffect(() => {
    if (!foundBooking) return;
    let active = true;

    async function fetchRescheduleSlots() {
      if (!foundBooking) return;
      try {
        const res = await apiFetch<StationAvailabilityResponse>(
          `/api/bookings/availability?stationId=${encodeURIComponent(foundBooking.stationId)}&date=${encodeURIComponent(rescheduleDate)}&showroomId=${encodeURIComponent(foundBooking.showroomId)}`,
          { trackColdStart: false },
        );
        if (!active) return;
        setRescheduleAvailability(res);
        const firstOpen = res.slots.find((s) => !s.isBlocked && s.availableSpots > 0);
        if (firstOpen) setRescheduleTimeSlot(firstOpen.timeSlot);
      } catch {
        const sr =
          showrooms.find((s) => s.id === foundBooking.showroomId) ?? OFFLINE_SHOWROOMS[0];
        const st =
          sr.stations.find((x) => x.id === foundBooking.stationId) ?? sr.stations[0];
        if (!active) return;
        setRescheduleAvailability(generateOfflineAvailability(sr, st, rescheduleDate));
      }
    }

    void fetchRescheduleSlots();
    return () => {
      active = false;
    };
  }, [foundBooking, rescheduleDate, showrooms]);

  const handleSelectShowroom = useCallback(
    (showroom: ShowroomDto) => {
      setSelectedShowroomId(showroom.id);
      const preferred = pickPreferredStation(showroom, selectedSlugs[0] || productParam);
      if (preferred) setSelectedStationId(preferred.id);
    },
    [productParam, selectedSlugs],
  );

  const handleToggleGear = useCallback((slug: string) => {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.filter((item) => item !== slug);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), slug];
      }
      return [...prev, slug];
    });
  }, []);

  const handleSubmitBooking = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!activeShowroom || !activeStation) return;

      if (!guestName.trim() || !guestPhone.trim()) {
        setSubmitError("Vui lòng nhập đầy đủ họ tên và số điện thoại liên hệ.");
        return;
      }
      if (selectedSlugs.length === 0) {
        setSubmitError("Vui lòng chọn ít nhất 1 thiết bị để kỹ thuật viên chuẩn bị.");
        return;
      }

      setIsSubmitting(true);
      setSubmitError(null);
      setSuggestedSlots([]);

      let resolvedSavedConfig = savedBuild;
      if (!resolvedSavedConfig && parsedCodes.length > 0) {
        const targetBuildSlug =
          productParam ||
          selectedSlugs.find((s) =>
            ["gearvn-k75-pro", "gearvn-k65-he", "gearvn-arc-01", "gearvn-m1-pro"].includes(s),
          ) ||
          "";
        if (targetBuildSlug) {
          try {
            resolvedSavedConfig = await apiFetch<SavedConfigurationDto>(
              "/api/customizer/configurations",
              {
                method: "POST",
                trackColdStart: false,
                body: JSON.stringify({
                  productSlug: targetBuildSlug,
                  selectedComponentCodes: parsedCodes,
                  engravingText: null,
                  previewImageUrl: null,
                }),
              },
            );
            setSavedBuild(resolvedSavedConfig);
          } catch {
            // Do not block booking if backend save config is unavailable
          }
        }
      }

      const itemsPayload: CreateBookingItemRequest[] = selectedSlugs.map((slug, idx) => {
        const matchedCatalog = selectableCatalog.find((g) => g.slug === slug);
        const matchesSavedBuild =
          resolvedSavedConfig &&
          resolvedSavedConfig.productSlug.toLowerCase() === slug.toLowerCase();
        const isUrlPrimary =
          idx === 0 || (productParam && slug.toLowerCase() === productParam.toLowerCase());

        return {
          productId:
            matchedCatalog?.productId && isValidUuid(matchedCatalog.productId)
              ? matchedCatalog.productId
              : null,
          productSlug: slug,
          variantId: isUrlPrimary && isValidUuid(variantParam) ? variantParam : null,
          savedConfigId: matchesSavedBuild ? resolvedSavedConfig!.id : null,
          shareCode: matchesSavedBuild
            ? resolvedSavedConfig!.shareCode
            : isUrlPrimary && buildParam
              ? buildParam
              : null,
        };
      });

      const payload: CreateBookingRequest = {
        showroomId: activeShowroom.id,
        stationId: activeStation.id,
        bookingDate,
        timeSlot: selectedTimeSlot,
        guestName: guestName.trim(),
        guestPhone: guestPhone.trim(),
        guestEmail: guestEmail.trim() || null,
        setupNotes: setupNotes.trim() || null,
        items: itemsPayload,
      };

      try {
        const created = await apiFetch<BookingDto>("/api/bookings", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setCreatedBooking(created);
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          const data = err.payload as { error?: string; suggestedSlots?: string[] } | undefined;
          setSubmitError(
            data?.error || "Khung giờ này vừa kín chỗ. Vui lòng chọn một khung giờ trống khác.",
          );
          if (Array.isArray(data?.suggestedSlots)) {
            setSuggestedSlots(data.suggestedSlots);
          }
        } else {
          const msg = err instanceof Error ? err.message : "Không thể tạo lịch hẹn lúc này.";
          setSubmitError(
            msg.includes("fetch") || msg.includes("Failed")
              ? "Backend API chưa kết nối — không thể ghi lịch hẹn lên máy chủ lúc này."
              : msg,
          );
        }
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      activeShowroom,
      activeStation,
      bookingDate,
      buildParam,
      guestEmail,
      guestName,
      guestPhone,
      parsedCodes,
      productParam,
      savedBuild,
      selectableCatalog,
      selectedSlugs,
      selectedTimeSlot,
      setupNotes,
      variantParam,
    ],
  );

  const handleLookupBooking = useCallback(
    async (targetCode?: string) => {
      const code = (targetCode ?? lookupCode).trim().toUpperCase();
      if (!code) {
        setLookupError("Vui lòng nhập mã đặt lịch (ví dụ: BK-...).");
        return;
      }

      setIsLookingUp(true);
      setLookupError(null);
      setManageFeedback(null);
      setRescheduleSuggestions([]);

      try {
        const qs = new URLSearchParams();
        if (lookupPhone.trim()) qs.set("guestPhone", lookupPhone.trim());
        if (lookupEmail.trim()) qs.set("guestEmail", lookupEmail.trim());
        const suffix = qs.toString() ? `?${qs.toString()}` : "";

        const booking = await apiFetch<BookingDto>(
          `/api/bookings/${encodeURIComponent(code)}${suffix}`,
          { trackColdStart: true },
        );
        setFoundBooking(booking);
        setRescheduleDate(booking.bookingDate);
        setRescheduleTimeSlot(booking.timeSlot);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Không tìm thấy lịch hẹn.";
        setLookupError(
          msg.includes("fetch") || msg.includes("Failed")
            ? "Backend API chưa kết nối — không thể tra cứu lịch hẹn từ máy chủ lúc này."
            : msg,
        );
        setFoundBooking(null);
      } finally {
        setIsLookingUp(false);
      }
    },
    [lookupCode, lookupEmail, lookupPhone],
  );

  // Auto-lookup if opened with ?code=BK-... and authenticated
  useEffect(() => {
    if (codeParam && user) {
      void handleLookupBooking(codeParam);
    }
  }, [codeParam, user, handleLookupBooking]);

  const handleReschedule = useCallback(async () => {
    if (!foundBooking) return;
    setIsManaging(true);
    setManageFeedback(null);
    setRescheduleSuggestions([]);

    const payload: RescheduleBookingRequest = {
      stationId: foundBooking.stationId,
      bookingDate: rescheduleDate,
      timeSlot: rescheduleTimeSlot,
      guestPhone: lookupPhone.trim() || foundBooking.guestPhone || null,
      guestEmail: lookupEmail.trim() || foundBooking.guestEmail || null,
    };

    try {
      const updated = await apiFetch<BookingDto>(
        `/api/bookings/${encodeURIComponent(foundBooking.bookingCode)}/reschedule`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
      );
      setFoundBooking(updated);
      setManageFeedback({
        type: "success",
        text: `Đã đổi lịch hẹn sang ${formatBookingDateTimeVi(updated.bookingDate, updated.timeSlot)}.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const data = err.payload as { error?: string; suggestedSlots?: string[] } | undefined;
        if (Array.isArray(data?.suggestedSlots)) {
          setRescheduleSuggestions(data.suggestedSlots);
        }
        setManageFeedback({
          type: "error",
          text: data?.error || "Khung giờ mới đã đầy.",
        });
      } else {
        setManageFeedback({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "Không thể đổi giờ lịch hẹn (kiểm tra quy định trước 2 tiếng).",
        });
      }
    } finally {
      setIsManaging(false);
    }
  }, [foundBooking, lookupEmail, lookupPhone, rescheduleDate, rescheduleTimeSlot]);

  const handleCancelBooking = useCallback(async () => {
    if (!foundBooking) return;
    setIsManaging(true);
    setManageFeedback(null);

    const payload: CancelBookingRequest = {
      guestPhone: lookupPhone.trim() || foundBooking.guestPhone || null,
      guestEmail: lookupEmail.trim() || foundBooking.guestEmail || null,
      reason: cancelReason.trim() || "Khách thay đổi lịch trình cá nhân",
    };

    try {
      const updated = await apiFetch<BookingDto>(
        `/api/bookings/${encodeURIComponent(foundBooking.bookingCode)}/cancel`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );
      setFoundBooking(updated);
      setManageFeedback({
        type: "success",
        text: `Lịch hẹn ${updated.bookingCode} đã được hủy.`,
      });
    } catch (err) {
      setManageFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Không thể hủy lịch hẹn (lịch cần hủy trước giờ hẹn tối thiểu 2 tiếng).",
      });
    } finally {
      setIsManaging(false);
    }
  }, [cancelReason, foundBooking, lookupEmail, lookupPhone]);

  const handleCopyBookingCode = useCallback(async (code: string) => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F4F1EB]">
      <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        {/* Header & Top Mode Tabs */}
        <div className="mb-6 flex flex-col gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="font-mono-tech rounded-full border border-[#D84A2E]/40 bg-[#D84A2E]/15 px-3 py-0.5 text-[10px] uppercase tracking-widest text-[#EA5A3D]">
                Private Atelier Concierge
              </span>
              {isOfflineShowrooms && (
                <span className="font-mono-tech rounded-full border border-[#C89B6E]/40 bg-[#C89B6E]/10 px-3 py-0.5 text-[10px] text-[#C89B6E]">
                  Chế độ xem trước Offline (API chưa kết nối)
                </span>
              )}
            </div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-4xl">
              Đặt lịch Trải nghiệm Showroom
            </h1>
            <p className="mt-1.5 text-sm text-[#9E9A91]">
              Đặt trước bàn trải nghiệm phím cơ, phòng nghe Hi-Fi và sân chuột 8K với kỹ thuật viên chuẩn bị sẵn cấu hình của bạn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="booking-tab-new"
              onClick={() => setActiveTab("new")}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                activeTab === "new"
                  ? "bg-[#D84A2E] text-[#F4F1EB]"
                  : "border border-white/15 bg-[#131317] text-[#9E9A91] hover:text-[#F4F1EB]"
              }`}
            >
              Đặt lịch mới (4 bước)
            </button>
            <button
              type="button"
              data-testid="booking-tab-lookup"
              onClick={() => setActiveTab("lookup")}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                activeTab === "lookup"
                  ? "bg-[#D84A2E] text-[#F4F1EB]"
                  : "border border-white/15 bg-[#131317] text-[#9E9A91] hover:text-[#F4F1EB]"
              }`}
            >
              Tra cứu / Đổi giờ / Hủy lịch
            </button>
          </div>
        </div>

        {/* TAB 1: NEW 4-STEP BOOKING WIZARD */}
        {activeTab === "new" && (
          <>
            {createdBooking ? (
              <div
                data-testid="booking-qr-ticket"
                className="mx-auto max-w-2xl rounded-3xl border border-emerald-400/35 bg-[#131317] p-6 sm:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                    <div>
                      <p className="font-mono-tech text-[11px] uppercase tracking-wider text-emerald-300">
                        Đặt lịch thành công · Vé QR Check-in
                      </p>
                      <h2 className="font-heading text-2xl font-bold text-[#F4F1EB]">
                        {createdBooking.bookingCode}
                      </h2>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyBookingCode(createdBooking.bookingCode)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-[#F4F1EB] hover:border-[#D84A2E]"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Chép mã</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-12 sm:items-center">
                  <div className="flex flex-col items-center sm:col-span-5">
                    <QrTicketSvg token={createdBooking.qrToken} size={172} />
                    <p className="font-mono-tech mt-2 text-[10px] tracking-wider text-[#9E9A91]">
                      TOKEN: {createdBooking.qrToken}
                    </p>
                  </div>

                  <div className="min-w-0 space-y-3 text-sm sm:col-span-7">
                    <div>
                      <p className="font-mono-tech text-[11px] text-[#9E9A91]">Showroom & Trạm</p>
                      <p className="font-semibold text-[#F4F1EB]">{createdBooking.showroomName}</p>
                      <p className="text-xs text-[#9E9A91]">{createdBooking.showroomAddress}</p>
                      <p className="font-mono-tech mt-0.5 text-xs text-[#EA5A3D]">
                        {createdBooking.stationName}
                      </p>
                    </div>

                    <div>
                      <p className="font-mono-tech text-[11px] text-[#9E9A91]">Thời gian hẹn</p>
                      <p
                        data-testid="booking-confirmed-datetime"
                        className="font-mono-tech font-semibold text-[#F4F1EB]"
                      >
                        {formatBookingDateTimeVi(
                          createdBooking.bookingDate,
                          createdBooking.timeSlot,
                        )}
                      </p>
                    </div>

                    <div>
                      <p className="font-mono-tech mb-1 text-[11px] text-[#9E9A91]">
                        Thiết bị kỹ thuật viên chuẩn bị ({createdBooking.items.length})
                      </p>
                      <ul className="space-y-1 text-xs text-[#F4F1EB]">
                        {createdBooking.items.map((item) => (
                          <li key={item.id} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#D84A2E]" />
                            <span>{item.productName}</span>
                            {item.shareCode && (
                              <span className="font-mono-tech rounded bg-[#C89B6E]/20 px-1.5 py-0.5 text-[10px] text-[#C89B6E]">
                                {item.shareCode}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap gap-3 border-t border-white/10 pt-5">
                  <button
                    type="button"
                    onClick={() => {
                      setLookupCode(createdBooking.bookingCode);
                      setFoundBooking(createdBooking);
                      setActiveTab("lookup");
                    }}
                    className="rounded-xl bg-[#D84A2E] px-4 py-2.5 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
                  >
                    Quản lý / Đổi giờ lịch này
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedBooking(null);
                      setWizardStep(1);
                    }}
                    className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-medium text-[#F4F1EB] hover:border-white/30"
                  >
                    Đặt thêm lịch khác
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* 4-Step Interactive Progress Bar */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {STEP_LABELS.map((item) => {
                    const isCurrent = wizardStep === item.step;
                    const isDone = wizardStep > item.step;
                    return (
                      <button
                        key={item.step}
                        type="button"
                        onClick={() => setWizardStep(item.step)}
                        className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left transition ${
                          isCurrent
                            ? "border-[#D84A2E] bg-[#D84A2E]/15 text-[#F4F1EB]"
                            : isDone
                              ? "border-emerald-400/35 bg-emerald-400/10 text-[#F4F1EB]"
                              : "border-white/10 bg-[#131317] text-[#9E9A91] hover:border-white/25"
                        }`}
                      >
                        <span
                          className={`font-mono-tech flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            isCurrent
                              ? "bg-[#D84A2E] text-[#F4F1EB]"
                              : isDone
                                ? "bg-emerald-500 text-[#0A0A0C]"
                                : "bg-white/10 text-[#9E9A91]"
                          }`}
                        >
                          {isDone ? "✓" : item.step}
                        </span>
                        <span className="min-w-0 truncate text-xs font-semibold">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* STEP 1: SHOWROOM & STATION */}
                {wizardStep === 1 && (
                  <div
                    data-testid="wizard-step-1"
                    className="space-y-6 rounded-3xl border border-white/10 bg-[#131317] p-5 sm:p-7"
                  >
                    <div>
                      <h2 className="font-heading text-lg font-semibold">
                        Bước 1 · Chọn Showroom & Khu vực trải nghiệm
                      </h2>
                      <p className="mt-1 text-xs text-[#9E9A91]">
                        Trạm trải nghiệm được gợi ý tự động theo dòng thiết bị bạn quan tâm.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {showrooms.map((sr) => {
                        const active = sr.id === activeShowroom?.id;
                        return (
                          <button
                            key={sr.id}
                            type="button"
                            data-testid={`showroom-${sr.slug}`}
                            onClick={() => handleSelectShowroom(sr)}
                            className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                              active
                                ? "border-[#D84A2E] bg-[#D84A2E]/10"
                                : "border-white/10 bg-[#0A0A0C]/70 hover:border-white/25"
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono-tech rounded-full border border-white/15 px-2.5 py-0.5 text-[10px] text-[#C89B6E]">
                                  {sr.city}
                                </span>
                                <span className="font-mono-tech text-[11px] text-[#9E9A91]">
                                  {sr.openTime.slice(0, 5)} – {sr.closeTime.slice(0, 5)}
                                </span>
                              </div>
                              <p className="font-heading mt-2.5 text-base font-semibold text-[#F4F1EB]">
                                {sr.name}
                              </p>
                              <p className="mt-1 flex items-start gap-1.5 text-xs text-[#9E9A91]">
                                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D84A2E]" />
                                <span>{sr.address}</span>
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {activeShowroom && (
                      <div className="space-y-3">
                        <p className="font-mono-tech text-xs uppercase tracking-wider text-[#9E9A91]">
                          Chọn trạm tại {activeShowroom.name}
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          {activeShowroom.stations.map((st) => {
                            const active = st.id === activeStation?.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                data-testid={`station-${st.stationType}`}
                                onClick={() => setSelectedStationId(st.id)}
                                className={`rounded-2xl border p-4 text-left transition ${
                                  active
                                    ? "border-[#D84A2E] bg-[#D84A2E]/15"
                                    : "border-white/10 bg-[#0A0A0C]/65 hover:border-white/25"
                                }`}
                              >
                                <p className="font-heading text-sm font-semibold text-[#F4F1EB]">
                                  {st.name}
                                </p>
                                <p className="mt-1 text-xs text-[#9E9A91]">
                                  {getStationTypeLabel(st.stationType)}
                                </p>
                                <p className="font-mono-tech mt-2 text-[11px] text-[#C89B6E]">
                                  Tối đa {st.maxConcurrentGuests} khách / khung giờ
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end border-t border-white/10 pt-4">
                      <button
                        type="button"
                        data-testid="step1-next-btn"
                        onClick={() => setWizardStep(2)}
                        className="rounded-xl bg-[#D84A2E] px-5 py-2.5 text-xs font-semibold text-[#F4F1EB] transition hover:bg-[#EA5A3D]"
                      >
                        Tiếp tục: Chọn thiết bị →
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2: GEAR & 3D CUSTOM BUILD PREFILL */}
                {wizardStep === 2 && (
                  <div
                    data-testid="wizard-step-2"
                    className="space-y-5 rounded-3xl border border-white/10 bg-[#131317] p-5 sm:p-7"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-heading text-lg font-semibold">
                          Bước 2 · Thiết bị & Cấu hình 3D muốn thử
                        </h2>
                        <p className="mt-1 text-xs text-[#9E9A91]">
                          Chọn tối đa 3 thiết bị ({selectedSlugs.length}/3 đã chọn) để kỹ thuật viên bày sẵn trên bàn.
                        </p>
                      </div>
                      <Link
                        href={`/studio-3d/${selectedSlugs[0] || "gearvn-k75-pro"}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#C89B6E]/40 bg-[#C89B6E]/10 px-3.5 py-1.5 text-xs font-medium text-[#F4F1EB] hover:border-[#C89B6E]"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#C89B6E]" />
                        <span>Phối thêm trong Studio 3D</span>
                      </Link>
                    </div>

                    {/* Studio 3D / ?build= / ?codes= Pre-fill Context Banner */}
                    {(savedBuild || parsedCodes.length > 0 || buildParam) && (
                      <div
                        data-testid="prefilled-build-context"
                        className="rounded-2xl border border-[#C89B6E]/40 bg-[#C89B6E]/10 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Wrench className="h-4 w-4 shrink-0 text-[#C89B6E]" />
                            <p className="font-heading text-sm font-semibold text-[#F4F1EB]">
                              Cấu hình build sẽ chuẩn bị
                              {savedBuild?.shareCode
                                ? ` · ${savedBuild.shareCode}`
                                : buildParam
                                  ? ` · ${buildParam}`
                                  : ""}
                            </p>
                          </div>
                        </div>

                        {buildLoadNote && (
                          <p className="mt-1 text-xs text-[#9E9A91]">{buildLoadNote}</p>
                        )}

                        {readableBuildSummary.components.length > 0 ? (
                          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {readableBuildSummary.components.map((comp) => (
                              <li
                                key={`${comp.groupKey}-${comp.componentCode}`}
                                className="rounded-xl border border-[#C89B6E]/25 bg-[#0A0A0C]/75 px-3 py-2 text-xs"
                              >
                                <span className="block text-[10px] text-[#9E9A91]">
                                  {cleanGroupLabel(comp.groupLabel)}
                                </span>
                                <span className="font-medium leading-snug text-[#F4F1EB]">
                                  {comp.componentName}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-xs text-[#9E9A91]">
                            Kỹ thuật viên sẽ chuẩn bị sẵn cấu hình Studio 3D đính kèm lịch hẹn của bạn.
                          </p>
                        )}

                        {(savedBuild?.engravingText || readableBuildSummary.engravingText) && (
                          <p className="mt-2 text-xs text-[#C89B6E]">
                            Khắc laser:{" "}
                            <span className="font-mono-tech font-semibold text-[#F4F1EB]">
                              &ldquo;{savedBuild?.engravingText || readableBuildSummary.engravingText}&rdquo;
                            </span>
                          </p>
                        )}
                      </div>
                    )}

                    {/* Selectable Gear Cards */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {selectableCatalog.map((item) => {
                        const checked = selectedSlugs.includes(item.slug);
                        return (
                          <button
                            key={item.slug}
                            type="button"
                            data-testid={`gear-option-${item.slug}`}
                            aria-pressed={checked}
                            onClick={() => handleToggleGear(item.slug)}
                            className={`flex items-start gap-3.5 rounded-2xl border p-3.5 text-left transition ${
                              checked
                                ? "border-[#D84A2E] bg-[#D84A2E]/15 ring-1 ring-[#D84A2E]/40"
                                : "border-white/10 bg-[#0A0A0C]/70 hover:border-white/25"
                            }`}
                          >
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="h-14 w-14 shrink-0 rounded-xl object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-heading text-sm font-semibold leading-snug text-[#F4F1EB]">
                                  {item.name}
                                </p>
                                <span
                                  className={`font-mono-tech shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                    checked
                                      ? "bg-[#D84A2E] text-[#F4F1EB]"
                                      : "bg-white/10 text-[#9E9A91]"
                                  }`}
                                >
                                  {checked ? "Đã chọn" : "+ Thêm"}
                                </span>
                              </div>
                              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#9E9A91]">
                                {item.shortSpec}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                      <button
                        type="button"
                        onClick={() => setWizardStep(1)}
                        className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-medium text-[#F4F1EB] hover:border-white/30"
                      >
                        ← Quay lại
                      </button>
                      <button
                        type="button"
                        data-testid="step2-next-btn"
                        disabled={selectedSlugs.length === 0}
                        onClick={() => setWizardStep(3)}
                        className="rounded-xl bg-[#D84A2E] px-5 py-2.5 text-xs font-semibold text-[#F4F1EB] transition hover:bg-[#EA5A3D] disabled:opacity-45"
                      >
                        Tiếp tục: Chọn ngày & giờ →
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 3: DATE & REALTIME TIME SLOTS */}
                {wizardStep === 3 && (
                  <div
                    data-testid="wizard-step-3"
                    className="space-y-5 rounded-3xl border border-white/10 bg-[#131317] p-5 sm:p-7"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-heading text-lg font-semibold">
                          Bước 3 · Chọn Ngày & Khung giờ trải nghiệm
                        </h2>
                        <p className="mt-1 text-xs text-[#9E9A91]">
                          {activeShowroom?.name} · {activeStation?.name}
                        </p>
                      </div>
                      {isOfflineAvailability && (
                        <span className="font-mono-tech rounded-full border border-[#C89B6E]/40 bg-[#C89B6E]/10 px-3 py-0.5 text-[10px] text-[#C89B6E]">
                          Slot mẫu offline
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-end gap-3">
                      <div>
                        <label
                          htmlFor="booking-date-input"
                          className="font-mono-tech mb-1.5 block text-[11px] text-[#9E9A91]"
                        >
                          Ngày đến Showroom
                        </label>
                        <input
                          id="booking-date-input"
                          data-testid="booking-date-input"
                          type="date"
                          min={todayVn}
                          max={maxDateVn}
                          value={bookingDate}
                          onChange={(e) => setBookingDate(e.target.value)}
                          className="font-mono-tech rounded-xl border border-white/15 bg-[#0A0A0C] px-3.5 py-2 text-xs text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {[
                          { label: "Hôm nay", value: todayVn },
                          { label: "Ngày mai", value: tomorrowVn },
                          { label: "+2 ngày", value: getVietnamDateIso(2) },
                        ].map((d) => (
                          <button
                            key={d.value}
                            type="button"
                            onClick={() => setBookingDate(d.value)}
                            className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                              bookingDate === d.value
                                ? "border-[#D84A2E] bg-[#D84A2E]/15 text-[#F4F1EB]"
                                : "border-white/10 bg-[#0A0A0C] text-[#9E9A91] hover:text-[#F4F1EB]"
                            }`}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {isLoadingSlots ? (
                      <div className="py-8 text-center text-xs text-[#9E9A91]">
                        Đang kiểm tra chỗ trống tại trạm…
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {(availability?.slots ?? []).map((slot) => {
                          const disabled = slot.isBlocked || slot.availableSpots <= 0;
                          const selected = !disabled && selectedTimeSlot === slot.timeSlot;
                          return (
                            <button
                              key={slot.timeSlot}
                              type="button"
                              data-testid={`slot-${slot.timeSlot}`}
                              disabled={disabled}
                              onClick={() => setSelectedTimeSlot(slot.timeSlot)}
                              className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-left transition ${
                                selected
                                  ? "border-[#D84A2E] bg-[#D84A2E]/15"
                                  : disabled
                                    ? "cursor-not-allowed border-white/5 bg-[#0A0A0C]/40 opacity-55"
                                    : "border-white/10 bg-[#0A0A0C]/75 hover:border-white/30"
                              }`}
                            >
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5 text-[#D84A2E]" />
                                  <span className="font-mono-tech text-sm font-bold text-[#F4F1EB]">
                                    {slot.timeSlot}
                                  </span>
                                </div>
                                <p className="mt-1 text-[11px] text-[#9E9A91]">
                                  {slot.isBlocked
                                    ? slot.blockReason || "Khung giờ tạm khóa"
                                    : slot.availableSpots <= 0
                                      ? "Đã kín chỗ"
                                      : `Còn ${slot.availableSpots} suất trống`}
                                </p>
                              </div>

                              <span
                                className={`font-mono-tech rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  slot.isBlocked
                                    ? "bg-white/10 text-[#9E9A91]"
                                    : slot.status === "FULL"
                                      ? "bg-red-500/20 text-red-300"
                                      : slot.status === "LIMITED"
                                        ? "bg-amber-400/20 text-amber-200"
                                        : "bg-emerald-400/15 text-emerald-300"
                                }`}
                              >
                                {slot.isBlocked
                                  ? "BLOCKED"
                                  : slot.status === "FULL"
                                    ? "FULL"
                                    : slot.status === "LIMITED"
                                      ? "SẮP ĐẦY"
                                      : "CÒN CHỖ"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                      <button
                        type="button"
                        onClick={() => setWizardStep(2)}
                        className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-medium text-[#F4F1EB] hover:border-white/30"
                      >
                        ← Quay lại
                      </button>
                      <button
                        type="button"
                        data-testid="step3-next-btn"
                        disabled={!selectedTimeSlot}
                        onClick={() => setWizardStep(4)}
                        className="rounded-xl bg-[#D84A2E] px-5 py-2.5 text-xs font-semibold text-[#F4F1EB] transition hover:bg-[#EA5A3D] disabled:opacity-45"
                      >
                        Tiếp tục: Thông tin & Xác nhận →
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 4: GUEST DETAILS & SUBMIT */}
                {wizardStep === 4 && (
                  <form
                    data-testid="wizard-step-4"
                    onSubmit={(e) => void handleSubmitBooking(e)}
                    className="grid grid-cols-1 gap-6 lg:grid-cols-12"
                  >
                    <div className="min-w-0 space-y-4 rounded-3xl border border-white/10 bg-[#131317] p-5 sm:p-7 lg:col-span-7">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="font-heading text-lg font-semibold">
                          Bước 4 · Thông tin khách hàng & Yêu cầu setup
                        </h2>
                        {!user && (
                          <button
                            type="button"
                            onClick={() => openAuthModal("login")}
                            className="font-mono-tech text-xs text-[#EA5A3D] underline-offset-4 hover:underline"
                          >
                            Đăng nhập để điền nhanh
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="guest-name"
                            className="font-mono-tech mb-1.5 block text-[11px] text-[#9E9A91]"
                          >
                            Họ tên khách *
                          </label>
                          <input
                            id="guest-name"
                            required
                            value={guestName}
                            onChange={(e) => setGuestName(e.target.value)}
                            placeholder="Nguyễn Văn A"
                            className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="guest-phone"
                            className="font-mono-tech mb-1.5 block text-[11px] text-[#9E9A91]"
                          >
                            Số điện thoại *
                          </label>
                          <input
                            id="guest-phone"
                            required
                            value={guestPhone}
                            onChange={(e) => setGuestPhone(e.target.value)}
                            placeholder="0901234567"
                            className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="guest-email"
                          className="font-mono-tech mb-1.5 block text-[11px] text-[#9E9A91]"
                        >
                          Email (nhận mã vé QR & đổi lịch)
                        </label>
                        <input
                          id="guest-email"
                          type="email"
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                          placeholder="khachhang@email.vn"
                          className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="setup-notes"
                          className="font-mono-tech mb-1.5 block text-[11px] text-[#9E9A91]"
                        >
                          Ghi chú chuẩn bị bàn test (tối đa 500 ký tự)
                        </label>
                        <textarea
                          id="setup-notes"
                          rows={3}
                          maxLength={500}
                          value={setupNotes}
                          onChange={(e) => setSetupNotes(e.target.value)}
                          placeholder="Ví dụ: Nhờ chuẩn bị thêm switch Oil King & kê tay gỗ óc chó..."
                          className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3.5 py-2.5 text-sm text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                        />
                      </div>

                      {submitError && (
                        <div className="space-y-2 rounded-2xl border border-[#D84A2E]/60 bg-[#D84A2E]/15 p-3.5 text-xs text-[#F4F1EB]">
                          <p>{submitError}</p>
                          {suggestedSlots.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <span className="font-mono-tech text-[11px] text-[#C89B6E]">
                                Giờ gợi ý trống:
                              </span>
                              {suggestedSlots.map((slot) => (
                                <button
                                  key={slot}
                                  type="button"
                                  onClick={() => {
                                    setSelectedTimeSlot(slot);
                                    setSubmitError(null);
                                  }}
                                  className="font-mono-tech rounded-full border border-[#D84A2E] bg-[#0A0A0C] px-3 py-1 text-[11px] font-semibold text-[#F4F1EB] hover:bg-[#D84A2E]"
                                >
                                  Chọn {slot}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                        <button
                          type="button"
                          onClick={() => setWizardStep(3)}
                          className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-medium text-[#F4F1EB] hover:border-white/30"
                        >
                          ← Đổi giờ khác
                        </button>
                        <button
                          type="submit"
                          data-testid="submit-booking-btn"
                          disabled={isSubmitting}
                          className="rounded-xl bg-[#D84A2E] px-6 py-2.5 text-xs font-semibold text-[#F4F1EB] transition hover:bg-[#EA5A3D] disabled:opacity-50"
                        >
                          {isSubmitting ? "Đang giữ suất..." : "Xác nhận Đặt lịch & Nhận QR"}
                        </button>
                      </div>
                    </div>

                    {/* Booking Summary Card */}
                    <div className="min-w-0 space-y-4 rounded-3xl border border-white/15 bg-[#131317] p-5 sm:p-6 lg:col-span-5">
                      <h3 className="font-heading text-base font-semibold">
                        Tóm tắt Lịch hẹn Showroom
                      </h3>
                      <div className="space-y-3 border-y border-white/10 py-4 text-xs">
                        <div>
                          <p className="font-mono-tech text-[10px] uppercase text-[#9E9A91]">
                            Địa điểm & Trạm
                          </p>
                          <p className="mt-0.5 font-semibold text-[#F4F1EB]">
                            {activeShowroom?.name}
                          </p>
                          <p className="text-[#EA5A3D]">{activeStation?.name}</p>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#9E9A91]">Thời gian</span>
                          <span className="font-mono-tech font-semibold text-[#F4F1EB]">
                            {formatBookingDateTimeVi(bookingDate, selectedTimeSlot)}
                          </span>
                        </div>
                        <div>
                          <p className="mb-1.5 text-[#9E9A91]">
                            Thiết bị chuẩn bị ({selectedSlugs.length})
                          </p>
                          <ul className="space-y-1">
                            {selectedSlugs.map((slug) => {
                              const g = selectableCatalog.find((x) => x.slug === slug);
                              return (
                                <li key={slug} className="font-medium text-[#F4F1EB]">
                                  · {g?.name || slug}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                        {readableBuildSummary.components.length > 0 && (
                          <div className="rounded-xl border border-[#C89B6E]/35 bg-[#C89B6E]/10 p-3">
                            <p className="font-heading text-xs font-semibold text-[#F4F1EB]">
                              Cấu hình build sẽ chuẩn bị
                              {savedBuild?.shareCode ? ` (${savedBuild.shareCode})` : ""}
                            </p>
                            <ul className="mt-1.5 space-y-1 text-[11px]">
                              {readableBuildSummary.components.map((comp) => (
                                <li key={`${comp.groupKey}-${comp.componentCode}`} className="text-[#F4F1EB]/90">
                                  <span className="text-[#9E9A91]">{cleanGroupLabel(comp.groupLabel)}: </span>
                                  <span>{comp.componentName}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#9E9A91]">
                        Miễn phí trải nghiệm 100%. Hỗ trợ đổi giờ hoặc hủy miễn phí trước giờ hẹn ít nhất 2 tiếng.
                      </p>
                    </div>
                  </form>
                )}
              </div>
            )}
          </>
        )}

        {/* TAB 2: LOOKUP / RESCHEDULE / CANCEL */}
        {activeTab === "lookup" && (
          <div data-testid="booking-lookup-panel" className="space-y-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleLookupBooking();
              }}
              className="rounded-3xl border border-white/10 bg-[#131317] p-5 sm:p-7"
            >
              <div className="mb-4 flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-[#D84A2E]" />
                <h2 className="font-heading text-lg font-semibold">
                  Tra cứu & Quản lý Lịch hẹn Showroom
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="lookup-code"
                    className="font-mono-tech mb-1 block text-[11px] text-[#9E9A91]"
                  >
                    Mã lịch hẹn *
                  </label>
                  <input
                    id="lookup-code"
                    data-testid="lookup-booking-code"
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                    placeholder="BK-XXXXXX"
                    className="font-mono-tech w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lookup-phone"
                    className="font-mono-tech mb-1 block text-[11px] text-[#9E9A91]"
                  >
                    Số điện thoại (khách vãng lai)
                  </label>
                  <input
                    id="lookup-phone"
                    value={lookupPhone}
                    onChange={(e) => setLookupPhone(e.target.value)}
                    placeholder="0901234567"
                    className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lookup-email"
                    className="font-mono-tech mb-1 block text-[11px] text-[#9E9A91]"
                  >
                    Email đặt lịch
                  </label>
                  <input
                    id="lookup-email"
                    type="email"
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                    placeholder="email@cuaban.vn"
                    className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB] focus:border-[#D84A2E] focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    data-testid="lookup-submit-btn"
                    disabled={isLookingUp}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D] disabled:opacity-50"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>{isLookingUp ? "Đang tìm..." : "Tra cứu"}</span>
                  </button>
                </div>
              </div>

              {lookupError && (
                <p className="mt-3 rounded-xl border border-[#D84A2E]/50 bg-[#D84A2E]/15 px-3 py-2 text-xs text-[#F4F1EB]">
                  {lookupError}
                </p>
              )}
            </form>

            {foundBooking && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded-3xl border border-white/10 bg-[#131317] p-6 lg:col-span-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-lg font-bold text-[#F4F1EB]">
                      {foundBooking.bookingCode}
                    </span>
                    <span className="font-mono-tech rounded-full bg-[#D84A2E]/20 px-3 py-0.5 text-[11px] text-[#EA5A3D]">
                      {foundBooking.status}
                    </span>
                  </div>
                  <div className="mt-4 flex justify-center">
                    <QrTicketSvg token={foundBooking.qrToken} size={156} />
                  </div>
                  <div className="mt-4 space-y-1.5 text-xs">
                    <p className="font-semibold text-[#F4F1EB]">{foundBooking.showroomName}</p>
                    <p className="text-[#9E9A91]">{foundBooking.stationName}</p>
                    <p className="font-mono-tech text-[#C89B6E]">
                      {formatBookingDateTimeVi(foundBooking.bookingDate, foundBooking.timeSlot)}
                    </p>
                  </div>
                </div>

                <div className="space-y-4 rounded-3xl border border-white/10 bg-[#131317] p-6 lg:col-span-7">
                  <h3 className="font-heading text-base font-semibold">
                    Đổi khung giờ hoặc Hủy lịch hẹn
                  </h3>
                  <p className="text-xs text-[#9E9A91]">
                    Lưu ý: Hệ thống chỉ cho phép đổi giờ hoặc hủy trước giờ hẹn tối thiểu 2 tiếng.
                  </p>

                  {manageFeedback && (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                        manageFeedback.type === "success"
                          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                          : "border-[#D84A2E]/60 bg-[#D84A2E]/15 text-[#F4F1EB]"
                      }`}
                    >
                      {manageFeedback.text}
                    </div>
                  )}

                  {/* Reschedule Section */}
                  <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0A0A0C]/70 p-4">
                    <p className="font-heading text-xs font-semibold text-[#F4F1EB]">
                      Đổi ngày / khung giờ mới
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="date"
                        min={todayVn}
                        max={maxDateVn}
                        value={rescheduleDate}
                        onChange={(e) => setRescheduleDate(e.target.value)}
                        className="font-mono-tech rounded-xl border border-white/15 bg-[#131317] px-3 py-2 text-xs text-[#F4F1EB]"
                      />
                      <select
                        value={rescheduleTimeSlot}
                        onChange={(e) => setRescheduleTimeSlot(e.target.value)}
                        className="font-mono-tech rounded-xl border border-white/15 bg-[#131317] px-3 py-2 text-xs text-[#F4F1EB]"
                      >
                        {(rescheduleAvailability?.slots ?? []).map((s) => (
                          <option
                            key={s.timeSlot}
                            value={s.timeSlot}
                            disabled={s.isBlocked || s.availableSpots <= 0}
                          >
                            {s.timeSlot} (
                            {s.isBlocked
                              ? "Khóa"
                              : s.availableSpots <= 0
                                ? "Đầy"
                                : `Còn ${s.availableSpots}`}
                            )
                          </option>
                        ))}
                      </select>
                    </div>

                    {rescheduleSuggestions.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {rescheduleSuggestions.map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setRescheduleTimeSlot(slot)}
                            className="font-mono-tech rounded-full border border-[#D84A2E] px-2.5 py-0.5 text-[11px]"
                          >
                            Gợi ý: {slot}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={isManaging}
                      onClick={() => void handleReschedule()}
                      className="rounded-xl bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D] disabled:opacity-50"
                    >
                      Xác nhận Đổi giờ
                    </button>
                  </div>

                  {/* Cancel Section */}
                  <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0A0A0C]/70 p-4">
                    <p className="font-heading text-xs font-semibold text-red-300">
                      Hủy lịch hẹn
                    </p>
                    <input
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Lý do hủy (không bắt buộc)..."
                      className="w-full rounded-xl border border-white/15 bg-[#131317] px-3 py-2 text-xs text-[#F4F1EB]"
                    />
                    <button
                      type="button"
                      disabled={isManaging || foundBooking.status === "CANCELLED"}
                      onClick={() => void handleCancelBooking()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/50 bg-red-500/15 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/25 disabled:opacity-45"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Hủy lịch hẹn này</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
