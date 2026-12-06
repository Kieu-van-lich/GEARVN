# TASK #23 — SePay Sandbox (Ví Ảo + Mô Phỏng Webhook) & Xóa Vĩnh Viễn Sản Phẩm (Hard Delete)

- **Ngày giao**: `2026-12-06`
- **Người thực thi**: `[Worker]` (`a482f5d3-7649-4051-ab12-9ff8f4bc4aa9`)
- **Cổng an toàn**: Thực hiện & kiểm thử 100% cục bộ (`localhost:3000`, `:5015`, `:7860`) và trên **SePay Test Mode** (`https://my.sepay.vn/testmode`, dữ liệu tách biệt hoàn toàn, **TUYỆT ĐỐI KHÔNG chạm Live SePay hoặc Render/Vercel Production**). **KHÔNG `git commit`, KHÔNG `git push`, KHÔNG deploy**.

---

## Phần 1 — Chế Độ Thử Nghiệm SePay (Ví Ảo / Sandbox) & Nút "Mô phỏng thanh toán thành công"

### Thực trạng đã khảo sát trên SePay Test Mode (`my.sepay.vn/testmode`)
- Chủ dự án đã bật **Test mode** (`— dữ liệu không ảnh hưởng tài khoản thật`) và tạo sẵn tài khoản ngân hàng ảo:
  - Ngân hàng: **`MBBank`** (`BankCode = "MB"`)
  - Số tài khoản ảo: **`0000000001`**
  - Chủ tài khoản: **`KIEU VAN LICH`** (`ba_0VcXAY6chqmA4xwP862LJzSlJxt`)
- Hiện `https://my.sepay.vn/testmode/webhook` đang có `0` webhook.

### Yêu cầu triển khai
1. **Cấu hình Sandbox tách biệt hoàn toàn với Live** (`appsettings.json`, `appsettings.Development.json`):
   - Hỗ trợ `SePay:SandboxMode` (`true`/`false`), và khối `SePay:Sandbox` (`BankCode`, `AccountNumber`, `AccountName`, `WebhookApiKey`) tách hẳn khối Live (`SePay:BankCode`, `SePay:AccountNumber`, `SePay:AccountName`, `SePay:WebhookApiKey`).
   - Trong `appsettings.Development.json`: bật sẵn `SePay:SandboxMode = true`, `SePay:Sandbox:BankCode = "MB"`, `SePay:Sandbox:AccountNumber = "0000000001"`, `SePay:Sandbox:AccountName = "KIEU VAN LICH (SANDBOX)"`, `SePay:Sandbox:WebhookApiKey = "gearvn-sepay-sandbox-webhook-key-2026"`. Trong `appsettings.json` giữ `SandboxMode = false` và để rỗng key bí mật.
   - Trong `OrderService.MapToOrderDto(...)`: khi `SandboxMode == true`, lấy `BankCode` / `AccountNumber` / `AccountName` từ `SePay:Sandbox:*`, tạo `QrImageUrl` chuẩn `https://qr.sepay.vn/img?acc=0000000001&bank=MB&amount=...&des=...`, và gắn `IsSandbox = true` (JSON `isSandbox`) trong `SepayQrInfoDto` (cập nhật cả `OrderDto` / `SepayQrInfoDto` C# & TypeScript `frontend/src/lib/types.ts`).
   - Trong `SepayPaymentService.ProcessWebhookAsync(...)`: khi `SandboxMode == true`, đối chiếu `Authorization: Apikey <key>` bằng `SePay:Sandbox:WebhookApiKey` (tách biệt hoàn toàn key Live), lưu `PaymentTransaction.Gateway = "SEPAY_SANDBOX"` và ghi chú rõ `[SANDBOX]` trong `OrderStatusHistory`.
2. **Endpoint mô phỏng thanh toán Sandbox đi qua đúng luồng Webhook thật**:
   - Bổ sung `POST /api/payments/sandbox/simulate-success` (`[AllowAnonymous]` giống luồng thanh toán khách vãng lai, nhận `{ "orderCode": "GVN..." }`) trong `PaymentsController.cs` + `ISepayPaymentService.SimulateSandboxPaymentAsync(...)`.
   - **Khóa an toàn bắt buộc**: Nếu `SePay:SandboxMode != true`, trả ngay **`403 Forbidden`** (tuyệt đối không cho phép gọi ở chế độ Live!).
   - Tìm đơn hàng theo `orderCode` (`404` nếu không thấy, `400` nếu đơn đã `CANCELLED` hoặc không phải `SEPAY_VIETQR`).
   - Tạo `SepayWebhookPayload` hợp lệ chuẩn SePay (`TransferType = "in"`, `TransferAmount = order.TotalAmount`, `Code = order.OrderCode`, `Content = $"SEPAY SANDBOX {order.OrderCode}"`, `AccountNumber = sandboxAcc`, `Gateway = sandboxBank`, `ReferenceCode = "SBX-..."`, `Id` dương/unique) rồi gọi trực tiếp **`ProcessWebhookAsync($"Apikey {sandboxWebhookKey}", payload, rawJson, ct)`** để kiểm chứng trọn vẹn quy trình xác thực API key → chống trùng `ExternalTxId` → đối chiếu số tiền → ghi `PaymentTransactions` → chuyển `PaymentStatus = "PAID"` & `OrderStatus = "CONFIRMED"`!
3. **Giao diện Frontend (`CheckoutClient.tsx` & `OrderTrackingClient.tsx`)**:
   - Khi `sepayQr.isSandbox === true`: hiển thị badge rõ **`CHẾ ĐỘ THỬ NGHIỆM · SEPAY SANDBOX`** (nhắc tài khoản ảo `0000000001`, không trừ tiền thật).
   - Ngay bên dưới mã QR (khi chưa `PAID` và đơn chưa `CANCELLED`): hiển thị nút **`Mô phỏng thanh toán thành công`** (`data-testid="sepay-sandbox-simulate-btn"`). Khi bấm → gọi `POST /api/payments/sandbox/simulate-success`, cập nhật trạng thái thanh toán thành công ngay lập tức (đồng thời khớp với polling `/payment-status`) và hiển thị mã giao dịch giả lập.
4. **Kiểm tra trên SePay Test Mode (`my.sepay.vn/testmode`)**:
   - Kiểm tra tạo thử mã QR trên `my.sepay.vn/testmode/qr` với STK ảo `0000000001` để xác nhận định dạng VietQR khớp 100% với QR của web. (Ghi rõ trạng thái webhook trên `my.sepay.vn/testmode/webhook`; lưu ý không đụng Live Mode).

---

## Phần 2 — Sửa Xóa Vĩnh Viễn Sản Phẩm (Hard Delete) Khỏi Database & File Ảnh

### Khảo sát khóa ngoại thực tế trong `Data/Configurations/*.cs`
- `OrderItems.ProductId` (`NoAction`) → **CHỈ CHẶN KHI DÍNH BẢNG NÀY (`409 Conflict`)** và hướng dẫn dùng nút **Lưu trữ**.
- Các bảng con/liên quan phải xóa sạch trong cùng 1 transaction (đúng thứ tự `NoAction` → `Cascade` để SQL Server không báo lỗi FK `547`):
  1. `CartItems` (`ProductId` / `VariantId` / `SavedConfigId` — đều `NoAction`)
  2. `BookingItems` (`ProductId` / `VariantId` / `SavedConfigId` — đều `NoAction`)
  3. `SavedConfigurations` (`ProductId` — `NoAction`)
  4. `ProductImages` (`ProductId` Cascade, `VariantId` `NoAction` → **phải xóa trước `ProductVariants`!**)
  5. `Reviews` (`ProductId`)
  6. `CustomComponents` → `CustomComponentGroups` (`ProductId`)
  7. `ProductVariants` (`ProductId`)
  8. `Products` (`_db.Products.Remove(product)`)
- Bọc toàn bộ DB deletion bằng `_db.Database.CreateExecutionStrategy().ExecuteAsync(...)` + `BeginTransactionAsync` (khi `isRelational`) để tương thích SQL Server retry strategy lẫn EF Core InMemory test.

### Yêu cầu triển khai
1. **Backend (`IAdminService.cs`, `AdminCatalogService.cs`, `AdminProductsController.cs`)**:
   - Đổi `DELETE /api/admin/products/{id:guid}` (chỉ `ADMIN`) thành **Xóa vĩnh viễn** (`DeleteProductPermanentlyAsync`):
     - Nếu sản phẩm không tồn tại → `404`.
     - Nếu có bất kỳ dòng nào trong `OrderItems` gắn với sản phẩm → trả **`409 Conflict`** với thông báo rõ: `"Sản phẩm đã xuất hiện trong đơn hàng (ORDER_ITEMS) nên không thể xóa vĩnh viễn. Vui lòng dùng nút Lưu trữ để ẩn sản phẩm."`
     - Xóa sạch toàn bộ 7 bảng con liên quan + dòng sản phẩm trong `Products` trong cùng transaction.
     - **Xóa file ảnh vật lý** trong `frontend/public/images/products/` SAU KHI transaction commit thành công:
       - Chỉ xử lý URL bắt đầu bằng `/images/products/` (thu thập từ `ProductImages` & `SavedConfigurations.PreviewImageUrl`).
       - Bảo vệ an toàn: **tuyệt đối không xóa `placeholder-gear.svg`**; không xóa file đang được sản phẩm khác trong DB dùng chung; chuẩn hóa đường dẫn qua `Path.GetFullPath(...)` và kiểm tra bắt buộc nằm bên trong thư mục `images/products/` (chống path traversal `../`); xóa file nếu tồn tại và dọn thư mục con rỗng `<slug>` nếu có (không xóa thư mục gốc `images/products`). Bắt ngoại lệ IO nhẹ nhàng nếu thư mục không tồn tại (VD chạy Docker).
   - Giữ chức năng **Lưu trữ / Ẩn** sạch sẽ qua `PATCH /api/admin/products/{id}` (`{ "status": "ARCHIVED" }` / `"ACTIVE"`).
2. **Frontend (`frontend/src/components/admin/AdminProductsClient.tsx`)**:
   - Tách rõ 2 nút hành động cho `ADMIN` trên mỗi dòng sản phẩm:
     - **`Lưu trữ`** (khi chưa `ARCHIVED`) / **`Hiện lại`** (khi đang `ARCHIVED`) → gọi `PATCH /api/admin/products/{id}`.
     - **`Xóa vĩnh viễn`** (icon `Trash2`, màu đỏ cảnh báo) → mở modal xác nhận trong giao diện (ghi rõ sẽ xóa vĩnh viễn khỏi database, biến thể, ảnh, giỏ hàng liên quan) → gọi `DELETE /api/admin/products/{id}`. Nếu dính `ORDER_ITEMS` (`409`), hiển thị rõ thông báo khuyên dùng **Lưu trữ**.

---

## Yêu Cầu Test & Nghiệm Thu Bắt Buộc
1. **xUnit Tests**:
   - `CommerceAndSepayTests.cs`: test Sandbox QR (`isSandbox = true`, STK ảo `0000000001`), test `POST /api/payments/sandbox/simulate-success` chạy qua đúng webhook pipeline (`PAID`/`CONFIRMED` + `PaymentTransaction` + idempotent), và test bị chặn **`403 Forbidden`** khi `SandboxMode = false`.
   - `AdminApiTests.cs`:
     - Cập nhật test archive qua `PATCH` (`ARCHIVED`).
     - Thêm test **Hard Delete thành công**: tạo sản phẩm kèm file ảnh thật tạm trong `public/images/products/_xunit-hard-delete-test/`, biến thể, `CartItems`, `BookingItems`, `SavedConfigurations`, `Reviews` → `DELETE /api/admin/products/{id}` trả `204`, kiểm tra `0` dòng còn lại trong mọi bảng DB + file ảnh vật lý đã bị xóa!
     - Thêm test **Hard Delete bị chặn bởi `OrderItems`**: tạo đơn có sản phẩm → `DELETE /api/admin/products/{id}` trả **`409 Conflict`**, sản phẩm vẫn còn nguyên trong DB!
2. **Kiểm thử E2E thật trên Local Stack (`:5015`, `:7860`, `:3000`) & Chrome**:
   - **Luồng 1 (SePay Sandbox)**: đặt đơn thanh toán VietQR → chụp ảnh khung QR Sandbox + nút `"Mô phỏng thanh toán thành công"` → bấm nút → xác nhận tự chuyển `Thanh toán thành công` (`PAID`/`CONFIRMED`) và chụp ảnh sau → lưu vào `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\task23_*.png`.
   - **Luồng 2 (Hard Delete)**: tạo sản phẩm thử có ảnh local tạm + thêm vào giỏ hàng → bấm **Xóa vĩnh viễn** → kiểm chứng biến mất khỏi UI, kiểm chứng trực tiếp DB SQL Server `GearvnGearDb` xác nhận xóa sạch `Products` + bảng con + file ảnh đã mất trên ổ đĩa; đồng thời bấm **Xóa vĩnh viễn** vào sản phẩm đã dính `OrderItems` xác nhận bị chặn `409` và hiện thông báo dùng nút **Lưu trữ**. (Dọn sạch dữ liệu test sau cùng nếu cần và chụp ảnh kiểm chứng!)
3. **Build / Lint / Test**:
   - `dotnet test --nologo d:\Learning\C#\GEARVN\backend\Gearvn.slnx` (100% PASS)
   - `ai-service` `unittest` (4/4 PASS)
   - `frontend`: `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd run build` (Exit 0)
   - Dừng sạch server tạm (`3000`, `5015`, `7860` FREE). **KHÔNG commit, KHÔNG push, KHÔNG deploy.**
