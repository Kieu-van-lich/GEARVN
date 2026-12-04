# Báo Cáo Nghiệm Thu Task #3: Phase 2B — Cart, Voucher, Orders & SePay VietQR Webhook

- **Ngày nghiệm thu**: `2026-12-03`
- **Trạng thái nghiệm thu**: **ĐẠT (APPROVED)** — Hoàn tất trọn vẹn **Phase 2** trên Backend (`backend/`).
- **Đơn vị thực thi**: Worker (`a482f5d3-7649-4051-ab12-9ff8f4bc4aa9`)
- **Đơn vị nghiệm thu**: Orchestrator (`cc9804a2-5f96-4a09-8b61-0e9fc0df9a51`)

---

## 1. Kết Quả Kiểm Chứng Độc Lập

- **Lệnh kiểm thử**: `dotnet test d:\Learning\C#\GEARVN\backend\Gearvn.slnx --no-restore --verbosity minimal`
- **Kết quả thực tế**: **Passed: 30, Failed: 0, Skipped: 0, Total: 30** (25 test trước + 5 integration test mới trong `CommerceAndSepayTests.cs`).
- **Kiểm tra cấu trúc & phạm vi thay đổi**:
  - `Migrations/` giữ nguyên duy nhất `20261203100523_InitialCreate`.
  - `appsettings.json` chỉ thêm cấu hình mặc định `SePay` (để rỗng `AccountNumber`, `WebhookApiKey`) và `Shipping`, không lưu secret thật.
  - Toàn bộ thay đổi chỉ nằm trong `backend/`.

---

## 2. Đối Chiếu Tiêu Chí Nghiệm Thu (Checklist Review)

| Hạng mục kiểm tra | Kết quả | Chi tiết đối chiếu trong code |
| :--- | :---: | :--- |
| **Giỏ hàng (`CartService`, `CartController`)** | **ĐẠT** | Hỗ trợ song song JWT `userId` và header `X-Cart-Session`; kiểm tra tồn kho thực tế cho cả SKU `STANDARD` lẫn `CUSTOM_3D`; hỗ trợ `POST /api/cart/merge` gộp giỏ khách vãng lai vào tài khoản khi đăng nhập; lấy đơn giá từ DB (`ProductVariant` / `SavedConfiguration.ComputedPrice`). |
| **Mã giảm giá (`VoucherService`, `VouchersController`)** | **ĐẠT** | Kiểm tra `IsActive`, khoảng thời gian hiệu lực, `UsedCount < UsageLimit`, `MinOrderValue`; tính đúng `PERCENT` (có trần `MaxDiscount`) và `FIXED`. |
| **Đặt hàng & Chống Oversell (`OrderService`, `OrdersController`)** | **ĐẠT** | Tính lại toàn bộ `Subtotal`, `DiscountAmount`, `ShippingFee`, `TotalAmount` ở server; sinh `OrderCode` liền không gạch ngang (`GVNyyyyMMddXXXX`); trừ kho nguyên tử (`ExecuteSqlInterpolatedAsync` trong Transaction cho SQL Server, `SemaphoreSlim` cho InMemory DB), test concurrent `StockQty = 1` cho đúng 1x `201 Created`, 1x `409 Conflict`, `StockQty == 0`. |
| **Tra cứu & Bảo mật đơn hàng** | **ĐẠT** | `GET /api/orders/{orderCode}` chống IDOR (chỉ chủ đơn / khớp `guestEmail` / `ADMIN` / `STAFF`), `GET /api/orders/{orderCode}/payment-status` trả tối thiểu trạng thái thanh toán cho polling mà không lộ PII, `GET /api/orders/my` yêu cầu `[Authorize]`. |
| **SePay VietQR & Webhook (`SepayPaymentService`, `PaymentsController`)** | **ĐẠT** | Tạo URL QR động `https://qr.sepay.vn/img?...` khi chọn `SEPAY_VIETQR`; webhook kiểm tra `Authorization: Apikey` bằng `CryptographicOperations.FixedTimeEquals` (`401` nếu sai/thiếu), lọc `transferType == "in"`, parse `OrderCode` bằng Regex, chặn thanh toán thiếu tiền (`amount_mismatch`, giữ `UNPAID`), idempotent theo `ExternalTxId`/`SepayTransactionId`, cập nhật `PAID` + `CONFIRMED` + ghi `OrderStatusHistory` + `PaymentTransaction`. |

---

## 3. Quyết Định Điều Phối Tiếp Theo

- Đóng **Task #3** (`DONE`), hoàn tất **Phase 2**.
- Chuyển tiếp sang **Task #4 (Phase 3A — Backend 3D Customizer API & Dynamic Pricing Engine)**.
