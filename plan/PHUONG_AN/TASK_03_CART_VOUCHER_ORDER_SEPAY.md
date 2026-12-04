# Task #3: Phase 2B — Cart, Voucher, Orders (Atomic Stock) & SePay VietQR Webhook

- **Trạng thái**: `IN_PROGRESS` (Đang giao cho Worker — Cuộc trò chuyện 1)
- **Phạm vi**: Chỉ thao tác trong thư mục `backend/` (`Gearvn.Core`, `Gearvn.Infrastructure`, `Gearvn.Api`, `Gearvn.Tests`). Không chỉnh sửa `frontend/`, `demo/`, `ai-service/` hay `Headphone/`.

---

## 1. Mục Tiêu

Hoàn thiện trọn vẹn luồng thương mại điện tử trên Backend:
1. **Giỏ hàng (`Cart`)**: Hỗ trợ song song khách vãng lai (`X-Cart-Session`) và user đã đăng nhập (JWT), hỗ trợ gộp giỏ hàng khi login (`POST /api/cart/merge`), chứa được cả SKU chuẩn (`STANDARD`) và cấu hình Custom 3D (`CUSTOM_3D`).
2. **Mã giảm giá (`Voucher`)**: Kiểm tra điều kiện, hạn dùng, lượt dùng và tính số tiền giảm VNĐ (`PERCENT` có trần `MaxDiscount`, `FIXED`).
3. **Đặt hàng (`Order`)**: Tạo đơn từ giỏ hàng hoặc danh sách item trực tiếp, tính lại toàn bộ tiền hàng/giảm giá/phí ship ở Server, trừ kho nguyên tử chống oversell, chốt snapshot giá & cấu hình vào `OrderItems`, hỗ trợ `COD` và `SEPAY_VIETQR` (sinh QR động).
4. **SePay VietQR Webhook**: Xác thực `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>`, parse `orderCode`, đối chiếu `transferAmount >= totalAmount`, xử lý idempotent theo `externalTxId` (`SepayTransactionId`), ghi `PaymentTransactions` + cập nhật `PAID` / `CONFIRMED`.

---

## 2. Phạm Vi File Dự Kiến Tạo / Sửa

- **`Gearvn.Core/DTOs/Commerce/`** (tạo mới):
  - `CartDto.cs`, `CartItemDto.cs`, `AddCartItemRequest.cs`, `UpdateCartItemRequest.cs`
  - `ValidateVoucherRequest.cs`, `VoucherValidationDto.cs`
  - `ShippingAddressDto.cs`, `CreateOrderRequest.cs`, `OrderDto.cs`, `OrderItemDto.cs`, `OrderPaymentStatusDto.cs`, `SepayQrInfoDto.cs`
  - `SepayWebhookPayload.cs`, `SepayWebhookResultDto.cs`
- **`Gearvn.Core/Interfaces/`** (tạo mới):
  - `ICartService.cs`, `IVoucherService.cs`, `IOrderService.cs`, `ISepayPaymentService.cs`
- **`Gearvn.Infrastructure/Services/Commerce/`** (tạo mới):
  - `CartService.cs`, `VoucherService.cs`, `OrderService.cs`, `SepayPaymentService.cs`
- **`Gearvn.Api/Controllers/`** (tạo mới):
  - `CartController.cs` (`[Route("api/cart")]`)
  - `VouchersController.cs` (`[Route("api/vouchers")]`)
  - `OrdersController.cs` (`[Route("api/orders")]`)
  - `PaymentsController.cs` (`[Route("api/payments")]`)
- **`Gearvn.Api/appsettings.json`** (bổ sung cấu hình mặc định **không chứa secret**):
  - `"SePay": { "BankCode": "MB", "AccountNumber": "", "AccountName": "GEARVN ATELIER", "WebhookApiKey": "" }`
  - `"Shipping": { "FreeShippingThresholdVnd": 1000000, "StandardFeeVnd": 30000 }`
- **`Gearvn.Api/Program.cs`**: Đăng ký DI cho `ICartService`, `IVoucherService`, `IOrderService`, `ISepayPaymentService`.
- **`Gearvn.Tests/CommerceAndSepayTests.cs`**: Bộ test integration đầy đủ.

---

## 3. Chi Tiết Nghiệp Vụ & Hợp Đồng API

### 3.1. Cart (`/api/cart`)
- **Nhận diện chủ giỏ**: Đọc `userId` từ JWT (nếu đã login) hoặc header `X-Cart-Session` (khách vãng lai). Với thao tác ghi (`POST`/`PATCH`/`DELETE`), nếu cả hai đều rỗng $\rightarrow$ `400 Bad Request`.
- `GET /api/cart`: Trả `CartDto` (`Id`, `Items`, `TotalQuantity`, `Subtotal`). Nếu chưa có giỏ, trả giỏ rỗng (`Subtotal = 0`, `Items = []`).
- `POST /api/cart/items`:
  - Hỗ trợ `variantId` (SKU chuẩn) hoặc `savedConfigId` / `shareCode` (bản build 3D).
  - Với SKU chuẩn: kiểm tra `Product.Status == "ACTIVE"`, `ProductVariant.IsActive == true`, `StockQty >= newQty`.
  - Với bản build 3D (`SavedConfiguration`): lấy giá từ `SavedConfiguration.ComputedPrice`, không tin giá client gửi lên.
  - Nếu item cùng `(ProductId, VariantId, SavedConfigId)` đã tồn tại (khi `SavedConfigId == null` hoặc trùng `SavedConfigId`) thì cộng dồn `Quantity` (kiểm tra tổng số lượng không vượt `StockQty`).
- `PATCH /api/cart/items/{id}`: Cập nhật `Quantity` (nếu `<= 0` thì xóa item; nếu `> StockQty` trả `409 Conflict`). Chỉ cho phép sửa item thuộc chính giỏ của `userId` / `X-Cart-Session` hiện tại (`404` nếu không thuộc quyền).
- `DELETE /api/cart/items/{id}`: Xóa item thuộc chính giỏ hiện tại (`204 No Content` hoặc `404`).
- `POST /api/cart/merge` (`[Authorize]`): Đọc `sessionToken` từ body hoặc header `X-Cart-Session`, gộp toàn bộ item từ giỏ session vào giỏ của `userId` (cộng dồn nếu trùng), rồi xóa giỏ session.

### 3.2. Voucher (`/api/vouchers`)
- `POST /api/vouchers/validate`: Nhận `code` và `subtotal` (VNĐ).
  - Kiểm tra tồn tại (so khớp uppercase/trim), `IsActive == true`, `ValidFrom <= UtcNow <= ValidTo`, `UsedCount < UsageLimit`, `subtotal >= MinOrderValue`.
  - Tính `DiscountAmount`:
    - `PERCENT`: `Math.Min(subtotal * DiscountValue / 100, MaxDiscount ?? long.MaxValue)`
    - `FIXED`: `Math.Min(DiscountValue, subtotal)`
  - Trả `VoucherValidationDto` (`IsValid`, `Code`, `DiscountAmount`, `Message`).

### 3.3. Orders (`/api/orders`)
- `POST /api/orders`:
  - Nhận `ShippingAddress` (`ReceiverName`, `Phone`, `ProvinceCity`, `District`, `Ward`, `StreetDetail`), `GuestEmail` (bắt buộc nếu chưa login), `PaymentMethod` (`"COD"` | `"SEPAY_VIETQR"`), `VoucherCode` (optional), `Note`, `SessionToken` (fallback đọc `X-Cart-Session`), và optional `Items` (nếu muốn đặt trực tiếp mà không qua giỏ hàng; nếu không truyền thì lấy từ giỏ hàng hiện tại của user/session).
  - Nếu giỏ hàng rỗng và không truyền `Items` $\rightarrow$ `400 Bad Request`.
  - **Tính tiền & Trừ kho nguyên tử (Atomic)**:
    - Tính lại `Subtotal`, áp dụng voucher (nếu có `VoucherCode` nhưng không hợp lệ $\rightarrow$ `400 Bad Request`), tính `ShippingFee` (`Subtotal >= FreeShippingThresholdVnd ? 0 : StandardFeeVnd`), `TotalAmount = Math.Max(0, Subtotal - DiscountAmount + ShippingFee)`.
    - **Chống oversell (SQL Server & InMemory)**:
      - Nếu `_db.Database.IsRelational()`: Mở `BeginTransactionAsync`, thực thi `ExecuteSqlInterpolatedAsync` trừ kho `UPDATE ProductVariants SET StockQty = StockQty - {qty} WHERE Id = {variantId} AND StockQty >= {qty}` (và trừ `CustomComponents` nếu là `CUSTOM_3D` có danh sách mã linh kiện trong `SelectedComponentsJson`, trừ lượt `Voucher` với `UsedCount < UsageLimit`). Nếu bất kỳ câu lệnh nào `affectedRows == 0` $\rightarrow$ `RollbackAsync()` và trả `409 Conflict`.
      - Nếu chạy InMemory DB (test): Đồng bộ bằng `SemaphoreSlim` để kiểm tra & trừ `StockQty` an toàn trước `SaveChangesAsync`, đảm bảo **2 request đồng thời mua món còn `StockQty = 1` chỉ có 1 đơn thành công (`201 Created`) và đơn còn lại nhận `409 Conflict`**.
  - Sinh `OrderCode` chuỗi liền không gạch ngang (`GVN{yyyyMMdd}{4 ký tự ngẫu nhiên}`, ví dụ `GVN20261203A7F2`).
  - Tạo `Order`, `OrderItems` (snapshot đầy đủ `ItemType`, `ProductNameSnapshot`, `SkuOrBuildCode`, `ConfigSnapshotJson`, `PreviewImageUrl`, `UnitPriceSnapshot`, `Quantity`) và `OrderStatusHistory` (`FromStatus = null`, `ToStatus = "PENDING"`). Nếu đặt từ giỏ hàng thì xóa các item trong giỏ.
  - Nếu `PaymentMethod == "SEPAY_VIETQR"`, trả kèm `SepayQrInfoDto` với URL `https://qr.sepay.vn/img?acc={acc}&bank={bank}&amount={totalAmount}&des={orderCode}`.
- `GET /api/orders/{orderCode}`:
  - Nếu đơn có `UserId != null`: yêu cầu đã login là chủ đơn hoặc role `ADMIN`/`STAFF` (ngược lại trả `403`/`404`).
  - Nếu đơn khách vãng lai (`UserId == null`): yêu cầu query `guestEmail` khớp `Order.GuestEmail` (hoặc role `ADMIN`/`STAFF`).
- `GET /api/orders/{orderCode}/payment-status`:
  - Trả thông tin tối giản để polling checkout (`OrderCode`, `PaymentMethod`, `PaymentStatus`, `OrderStatus`, `TotalAmount`, `PaidAt`) — không lộ địa chỉ/SĐT cá nhân.
- `GET /api/orders/my` (`[Authorize]`): Trả danh sách đơn hàng của chính user hiện tại, sắp xếp mới nhất trước.

### 3.4. SePay VietQR Webhook (`/api/payments/sepay-webhook`)
- **Xác thực**: Đọc header `Authorization`. Bắt buộc khớp định dạng `Apikey <SePay:WebhookApiKey>` (so sánh constant-time bằng `CryptographicOperations.FixedTimeEquals`; nếu cấu hình key rỗng hoặc header sai $\rightarrow$ `401 Unauthorized`).
- **Payload SePay chuẩn** (`SepayWebhookPayload`): hỗ trợ các trường `id` (`long`/`string`), `gateway`, `transactionDate`, `accountNumber`, `code`, `content`, `transferType`, `transferAmount`, `accumulated`, `subAccount`, `referenceCode`, `description`.
- Chỉ xử lý khi `transferType` bằng `"in"` (nếu `"out"` bỏ qua an toàn trả `200`).
- Trích xuất `OrderCode` theo Regex `GVN[A-Z0-9]{8,20}` (không phân biệt hoa/thường) từ `code` hoặc `content`. Không tìm thấy hoặc không có đơn $\rightarrow$ `200 OK` (status `ignored`, tránh SePay retry vô hạn).
- **Idempotent**: Nếu `order.SepayTransactionId == externalTxId` hoặc `PaymentTransactions` đã có `ExternalTxId == externalTxId` $\rightarrow$ trả `200 OK` (`alreadyProcessed = true`), không cập nhật/ghi trùng.
- **Đối chiếu số tiền**: Nếu `payload.TransferAmount < order.TotalAmount` $\rightarrow$ **KHÔNG** đổi sang `PAID`, trả `200 OK` với trạng thái `amount_mismatch` (có thể ghi log cảnh báo).
- **Thanh toán hợp lệ (`TransferAmount >= TotalAmount`)**:
  - Đặt `order.PaymentStatus = "PAID"`, `order.SepayTransactionId = externalTxId`, `order.PaidAt = DateTime.UtcNow`.
  - Nếu `order.OrderStatus == "PENDING"` thì chuyển sang `"CONFIRMED"` và thêm `OrderStatusHistory` (`FromStatus = "PENDING"`, `ToStatus = "CONFIRMED"`, `ChangedBy = "SEPAY_WEBHOOK"`).
  - Thêm `PaymentTransaction` (`Gateway = "SEPAY"`, `ExternalTxId`, `TransferAmount`, `Content`, `ReferenceCode`, `RawPayloadJson`).

---

## 4. Ràng Buộc Kỹ Thuật

- **Không tạo Migration mới**.
- **Không lưu secret thật** (`WebhookApiKey`, `AccountNumber`) vào `appsettings.json`.
- Giữ nguyên 25 test cũ và bổ sung test toàn diện trong `CommerceAndSepayTests.cs`.

---

## 5. Tiêu Chí Nghiệm Thu (`CommerceAndSepayTests.cs`)

- [ ] Cart guest (`X-Cart-Session`) + thêm/sửa/xóa item + `POST /api/cart/merge` gộp vào tài khoản user khi login.
- [ ] Voucher `GEARVN10` giảm đúng 10% (trần `1.500.000₫`), từ chối khi dưới `MinOrderValue` hoặc mã không tồn tại.
- [ ] Đặt đơn `COD` và `SEPAY_VIETQR` từ giỏ: trừ kho đúng, xóa giỏ, sinh `OrderCode` liền không gạch ngang, trả URL QR SePay đúng `orderCode` & `totalAmount`, lưu `OrderItems` snapshot.
- [ ] **Concurrent Order Test**: 2 request đặt mua đồng thời biến thể chỉ còn `StockQty = 1` $\rightarrow$ đúng 1 đơn `201 Created`, đơn kia `409 Conflict`, `StockQty` còn `0`.
- [ ] **SePay Webhook**:
  - Sai/thiếu `Apikey` $\rightarrow$ `401`.
  - Chuyển thiếu tiền (`< TotalAmount`) $\rightarrow$ đơn vẫn `UNPAID`.
  - Chuyển đủ tiền $\rightarrow$ `PAID` + `CONFIRMED`, polling `/payment-status` thấy `PAID`.
  - Bắn lại cùng webhook `id` lần 2 $\rightarrow$ idempotent (`alreadyProcessed = true`), chỉ có 1 bản ghi `PaymentTransactions`.
- [ ] `dotnet test d:\Learning\C#\GEARVN\backend\Gearvn.slnx` PASS **100%**, `0 Error(s)`.
