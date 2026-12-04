# ĐẶC TẢ KỸ THUẬT TASK #10 — PHASE 4B FRONTEND: SHOWROOM BOOKING WIZARD (`/booking`)

- **Mục tiêu**: Xây dựng hoàn chỉnh hệ thống đặt lịch trải nghiệm Showroom Private Atelier (`/booking` và tra cứu/quản lý nhanh lịch hẹn theo mã), kết nối mượt mà từ nút *"Đặt lịch thử"* ở `/products/[slug]` và *"Đặt lịch trải nghiệm Build này"* ở `/studio-3d/[slug]`.
- **Phụ thuộc**: Task #5 (Backend Showroom & Booking APIs), Task #7 (Frontend Foundation & Auth), Task #8 & #9 (Product Detail & 3D Studio Handoff).
- **Ràng buộc tuyệt đối**:
  - Chỉ thao tác trong `d:\Learning\C#\GEARVN\frontend\`.
  - Dùng `npm.cmd` và `npx.cmd` trên Windows PowerShell.
  - Component client dùng `useSearchParams()` phải bọc trong `<Suspense>`.
  - Không cài thêm thư viện npm nặng không cần thiết để vẽ QR — dùng SVG ma trận xác định (deterministic SVG matrix từ `qrToken`) hoặc component nhẹ nội bộ để hiển thị thẻ QR Check-in rõ nét.

---

## 1. Bổ sung TypeScript Contracts (`frontend/src/lib/types.ts`)

Bổ sung các request/response DTO còn thiếu khớp 100% với `Gearvn.Core/DTOs/Showroom/*`:
- `SlotAvailabilityDto`: `timeSlot`, `bookedCount`, `availableSpots`, `isBlocked`, `blockReason`, `status`
- `StationAvailabilityResponse`: `showroomId`, `stationId`, `stationName`, `bookingDate`, `maxConcurrentGuests`, `slots`
- `CreateBookingItemRequest`: `productId`, `productSlug`, `variantId`, `savedConfigId`, `shareCode`
- `CreateBookingRequest`: `showroomId`, `stationId`, `bookingDate`, `timeSlot`, `guestName`, `guestPhone`, `guestEmail`, `setupNotes`, `items`
- `RescheduleBookingRequest`: `stationId`, `bookingDate`, `timeSlot`, `guestPhone`, `guestEmail`
- `CancelBookingRequest`: `guestPhone`, `guestEmail`, `reason`

---

## 2. Trang Đặt Lịch 4 Bước (`/booking`) & Thành phần (`frontend/src/components/booking/*`)

Tạo `frontend/src/app/booking/page.tsx` (`<Suspense>`) và `frontend/src/components/booking/BookingClient.tsx`:

1. **Chế độ Song song / Chuyển Tab trên `/booking`**:
   - **Tab 1 — Đặt lịch mới (Wizard 4 bước)**:
     - **Bước 1 — Chọn Showroom & Khu vực trải nghiệm (`ExperienceStation`)**:
       - Nạp danh sách từ `GET /api/showrooms` (có fallback mẫu sạch khi Backend offline/cold-start, gắn badge thông báo rõ nếu đang ở chế độ xem trước offline).
       - Tự động chọn trạm phù hợp nếu có ngữ cảnh từ URL (`ban-phim-co` -> bàn phím, `tai-nghe` -> phòng âm thanh, `chuot` -> FPS Arena).
     - **Bước 2 — Thiết bị & Cấu hình 3D muốn thử (Pre-fill Context)**:
       - Đọc URL query: `?product={slug}`, `?variant={variantCode/Id}`, `?build={shareCode}`, `?codes={c1,c2,...}`.
       - Nếu có `?build=SHARE_CODE`, gọi `GET /api/customizer/configurations/{shareCode}` để hiển thị thẻ xem trước cấu hình 3D sẽ được kỹ thuật viên chuẩn bị sẵn trên bàn.
       - Cho phép chọn/thêm/bỏ bớt sản phẩm muốn thử (tối đa 3 món từ danh sách sản phẩm flagship hoặc từ `?product=`).
     - **Bước 3 — Chọn Ngày & Khung giờ Real-time**:
       - Chọn ngày (mặc định hôm nay/ngày mai theo múi giờ VN `YYYY-MM-DD`).
       - Gọi `GET /api/bookings/availability?stationId=...&date=...&showroomId=...` hiển thị rõ từng khung giờ: Còn bao nhiêu chỗ (`availableSpots`), Đã đầy (`FULL`), hay Đang khóa (`BLOCKED` kèm `blockReason`).
       - Nếu `POST /api/bookings` trả về `409 Conflict` kèm `suggestedSlots`, hiển thị thông báo rõ ràng và cho phép click chọn nhanh khung giờ gợi ý còn trống.
     - **Bước 4 — Thông tin Khách & Xác nhận + Vé QR Check-in**:
       - Tự động điền `guestName`, `guestPhone`, `guestEmail` từ `useAuthStore().user` nếu đã đăng nhập.
       - Hỗ trợ nhập `setupNotes` (ví dụ: *"Nhờ chuẩn bị thêm switch Oil King & wrist rest"*).
       - Submit `POST /api/bookings` -> nhận `BookingDto`, chuyển sang màn **Vé Đặt Lịch / QR Check-in** hiển thị `bookingCode`, địa chỉ showroom, tên station, ngày giờ, danh sách thiết bị chuẩn bị, và **mã QR Check-in (SVG)** sinh từ `qrToken` + nút sao chép mã đặt lịch.
   - **Tab 2 — Tra cứu / Đổi giờ / Hủy lịch hẹn**:
     - Hỗ trợ tự động mở qua `?code=BK-...` hoặc nhập tay `bookingCode` + `guestPhone` / `guestEmail` (nếu là khách vãng lai), gọi `GET /api/bookings/{bookingCode}`.
     - Cho phép **Đổi giờ (`PATCH /api/bookings/{bookingCode}/reschedule`)** bằng cách chọn ngày/giờ mới từ availability thực tế và **Hủy lịch (`POST /api/bookings/{bookingCode}/cancel`)** kèm nhập lý do (hiển thị rõ quy định trước 2 tiếng của Backend nếu API trả lỗi `400`).

2. **Kiểm tra liên kết từ `/account`**:
   - Bảo đảm link từ tab Lịch hẹn Showroom trong `/account` hoặc từ `/products/[slug]` & `/studio-3d/[slug]` trỏ đúng về `/booking?...`.

---

## 3. Tiêu chuẩn Kiểm chứng (Verification Gates)

Thực hiện toàn bộ trong `d:\Learning\C#\GEARVN\frontend`:
1. `npx.cmd tsc --noEmit` -> Exit code `0`, 0 lỗi TypeScript.
2. `npm.cmd run build` -> Exit code `0`, build sạch route `/booking` cùng toàn bộ routes hiện có.
3. Kiểm tra trình duyệt headless tại `1440x900` và `390x844` (rồi tắt server tạm sạch sẽ):
   - Mở `/booking?product=gearvn-k75-pro&codes=case-obsidian,plate-pc,sw-oilking` -> kiểm tra pre-fill bước thiết bị, luồng điền wizard 4 bước, 0 hydration errors, 0 horizontal overflow (`scrollWidth <= clientWidth`), và kiểm tra Tab Tra cứu lịch hẹn.
