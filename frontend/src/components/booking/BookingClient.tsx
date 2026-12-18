"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  Wrench,
  XCircle,
} from "lucide-react";
import { BookingTicketSummary } from "@/components/booking/BookingTicketSummary";
import { QrTicketSvg } from "@/components/booking/QrTicketSvg";
import { ShowroomLandmarkSvg } from "@/components/booking/ShowroomLandmarkSvg";
import {
  type ExperienceProductOption,
  generateOfflineAvailability,
  getVietnamDateIso,
  isValidUuid,
  OFFLINE_EXPERIENCE_PRODUCTS,
  OFFLINE_SHOWROOMS,
  pickPreferredStation,
} from "@/components/booking/offline-showrooms";
import { ErrorBanner, StatusBadge } from "@/components/ui/SurfaceStates";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  cleanGroupLabel,
  resolveReadableBuildComponents,
} from "@/lib/custom-build-display";
import {
  formatBookingDateTimeVi,
  formatBookingDateVi,
  getFallbackProductImage,
} from "@/lib/format";
import { getBookingStatusInfo } from "@/lib/status-labels";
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
import styles from "./BookingPage.module.css";

type BookingTabMode = "new" | "lookup";
type WizardStep = 1 | 2 | 3 | 4;

interface SelectableGearItem extends ExperienceProductOption {
  productId?: string | null;
}

interface BookingFormErrors {
  guestName?: string;
  guestPhone?: string;
  guestEmail?: string;
}

const STEP_LABELS: { step: WizardStep; label: string }[] = [
  { step: 1, label: "Showroom" },
  { step: 2, label: "Thiết bị" },
  { step: 3, label: "Ngày & giờ" },
  { step: 4, label: "Xác nhận" },
];

const STATION_PRESENTATION: Record<
  string,
  { title: string; subtitle: string; image: string; order: number }
> = {
  ACOUSTIC_ROOM: {
    title: "Tai nghe",
    subtitle: "Phòng nghe Hi-Fi · DAC/AMP",
    image: "/images/products/gearvn-arc-01/01-profile.webp",
    order: 0,
  },
  MOUSE_ARENA: {
    title: "Chuột",
    subtitle: "Cảm biến 8.000 Hz · Lót chuột",
    image: "/images/products/gearvn-m1-pro/01-carbon.webp",
    order: 1,
  },
  KEYBOARD_LAB: {
    title: "Bàn phím",
    subtitle: "Phím cơ CNC · 40+ mẫu switch",
    image: "/images/products/gearvn-k75-pro/01-obsidian.webp",
    order: 2,
  },
};

function getStationPresentation(stationType: string, fallbackName: string) {
  const key = stationType.toUpperCase();
  return (
    STATION_PRESENTATION[key] ?? {
      title: fallbackName || "Trải nghiệm",
      subtitle: "Khu vực trải nghiệm cùng kỹ thuật viên",
      image: "/images/products/gearvn-k75-pro/01-obsidian.webp",
      order: 99,
    }
  );
}

function extractShowroomDistrict(sr: ShowroomDto): string {
  const paren = /\(([^)]+)\)/.exec(sr.name);
  if (paren?.[1]) return paren[1].trim();
  const parts = sr.address.split(",").map((s) => s.trim());
  if (parts.length >= 2) return parts[parts.length - 2];
  return sr.city;
}

function formatShowroomStreet(sr: ShowroomDto): string {
  // Trim trailing city & repeated district already shown in the subtitle line
  const district = extractShowroomDistrict(sr);
  let street = sr.address
    .replace(new RegExp(`,\\s*${sr.city.replace(".", "\\.")}$`, "i"), "")
    .trim();
  if (district) {
    street = street
      .replace(new RegExp(`,\\s*(?:Quận\\s+)?${district.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), "")
      .trim();
  }
  return street;
}

function formatSlotRange(startSlot: string, durationMin = 90): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(startSlot.trim());
  if (!match) return startSlot;
  const startTotal = Number(match[1]) * 60 + Number(match[2]);
  const endTotal = startTotal + Math.max(30, durationMin);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(startTotal / 60))}:${pad(startTotal % 60)} – ${pad(Math.floor(endTotal / 60) % 24)}:${pad(endTotal % 60)}`;
}

function getDateChipMeta(isoDate: string, offsetIndex: number): {
  weekdayLabel: string;
  shortDate: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return { weekdayLabel: "", shortDate: isoDate };
  const shortDate = `${match[3]}/${match[2]}`;
  if (offsetIndex === 0) return { weekdayLabel: "Hôm nay", shortDate };
  if (offsetIndex === 1) return { weekdayLabel: "Ngày mai", shortDate };
  const utcDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const days = ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
  return { weekdayLabel: days[utcDate.getUTCDay()], shortDate };
}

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
  const [mobileSummaryExpanded, setMobileSummaryExpanded] = useState(false);

  const bookingTopRef = useRef<HTMLDivElement | null>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);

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

  // Step 3: Date & Slots (Vietnam timezone, full 30-day backend range)
  const todayVn = useMemo(() => getVietnamDateIso(0), []);
  const tomorrowVn = useMemo(() => getVietnamDateIso(1), []);
  const maxDateVn = useMemo(() => getVietnamDateIso(30), []);
  const quickDateChips = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const iso = getVietnamDateIso(i);
        return { iso, ...getDateChipMeta(iso, i) };
      }),
    [],
  );

  const [bookingDate, setBookingDate] = useState<string>(tomorrowVn);
  const [availability, setAvailability] = useState<StationAvailabilityResponse | null>(null);
  const [isOfflineAvailability, setIsOfflineAvailability] = useState(false);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>("14:00");
  const [suggestedSlots, setSuggestedSlots] = useState<string[]>([]);

  // Step 4: Guest details & Ticket confirmation
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [setupNotes, setSetupNotes] = useState("");
  const [formErrors, setFormErrors] = useState<BookingFormErrors>({});

  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const guestNameRef = useRef<HTMLInputElement | null>(null);
  const guestPhoneRef = useRef<HTMLInputElement | null>(null);
  const guestEmailRef = useRef<HTMLInputElement | null>(null);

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

  // Scroll smoothly to top of Booking area (offset below sticky 64px Header) on step change
  const goToStep = useCallback((target: WizardStep) => {
    setWizardStep(target);
    setMobileSummaryExpanded(false);
    if (typeof window !== "undefined" && bookingTopRef.current) {
      const top =
        bookingTopRef.current.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({
        top: Math.max(0, top),
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    }
    requestAnimationFrame(() => {
      stepHeadingRef.current?.focus({ preventScroll: true });
    });
  }, []);

  // Pre-fill authenticated user details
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
          "/api/products?pageSize=24",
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
                  : p.categorySlug === "chuot-gaming" || p.categorySlug === "lot-chuot"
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
            // Fallback catalog labels handle mapping smoothly
          }
        } catch {
          if (active) {
            setBuildLoadNote(
              `Đang giữ mã tham chiếu ${buildParam}. Kỹ thuật viên sẽ đối chiếu đầy đủ linh kiện khi bạn đến Showroom.`,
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
          // Fallback catalog labels handle mapping smoothly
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

  const orderedStations = useMemo(() => {
    if (!activeShowroom) return [];
    return [...activeShowroom.stations].sort(
      (a, b) =>
        getStationPresentation(a.stationType, a.name).order -
        getStationPresentation(b.stationType, b.name).order,
    );
  }, [activeShowroom]);

  const activeStation = useMemo(
    () =>
      activeShowroom?.stations.find((st) => st.id === selectedStationId) ??
      orderedStations[0] ??
      activeShowroom?.stations[0],
    [activeShowroom, orderedStations, selectedStationId],
  );

  // Prioritize devices matching selected station at top without dropping any valid device
  const prioritizedCatalog = useMemo(() => {
    if (!activeStation) return selectableCatalog;
    const target = activeStation.stationType.toUpperCase();
    return [...selectableCatalog].sort((a, b) => {
      const aMatch = a.stationType.toUpperCase() === target ? 1 : 0;
      const bMatch = b.stationType.toUpperCase() === target ? 1 : 0;
      return bMatch - aMatch;
    });
  }, [activeStation, selectableCatalog]);

  const activeStationInfo = useMemo(
    () =>
      activeStation
        ? getStationPresentation(activeStation.stationType, activeStation.name)
        : null,
    [activeStation],
  );

  const findStationInfoByBooking = useCallback(
    (booking: BookingDto) => {
      const sr = showrooms.find((s) => s.id === booking.showroomId);
      const st = sr?.stations.find((x) => x.id === booking.stationId);
      if (st) return getStationPresentation(st.stationType, booking.stationName || st.name);
      const lower = (booking.stationName || "").toLowerCase();
      const guessed = lower.includes("keyboard")
        ? "KEYBOARD_LAB"
        : lower.includes("mouse")
          ? "MOUSE_ARENA"
          : lower.includes("acoustic")
            ? "ACOUSTIC_ROOM"
            : "";
      return getStationPresentation(guessed, booking.stationName);
    },
    [showrooms],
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
        } else {
          setSelectedTimeSlot("");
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
        } else {
          setSelectedTimeSlot("");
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

  // Load availability when rescheduling inside Lookup panel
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

  const validateGuestForm = useCallback((): boolean => {
    const next: BookingFormErrors = {};
    const nameTrim = guestName.trim();
    const phoneDigits = guestPhone.replace(/[\s.-]/g, "");
    const emailTrim = guestEmail.trim();

    if (nameTrim.length < 2) {
      next.guestName = "Vui lòng nhập họ tên đầy đủ.";
    }
    if (!/^(\+?84|0)\d{8,10}$/.test(phoneDigits)) {
      next.guestPhone = "Số điện thoại chưa đúng định dạng (ví dụ: 0901234567).";
    }
    if (emailTrim && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      next.guestEmail = "Địa chỉ email chưa đúng định dạng.";
    }

    setFormErrors(next);
    if (next.guestName) {
      guestNameRef.current?.focus();
      return false;
    }
    if (next.guestPhone) {
      guestPhoneRef.current?.focus();
      return false;
    }
    if (next.guestEmail) {
      guestEmailRef.current?.focus();
      return false;
    }
    return true;
  }, [guestEmail, guestName, guestPhone]);

  const submitBookingCore = useCallback(async () => {
    if (submitLockRef.current || !activeShowroom || !activeStation) return;

    if (!validateGuestForm()) {
      return;
    }
    if (selectedSlugs.length === 0) {
      setSubmitError("Vui lòng chọn ít nhất 1 thiết bị để kỹ thuật viên chuẩn bị.");
      return;
    }
    if (!selectedTimeSlot) {
      setSubmitError("Vui lòng chọn khung giờ còn trống trước khi xác nhận.");
      goToStep(3);
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    setSuggestedSlots([]);

    try {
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
            // Do not block booking if saving configuration fails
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

      const created = await apiFetch<BookingDto>("/api/bookings", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setCreatedBooking(created);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const data = err.payload as { error?: string; suggestedSlots?: string[] } | undefined;
        setSubmitError(
          data?.error ||
            "Khung giờ này vừa kín chỗ. Vui lòng chọn khung giờ trống gợi ý bên dưới.",
        );
        if (Array.isArray(data?.suggestedSlots)) {
          setSuggestedSlots(data.suggestedSlots);
        }
      } else {
        const msg = err instanceof Error ? err.message : "Không thể tạo lịch hẹn lúc này.";
        setSubmitError(
          msg.includes("fetch") || msg.includes("Failed")
            ? "Hệ thống đặt lịch đang tạm bận. Thông tin bạn nhập vẫn được giữ nguyên — vui lòng thử lại."
            : msg,
        );
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }, [
    activeShowroom,
    activeStation,
    bookingDate,
    buildParam,
    goToStep,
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
    validateGuestForm,
    variantParam,
  ]);

  const handleSubmitBooking = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      await submitBookingCore();
    },
    [submitBookingCore],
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
            ? "Hệ thống tra cứu đang tạm bận. Vui lòng kiểm tra kết nối và thử lại."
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
    if (!foundBooking || isManaging) return;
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
          text: data?.error || "Khung giờ mới đã kín chỗ.",
        });
      } else {
        setManageFeedback({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "Không thể đổi giờ lịch hẹn (lịch cần đổi trước giờ hẹn ít nhất 2 tiếng).",
        });
      }
    } finally {
      setIsManaging(false);
    }
  }, [foundBooking, isManaging, lookupEmail, lookupPhone, rescheduleDate, rescheduleTimeSlot]);

  const handleCancelBooking = useCallback(async () => {
    if (!foundBooking || isManaging) return;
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
  }, [cancelReason, foundBooking, isManaging, lookupEmail, lookupPhone]);

  const handleCopyBookingCode = useCallback(async (code: string) => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }, []);

  // Derived display values for Booking Summary (single source of truth, zero duplicate state)
  const slotDurationMin = activeShowroom?.slotDurationMin || 90;
  const activeShowroomDistrict = activeShowroom
    ? extractShowroomDistrict(activeShowroom)
    : "";
  const showroomSummaryLabel = activeShowroom
    ? `${activeShowroom.city} · ${activeShowroomDistrict}`
    : "";

  const selectedGearNames = useMemo(
    () =>
      selectedSlugs.map((slug) => {
        const g = selectableCatalog.find((x) => x.slug === slug);
        return g?.name || slug;
      }),
    [selectableCatalog, selectedSlugs],
  );

  const formattedSummaryDateTime = useMemo(() => {
    if (!selectedTimeSlot || !bookingDate) return null;
    return `${formatSlotRange(selectedTimeSlot, slotDurationMin)} · ${formatBookingDateVi(bookingDate)}`;
  }, [bookingDate, selectedTimeSlot, slotDurationMin]);

  const isSelectedDateInQuickChips = quickDateChips.some((c) => c.iso === bookingDate);
  const allSlotsUnavailable =
    !isLoadingSlots &&
    (availability?.slots?.length ?? 0) > 0 &&
    (availability?.slots ?? []).every((s) => s.isBlocked || s.availableSpots <= 0);

  const canProceedCurrentStep = useMemo(() => {
    if (wizardStep === 1) return Boolean(activeShowroom && activeStation);
    if (wizardStep === 2) return selectedSlugs.length > 0;
    if (wizardStep === 3) return Boolean(selectedTimeSlot) && !allSlotsUnavailable;
    return !isSubmitting;
  }, [
    activeShowroom,
    activeStation,
    allSlotsUnavailable,
    isSubmitting,
    selectedSlugs.length,
    selectedTimeSlot,
    wizardStep,
  ]);

  const handleSummaryPrimaryAction = useCallback(() => {
    if (wizardStep === 1) {
      goToStep(2);
    } else if (wizardStep === 2) {
      if (selectedSlugs.length > 0) goToStep(3);
    } else if (wizardStep === 3) {
      if (selectedTimeSlot) goToStep(4);
    } else {
      void submitBookingCore();
    }
  }, [goToStep, selectedSlugs.length, selectedTimeSlot, submitBookingCore, wizardStep]);

  const createdStationInfo = createdBooking
    ? findStationInfoByBooking(createdBooking)
    : null;
  const foundStationInfo = foundBooking ? findStationInfoByBooking(foundBooking) : null;

  return (
    <div ref={bookingTopRef} className={styles.page}>
      <div className={styles.wrap}>
        {/* Compact Demo-Style Intro Header (replaces heavy Hero banner) */}
        <div className={styles.intro}>
          <div>
            <h1 className={styles.introTitle}>Đặt lịch trải nghiệm</h1>
            {isOfflineShowrooms && (
              <p className="mt-1.5 inline-flex items-center rounded-md border border-amber-700/20 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-[#8A4F00]">
                Đang hiển thị lịch tham khảo khi kết nối máy chủ tạm gián đoạn.
              </p>
            )}
          </div>

          <div className={styles.introRight}>
            <div className={styles.metaRow}>
              <span className={`${styles.metaItem} ${styles.metaItemFree}`}>
                <Gift className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                <span>Miễn phí</span>
              </span>
              <span className={`${styles.metaItem} ${styles.metaDivider}`}>
                <Clock className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                <span>{slotDurationMin} phút / lượt</span>
              </span>
              <span
                className={`${styles.metaItem} ${styles.metaDivider} ${styles.metaHideMobile}`}
              >
                <ShieldCheck className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                <span>Không cần mua hàng</span>
              </span>
            </div>

            {activeTab === "new" ? (
              <button
                type="button"
                data-testid="booking-tab-lookup"
                onClick={() => setActiveTab("lookup")}
                className={styles.lookupTrigger}
              >
                <Ticket className="h-4 w-4 text-[#BB4024]" aria-hidden="true" />
                <span>Tra cứu lịch hẹn</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="booking-tab-new"
                onClick={() => setActiveTab("new")}
                className={`${styles.lookupTrigger} ${styles.lookupTriggerActive}`}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Đặt lịch mới</span>
              </button>
            )}
          </div>
        </div>

        {/* ================================================================
            TAB 1: 4-STEP BOOKING WIZARD + STICKY TICKET SUMMARY
           ================================================================ */}
        {activeTab === "new" && (
          <>
            {createdBooking ? (
              <div
                data-testid="booking-qr-ticket"
                className="mx-auto max-w-2xl overflow-hidden rounded-[18px] border border-[#E1DDD6] bg-white shadow-[0_8px_25px_rgba(49,37,22,0.06)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DEDBD5] px-6 py-5 sm:px-7">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#186244]">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#186244]">
                        Đặt lịch thành công · Vé QR Check-in
                      </p>
                      <h2 className="font-heading text-2xl font-bold text-[#1A1917]">
                        {createdBooking.bookingCode}
                      </h2>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyBookingCode(createdBooking.bookingCode)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#DEDBD5] bg-[#F7F6F3] px-3.5 py-1.5 text-xs font-semibold text-[#1A1917] transition-colors hover:border-[#BB4024] hover:text-[#BB4024]"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#186244]" />
                        <span>Đã sao chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Chép mã</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-6 px-6 py-6 sm:grid-cols-12 sm:items-center sm:px-7">
                  <div className="flex flex-col items-center sm:col-span-5">
                    <div className="rounded-2xl border border-[#DEDBD5] bg-[#F7F6F3] p-2">
                      <QrTicketSvg token={createdBooking.qrToken} size={168} />
                    </div>
                    <p className="font-mono-tech mt-2 text-[11px] text-[#69655F]">
                      Token: {createdBooking.qrToken}
                    </p>
                  </div>

                  <div className="min-w-0 space-y-3.5 text-sm sm:col-span-7">
                    <div>
                      <p className="text-xs text-[#69655F]">Showroom &amp; Trạm trải nghiệm</p>
                      <p className="font-semibold text-[#1A1917]">{createdBooking.showroomName}</p>
                      <p className="text-xs text-[#69655F]">{createdBooking.showroomAddress}</p>
                      <p className="mt-0.5 text-xs font-semibold text-[#BB4024]">
                        Trạm {createdStationInfo?.title} · {createdBooking.stationName}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-[#69655F]">Thời gian hẹn</p>
                      <p
                        data-testid="booking-confirmed-datetime"
                        className="font-mono-tech font-semibold text-[#1A1917]"
                      >
                        {formatBookingDateTimeVi(
                          createdBooking.bookingDate,
                          createdBooking.timeSlot,
                        )}
                      </p>
                    </div>

                    <div>
                      <p className="mb-1 text-xs text-[#69655F]">
                        Thiết bị kỹ thuật viên chuẩn bị ({createdBooking.items.length})
                      </p>
                      <ul className="space-y-1 text-xs text-[#1A1917]">
                        {createdBooking.items.map((item) => (
                          <li key={item.id} className="flex flex-wrap items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#BB4024]" />
                            <span className="font-medium">{item.productName}</span>
                            {item.shareCode && (
                              <span className="font-mono-tech rounded bg-[#FFF5EF] px-1.5 py-0.5 text-[11px] font-semibold text-[#BB4024]">
                                {item.shareCode}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                <div className={styles.ticketTear} aria-hidden="true" />

                <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5 sm:px-7">
                  <button
                    type="button"
                    onClick={() => {
                      setLookupCode(createdBooking.bookingCode);
                      setFoundBooking(createdBooking);
                      setRescheduleDate(createdBooking.bookingDate);
                      setRescheduleTimeSlot(createdBooking.timeSlot);
                      setActiveTab("lookup");
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#BB4024] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9F321B]"
                  >
                    Quản lý / Đổi giờ lịch này
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedBooking(null);
                      goToStep(1);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[#DEDBD5] bg-white px-5 py-2.5 text-sm font-semibold text-[#1A1917] transition-colors hover:border-[#BB4024] hover:text-[#BB4024]"
                  >
                    Đặt lịch mới
                  </button>
                </div>
              </div>
            ) : (
              <div className={styles.layout}>
                {/* LEFT COLUMN (~68%): Minimalist Stepper + Active Step Content */}
                <div className="min-w-0">
                  {/* Desktop Horizontal Stepper */}
                  <nav aria-label="Tiến trình đặt lịch" className={styles.stepsDesktop}>
                    {STEP_LABELS.map((item, idx) => {
                      const isCurrent = wizardStep === item.step;
                      const isDone = wizardStep > item.step;
                      return (
                        <div key={item.step} className="contents">
                          {idx > 0 && (
                            <span
                              aria-hidden="true"
                              className={`${styles.stepConnector} ${
                                item.step <= wizardStep ? styles.stepConnectorPass : ""
                              }`}
                            />
                          )}
                          <button
                            type="button"
                            disabled={!isDone}
                            aria-current={isCurrent ? "step" : undefined}
                            onClick={() => {
                              if (isDone) goToStep(item.step);
                            }}
                            className={`${styles.stepBtn} ${
                              isCurrent
                                ? styles.stepBtnActive
                                : isDone
                                  ? styles.stepBtnDone
                                  : ""
                            }`}
                          >
                            <span
                              className={`${styles.stepCircle} ${
                                isCurrent
                                  ? styles.stepCircleActive
                                  : isDone
                                    ? styles.stepCircleDone
                                    : ""
                              }`}
                            >
                              {isDone ? (
                                <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                              ) : (
                                item.step
                              )}
                            </span>
                            <span>{item.label}</span>
                          </button>
                        </div>
                      );
                    })}
                  </nav>

                  {/* Mobile Compact Stepper */}
                  <div className={styles.stepsMobile} aria-label="Tiến trình đặt lịch">
                    <span>
                      Bước {wizardStep}/4 ·{" "}
                      {STEP_LABELS.find((s) => s.step === wizardStep)?.label}
                    </span>
                    <div className={styles.progressBars} aria-hidden="true">
                      {STEP_LABELS.map((item) => (
                        <span
                          key={item.step}
                          className={`${styles.progressBarSegment} ${
                            item.step <= wizardStep ? styles.progressBarFilled : ""
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* STEP 1: SHOWROOM & EXPERIENCE STATION */}
                  {wizardStep === 1 && (
                    <div data-testid="wizard-step-1" className="space-y-7">
                      {/* 1A. Showroom Selector */}
                      <section>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2
                            ref={stepHeadingRef}
                            tabIndex={-1}
                            className="font-heading text-[20px] font-bold tracking-tight text-[#1A1917] focus:outline-none sm:text-[22px]"
                          >
                            Chọn showroom
                          </h2>
                          <span className="inline-flex items-center gap-1.5 text-[12px] text-[#69655F]">
                            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {activeShowroom
                                ? `${activeShowroom.openTime.slice(0, 5)} – ${activeShowroom.closeTime.slice(0, 5)} hằng ngày`
                                : "09:30 – 21:00 hằng ngày"}
                            </span>
                          </span>
                        </div>

                        <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:gap-3.5">
                          {showrooms.map((sr) => {
                            const selected = sr.id === activeShowroom?.id;
                            const district = extractShowroomDistrict(sr);
                            const street = formatShowroomStreet(sr);
                            return (
                              <button
                                key={sr.id}
                                type="button"
                                data-testid={`showroom-${sr.slug}`}
                                aria-pressed={selected}
                                onClick={() => handleSelectShowroom(sr)}
                                className={`${styles.choiceCard} ${styles.cityCard} ${
                                  selected ? styles.choiceCardSelected : ""
                                }`}
                              >
                                <ShowroomLandmarkSvg
                                  city={sr.city}
                                  slug={sr.slug}
                                  className={styles.landmarkArt}
                                />

                                <span
                                  className={`${styles.tickCircle} absolute right-3 top-3 sm:right-4 sm:top-4 ${
                                    selected ? styles.tickCircleSelected : ""
                                  }`}
                                  aria-hidden="true"
                                >
                                  {selected && <Check className="h-3.5 w-3.5 stroke-[2.6]" />}
                                </span>

                                <strong className="font-heading pr-7 text-[18px] font-bold tracking-tight text-[#1A1917] sm:text-[23px]">
                                  {sr.city}
                                </strong>
                                <span className="mt-2 text-[13px] font-semibold text-[#1A1917] sm:mt-2.5 sm:text-[14px]">
                                  {district}
                                </span>
                                <small className="mt-0.5 max-w-full text-[11px] leading-relaxed text-[#625E58] sm:max-w-[74%] sm:text-[12px]">
                                  {street}
                                </small>
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      {/* 1B. Experience Station Selector */}
                      {activeShowroom && (
                        <section>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="font-heading text-[20px] font-bold tracking-tight text-[#1A1917] sm:text-[22px]">
                              Chọn trạm trải nghiệm
                            </h2>
                            <span className="hidden text-[12px] text-[#69655F] sm:inline">
                              Chọn 1 trạm chính
                            </span>
                          </div>

                          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3.5">
                            {orderedStations.map((st) => {
                              const selected = st.id === activeStation?.id;
                              const info = getStationPresentation(st.stationType, st.name);
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  data-testid={`station-${st.stationType}`}
                                  aria-pressed={selected}
                                  onClick={() => setSelectedStationId(st.id)}
                                  className={`${styles.choiceCard} flex flex-row items-center gap-3 p-2 pr-10 sm:flex-col sm:items-stretch sm:gap-0 sm:p-0 ${
                                    selected ? styles.choiceCardSelected : ""
                                  }`}
                                >
                                  <div className="relative h-[68px] w-[78px] shrink-0 overflow-hidden rounded-[9px] bg-[#ECEAE4] sm:h-auto sm:w-full sm:rounded-none">
                                    <img
                                      src={info.image}
                                      alt={`Trạm ${info.title}`}
                                      className="h-full w-full object-cover sm:aspect-[2.05/1]"
                                    />
                                  </div>

                                  <span
                                    className={`${styles.tickCircle} absolute right-3 top-1/2 -translate-y-1/2 sm:top-3 sm:translate-y-0 ${
                                      selected
                                        ? `${styles.tickCircleSelected} sm:border-white`
                                        : "sm:border-white/75 sm:shadow-sm"
                                    }`}
                                    aria-hidden="true"
                                  >
                                    {selected && <Check className="h-3.5 w-3.5 stroke-[2.6]" />}
                                  </span>

                                  <div className="min-w-0 flex-1 sm:p-[14px]">
                                    <strong className="font-heading block text-[16px] font-bold tracking-tight text-[#1A1917] sm:text-[18px]">
                                      {info.title}
                                    </strong>
                                    <small className="mt-0.5 block text-[11px] leading-snug text-[#69655F] sm:text-[12px]">
                                      {info.subtitle}
                                    </small>
                                    <span
                                      className={`mt-1.5 inline-flex items-center gap-1.5 text-[11px] sm:mt-3 sm:text-[12px] ${
                                        selected ? "text-[#9F351C] font-medium" : "text-[#59544F]"
                                      }`}
                                    >
                                      <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                      <span>Tối đa {st.maxConcurrentGuests} khách</span>
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </section>
                      )}
                    </div>
                  )}

                  {/* STEP 2: GEAR & 3D CUSTOM BUILD PREFILL */}
                  {wizardStep === 2 && (
                    <div data-testid="wizard-step-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h2
                          ref={stepHeadingRef}
                          tabIndex={-1}
                          className="font-heading text-[20px] font-bold tracking-tight text-[#1A1917] focus:outline-none sm:text-[22px]"
                        >
                          Chọn thiết bị muốn thử
                        </h2>
                        <span className="text-[13px] font-semibold text-[#BB4024]">
                          {selectedSlugs.length}/3 đã chọn
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[13px] text-[#69655F]">
                          Trạm {activeStationInfo?.title.toLowerCase()} · Chọn tối đa 3 thiết bị để
                          kỹ thuật viên chuẩn bị sẵn.
                        </p>
                        <Link
                          href={`/studio-3d/${selectedSlugs[0] || "gearvn-k75-pro"}`}
                          className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#BB4024] hover:underline"
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Phối thêm trong Studio 3D</span>
                        </Link>
                      </div>

                      {/* Studio 3D / ?build= / ?codes= Pre-fill Context Banner */}
                      {(savedBuild || parsedCodes.length > 0 || buildParam) && (
                        <div
                          data-testid="prefilled-build-context"
                          className="mt-4 rounded-[15px] border border-[#BB4024]/35 bg-[#FFF5EF] p-4"
                        >
                          <div className="flex items-center gap-2">
                            <Wrench className="h-4 w-4 shrink-0 text-[#BB4024]" aria-hidden="true" />
                            <p className="font-heading text-sm font-bold text-[#1A1917]">
                              Cấu hình Custom 3D đính kèm lịch hẹn
                              {savedBuild?.shareCode
                                ? ` · ${savedBuild.shareCode}`
                                : buildParam
                                  ? ` · ${buildParam}`
                                  : ""}
                            </p>
                          </div>

                          {buildLoadNote && (
                            <p className="mt-1 text-xs text-[#69655F]">{buildLoadNote}</p>
                          )}

                          {readableBuildSummary.components.length > 0 ? (
                            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {readableBuildSummary.components.map((comp) => (
                                <li
                                  key={`${comp.groupKey}-${comp.componentCode}`}
                                  className="rounded-[10px] border border-[#DEDBD5] bg-white px-3 py-2 text-xs"
                                >
                                  <span className="block text-[11px] text-[#69655F]">
                                    {cleanGroupLabel(comp.groupLabel)}
                                  </span>
                                  <span className="font-semibold text-[#1A1917]">
                                    {comp.componentName}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1.5 text-xs text-[#69655F]">
                              Kỹ thuật viên sẽ chuẩn bị sẵn cấu hình Studio 3D đính kèm lịch hẹn
                              của bạn.
                            </p>
                          )}

                          {(savedBuild?.engravingText || readableBuildSummary.engravingText) && (
                            <p className="mt-2 text-xs text-[#69655F]">
                              Nội dung khắc laser:{" "}
                              <span className="font-mono-tech font-semibold text-[#1A1917]">
                                &ldquo;
                                {savedBuild?.engravingText || readableBuildSummary.engravingText}
                                &rdquo;
                              </span>
                            </p>
                          )}
                        </div>
                      )}

                      {/* All real experienceable products (2 cols desktop, 1 col mobile) */}
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {prioritizedCatalog.map((item) => {
                          const checked = selectedSlugs.includes(item.slug);
                          return (
                            <button
                              key={item.slug}
                              type="button"
                              data-testid={`gear-option-${item.slug}`}
                              aria-pressed={checked}
                              onClick={() => handleToggleGear(item.slug)}
                              className={`${styles.choiceCard} flex min-h-[92px] items-center gap-3 p-2.5 pr-10 ${
                                checked ? styles.choiceCardSelected : ""
                              }`}
                            >
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-[72px] w-[78px] shrink-0 rounded-[9px] bg-[#ECEAE4] object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <strong className="font-heading block text-[15px] font-bold leading-snug text-[#1A1917]">
                                  {item.name}
                                </strong>
                                <small className="mt-1 line-clamp-2 block text-[12px] leading-snug text-[#69655F]">
                                  {item.shortSpec}
                                </small>
                              </div>

                              <span
                                className={`${styles.tickSquare} absolute right-3 top-1/2 -translate-y-1/2 ${
                                  checked ? styles.tickSquareSelected : ""
                                }`}
                                aria-hidden="true"
                              >
                                {checked && <Check className="h-3.5 w-3.5 stroke-[2.6]" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="mt-5 inline-flex min-h-[40px] items-center gap-2 text-[13px] font-medium text-[#1A1917] transition-colors hover:text-[#BB4024]"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Quay lại</span>
                      </button>
                    </div>
                  )}

                  {/* STEP 3: DATE CHIPS (+ FULL 30-DAY PICKER) & REALTIME TIME SLOTS */}
                  {wizardStep === 3 && (
                    <div data-testid="wizard-step-3" className="space-y-7">
                      <section>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h2
                              ref={stepHeadingRef}
                              tabIndex={-1}
                              className="font-heading text-[20px] font-bold tracking-tight text-[#1A1917] focus:outline-none sm:text-[22px]"
                            >
                              Chọn ngày đến
                            </h2>
                            <p className="mt-1 text-[13px] text-[#69655F]">
                              {showroomSummaryLabel} · Trạm{" "}
                              {activeStationInfo?.title.toLowerCase()}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <label
                              htmlFor="booking-date-input"
                              className="text-[12px] font-medium text-[#69655F]"
                            >
                              Ngày khác:
                            </label>
                            <input
                              id="booking-date-input"
                              data-testid="booking-date-input"
                              type="date"
                              min={todayVn}
                              max={maxDateVn}
                              value={bookingDate}
                              onChange={(e) => {
                                if (e.target.value) setBookingDate(e.target.value);
                              }}
                              className="font-mono-tech min-h-[38px] rounded-[10px] border border-[#D6D1CA] bg-white px-2.5 py-1.5 text-[12px] text-[#1A1917] focus:border-[#BB4024] focus:outline-none"
                            />
                          </div>
                        </div>

                        {/* Horizontal 7-Day Quick Date Chips */}
                        <div className="mt-3.5 grid grid-cols-4 gap-2 sm:grid-cols-7">
                          {quickDateChips.map((chip) => {
                            const selected = bookingDate === chip.iso;
                            return (
                              <button
                                key={chip.iso}
                                type="button"
                                data-testid={`date-chip-${chip.iso}`}
                                aria-pressed={selected}
                                onClick={() => setBookingDate(chip.iso)}
                                className={`${styles.choiceCard} rounded-[11px] px-1.5 py-3 text-center ${
                                  selected ? styles.choiceCardSelected : ""
                                }`}
                              >
                                <span className="block text-[11px] text-[#69655F] sm:text-[12px]">
                                  {chip.weekdayLabel}
                                </span>
                                <strong
                                  className={`font-heading mt-1 block text-[16px] font-bold sm:text-[18px] ${
                                    selected ? "text-[#BB4024]" : "text-[#1A1917]"
                                  }`}
                                >
                                  {chip.shortDate}
                                </strong>
                              </button>
                            );
                          })}
                        </div>

                        {!isSelectedDateInQuickChips && (
                          <p className="mt-2.5 text-xs font-medium text-[#BB4024]">
                            Đang chọn ngày:{" "}
                            <span className="font-mono-tech">
                              {formatBookingDateVi(bookingDate)}
                            </span>
                          </p>
                        )}
                      </section>

                      {/* Time Slots Grid */}
                      <section>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="font-heading text-[20px] font-bold tracking-tight text-[#1A1917] sm:text-[22px]">
                            Khung giờ
                          </h2>
                          <div className="flex items-center gap-2">
                            {isOfflineAvailability && (
                              <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-[#8A4F00]">
                                Giờ tham khảo
                              </span>
                            )}
                            <span className="text-[12px] text-[#69655F]">
                              {slotDurationMin} phút mỗi lượt
                            </span>
                          </div>
                        </div>

                        {isLoadingSlots ? (
                          <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {Array.from({ length: 6 }).map((_, idx) => (
                              <div
                                key={idx}
                                className="h-[74px] animate-pulse rounded-[11px] bg-[#E8E6E1]"
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {(availability?.slots ?? []).map((slot) => {
                              const disabled = slot.isBlocked || slot.availableSpots <= 0;
                              const selected = !disabled && selectedTimeSlot === slot.timeSlot;
                              const rangeLabel = formatSlotRange(slot.timeSlot, slotDurationMin);

                              let statusText = `Còn ${slot.availableSpots} suất`;
                              if (slot.isBlocked) {
                                statusText = slot.blockReason || "Tạm khóa";
                              } else if (slot.availableSpots <= 0) {
                                statusText = "Đã kín chỗ";
                              } else if (selected) {
                                statusText = "✓ Đã chọn";
                              } else if (slot.status === "LIMITED") {
                                statusText = `Sắp đầy · Còn ${slot.availableSpots} suất`;
                              }

                              return (
                                <button
                                  key={slot.timeSlot}
                                  type="button"
                                  data-testid={`slot-${slot.timeSlot}`}
                                  disabled={disabled}
                                  aria-pressed={selected}
                                  onClick={() => setSelectedTimeSlot(slot.timeSlot)}
                                  className={`${styles.choiceCard} rounded-[11px] px-2.5 py-3.5 text-center ${
                                    selected
                                      ? styles.choiceCardSelected
                                      : disabled
                                        ? styles.choiceCardDisabled
                                        : ""
                                  }`}
                                >
                                  <strong
                                    className={`font-heading block text-[15px] font-bold sm:text-[17px] ${
                                      selected
                                        ? "text-[#BB4024]"
                                        : disabled
                                          ? "text-[#858079] line-through"
                                          : "text-[#1A1917]"
                                    }`}
                                  >
                                    {rangeLabel}
                                  </strong>
                                  <span
                                    className={`mt-1 block truncate text-[12px] ${
                                      selected
                                        ? "font-semibold text-[#BB4024]"
                                        : disabled
                                          ? "text-[#858079]"
                                          : "text-[#69655F]"
                                    }`}
                                  >
                                    {statusText}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {allSlotsUnavailable && (
                          <p className="mt-4 rounded-[10px] bg-[#EEEBE5] px-4 py-3 text-[13px] text-[#655F57]">
                            Ngày này đã hết khung giờ trống tại trạm. Vui lòng chọn một ngày khác
                            ở phía trên.
                          </p>
                        )}
                      </section>

                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="inline-flex min-h-[40px] items-center gap-2 text-[13px] font-medium text-[#1A1917] transition-colors hover:text-[#BB4024]"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Quay lại</span>
                      </button>
                    </div>
                  )}

                  {/* STEP 4: CONTACT FORM & CONFIRMATION */}
                  {wizardStep === 4 && (
                    <form
                      id="booking-contact-form"
                      data-testid="wizard-step-4"
                      noValidate
                      onSubmit={(e) => void handleSubmitBooking(e)}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2
                          ref={stepHeadingRef}
                          tabIndex={-1}
                          className="font-heading text-[20px] font-bold tracking-tight text-[#1A1917] focus:outline-none sm:text-[22px]"
                        >
                          Thông tin liên hệ
                        </h2>
                        {!user && (
                          <button
                            type="button"
                            data-testid="booking-quick-login-btn"
                            onClick={() => openAuthModal("login")}
                            className="text-[13px] font-semibold text-[#BB4024] underline-offset-4 hover:underline"
                          >
                            Đăng nhập để điền nhanh
                          </button>
                        )}
                      </div>

                      <p className="mt-1.5 text-[13px] text-[#69655F]">
                        Vé QR check-in và mã quản lý lịch hẹn sẽ xuất hiện ngay sau khi xác nhận.
                      </p>

                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="guest-name"
                            className="mb-1.5 block text-[13px] font-medium text-[#1A1917]"
                          >
                            Họ và tên <span className="text-[#BB4024]">*</span>
                          </label>
                          <input
                            ref={guestNameRef}
                            id="guest-name"
                            required
                            maxLength={80}
                            autoComplete="name"
                            value={guestName}
                            onChange={(e) => {
                              setGuestName(e.target.value);
                              if (formErrors.guestName) {
                                setFormErrors((prev) => ({ ...prev, guestName: undefined }));
                              }
                            }}
                            aria-invalid={Boolean(formErrors.guestName)}
                            placeholder="Nguyễn Văn A"
                            className={`min-h-[46px] w-full rounded-[10px] border bg-white px-3.5 py-2.5 text-[14px] text-[#1A1917] placeholder:text-[#857F78] focus:outline-none ${
                              formErrors.guestName
                                ? "border-[#B91C1C]"
                                : "border-[#D6D1CA] focus:border-[#BB4024]"
                            }`}
                          />
                          {formErrors.guestName && (
                            <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                              {formErrors.guestName}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="guest-phone"
                            className="mb-1.5 block text-[13px] font-medium text-[#1A1917]"
                          >
                            Số điện thoại <span className="text-[#BB4024]">*</span>
                          </label>
                          <input
                            ref={guestPhoneRef}
                            id="guest-phone"
                            type="tel"
                            required
                            autoComplete="tel"
                            value={guestPhone}
                            onChange={(e) => {
                              setGuestPhone(e.target.value);
                              if (formErrors.guestPhone) {
                                setFormErrors((prev) => ({ ...prev, guestPhone: undefined }));
                              }
                            }}
                            aria-invalid={Boolean(formErrors.guestPhone)}
                            placeholder="0901234567"
                            className={`min-h-[46px] w-full rounded-[10px] border bg-white px-3.5 py-2.5 text-[14px] text-[#1A1917] placeholder:text-[#857F78] focus:outline-none ${
                              formErrors.guestPhone
                                ? "border-[#B91C1C]"
                                : "border-[#D6D1CA] focus:border-[#BB4024]"
                            }`}
                          />
                          {formErrors.guestPhone && (
                            <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                              {formErrors.guestPhone}
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <label
                            htmlFor="guest-email"
                            className="mb-1.5 block text-[13px] font-medium text-[#1A1917]"
                          >
                            Email (tùy chọn — nhận mã vé &amp; hỗ trợ đổi lịch)
                          </label>
                          <input
                            ref={guestEmailRef}
                            id="guest-email"
                            type="email"
                            autoComplete="email"
                            value={guestEmail}
                            onChange={(e) => {
                              setGuestEmail(e.target.value);
                              if (formErrors.guestEmail) {
                                setFormErrors((prev) => ({ ...prev, guestEmail: undefined }));
                              }
                            }}
                            aria-invalid={Boolean(formErrors.guestEmail)}
                            placeholder="khachhang@email.vn"
                            className={`min-h-[46px] w-full rounded-[10px] border bg-white px-3.5 py-2.5 text-[14px] text-[#1A1917] placeholder:text-[#857F78] focus:outline-none ${
                              formErrors.guestEmail
                                ? "border-[#B91C1C]"
                                : "border-[#D6D1CA] focus:border-[#BB4024]"
                            }`}
                          />
                          {formErrors.guestEmail && (
                            <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                              {formErrors.guestEmail}
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label
                              htmlFor="setup-notes"
                              className="block text-[13px] font-medium text-[#1A1917]"
                            >
                              Ghi chú cho kỹ thuật viên (tùy chọn)
                            </label>
                            <span className="font-mono-tech text-[11px] text-[#69655F]">
                              {setupNotes.length}/500
                            </span>
                          </div>
                          <textarea
                            id="setup-notes"
                            rows={3}
                            maxLength={500}
                            value={setupNotes}
                            onChange={(e) => setSetupNotes(e.target.value)}
                            placeholder="Ví dụ: Nhờ chuẩn bị thêm switch Oil King & kê tay gỗ óc chó..."
                            className="min-h-[96px] w-full resize-y rounded-[10px] border border-[#D6D1CA] bg-white px-3.5 py-2.5 text-[14px] text-[#1A1917] placeholder:text-[#857F78] focus:border-[#BB4024] focus:outline-none"
                          />
                        </div>
                      </div>

                      {submitError && (
                        <div className="mt-4 space-y-3">
                          <ErrorBanner message={submitError} surface="light" />
                          {suggestedSlots.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-[#DEDBD5] bg-white p-3">
                              <span className="text-xs font-semibold text-[#69655F]">
                                Khung giờ trống gợi ý:
                              </span>
                              {suggestedSlots.map((slot) => (
                                <button
                                  key={slot}
                                  type="button"
                                  onClick={() => {
                                    setSelectedTimeSlot(slot);
                                    setSubmitError(null);
                                  }}
                                  className="font-mono-tech min-h-[34px] rounded-lg border border-[#BB4024] bg-white px-3 py-1 text-xs font-semibold text-[#BB4024] hover:bg-[#BB4024] hover:text-white"
                                >
                                  Chọn {slot}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="mt-4 rounded-[10px] bg-[#EEEBE5] px-4 py-3 text-[13px] text-[#655F57]">
                        Trải nghiệm hoàn toàn miễn phí, không ràng buộc mua hàng. Bạn có thể đổi
                        khung giờ hoặc hủy lịch miễn phí trước giờ hẹn ít nhất 2 tiếng.
                      </div>

                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="mt-4 inline-flex min-h-[40px] items-center gap-2 text-[13px] font-medium text-[#1A1917] transition-colors hover:text-[#BB4024]"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Quay lại</span>
                      </button>
                    </form>
                  )}
                </div>

                {/* RIGHT COLUMN (~32%): Sticky Ticket Booking Summary + Mobile Bottom Bar */}
                <BookingTicketSummary
                  wizardStep={wizardStep}
                  showroomLabel={showroomSummaryLabel}
                  stationType={activeStation?.stationType ?? "KEYBOARD_LAB"}
                  stationLabel={activeStationInfo?.title ?? ""}
                  selectedGearNames={selectedGearNames}
                  hasPrefilledGear={Boolean(productParam || buildParam || parsedCodes.length > 0)}
                  shareCode={savedBuild?.shareCode || buildParam || null}
                  formattedDateTime={formattedSummaryDateTime}
                  slotDurationMin={slotDurationMin}
                  canProceed={canProceedCurrentStep}
                  isSubmitting={isSubmitting}
                  mobileExpanded={mobileSummaryExpanded}
                  onToggleMobileExpand={() => setMobileSummaryExpanded((v) => !v)}
                  onEditStep={(step) => goToStep(step)}
                  onPrimaryAction={handleSummaryPrimaryAction}
                />
              </div>
            )}
          </>
        )}

        {/* ================================================================
            TAB 2: LOOKUP / RESCHEDULE / CANCEL (matching clean warm style)
           ================================================================ */}
        {activeTab === "lookup" && (
          <div data-testid="booking-lookup-panel" className="space-y-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleLookupBooking();
              }}
              className="rounded-[18px] border border-[#DEDBD5] bg-white p-5 shadow-[0_4px_18px_rgba(49,37,22,0.04)] sm:p-7"
            >
              <div className="mb-4 flex items-center gap-2.5">
                <CalendarClock className="h-5 w-5 text-[#BB4024]" aria-hidden="true" />
                <h2 className="font-heading text-xl font-bold text-[#1A1917]">
                  Tra cứu &amp; quản lý lịch hẹn Showroom
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="lookup-code"
                    className="mb-1.5 block text-xs font-semibold text-[#1A1917]"
                  >
                    Mã lịch hẹn <span className="text-[#BB4024]">*</span>
                  </label>
                  <input
                    id="lookup-code"
                    data-testid="lookup-booking-code"
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                    placeholder="BK-XXXXXX"
                    className="font-mono-tech min-h-[44px] w-full rounded-[10px] border border-[#D6D1CA] bg-white px-3.5 py-2 text-sm text-[#1A1917] focus:border-[#BB4024] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lookup-phone"
                    className="mb-1.5 block text-xs font-semibold text-[#1A1917]"
                  >
                    Số điện thoại đặt lịch
                  </label>
                  <input
                    id="lookup-phone"
                    value={lookupPhone}
                    onChange={(e) => setLookupPhone(e.target.value)}
                    placeholder="0901234567"
                    className="min-h-[44px] w-full rounded-[10px] border border-[#D6D1CA] bg-white px-3.5 py-2 text-sm text-[#1A1917] focus:border-[#BB4024] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lookup-email"
                    className="mb-1.5 block text-xs font-semibold text-[#1A1917]"
                  >
                    Email đặt lịch
                  </label>
                  <input
                    id="lookup-email"
                    type="email"
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                    placeholder="email@cuaban.vn"
                    className="min-h-[44px] w-full rounded-[10px] border border-[#D6D1CA] bg-white px-3.5 py-2 text-sm text-[#1A1917] focus:border-[#BB4024] focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    data-testid="lookup-submit-btn"
                    disabled={isLookingUp}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#BB4024] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9F321B] disabled:opacity-50"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span>{isLookingUp ? "Đang tìm…" : "Tra cứu"}</span>
                  </button>
                </div>
              </div>

              {lookupError && (
                <div className="mt-4">
                  <ErrorBanner message={lookupError} surface="light" />
                </div>
              )}
            </form>

            {foundBooking && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="overflow-hidden rounded-[18px] border border-[#DEDBD5] bg-white shadow-[0_4px_18px_rgba(49,37,22,0.04)] lg:col-span-5">
                  <div className="p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tech text-lg font-bold text-[#1A1917]">
                        {foundBooking.bookingCode}
                      </span>
                      <StatusBadge
                        info={getBookingStatusInfo(foundBooking.status)}
                        surface="light"
                      />
                    </div>
                    <div className="mt-4 flex justify-center">
                      <div className="rounded-2xl border border-[#DEDBD5] bg-[#F7F6F3] p-2">
                        <QrTicketSvg token={foundBooking.qrToken} size={156} />
                      </div>
                    </div>
                  </div>
                  <div className={styles.ticketTear} aria-hidden="true" />
                  <div className="space-y-1.5 p-6 text-sm">
                    <p className="font-semibold text-[#1A1917]">{foundBooking.showroomName}</p>
                    <p className="text-xs font-semibold text-[#BB4024]">
                      Trạm {foundStationInfo?.title} · {foundBooking.stationName}
                    </p>
                    <p
                      data-testid="lookup-booking-datetime"
                      className="font-mono-tech text-xs font-semibold text-[#1A1917]"
                    >
                      {formatBookingDateTimeVi(foundBooking.bookingDate, foundBooking.timeSlot)}
                    </p>
                  </div>
                </div>

                <div className="space-y-4 rounded-[18px] border border-[#DEDBD5] bg-white p-6 shadow-[0_4px_18px_rgba(49,37,22,0.04)] lg:col-span-7">
                  <h3 className="font-heading text-lg font-bold text-[#1A1917]">
                    Đổi khung giờ hoặc hủy lịch hẹn
                  </h3>
                  <p className="text-xs leading-relaxed text-[#69655F]">
                    Hệ thống hỗ trợ đổi khung giờ hoặc hủy lịch miễn phí trước giờ hẹn tối thiểu 2
                    tiếng.
                  </p>

                  {manageFeedback && (
                    <div
                      role="status"
                      className={`rounded-[10px] border px-3.5 py-2.5 text-xs font-medium ${
                        manageFeedback.type === "success"
                          ? "border-emerald-700/20 bg-emerald-50 text-[#186244]"
                          : "border-[#B91C1C]/25 bg-[#FEF2F2] text-[#7F1D1D]"
                      }`}
                    >
                      {manageFeedback.text}
                    </div>
                  )}

                  {/* Reschedule Section */}
                  <div className="space-y-3 rounded-[14px] border border-[#DEDBD5] bg-[#F7F6F3] p-4">
                    <p className="font-heading text-sm font-bold text-[#1A1917]">
                      Đổi ngày / khung giờ mới
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="date"
                        data-testid="reschedule-date-input"
                        min={todayVn}
                        max={maxDateVn}
                        value={rescheduleDate}
                        onChange={(e) => setRescheduleDate(e.target.value)}
                        className="font-mono-tech min-h-[44px] rounded-[10px] border border-[#D6D1CA] bg-white px-3 py-2 text-xs text-[#1A1917]"
                      />
                      <select
                        data-testid="reschedule-slot-select"
                        value={rescheduleTimeSlot}
                        onChange={(e) => setRescheduleTimeSlot(e.target.value)}
                        className="font-mono-tech min-h-[44px] rounded-[10px] border border-[#D6D1CA] bg-white px-3 py-2 text-xs text-[#1A1917]"
                      >
                        {(rescheduleAvailability?.slots ?? []).map((s) => (
                          <option
                            key={s.timeSlot}
                            value={s.timeSlot}
                            disabled={s.isBlocked || s.availableSpots <= 0}
                          >
                            {s.timeSlot} (
                            {s.isBlocked
                              ? "Tạm khóa"
                              : s.availableSpots <= 0
                                ? "Đã kín chỗ"
                                : `Còn ${s.availableSpots} chỗ`}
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
                            className="font-mono-tech rounded-lg border border-[#BB4024] bg-white px-3 py-1 text-xs font-semibold text-[#BB4024] hover:bg-[#BB4024] hover:text-white"
                          >
                            Gợi ý: {slot}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      data-testid="confirm-reschedule-btn"
                      disabled={isManaging || foundBooking.status === "CANCELLED"}
                      onClick={() => void handleReschedule()}
                      className="min-h-[42px] rounded-[10px] bg-[#BB4024] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#9F321B] disabled:opacity-50"
                    >
                      Xác nhận đổi giờ
                    </button>
                  </div>

                  {/* Cancel Section */}
                  <div className="space-y-3 rounded-[14px] border border-[#DEDBD5] bg-[#F7F6F3] p-4">
                    <p className="font-heading text-sm font-bold text-[#B91C1C]">Hủy lịch hẹn</p>
                    <input
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Lý do hủy (không bắt buộc)..."
                      className="min-h-[42px] w-full rounded-[10px] border border-[#D6D1CA] bg-white px-3.5 py-2 text-xs text-[#1A1917]"
                    />
                    <button
                      type="button"
                      data-testid="confirm-cancel-booking-btn"
                      disabled={isManaging || foundBooking.status === "CANCELLED"}
                      onClick={() => void handleCancelBooking()}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[10px] border border-[#B91C1C]/30 bg-white px-4 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-red-50 disabled:opacity-45"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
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
