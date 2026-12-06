# BÁO CÁO NGHIỆM THU TASK #23 — SEPAY SANDBOX (VÍ ẢO + MÔ PHỎNG WEBHOOK) & XÓA VĨNH VIỄN SẢN PHẨM (HARD DELETE)

- **Ngày nghiệm thu cục bộ**: `2026-12-06`
- **Nhánh hiện tại**: `staging/task-21` (chưa commit, chưa push, chưa deploy; `main` giữ nguyên `d8b0c21`; SePay Live Mode không bị tác động)

## 1. Hạng mục 1 — SePay Sandbox (Ví Ảo + Nút Mô Phỏng Thanh Toán Thành Công)
- **Tách biệt hoàn toàn Live vs Sandbox**:
  - `appsettings.json` đặt mặc định `SePay:SandboxMode = false` (không lộ khóa).
  - `appsettings.Development.json` bật `SePay:SandboxMode = true`, cấu hình riêng `SePay:Sandbox` với tài khoản ảo `MBBank 0000000001` (`KIEU VAN LICH (SANDBOX)`) khớp đúng tài khoản Test Mode trên `https://my.sepay.vn/testmode/bankaccount` và `WebhookApiKey` riêng (`gearvn-sepay-sandbox-webhook-key-2026`).
- **Luồng Webhook & Endpoint mô phỏng**:
  - `OrderService` sinh VietQR test (`acc=0000000001&bank=MB`) kèm cờ `SepayQr.IsSandbox = true`.
  - `POST /api/payments/sandbox/simulate-success` (`PaymentsController.cs` → `SepayPaymentService.SimulateSandboxPaymentAsync`) khóa cứng **`403 Forbidden`** khi `SandboxMode != true`, còn ở Sandbox sẽ dựng payload chuẩn SePay và gọi trực tiếp `ProcessWebhookAsync(...)` để chạy đúng luồng xác thực Apikey, idempotency, đối chiếu tiền, ghi `PaymentTransactions` (`Gateway = "SEPAY_SANDBOX"`), và chuyển đơn sang `PAID` / `CONFIRMED` kèm ghi chú `[SANDBOX]` trong `OrderStatusHistories`.
- **Frontend**:
  - `CheckoutClient.tsx` và `OrderTrackingClient.tsx` hiển thị badge **`CHẾ ĐỘ THỬ NGHIỆM · SEPAY SANDBOX`** và nút **`Mô phỏng thanh toán thành công`** ngay dưới mã QR khi chưa thanh toán.

## 2. Hạng mục 2 — Xóa Vĩnh Viễn Sản Phẩm (Hard Delete) & Dọn File Ảnh
- **Backend (`DELETE /api/admin/products/{id:guid}` — chỉ `ADMIN`)**:
  - Chặn **`409 Conflict`** nếu sản phẩm có dòng tham chiếu trong `OrderItems` và hướng dẫn dùng nút **Lưu trữ**.
  - Trong 1 transaction (`CreateExecutionStrategy().ExecuteAsync`), xóa theo đúng 4 giai đoạn khóa ngoại: `CartItems`/`BookingItems` → `SavedConfigurations`/`ProductImages`/`Reviews`/`CustomComponents` → `CustomComponentGroups`/`ProductVariants` → `Products`.
  - Sau khi DB commit thành công, xóa file ảnh cục bộ trong `frontend/public/images/products/` (bảo vệ `placeholder-gear.svg`, giữ nguyên file dùng chung, chống path traversal qua `Path.GetFullPath`, tự dọn thư mục con rỗng).
- **Frontend (`AdminProductsClient.tsx`)**:
  - Tách riêng nút **`Lưu trữ` / `Hiện lại`** (`PATCH`) và nút **`Xóa vĩnh viễn`** (`DELETE` qua modal xác nhận). Khi bị chặn `409`, modal hiển thị rõ thông báo và nút chuyển nhanh sang **Lưu trữ**.

## 3. Kết quả kiểm chứng độc lập (Build / Lint / Test / E2E)
- `dotnet test --nologo d:\Learning\C#\GEARVN\backend\Gearvn.slnx` → Exit `0` (**55/55 PASS**, `Failed: 0, Skipped: 0`).
- `ai-service`: `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` → Exit `0` (**4/4 PASS**).
- `frontend`: `npx.cmd tsc --noEmit` (Exit `0`), `npm.cmd run lint` (Exit `0`, 0 errors / 13 cảnh báo `@next/next/no-img-element` có sẵn), `npm.cmd run build` (Exit `0`, 14/14 routes).
- **E2E live trên Chrome + SQL Server `GearvnGearDb` + ổ đĩa**:
  - SePay Sandbox: xác nhận QR ảo `MB 0000000001` khớp `my.sepay.vn/testmode/qr`; bấm nút **Mô phỏng thanh toán thành công** chuyển tức thì `PAID`/`CONFIRMED` (`SBX-GVN20261206FJ4G`, `Gateway = SEPAY_SANDBOX`); đơn test đã dọn gọn và hoàn kho.
  - Hard Delete: xóa sản phẩm test `e2e-task23-hard-delete-sample` (có ảnh local tạm + `CartItems`) → SQL Server còn `0` dòng ở mọi bảng, file ảnh và thư mục tạm trên ổ đĩa bị xóa sạch, `placeholder-gear.svg` còn nguyên; thử xóa `gearvn-pad-obsidian` dính `OrderItems` bị chặn `409 Conflict` đúng quy định.
- **Cổng an toàn**: `OPEN_PORTS=0` (`3000`, `5015`, `7860` trống).
