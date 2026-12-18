import type { ShippingAddressDto } from "@/lib/types";

export const VN_PROVINCES: string[] = [
  "TP. Hồ Chí Minh",
  "Hà Nội",
  "Đà Nẵng",
  "Hải Phòng",
  "Cần Thơ",
  "Bình Dương",
  "Đồng Nai",
  "Bà Rịa - Vũng Tàu",
  "Khánh Hòa",
  "Thừa Thiên Huế",
  "An Giang",
  "Bắc Giang",
  "Bắc Kạn",
  "Bạc Liêu",
  "Bắc Ninh",
  "Bến Tre",
  "Bình Định",
  "Bình Phước",
  "Bình Thuận",
  "Cà Mau",
  "Cao Bằng",
  "Đắk Lắk",
  "Đắk Nông",
  "Điện Biên",
  "Đồng Tháp",
  "Gia Lai",
  "Hà Giang",
  "Hà Nam",
  "Hà Tĩnh",
  "Hải Dương",
  "Hậu Giang",
  "Hòa Bình",
  "Hưng Yên",
  "Kiên Giang",
  "Kon Tum",
  "Lai Châu",
  "Lâm Đồng",
  "Lạng Sơn",
  "Lào Cai",
  "Long An",
  "Nam Định",
  "Nghệ An",
  "Ninh Bình",
  "Ninh Thuận",
  "Phú Thọ",
  "Phú Yên",
  "Quảng Bình",
  "Quảng Nam",
  "Quảng Ngãi",
  "Quảng Ninh",
  "Quảng Trị",
  "Sóc Trăng",
  "Sơn La",
  "Tây Ninh",
  "Thái Bình",
  "Thái Nguyên",
  "Thanh Hóa",
  "Tiền Giang",
  "Trà Vinh",
  "Tuyên Quang",
  "Vĩnh Long",
  "Vĩnh Phúc",
  "Yên Bái",
];

type DistrictWardMap = Record<string, string[]>;

const VN_DISTRICTS_BY_PROVINCE: Record<string, DistrictWardMap> = {
  "tp. hồ chí minh": {
    "Quận 1": ["Phường Bến Nghé", "Phường Bến Thành", "Phường Cầu Kho", "Phường Cầu Ông Lãnh", "Phường Cô Giang", "Phường Đa Kao", "Phường Nguyễn Cư Trinh", "Phường Nguyễn Thái Bình", "Phường Phạm Ngũ Lão", "Phường Tân Định"],
    "Quận 3": ["Phường Võ Thị Sáu", "Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 5", "Phường 9", "Phường 10", "Phường 11", "Phường 12", "Phường 13", "Phường 14"],
    "Quận 4": ["Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 6", "Phường 8", "Phường 9", "Phường 13", "Phường 14", "Phường 15", "Phường 16", "Phường 18"],
    "Quận 5": ["Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 5", "Phường 7", "Phường 8", "Phường 9", "Phường 11", "Phường 12", "Phường 13", "Phường 14"],
    "Quận 6": ["Phường 1", "Phường 2", "Phường 7", "Phường 10", "Phường 11", "Phường 12", "Phường 13", "Phường 14"],
    "Quận 7": ["Phường Tân Phong", "Phường Tân Phú", "Phường Phú Mỹ", "Phường Tân Hưng", "Phường Tân Kiểng", "Phường Tân Quy", "Phường Tân Thuận Đông", "Phường Tân Thuận Tây", "Phường Bình Thuận", "Phường Phú Thuận"],
    "Quận 8": ["Phường 1", "Phường 2", "Phường 4", "Phường 5", "Phường 6", "Phường 7", "Phường 14", "Phường 15", "Phường 16"],
    "Quận 10": ["Phường 1", "Phường 2", "Phường 4", "Phường 6", "Phường 8", "Phường 9", "Phường 10", "Phường 12", "Phường 13", "Phường 14", "Phường 15"],
    "Quận 11": ["Phường 1", "Phường 3", "Phường 5", "Phường 8", "Phường 10", "Phường 11", "Phường 14", "Phường 15", "Phường 16"],
    "Quận 12": ["Phường Thạnh Xuân", "Phường Thạnh Lộc", "Phường Hiệp Thành", "Phường Thới An", "Phường Tân Chánh Hiệp", "Phường An Phú Đông", "Phường Tân Thới Hiệp", "Phường Trung Mỹ Tây", "Phường Đông Hưng Thuận"],
    "Quận Bình Thạnh": ["Phường 1", "Phường 2", "Phường 3", "Phường 5", "Phường 6", "Phường 7", "Phường 11", "Phường 12", "Phường 13", "Phường 14", "Phường 15", "Phường 17", "Phường 19", "Phường 21", "Phường 22", "Phường 24", "Phường 25", "Phường 26", "Phường 27", "Phường 28"],
    "Quận Phú Nhuận": ["Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 5", "Phường 7", "Phường 8", "Phường 9", "Phường 10", "Phường 11", "Phường 13", "Phường 15", "Phường 17"],
    "Quận Tân Bình": ["Phường 1", "Phường 2", "Phường 3", "Phường 4", "Phường 5", "Phường 6", "Phường 7", "Phường 10", "Phường 11", "Phường 12", "Phường 13", "Phường 14", "Phường 15"],
    "Quận Tân Phú": ["Phường Tân Sơn Nhì", "Phường Tây Thạnh", "Phường Sơn Kỳ", "Phường Tân Quý", "Phường Tân Thành", "Phường Phú Thọ Hòa", "Phường Phú Thạnh", "Phường Hòa Thạnh", "Phường Hiệp Tân"],
    "Quận Gò Vấp": ["Phường 1", "Phường 3", "Phường 4", "Phường 5", "Phường 6", "Phường 7", "Phường 8", "Phường 9", "Phường 10", "Phường 11", "Phường 12", "Phường 14", "Phường 16", "Phường 17"],
    "Quận Bình Tân": ["Phường Bình Hưng Hòa", "Phường Bình Hưng Hòa A", "Phường Bình Hưng Hòa B", "Phường Bình Trị Đông", "Phường Bình Trị Đông A", "Phường Tân Tạo", "Phường An Lạc"],
    "TP. Thủ Đức": ["Phường Thảo Điền", "Phường An Phú", "Phường An Khánh", "Phường Linh Trung", "Phường Linh Xuân", "Phường Linh Chiểu", "Phường Bình Thọ", "Phường Hiệp Bình Chánh", "Phường Hiệp Bình Phước", "Phường Phước Long A", "Phường Phước Long B", "Phường Tăng Nhơn Phú A"],
    "Huyện Bình Chánh": ["Thị trấn Tân Túc", "Xã Bình Hưng", "Xã Vĩnh Lộc A", "Xã Vĩnh Lộc B", "Xã Phong Phú"],
    "Huyện Hóc Môn": ["Thị trấn Hóc Môn", "Xã Bà Điểm", "Xã Đông Thạnh", "Xã Thới Tam Thôn", "Xã Trung Chánh"],
    "Huyện Củ Chi": ["Thị trấn Củ Chi", "Xã Tân An Hội", "Xã Phước Vĩnh An", "Xã Trung An"],
    "Huyện Nhà Bè": ["Thị trấn Nhà Bè", "Xã Phước Kiển", "Xã Nhơn Đức", "Xã Phú Xuân"],
    "Huyện Cần Giờ": ["Thị trấn Cần Thạnh", "Xã Bình Khánh", "Xã Cần Thạnh"],
  },
  "hà nội": {
    "Quận Hoàn Kiếm": ["Phường Hàng Bài", "Phường Trần Hưng Đạo", "Phường Lý Thái Tổ", "Phường Tràng Tiền", "Phường Phan Chu Trinh", "Phường Hàng Trống", "Phường Hàng Bạc", "Phường Hàng Bồ", "Phường Hàng Bông", "Phường Hàng Buồm", "Phường Hàng Đào", "Phường Hàng Gai", "Phường Hàng Mã", "Phường Cửa Đông", "Phường Cửa Nam", "Phường Đồng Xuân", "Phường Chương Dương", "Phường Phúc Tân"],
    "Quận Ba Đình": ["Phường Điện Biên", "Phường Kim Mã", "Phường Giảng Võ", "Phường Liễu Giai", "Phường Ngọc Khánh", "Phường Cống Vị", "Phường Đội Cấn", "Phường Ngọc Hà", "Phường Quán Thánh", "Phường Thành Công", "Phường Trúc Bạch", "Phường Vĩnh Phúc"],
    "Quận Đống Đa": ["Phường Láng Hạ", "Phường Láng Thượng", "Phường Ô Chợ Dừa", "Phường Trung Liệt", "Phường Thái Thịnh", "Phường Khâm Thiên", "Phường Quang Trung", "Phường Cát Linh", "Phường Hàng Bột", "Phường Nam Đồng", "Phường Ngã Tư Sở", "Phường Phương Liên", "Phường Thịnh Quang", "Phường Trung Tự", "Phường Văn Chương", "Phường Văn Miếu"],
    "Quận Hai Bà Trưng": ["Phường Bạch Mai", "Phường Lê Đại Hành", "Phường Minh Khai", "Phường Phố Huế", "Phường Vĩnh Tuy", "Phường Bách Khoa", "Phường Đồng Nhân", "Phường Nguyễn Du", "Phường Phạm Đình Hổ", "Phường Thanh Nhàn", "Phường Trương Định"],
    "Quận Cầu Giấy": ["Phường Dịch Vọng", "Phường Dịch Vọng Hậu", "Phường Nghĩa Tân", "Phường Nghĩa Đô", "Phường Trung Hòa", "Phường Yên Hòa", "Phường Quan Hoa", "Phường Mai Dịch"],
    "Quận Thanh Xuân": ["Phường Nhân Chính", "Phường Thanh Xuân Trung", "Phường Thanh Xuân Bắc", "Phường Thanh Xuân Nam", "Phường Khương Trung", "Phường Khương Mai", "Phường Khương Đình", "Phường Thượng Đình", "Phường Hạ Đình", "Phường Kim Giang", "Phường Phương Liệt"],
    "Quận Tây Hồ": ["Phường Quảng An", "Phường Xuân La", "Phường Nhật Tân", "Phường Thụy Khuê", "Phường Bưởi", "Phường Phú Thượng", "Phường Tứ Liên", "Phường Yên Phụ"],
    "Quận Hoàng Mai": ["Phường Định Công", "Phường Đại Kim", "Phường Giáp Bát", "Phường Hoàng Liệt", "Phường Lĩnh Nam", "Phường Mai Động", "Phường Tân Mai", "Phường Thịnh Liệt", "Phường Trần Phú", "Phường Tương Mai", "Phường Vĩnh Hưng", "Phường Yên Sở"],
    "Quận Nam Từ Liêm": ["Phường Mỹ Đình 1", "Phường Mỹ Đình 2", "Phường Mễ Trì", "Phường Cầu Diễn", "Phường Phú Đô", "Phường Trung Văn", "Phường Xuân Phương", "Phường Phương Canh", "Phường Đại Mỗ", "Phường Tây Mỗ"],
    "Quận Bắc Từ Liêm": ["Phường Cổ Nhuế 1", "Phường Cổ Nhuế 2", "Phường Xuân Tảo", "Phường Xuân Đỉnh", "Phường Phú Diễn", "Phường Phúc Diễn", "Phường Minh Khai", "Phường Đức Thắng"],
    "Quận Long Biên": ["Phường Bồ Đề", "Phường Gia Thụy", "Phường Long Biên", "Phường Việt Hưng", "Phường Ngọc Lâm", "Phường Ngọc Thụy", "Phường Sài Đồng", "Phường Thạch Bàn", "Phường Phúc Lợi", "Phường Đức Giang"],
    "Quận Hà Đông": ["Phường Văn Quán", "Phường Mộ Lao", "Phường Nguyễn Trãi", "Phường Quang Trung", "Phường Hà Cầu", "Phường La Khê", "Phường Dương Nội", "Phường Vạn Phúc", "Phường Phúc La", "Phường Yên Nghĩa", "Phường Kiến Hưng"],
    "Huyện Gia Lâm": ["Thị trấn Trâu Quỳ", "Thị trấn Yên Viên", "Xã Đa Tốn", "Xã Kiêu Kỵ"],
    "Huyện Đông Anh": ["Thị trấn Đông Anh", "Xã Hải Bối", "Xã Kim Chung", "Xã Vĩnh Ngọc"],
    "Huyện Thanh Trì": ["Thị trấn Văn Điển", "Xã Tứ Hiệp", "Xã Tân Triều", "Xã Ngũ Hiệp"],
  },
  "đà nẵng": {
    "Quận Hải Châu": ["Phường Thạch Thang", "Phường Hải Châu 1", "Phường Hải Châu 2", "Phường Phước Ninh", "Phường Hòa Thuận Đông", "Phường Hòa Thuận Tây", "Phường Nam Dương", "Phường Bình Hiên", "Phường Thanh Bình"],
    "Quận Thanh Khê": ["Phường Thạc Gián", "Phường Vĩnh Trung", "Phường Chính Gián", "Phường An Khê", "Phường Xuân Hà", "Phường Tam Thuận"],
    "Quận Sơn Trà": ["Phường An Hải Bắc", "Phường An Hải Tây", "Phường An Hải Đông", "Phường Phước Mỹ", "Phường Mân Thái", "Phường Nại Hiên Đông", "Phường Thọ Quang"],
    "Quận Ngũ Hành Sơn": ["Phường Mỹ An", "Phường Khuê Mỹ", "Phường Hòa Hải", "Phường Hòa Quý"],
    "Quận Cẩm Lệ": ["Phường Khuê Trung", "Phường Hòa Thọ Đông", "Phường Hòa Thọ Tây", "Phường Hòa Xuân", "Phường Hòa An"],
    "Quận Liên Chiểu": ["Phường Hòa Khánh Bắc", "Phường Hòa Khánh Nam", "Phường Hòa Minh", "Phường Hòa Hiệp Nam"],
  },
  "hải phòng": {
    "Quận Hồng Bàng": ["Phường Hoàng Văn Thụ", "Phường Minh Khai", "Phường Phan Bội Châu", "Phường Sở Dầu", "Phường Thượng Lý"],
    "Quận Ngô Quyền": ["Phường Cầu Đất", "Phường Lạch Tray", "Phường Máy Tơ", "Phường Đằng Giang", "Phường Gia Viên"],
    "Quận Lê Chân": ["Phường An Biên", "Phường Cát Dài", "Phường Kênh Dương", "Phường Trần Nguyên Hãn", "Phường Dư Hàng"],
    "Quận Hải An": ["Phường Đằng Hải", "Phường Đằng Lâm", "Phường Đông Hải 1", "Phường Cát Bi"],
  },
  "cần thơ": {
    "Quận Ninh Kiều": ["Phường Tân An", "Phường Xuân Khánh", "Phường An Hòa", "Phường Hưng Lợi", "Phường Cái Khế", "Phường An Cư", "Phường An Khánh"],
    "Quận Bình Thủy": ["Phường Bình Thủy", "Phường An Thới", "Phường Trà Nóc"],
    "Quận Cái Răng": ["Phường Lê Bình", "Phường Hưng Phú", "Phường Hưng Thạnh"],
  },
  "bình dương": {
    "TP. Thủ Dầu Một": ["Phường Phú Cường", "Phường Phú Hòa", "Phường Chánh Nghĩa", "Phường Hiệp Thành"],
    "TP. Dĩ An": ["Phường Dĩ An", "Phường An Bình", "Phường Đông Hòa", "Phường Tân Đông Hiệp"],
    "TP. Thuận An": ["Phường Lái Thiêu", "Phường An Phú", "Phường Thuận Giao", "Phường Bình Hòa"],
  },
  "đồng nai": {
    "TP. Biên Hòa": ["Phường Quyết Thắng", "Phường Thống Nhất", "Phường Tân Hiệp", "Phường Tam Hiệp", "Phường Trảng Dài"],
    "TP. Long Khánh": ["Phường Xuân An", "Phường Xuân Bình", "Phường Xuân Hòa"],
  },
  "khánh hòa": {
    "TP. Nha Trang": ["Phường Lộc Thọ", "Phường Tân Lập", "Phường Phước Tiến", "Phường Vĩnh Hải"],
    "TP. Cam Ranh": ["Phường Cam Lộc", "Phường Cam Lợi", "Phường Ba Ngòi"],
  },
  "thừa thiên huế": {
    "TP. Huế": ["Phường Vĩnh Ninh", "Phường Phú Hội", "Phường Phú Nhuận", "Phường Xuân Phú"],
  },
  "bà rịa - vũng tàu": {
    "TP. Vũng Tàu": ["Phường 1", "Phường 2", "Phường 7", "Phường 8", "Phường Thắng Tam"],
    "TP. Bà Rịa": ["Phường Phước Trung", "Phường Phước Hiệp", "Phường Long Toàn"],
  },
};

export function normalizeViAddress(input: string): string {
  return input
    .trim()
    .replaceAll("đ", "d")
    .replaceAll("Đ", "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function normalizeUnitKey(input: string, type: "district" | "ward"): string {
  const base = normalizeViAddress(input)
    .replace(/[.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const stripped =
    type === "district"
      ? base.replace(/^(quan|q|huyen|h|thi xa|tx|thanh pho|tp)\s+/, "")
      : base.replace(/^(phuong|p|xa|x|thi tran|tt)\s+/, "");
  return stripped.trim();
}

export function normalizeProvinceKey(input: string): string {
  const cleaned = normalizeViAddress(input)
    .replace(/^(thanh pho|tinh|tp\.?)\s+/, "")
    .trim();
  if (!cleaned) return "";
  if (
    cleaned === "tp.hcm" ||
    cleaned === "tphcm" ||
    cleaned === "hcm" ||
    cleaned.includes("ho chi minh") ||
    cleaned === "sai gon"
  ) {
    return "tp. hồ chí minh";
  }
  if (cleaned === "hn" || cleaned === "ha noi") {
    return "hà nội";
  }
  if (cleaned === "dn" || cleaned === "da nang") {
    return "đà nẵng";
  }
  if (cleaned === "hp" || cleaned === "hai phong") {
    return "hải phòng";
  }
  if (cleaned === "ct" || cleaned === "can tho") {
    return "cần thơ";
  }
  if (cleaned.includes("binh duong")) return "bình dương";
  if (cleaned.includes("dong nai")) return "đồng nai";
  if (cleaned.includes("khanh hoa")) return "khánh hòa";
  if (cleaned === "hue" || cleaned.includes("hue")) return "thừa thiên huế";
  if (cleaned === "brvt" || cleaned.includes("vung tau")) return "bà rịa - vũng tàu";

  const matchedCanonical = VN_PROVINCES.find(
    (p) => normalizeViAddress(p).replace(/^(tp\.?|thanh pho|tinh)\s+/, "") === cleaned,
  );
  return matchedCanonical ? matchedCanonical.toLowerCase() : cleaned;
}

export function resolveCanonicalProvince(province: string): string | null {
  const cleaned = normalizeViAddress(province);
  if (!cleaned) return null;
  const key = normalizeProvinceKey(province);
  const exact = VN_PROVINCES.find((p) => p.toLowerCase() === key);
  if (exact) return exact;
  return VN_PROVINCES.find(
    (p) => normalizeViAddress(p) === cleaned || normalizeProvinceKey(p) === key,
  ) ?? null;
}

export function getDistrictSuggestions(province: string): string[] {
  const key = normalizeProvinceKey(province);
  const map = VN_DISTRICTS_BY_PROVINCE[key];
  return map ? Object.keys(map) : [];
}

export function getWardSuggestions(province: string, district: string): string[] {
  const key = normalizeProvinceKey(province);
  const map = VN_DISTRICTS_BY_PROVINCE[key];
  if (!map) return [];
  const cleanDistrict = normalizeUnitKey(district, "district");
  if (!cleanDistrict) {
    return Object.values(map).flat();
  }
  const exact = Object.entries(map).find(
    ([d]) => normalizeUnitKey(d, "district") === cleanDistrict,
  );
  return exact ? exact[1] : [];
}

export function searchVnProvinces(query: string): string[] {
  const norm = normalizeViAddress(query);
  if (!norm) return VN_PROVINCES;
  return VN_PROVINCES.filter(
    (p) => normalizeViAddress(p).includes(norm) || normalizeProvinceKey(p).includes(norm),
  );
}

export function searchVnDistricts(province: string, query: string): string[] {
  const list = getDistrictSuggestions(province);
  const norm = normalizeViAddress(query);
  if (!norm) return list;
  return list.filter((d) => normalizeViAddress(d).includes(norm));
}

export function searchVnWards(province: string, district: string, query: string): string[] {
  const list = getWardSuggestions(province, district);
  const norm = normalizeViAddress(query);
  if (!norm) return list;
  return list.filter((w) => normalizeViAddress(w).includes(norm));
}

export function isDistrictValidForProvince(province: string, district: string): boolean {
  const districts = getDistrictSuggestions(province);
  const trimmed = district.trim();
  if (!trimmed) return districts.length === 0;
  if (districts.length === 0) return true;
  const target = normalizeUnitKey(trimmed, "district");
  return districts.some((d) => normalizeUnitKey(d, "district") === target);
}

export function isWardValidForDistrict(province: string, district: string, ward: string): boolean {
  const wards = getWardSuggestions(province, district);
  const trimmed = ward.trim();
  if (!trimmed) return false;
  if (wards.length === 0) return true;
  const target = normalizeUnitKey(trimmed, "ward");
  return wards.some((w) => normalizeUnitKey(w, "ward") === target);
}

/**
 * Cascade reset when selecting a new Province/City: wipes dependent District & Ward.
 */
export function applyProvinceChangeCascade<T extends { provinceCity: string; district: string; ward: string }>(
  prev: T,
  nextProvince: string,
): T {
  const canonical = resolveCanonicalProvince(nextProvince) ?? nextProvince;
  const changed = normalizeProvinceKey(prev.provinceCity) !== normalizeProvinceKey(canonical);
  if (!changed) {
    return { ...prev, provinceCity: canonical };
  }
  return {
    ...prev,
    provinceCity: canonical,
    district: "",
    ward: "",
  };
}

/**
 * Cascade reset when selecting a new District: wipes dependent Ward.
 */
export function applyDistrictChangeCascade<T extends { district: string; ward: string }>(
  prev: T,
  nextDistrict: string,
): T {
  const changed =
    normalizeUnitKey(prev.district, "district") !== normalizeUnitKey(nextDistrict, "district");
  if (!changed) {
    return { ...prev, district: nextDistrict };
  }
  return {
    ...prev,
    district: nextDistrict,
    ward: "",
  };
}

const VN_PHONE_REGEX = /^(0|\+?84)(3|5|7|8|9|2)[0-9]{7,9}$/;

export function validateShippingAddressFields(
  address: ShippingAddressDto,
  options?: { allowTwoTierWithoutDistrict?: boolean },
): Partial<Record<keyof ShippingAddressDto, string>> {
  const errors: Partial<Record<keyof ShippingAddressDto, string>> = {};
  const name = address.receiverName.trim();
  const compactPhone = address.phone.trim().replace(/[\s.\-()]+/g, "");
  const prov = address.provinceCity.trim();
  const dist = address.district.trim();
  const ward = address.ward.trim();
  const street = address.streetDetail.trim();

  if (name.length < 2) {
    errors.receiverName = "Vui lòng nhập họ tên người nhận (tối thiểu 2 ký tự).";
  }
  if (!compactPhone || !VN_PHONE_REGEX.test(compactPhone)) {
    errors.phone = "Số điện thoại Việt Nam chưa đúng định dạng (ví dụ: 0901234567).";
  }
  if (!prov || !resolveCanonicalProvince(prov)) {
    errors.provinceCity = "Vui lòng chọn Tỉnh / Thành phố hợp lệ tại Việt Nam.";
  } else {
    const districts = getDistrictSuggestions(prov);
    const twoTierAllowed = Boolean(options?.allowTwoTierWithoutDistrict);
    if (!dist) {
      if (districts.length > 0 && !twoTierAllowed) {
        errors.district = "Vui lòng chọn Quận / Huyện tương ứng.";
      }
    } else if (!isDistrictValidForProvince(prov, dist)) {
      errors.district = "Quận / Huyện không thuộc Tỉnh / Thành phố đã chọn.";
    }

    if (ward.length < 2) {
      errors.ward = "Vui lòng chọn hoặc nhập Phường / Xã.";
    } else if (!errors.district && dist && !isWardValidForDistrict(prov, dist, ward)) {
      errors.ward = "Phường / Xã không thuộc Quận / Huyện đã chọn.";
    }
  }

  if (street.length < 3) {
    errors.streetDetail = "Vui lòng nhập số nhà và tên đường (tối thiểu 3 ký tự).";
  }
  return errors;
}
