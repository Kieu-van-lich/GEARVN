# Task #6: Phase 5A — Backend Admin APIs (Analytics, Products/3D CRUD, Orders & Bookings)

- **Trạng thái**: `IN_PROGRESS` (Đang giao cho Worker — Cuộc trò chuyện 1)
- **Phạm vi**: Chỉ thao tác trong thư mục `backend/` (`Gearvn.Core`, `Gearvn.Infrastructure`, `Gearvn.Api`, `Gearvn.Tests`). Không chỉnh sửa `frontend/`, `demo/`, `ai-service/` hay `Headphone/`.

---

## 1. Mục Tiêu

Hoàn tất chặng cuối của **Backend REST API** (`Gearvn.Api`) với toàn bộ API quản trị được bảo vệ chặt chẽ bằng RBAC (`ADMIN` / `STAFF`):
1. **Analytics Overview**: Tổng hợp doanh thu ngày/tháng, tách đơn thường vs đơn Custom 3D, lịch hôm nay, cảnh báo tồn kho thấp, doanh thu 30 ngày và top linh kiện 3D.
2. **Quản trị Sản phẩm, Biến thể & Kho Linh kiện 3D**: CRUD sản phẩm (`DRAFT`/`ACTIVE`/`ARCHIVED`), biến thể, ảnh (chặn base64), và linh kiện 3D (`PriceDelta`, `StockQty`, `SwatchHex`, `PbrMaterialJson`, `SoundProfile`).
3. **Quản trị Đơn hàng**: Lọc/chi tiết BOM + lịch sử trạng thái + giao dịch SePay; chuyển trạng thái theo state machine kèm **hoàn kho nguyên tử** khi chuyển sang `CANCELLED` hoặc `RETURNED`.
4. **Quản trị Lịch đặt Showroom**: Lọc lịch hẹn, check-in bằng `qrToken`/`bookingCode`, checklist chuẩn bị thiết bị (`PreparedChecked`), khóa/mở slot bảo trì (`StationBlockedSlots`).

---

## 2. Phạm Vi File Dự Kiến Tạo / Sửa

- **`Gearvn.Core/DTOs/Admin/`** (tạo mới):
  - `AdminAnalyticsOverviewDto.cs`: KPI doanh thu hôm nay & tháng này (VNĐ, tính theo giờ VN UTC+7), `TotalOrders`, `StandardOrdersCount`, `Custom3dOrdersCount`, `TodayBookingsCount`, `LowStockAlerts` (danh sách `LowStockAlertDto` gồm loại `VARIANT` / `COMPONENT`, `Code`, `Name`, `StockQty`), `DailyRevenue30Days`, `TopCustomComponents`.
  - `AdminProductDtos.cs`: `AdminProductListQuery`, `AdminProductSummaryDto`, `UpsertProductRequest`, `UpsertVariantRequest`, `AdminCustomComponentDto`, `UpsertCustomComponentRequest`.
  - `AdminOrderDtos.cs`: `AdminOrderListQuery`, `AdminOrderDetailDto` (đầy đủ `Items` + `StatusHistories` + `PaymentTransactions`), `UpdateOrderStatusRequest` (`ToStatus`, `Note`).
  - `AdminBookingDtos.cs`: `AdminBookingListQuery`, `UpdateBookingStatusRequest`, `CheckInQrRequest`, `UpdateBookingItemPreparedRequest`, `CreateBlockedSlotRequest`, `BlockedSlotDto`.
- **`Gearvn.Core/Interfaces/`** (tạo mới):
  - `IAdminService.cs` (hoặc tách `IAdminAnalyticsService`, `IAdminCatalogService`, `IAdminOrderService`, `IAdminBookingService` — giữ giao diện rõ ràng, dễ bảo trì).
- **`Gearvn.Infrastructure/Services/Admin/`** (tạo mới):
  - Triển khai các Admin services tương ứng.
- **`Gearvn.Api/Controllers/`** (tạo mới, giữ nguyên `AdminAuthProbeController.cs` để bảo toàn test Task #1):
  - `AdminAnalyticsController.cs` (`[Route("api/admin/analytics")]`, `[Authorize(Roles = "ADMIN,STAFF")]`)
  - `AdminProductsController.cs` (`[Route("api/admin")]`)
  - `AdminOrdersController.cs` (`[Route("api/admin/orders")]`, `[Authorize(Roles = "ADMIN,STAFF")]`)
  - `AdminBookingsController.cs` (`[Route("api/admin")]`, `[Authorize(Roles = "ADMIN,STAFF")]`)
- **`Gearvn.Api/Program.cs`**: Đăng ký DI cho các Admin service mới.
- **`Gearvn.Tests/AdminApiTests.cs`**: Bộ xUnit integration tests đầy đủ.

---

## 3. Hợp Đồng Endpoints & Phân Quyền RBAC

### 3.1. Analytics (`[Authorize(Roles = "ADMIN,STAFF")]`)
- `GET /api/admin/analytics/overview?lowStockThreshold=5`:
  - Doanh thu tính từ các đơn không bị hủy/hoàn (`OrderStatus != "CANCELLED" && OrderStatus != "RETURNED"`).
  - Tách biệt đơn `STANDARD` vs `CUSTOM_3D` dựa trên `OrderItems.Any(i => i.ItemType == "CUSTOM_3D")`.
  - Cảnh báo tồn kho thấp lấy cả `ProductVariants` (`IsActive && StockQty <= threshold`) và `CustomComponents` (`IsActive && StockQty <= threshold`).

### 3.2. Products, Variants & Custom Components
- `GET /api/admin/products` (`[Authorize(Roles = "ADMIN,STAFF")]`): Lọc theo `status` (`ALL`/`ACTIVE`/`DRAFT`/`ARCHIVED`), `categorySlug`, `search`, phân trang.
- `POST /api/admin/products` (`[Authorize(Roles = "ADMIN")]`): Tạo sản phẩm mới (có thể kèm ảnh URL hợp lệ — **chặn `data:` base64**).
- `PATCH /api/admin/products/{id}` (`[Authorize(Roles = "ADMIN")]`): Cập nhật thông tin, `SpecsJson`, `IsCustomizable3D`, `IsExperienceable`, `Status`.
- `DELETE /api/admin/products/{id}` (`[Authorize(Roles = "ADMIN")]`): Soft-archive đặt `Status = "ARCHIVED"` (bảo toàn FK với `OrderItems`/`BookingItems`).
- `POST /api/admin/products/{productId}/variants` (`[Authorize(Roles = "ADMIN")]`) & `PATCH /api/admin/variants/{variantId}` (`[Authorize(Roles = "ADMIN")]`) & `DELETE /api/admin/variants/{variantId}` (`IsActive = false`).
- `GET /api/admin/custom-components?productSlug=...` (`[Authorize(Roles = "ADMIN,STAFF")]`): Danh sách linh kiện 3D kèm thông tin nhóm & sản phẩm.
- `POST /api/admin/custom-components`, `PATCH /api/admin/custom-components/{id}`, `DELETE /api/admin/custom-components/{id}` (`IsActive = false`) — đều yêu cầu `[Authorize(Roles = "ADMIN")]`.

### 3.3. Orders (`[Authorize(Roles = "ADMIN,STAFF")]`)
- `GET /api/admin/orders`: Lọc theo `orderStatus`, `paymentStatus`, `search` (`OrderCode` / `GuestEmail`), phân trang.
- `GET /api/admin/orders/{id:guid}`: Chi tiết đầy đủ gồm `Items` (`ConfigSnapshotJson` BOM), `StatusHistories`, `PaymentTransactions`.
- `PATCH /api/admin/orders/{id:guid}/status`:
  - **State Machine hợp lệ**:
    - `PENDING` $\rightarrow$ `CONFIRMED`, `CANCELLED`
    - `CONFIRMED` $\rightarrow$ `BUILDING_CUSTOM`, `SHIPPING`, `CANCELLED`
    - `BUILDING_CUSTOM` $\rightarrow$ `SHIPPING`, `CANCELLED`
    - `SHIPPING` $\rightarrow$ `DELIVERED`, `RETURNED`
    - Từ `CANCELLED`, `DELIVERED`, `RETURNED` không được chuyển sang trạng thái khác (`400 Bad Request`).
  - Ghi `OrderStatusHistory` (`FromStatus`, `ToStatus`, `ChangedBy`, `Note`).
  - **Hoàn kho nguyên tử khi chuyển sang `CANCELLED` hoặc `RETURNED`**:
    - Item `STANDARD`: tìm `ProductVariant` theo `Sku == item.SkuOrBuildCode` và cộng lại `item.Quantity`.
    - Item `CUSTOM_3D`: parse `item.ConfigSnapshotJson` bằng `CartService.ExtractComponentCodes` và cộng lại `item.Quantity` cho từng `CustomComponent`.
    - Nếu `order.VoucherId.HasValue` và `Voucher.UsedCount > 0`: giảm `UsedCount` đi `1`.

### 3.4. Bookings & Stations (`[Authorize(Roles = "ADMIN,STAFF")]`)
- `GET /api/admin/bookings`: Lọc theo `showroomId`, `stationId`, `dateFrom`, `dateTo`, `status`.
- `PATCH /api/admin/bookings/{id:guid}/status`: Cập nhật `PENDING` / `CONFIRMED` / `CHECKED_IN` / `COMPLETED` / `CANCELLED` / `NO_SHOW` (kiểm tra status nằm trong danh sách hợp lệ).
- `POST /api/admin/bookings/check-in-qr`: Nhận `{ qrToken, bookingCode }` (ít nhất 1 trong 2), kiểm tra booking tồn tại & không ở trạng thái `CANCELLED`/`NO_SHOW`, chuyển `Status = "CHECKED_IN"`.
- `PATCH /api/admin/bookings/{id:guid}/items/{itemId:guid}/prepared`: Cập nhật `PreparedChecked` (`bool`).
- `POST /api/admin/stations/{stationId:guid}/block-slot`: Tạo `StationBlockedSlot` cho `(StationId, BlockedDate, TimeSlot, Reason)`; nếu slot đã bị khóa trùng $\rightarrow$ `409 Conflict`.
- `DELETE /api/admin/stations/blocked-slots/{blockedSlotId:guid}`: Xóa khóa bảo trì (`204 No Content`).

---

## 4. Ràng Buộc Kỹ Thuật

1. **Không tạo Migration mới**.
2. **Giữ nguyên `AdminAuthProbeController.cs`** (`GET /api/admin/ping`) và không làm vỡ bất kỳ test nào trong 39 test hiện tại.
3. Chặn ảnh `data:` base64 trong mọi API thêm/sửa sản phẩm.

---

## 5. Tiêu Chí Nghiệm Thu (`AdminApiTests.cs`)

- [ ] **RBAC Matrix**:
  - `CUSTOMER` bị chặn `403 Forbidden` trên các route `/api/admin/*`.
  - `STAFF` truy cập được `analytics`, `orders`, `bookings`, `GET /api/admin/products`, nhưng bị chặn `403 Forbidden` khi gọi `POST /api/admin/products` hoặc `PATCH /api/admin/custom-components/{id}`.
  - `ADMIN` thực hiện thành công toàn bộ CRUD.
- [ ] **CRUD Product / Variant / CustomComponent**: Tạo sản phẩm mới + variant + sửa `PriceDelta`/`StockQty` của `CustomComponent` + soft archive `ARCHIVED` (và kiểm tra sản phẩm `ARCHIVED` ẩn khỏi public `GET /api/products`).
- [ ] **Order Status Workflow & Hoàn kho**:
  - Tạo đơn 1 món `STANDARD` (hoặc `CUSTOM_3D`) $\rightarrow$ xác nhận kho giảm `1`.
  - Admin chuyển trạng thái `PENDING` $\rightarrow$ `CONFIRMED` $\rightarrow$ `CANCELLED` $\rightarrow$ xác nhận kho được **hoàn lại đúng +1**, có đủ `OrderStatusHistories`, và chuyển tiếp từ `CANCELLED` sang `SHIPPING` bị từ chối `400`.
- [ ] **Admin Bookings & Block-Slot**:
  - Check-in thành công bằng `qrToken` (`CHECKED_IN`), cập nhật `PreparedChecked = true`.
  - `POST /api/admin/stations/{id}/block-slot` làm `GET /api/bookings/availability` hiện `BLOCKED`; `DELETE` mở lại `AVAILABLE`.
- [ ] **Analytics Overview**: Trả đúng KPI doanh thu, đếm đơn `STANDARD` vs `CUSTOM_3D`, cảnh báo tồn kho thấp.
- [ ] `dotnet test d:\Learning\C#\GEARVN\backend\Gearvn.slnx` PASS **100%**, `0 Error(s)`.
