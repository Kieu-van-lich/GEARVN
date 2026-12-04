# ĐẶC TẢ KỸ THUẬT TASK #11 — PHASE 5B FRONTEND: ADMIN & STAFF PORTAL (`/admin/*`)

- **Mục tiêu**: Xây dựng đầy đủ hệ thống trang quản trị nội bộ tại `/admin`, `/admin/products`, `/admin/orders`, `/admin/bookings` khớp 100% API Backend Task #6 (`AdminAnalyticsController`, `AdminProductsController`, `AdminOrdersController`, `AdminBookingsController`), có RBAC guard chặt chẽ chặn `CUSTOMER`/khách vãng lai và responsive chuẩn trên `1440x900` lẫn `390x844`.
- **Phụ thuộc**: Task #6 (Backend Admin APIs), Task #7 (Frontend Foundation & Auth Store).
- **Ràng buộc tuyệt đối**:
  - Chỉ thao tác trong `d:\Learning\C#\GEARVN\frontend\`.
  - Dùng `npm.cmd` và `npx.cmd` trên Windows PowerShell.
  - Không cài thêm thư viện chart/UI nặng — vẽ biểu đồ doanh thu 30 ngày bằng SVG/CSS thanh gọn nhẹ nội bộ.
  - Role `STAFF` chỉ có quyền xem sản phẩm/biến thể/linh kiện (các nút Tạo/Sửa/Ẩn Sản phẩm, Biến thể, Linh kiện 3D chỉ bật hoặc gửi khi `role === "ADMIN"`, còn `STAFF` thấy badge chỉ xem và thao tác bình thường trên Orders & Bookings theo đúng `[Authorize(Roles = ...)]` của Backend).

---

## 1. Bổ sung TypeScript Contracts (`frontend/src/lib/types.ts`)

Thêm các DTO khớp `Gearvn.Core/DTOs/Admin/*`:
- `LowStockAlertDto`, `DailyRevenuePointDto`, `TopCustomComponentDto`, `AdminAnalyticsOverviewDto`
- `AdminVariantDto`, `AdminProductSummaryDto`, `CreateAdminProductRequest`, `UpdateAdminProductRequest`, `CreateAdminVariantRequest`, `UpdateAdminVariantRequest`
- `AdminCustomComponentDto`, `CreateAdminCustomComponentRequest`, `UpdateAdminCustomComponentRequest`
- `AdminOrderStatusHistoryDto`, `AdminPaymentTransactionDto`, `AdminOrderDetailDto`, `UpdateOrderStatusRequest`
- `UpdateBookingStatusRequest`, `CheckInQrRequest`, `UpdateBookingItemPreparedRequest`, `CreateBlockedSlotRequest`, `BlockedSlotDto`

---

## 2. Layout & RBAC Guard (`/admin/layout.tsx` & `frontend/src/components/admin/AdminShell.tsx`)

1. **RBAC Guard nghiêm ngặt**:
   - Đợi `useAuthStore().hasHydrated` / `refreshProfile` hoàn tất; nếu chưa đăng nhập -> hiển thị màn yêu cầu đăng nhập tài khoản `ADMIN`/`STAFF` (kèm nút mở Auth Modal).
   - Nếu `user.role !== "ADMIN" && user.role !== "STAFF"` (tức `CUSTOMER`) -> chặn hiển thị nội dung quản trị, hiển thị màn `403 Forbidden — Khu vực chỉ dành cho Quản trị viên & Kỹ thuật viên GEARVN` kèm nút quay về `/` (gắn `data-testid="admin-forbidden"` để kiểm chứng).
2. **Điều hướng Admin**:
   - Sidebar desktop (`1440px`) + thanh tab/drawer di động (`390px`) gồm 4 mục:
     - `/admin` (Tổng quan KPI)
     - `/admin/products` (Sản phẩm & Kho linh kiện 3D)
     - `/admin/orders` (Đơn hàng & Lắp ráp Custom)
     - `/admin/bookings` (Lịch Showroom & Prep Checklist)
   - Trong `Header.tsx` hoặc `AccountClient.tsx`: bổ sung liên kết nhanh `Admin Portal` (`/admin`) chỉ hiển thị khi `user?.role === "ADMIN" || user?.role === "STAFF"`.

---

## 3. Bốn Trang Quản Trị Chính

### A. `/admin` — Tổng quan (`AdminDashboardClient.tsx`)
- Gọi `GET /api/admin/analytics/overview?lowStockThreshold=5`.
- Hiển thị 6 KPI chính (`TodayRevenueVnd`, `MonthRevenueVnd`, `TotalOrders`, `StandardOrdersCount`, `Custom3dOrdersCount`, `TodayBookingsCount`).
- Biểu đồ cột SVG/CSS doanh thu 30 ngày (`DailyRevenue30Days` có tooltip/label khi hover/tap).
- Bảng cảnh báo tồn kho thấp (`LowStockAlerts` — phân biệt `VARIANT` vs `CUSTOM_COMPONENT`) và Top linh kiện 3D được build nhiều nhất (`TopCustomComponents`).

### B. `/admin/products` — Sản phẩm, Biến thể & Kho linh kiện 3D (`AdminProductsClient.tsx`)
- **Tab 1 — Sản phẩm & Biến thể**:
  - Nạp `GET /api/admin/products` (lọc `status`, `categorySlug`, `search`, phân trang) + `GET /api/categories` để chọn danh mục khi tạo mới.
  - Modal / form Tạo mới (`POST /api/admin/products`), Sửa (`PATCH /api/admin/products/{id}`), Ẩn/Archive (`DELETE /api/admin/products/{id}`).
  - Mở rộng từng sản phẩm để quản lý danh sách Biến thể (`POST /api/admin/products/{productId}/variants`, `PATCH /api/admin/variants/{variantId}`, `DELETE /api/admin/variants/{variantId}` — cập nhật nhanh tồn kho `stockQty` / giá / kích hoạt).
- **Tab 2 — Kho linh kiện 3D (`CustomComponentOption`)**:
  - Nạp `GET /api/admin/custom-components?productSlug=...` (lọc theo `gearvn-k75-pro`, `gearvn-arc-01`, `gearvn-m1-pro`).
  - Cho phép sửa nhanh `stockQty`, `priceDelta`, `swatchHex`, `soundProfile`, `isActive` qua `PATCH /api/admin/custom-components/{id}`, ẩn qua `DELETE ...`, hoặc tạo mới (`POST /api/admin/custom-components` khi chọn `groupId` từ các option hiện có / catalog).

### C. `/admin/orders` — Đơn hàng & Quy trình Lắp ráp Custom (`AdminOrdersClient.tsx`)
- Nạp `GET /api/admin/orders` với bộ lọc `orderStatus`, `paymentStatus`, `search` (mã đơn / tên / email), phân trang.
- Mở Drawer / Modal chi tiết (`GET /api/admin/orders/{id}`):
  - Thông tin khách hàng, địa chỉ giao hàng, tổng tiền (`subtotal`, `discountAmount`, `shippingFee`, `totalAmount`).
  - **Chi tiết từng sản phẩm**: Với đơn `CUSTOM_3D`, parse `customSnapshotJson` để hiển thị đầy đủ **Bảng BOM lắp ráp** (từng mã linh kiện, nội dung khắc laser `engravingText`, `shareCode` kèm link xem lại 3D `/studio-3d/{slug}?build={shareCode}`).
  - Lịch sử giao dịch SePay (`paymentTransactions`) & lịch sử chuyển trạng thái (`statusHistories`).
  - Form cập nhật trạng thái (`PATCH /api/admin/orders/{id}/status`): `PENDING` -> `CONFIRMED` -> `BUILDING_CUSTOM` -> `SHIPPING` -> `DELIVERED` hoặc `CANCELLED` (có cảnh báo rõ: hủy đơn sẽ **tự động hoàn kho** nguyên tử trên Backend).

### D. `/admin/bookings` — Lịch Showroom, Prep Checklist & Khóa Slot (`AdminBookingsClient.tsx`)
- Nạp `GET /api/showrooms` + `GET /api/admin/bookings` (lọc theo Showroom, Station, khoảng ngày `dateFrom`/`dateTo`, `status`).
- **Quét / Nhập Check-in QR nhanh**: Ô nhập `qrToken` hoặc `bookingCode` gọi `POST /api/admin/bookings/check-in-qr`.
- **Danh sách lịch hẹn theo Station**:
  - **Prep Checklist**: Checkbox từng thiết bị trong `booking.items` gọi `PATCH /api/admin/bookings/{id}/items/{itemId}/prepared` (`{ preparedChecked }`), hiển thị rõ `shareCode` nếu khách đặt thử cấu hình 3D.
  - Đổi trạng thái lịch hẹn (`PATCH /api/admin/bookings/{id}/status`: `CONFIRMED`, `CHECKED_IN`, `COMPLETED`, `NO_SHOW`, `CANCELLED`).
- **Khu vực Khóa / Mở khóa khung giờ bảo trì (`Block-slot`)**:
  - Form chọn Showroom -> Station -> Ngày -> Khung giờ -> Lý do gọi `POST /api/admin/stations/{stationId}/block-slot`, danh sách các slot vừa khóa kèm nút mở khóa (`DELETE /api/admin/stations/blocked-slots/{blockedSlotId}`).

---

## 4. Tiêu chuẩn Kiểm chứng (Verification Gates)

Thực hiện toàn bộ trong `d:\Learning\C#\GEARVN\frontend`:
1. `npx.cmd tsc --noEmit` -> Exit code `0`, 0 lỗi TypeScript.
2. `npm.cmd run build` -> Exit code `0`, build sạch 4 route mới `/admin`, `/admin/products`, `/admin/orders`, `/admin/bookings`.
3. Kiểm tra trình duyệt headless ở `1440x900` và `390x844` (rồi tắt server tạm sạch sẽ):
   - Mở `/admin`, `/admin/products`, `/admin/orders`, `/admin/bookings` ở trạng thái chưa đăng nhập -> xác nhận RBAC guard chặn hiển thị dữ liệu quản trị (`[data-testid="admin-forbidden"]` hoặc prompt đăng nhập), 0 hydration errors, 0 horizontal overflow (`scrollWidth <= clientWidth`).
   - Kiểm tra thêm với tài khoản giả lập/seed (hoặc chạy kết hợp backend nếu tiện, hoặc kiểm tra UI guard + route rendering) bảo đảm không có lỗi runtime React/JS.
