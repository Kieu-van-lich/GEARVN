import type {
  ExperienceStationDto,
  ShowroomDto,
  SlotAvailabilityDto,
  StationAvailabilityResponse,
} from "@/lib/types";

export interface ExperienceProductOption {
  slug: string;
  name: string;
  categorySlug: string;
  stationType: "KEYBOARD_LAB" | "ACOUSTIC_ROOM" | "MOUSE_ARENA";
  shortSpec: string;
  imageUrl: string;
}

export const OFFLINE_EXPERIENCE_PRODUCTS: ExperienceProductOption[] = [
  {
    slug: "gearvn-k75-pro",
    name: "GEARVN K-75 CNC Custom",
    categorySlug: "ban-phim-co",
    stationType: "KEYBOARD_LAB",
    shortSpec: "Nhôm CNC 6063 · 75% Gasket · Hot-swap",
    imageUrl: "/images/products/gearvn-k75-pro/01-obsidian.webp",
  },
  {
    slug: "gearvn-arc-01",
    name: "GEARVN ARC-01 Titanium",
    categorySlug: "tai-nghe",
    stationType: "ACOUSTIC_ROOM",
    shortSpec: "Titanium Grade-5 · Driver Beryllium 50mm",
    imageUrl: "/images/products/gearvn-arc-01/01-profile.webp",
  },
  {
    slug: "gearvn-m1-pro",
    name: "GEARVN M1 Pro 8K",
    categorySlug: "chuot-gaming",
    stationType: "MOUSE_ARENA",
    shortSpec: "49g Siêu nhẹ · PAW3950 · 8000Hz",
    imageUrl: "/images/products/gearvn-m1-pro/01-carbon.webp",
  },
  {
    slug: "gearvn-k65-he",
    name: "GEARVN K-65 Hall Effect",
    categorySlug: "ban-phim-co",
    stationType: "KEYBOARD_LAB",
    shortSpec: "Rapid Trigger 0.1mm · True 8K",
    imageUrl: "/images/products/gearvn-k65-he/01-stealth.webp",
  },
];

export const OFFLINE_SHOWROOMS: ShowroomDto[] = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    slug: "gearvn-atelier-hcm-q1",
    name: "GEARVN Atelier TP.HCM (Quận 1)",
    address: "142 Nguyễn Thị Minh Khai, P. Võ Thị Sáu, Quận 1, TP.HCM",
    city: "TP.HCM",
    openTime: "09:30:00",
    closeTime: "21:00:00",
    slotDurationMin: 90,
    stations: [
      {
        id: "22222222-2222-4222-8222-222222222101",
        name: "Keyboard & Switch Lab",
        stationType: "KEYBOARD_LAB",
        maxConcurrentGuests: 3,
      },
      {
        id: "22222222-2222-4222-8222-222222222102",
        name: "FPS Mouse Arena",
        stationType: "MOUSE_ARENA",
        maxConcurrentGuests: 2,
      },
      {
        id: "22222222-2222-4222-8222-222222222103",
        name: "Acoustic Listening Room",
        stationType: "ACOUSTIC_ROOM",
        maxConcurrentGuests: 2,
      },
    ],
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    slug: "gearvn-atelier-hn-hk",
    name: "GEARVN Atelier Hà Nội (Hoàn Kiếm)",
    address: "28 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội",
    city: "Hà Nội",
    openTime: "09:30:00",
    closeTime: "21:00:00",
    slotDurationMin: 90,
    stations: [
      {
        id: "22222222-2222-4222-8222-222222222201",
        name: "Keyboard & Switch Lab",
        stationType: "KEYBOARD_LAB",
        maxConcurrentGuests: 3,
      },
      {
        id: "22222222-2222-4222-8222-222222222202",
        name: "FPS Mouse Arena",
        stationType: "MOUSE_ARENA",
        maxConcurrentGuests: 2,
      },
      {
        id: "22222222-2222-4222-8222-222222222203",
        name: "Acoustic Listening Room",
        stationType: "ACOUSTIC_ROOM",
        maxConcurrentGuests: 1,
      },
    ],
  },
];

export function getVietnamDateIso(offsetDays = 0): string {
  const nowUtcMs = Date.now();
  const vnMs = nowUtcMs + 7 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000;
  const d = new Date(vnMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function inferStationTypeFromSlug(slug?: string | null): string | null {
  if (!slug) return null;
  const s = slug.toLowerCase();
  if (s.includes("k75") || s.includes("k65") || s.includes("ban-phim") || s.includes("keyboard")) {
    return "KEYBOARD_LAB";
  }
  if (s.includes("arc") || s.includes("tai-nghe") || s.includes("headphone")) {
    return "ACOUSTIC_ROOM";
  }
  if (s.includes("m1") || s.includes("chuot") || s.includes("mouse")) {
    return "MOUSE_ARENA";
  }
  return null;
}

export function pickPreferredStation(
  showroom: ShowroomDto,
  productSlug?: string | null,
): ExperienceStationDto | undefined {
  const targetType = inferStationTypeFromSlug(productSlug);
  if (targetType) {
    const matched = showroom.stations.find(
      (st) => st.stationType.toUpperCase() === targetType,
    );
    if (matched) return matched;
  }
  return showroom.stations[0];
}

export function getStationTypeLabel(stationType: string): string {
  switch (stationType.toUpperCase()) {
    case "KEYBOARD_LAB":
      return "Bàn thử phím cơ & 40+ Switch";
    case "MOUSE_ARENA":
      return "Sân test chuột 8K & Pad 500Hz";
    case "ACOUSTIC_ROOM":
      return "Phòng cách âm Hi-Fi DAC/AMP";
    default:
      return "Khu vực trải nghiệm Private Atelier";
  }
}

export function generateOfflineAvailability(
  showroom: ShowroomDto,
  station: ExperienceStationDto,
  bookingDate: string,
): StationAvailabilityResponse {
  const slotTimes = ["09:30", "11:00", "12:30", "14:00", "15:30", "17:00", "18:30"];
  const max = Math.max(1, station.maxConcurrentGuests);

  const slots: SlotAvailabilityDto[] = slotTimes.map((timeSlot, idx) => {
    if (timeSlot === "12:30") {
      return {
        timeSlot,
        bookedCount: 0,
        availableSpots: 0,
        isBlocked: true,
        blockReason: "Bảo trì & vệ sinh trạm trải nghiệm",
        status: "BLOCKED",
      };
    }
    if (idx === 4) {
      return {
        timeSlot,
        bookedCount: max,
        availableSpots: 0,
        isBlocked: false,
        blockReason: null,
        status: "FULL",
      };
    }
    if (idx === 3 && max > 1) {
      return {
        timeSlot,
        bookedCount: max - 1,
        availableSpots: 1,
        isBlocked: false,
        blockReason: null,
        status: "LIMITED",
      };
    }
    return {
      timeSlot,
      bookedCount: 0,
      availableSpots: max,
      isBlocked: false,
      blockReason: null,
      status: "AVAILABLE",
    };
  });

  return {
    showroomId: showroom.id,
    stationId: station.id,
    stationName: station.name,
    bookingDate,
    maxConcurrentGuests: max,
    slots,
  };
}

export function isValidUuid(value?: string | null): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim(),
  );
}
