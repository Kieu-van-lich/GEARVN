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
    "Quận 1": ["Phường Bến Nghé", "Phường Bến Thành", "Phường Đa Kao", "Phường Nguyễn Cư Trinh", "Phường Phạm Ngũ Lão", "Phường Tân Định"],
    "Quận 3": ["Phường Võ Thị Sáu", "Phường 1", "Phường 2", "Phường 4", "Phường 5", "Phường 14"],
    "Quận 4": ["Phường 1", "Phường 6", "Phường 9", "Phường 13", "Phường 18"],
    "Quận 5": ["Phường 1", "Phường 4", "Phường 7", "Phường 11", "Phường 14"],
    "Quận 7": ["Phường Tân Phong", "Phường Tân Phú", "Phường Phú Mỹ", "Phường Tân Hưng", "Phường Bình Thuận"],
    "Quận 10": ["Phường 2", "Phường 4", "Phường 10", "Phường 12", "Phường 14", "Phường 15"],
    "Quận Bình Thạnh": ["Phường 1", "Phường 2", "Phường 17", "Phường 19", "Phường 22", "Phường 25"],
    "Quận Phú Nhuận": ["Phường 1", "Phường 2", "Phường 7", "Phường 9", "Phường 15"],
    "Quận Tân Bình": ["Phường 2", "Phường 4", "Phường 12", "Phường 13", "Phường 15"],
    "Quận Gò Vấp": ["Phường 1", "Phường 3", "Phường 7", "Phường 10", "Phường 17"],
    "TP. Thủ Đức": ["Phường Thảo Điền", "Phường An Phú", "Phường Linh Trung", "Phường Hiệp Bình Chánh", "Phường Phước Long B"],
  },
  "hà nội": {
    "Quận Hoàn Kiếm": ["Phường Hàng Bài", "Phường Trần Hưng Đạo", "Phường Lý Thái Tổ", "Phường Tràng Tiền", "Phường Phan Chu Trinh", "Phường Hàng Trống"],
    "Quận Ba Đình": ["Phường Điện Biên", "Phường Kim Mã", "Phường Giảng Võ", "Phường Liễu Giai", "Phường Ngọc Khánh"],
    "Quận Đống Đa": ["Phường Láng Hạ", "Phường Ô Chợ Dừa", "Phường Trung Liệt", "Phường Thái Thịnh", "Phường Khâm Thiên"],
    "Quận Hai Bà Trưng": ["Phường Bạch Mai", "Phường Lê Đại Hành", "Phường Minh Khai", "Phường Phố Huế", "Phường Vĩnh Tuy"],
    "Quận Cầu Giấy": ["Phường Dịch Vọng", "Phường Dịch Vọng Hậu", "Phường Nghĩa Tân", "Phường Trung Hòa", "Phường Yên Hòa"],
    "Quận Thanh Xuân": ["Phường Nhân Chính", "Phường Thanh Xuân Trung", "Phường Khương Trung", "Phường Thượng Đình"],
    "Quận Tây Hồ": ["Phường Quảng An", "Phường Xuân La", "Phường Nhật Tân", "Phường Thụy Khuê"],
    "Quận Nam Từ Liêm": ["Phường Mỹ Đình 1", "Phường Mỹ Đình 2", "Phường Mễ Trì", "Phường Cầu Diễn"],
    "Quận Long Biên": ["Phường Bồ Đề", "Phường Gia Thụy", "Phường Long Biên", "Phường Việt Hưng"],
  },
  "đà nẵng": {
    "Quận Hải Châu": ["Phường Thạch Thang", "Phường Hải Châu 1", "Phường Phước Ninh", "Phường Hòa Thuận Đông"],
    "Quận Thanh Khê": ["Phường Thạc Gián", "Phường Vĩnh Trung", "Phường Chính Gián", "Phường An Khê"],
    "Quận Sơn Trà": ["Phường An Hải Bắc", "Phường An Hải Tây", "Phường Phước Mỹ", "Phường Mân Thái"],
    "Quận Ngũ Hành Sơn": ["Phường Mỹ An", "Phường Khuê Mỹ", "Phường Hòa Hải"],
    "Quận Cẩm Lệ": ["Phường Khuê Trung", "Phường Hòa Thọ Đông", "Phường Hòa Xuân"],
  },
  "hải phòng": {
    "Quận Hồng Bàng": ["Phường Hoàng Văn Thụ", "Phường Minh Khai", "Phường Phan Bội Châu"],
    "Quận Ngô Quyền": ["Phường Cầu Đất", "Phường Lạch Tray", "Phường Máy Tơ", "Phường Đằng Giang"],
    "Quận Lê Chân": ["Phường An Biên", "Phường Cát Dài", "Phường Kênh Dương", "Phường Trần Nguyên Hãn"],
  },
  "cần thơ": {
    "Quận Ninh Kiều": ["Phường Tân An", "Phường Xuân Khánh", "Phường An Hòa", "Phường Hưng Lợi", "Phường Cái Khế"],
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

function normalizeProvinceKey(input: string): string {
  const cleaned = input.trim().toLowerCase();
  if (!cleaned) return "";
  if (
    cleaned === "tp.hcm" ||
    cleaned === "tphcm" ||
    cleaned === "hcm" ||
    cleaned.includes("hồ chí minh") ||
    cleaned.includes("ho chi minh")
  ) {
    return "tp. hồ chí minh";
  }
  if (cleaned === "hn" || cleaned.includes("hà nội") || cleaned.includes("ha noi")) {
    return "hà nội";
  }
  if (cleaned.includes("đà nẵng") || cleaned.includes("da nang")) {
    return "đà nẵng";
  }
  if (cleaned.includes("hải phòng") || cleaned.includes("hai phong")) {
    return "hải phòng";
  }
  if (cleaned.includes("cần thơ") || cleaned.includes("can tho")) {
    return "cần thơ";
  }
  if (cleaned.includes("bình dương") || cleaned.includes("binh duong")) {
    return "bình dương";
  }
  if (cleaned.includes("đồng nai") || cleaned.includes("dong nai")) {
    return "đồng nai";
  }
  if (cleaned.includes("khánh hòa") || cleaned.includes("khanh hoa")) {
    return "khánh hòa";
  }
  if (cleaned.includes("huế") || cleaned.includes("hue")) {
    return "thừa thiên huế";
  }
  if (cleaned.includes("vũng tàu") || cleaned.includes("vung tau")) {
    return "bà rịa - vũng tàu";
  }
  return cleaned;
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
  const cleanDistrict = district.trim().toLowerCase();
  if (!cleanDistrict) {
    return Object.values(map).flat().slice(0, 12);
  }
  const exact = Object.entries(map).find(
    ([d]) => d.toLowerCase() === cleanDistrict || d.toLowerCase().includes(cleanDistrict),
  );
  return exact ? exact[1] : [];
}
