export interface StatusBadgeInfo {
  label: string;
  tone: "neutral" | "accent" | "success" | "warning" | "danger";
}

export function getOrderStatusInfo(status?: string | null): StatusBadgeInfo {
  switch ((status ?? "").toUpperCase()) {
    case "PENDING":
      return { label: "Chờ xác nhận", tone: "warning" };
    case "CONFIRMED":
      return { label: "Đã xác nhận", tone: "accent" };
    case "BUILDING_CUSTOM":
      return { label: "Đang lắp ráp Custom", tone: "accent" };
    case "SHIPPING":
      return { label: "Đang giao hàng", tone: "accent" };
    case "DELIVERED":
      return { label: "Đã giao thành công", tone: "success" };
    case "CANCELLED":
      return { label: "Đã hủy", tone: "danger" };
    case "RETURNED":
      return { label: "Đã hoàn trả", tone: "neutral" };
    default:
      return { label: status || "Đang xử lý", tone: "neutral" };
  }
}

export function getPaymentStatusInfo(status?: string | null): StatusBadgeInfo {
  switch ((status ?? "").toUpperCase()) {
    case "PAID":
      return { label: "Đã thanh toán", tone: "success" };
    case "UNPAID":
    case "PENDING":
      return { label: "Chờ thanh toán", tone: "warning" };
    case "FAILED":
      return { label: "Thanh toán thất bại", tone: "danger" };
    case "EXPIRED":
      return { label: "Quá hạn thanh toán", tone: "danger" };
    case "REFUNDED":
      return { label: "Đã hoàn tiền", tone: "neutral" };
    default:
      return { label: status || "Chờ cập nhật", tone: "neutral" };
  }
}

export function getPaymentMethodLabel(method?: string | null): string {
  switch ((method ?? "").toUpperCase()) {
    case "SEPAY_VIETQR":
      return "Chuyển khoản VietQR (SePay)";
    case "COD":
      return "Thanh toán khi nhận hàng (COD)";
    default:
      return method || "Thanh toán trực tuyến";
  }
}

export function getBookingStatusInfo(status?: string | null): StatusBadgeInfo {
  switch ((status ?? "").toUpperCase()) {
    case "CONFIRMED":
      return { label: "Đã xác nhận", tone: "success" };
    case "CHECKED_IN":
      return { label: "Đã check-in", tone: "accent" };
    case "COMPLETED":
      return { label: "Đã hoàn tất", tone: "success" };
    case "CANCELLED":
      return { label: "Đã hủy", tone: "danger" };
    case "NO_SHOW":
      return { label: "Vắng mặt", tone: "neutral" };
    default:
      return { label: status || "Chờ xác nhận", tone: "neutral" };
  }
}

/**
 * Nhãn trạm showroom theo Prompt.md 3.7:
 * Dùng "Thử bàn phím", "Thử chuột", "Thử tai nghe" làm nhãn chính, tên phòng làm dòng phụ.
 */
export function getStationDisplayLabels(
  stationType: string,
  roomName: string,
): { primary: string; secondary: string; detail: string } {
  switch (stationType.toUpperCase()) {
    case "KEYBOARD_LAB":
      return {
        primary: "Thử bàn phím",
        secondary: roomName || "Keyboard & Switch Lab",
        detail: "Bàn thử phím cơ CNC & hơn 40 mẫu switch",
      };
    case "MOUSE_ARENA":
      return {
        primary: "Thử chuột",
        secondary: roomName || "FPS Mouse Arena",
        detail: "Sân thử chuột 8.000 Hz, lót chuột vải & kính",
      };
    case "ACOUSTIC_ROOM":
      return {
        primary: "Thử tai nghe",
        secondary: roomName || "Acoustic Listening Room",
        detail: "Phòng cách âm Hi-Fi kèm DAC/AMP kiểm âm",
      };
    default:
      return {
        primary: "Trải nghiệm thiết bị",
        secondary: roomName || "Khu vực trải nghiệm",
        detail: "Khu vực trải nghiệm trực tiếp cùng kỹ thuật viên",
      };
  }
}

export function getUserRoleLabel(role?: string | null): string {
  switch ((role ?? "").toUpperCase()) {
    case "ADMIN":
      return "Quản trị viên";
    case "STAFF":
      return "Kỹ thuật viên";
    default:
      return "Thành viên GEARVN";
  }
}
