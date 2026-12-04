# TASK #19 — Kết Nối Thanh Toán Tự Động SePay VietQR & Auto-Webhook Trên Production

- **Ngày giao**: `2026-12-04`
- **Người thực thi**: `[Worker]` (`a482f5d3-7649-4051-ab12-9ff8f4bc4aa9`)
- **Mục tiêu**: Nối trực tiếp tài khoản ngân hàng đã liên kết trên `my.sepay.vn` với Backend Render (`https://gearvn-api.onrender.com`) để trang `/checkout` hiển thị **mã QR SePay ngân hàng thật** và tự động xác nhận đơn ngay khi có Webhook chuyển khoản vào (`in`).

---

## 1. Hợp Đồng Backend Đã Cài Sẵn (KHÔNG SỬA CODE NẾU KHÔNG CẦN)

- **Sinh QR động** ([OrderService.cs](file:///d:/Learning/C%23/GEARVN/backend/Gearvn.Infrastructure/Services/Commerce/OrderService.cs)):
  - Đọc `SePay:BankCode`, `SePay:AccountNumber`, `SePay:AccountName`.
  - Tạo URL QR: `https://qr.sepay.vn/img?acc=<AccountNumber>&bank=<BankCode>&amount=<TotalAmount>&des=<OrderCode>`.
- **Nhận Webhook tự động** ([PaymentsController.cs](file:///d:/Learning/C%23/GEARVN/backend/Gearvn.Api/Controllers/PaymentsController.cs) & [SepayPaymentService.cs](file:///d:/Learning/C%23/GEARVN/backend/Gearvn.Infrastructure/Services/Commerce/SepayPaymentService.cs)):
  - Endpoint: `POST https://gearvn-api.onrender.com/api/payments/sepay-webhook`.
  - Header kiểm tra: `Authorization: Apikey <SePay:WebhookApiKey>`.
  - Điều kiện: `transferType == "in"`, tự bóc mã đơn `GVN[A-Z0-9]{8,20}` từ `code`/`content`/`description`, đối chiếu `transferAmount >= TotalAmount`, chống cộng trùng bằng `ExternalTxId`, chuyển đơn sang trạng thái đã thanh toán (`CONFIRMED`).

---

## 2. Các Bước Thực Thi Cho Worker (`chrome-devtools` MCP)

> **Quy tắc bảo mật**:
> - Tuyệt đối **KHÔNG** vượt CAPTCHA / OTP / xác thực ngân hàng — nếu gặp, dừng ngay và nhắn Orchestrator (`cc9804a2-5f96-4a09-8b61-0e9fc0df9a51`).
> - Tuyệt đối **KHÔNG** ghi raw `SePay__WebhookApiKey` hay số tài khoản nhạy cảm vào bất kỳ file git nào.

### Bước 1 — Kiểm tra tài khoản ngân hàng trên `my.sepay.vn`
1. Dùng `list_pages` tìm tab `my.sepay.vn` đang mở sẵn trên Chrome, chọn tab và `take_snapshot`.
2. Đọc thông tin tài khoản ngân hàng đang liên kết:
   - `BankCode` chuẩn dùng trên `qr.sepay.vn/img` (ví dụ `MB`, `VCB`, `TCB`, `ACB`, `BIDV`, `VPB`, `TPB`...).
   - `AccountNumber` (số tài khoản ngân hàng).
   - `AccountName` (tên chủ tài khoản không dấu, in hoa).
   - *(Nếu tài khoản SePay chưa liên kết bất kỳ tài khoản ngân hàng nào, DỪNG ngay và báo cho Orchestrator để nhờ chủ dự án liên kết trước.)*

### Bước 2 — Tạo Webhook trên `my.sepay.vn`
1. Vào mục **Webhooks** (hoặc *Tích hợp Webhooks*) trên `my.sepay.vn` -> bấm thêm Webhook mới.
2. Cấu hình chính xác:
   - **Tên gọi**: `GEARVN Atelier Live Webhook`
   - **Sự kiện**: `Có tiền vào` (`in`)
   - **Tài khoản ngân hàng**: Chọn tài khoản đang hoạt động ở Bước 1
   - **Bỏ qua nếu không có mã thanh toán**: `Không` (hoặc cấu hình tiền tố `GVN` khớp `GVN...` nếu SePay cho chọn, khuyến nghị để `Không` vì Backend đã tự lọc regex `GVN[A-Z0-9]{8,20}`)
   - **URL Webhook**: `https://gearvn-api.onrender.com/api/payments/sepay-webhook`
   - **Kiểu chứng thực**: `API Key` -> điền/tạo `WEBHOOK_API_KEY` ngẫu nhiên an toàn dài 40 ký tự chữ-số (`SePay` sẽ gửi dạng `Authorization: Apikey <WEBHOOK_API_KEY>`)
   - **Request Content-Type**: `application/json` · **Verify SSL**: `Có` · **Trạng thái kích hoạt**: `Có`
3. Lưu Webhook thành công.

### Bước 3 — Cập nhật Environment Variables trên Render (`gearvn-api`)
1. Chuyển sang tab Render Dashboard của service `gearvn-api` (`https://dashboard.render.com/web/srv-dc995hk9v7es739kojv0`) -> **Environment**.
2. Cập nhật / bổ sung 4 biến:
   - `SePay__BankCode` = `<BankCode từ Bước 1>`
   - `SePay__AccountNumber` = `<AccountNumber từ Bước 1>`
   - `SePay__AccountName` = `<AccountName từ Bước 1>`
   - `SePay__WebhookApiKey` = `<WEBHOOK_API_KEY ở Bước 2>`
3. Bấm **Save, rebuild, and deploy** (hoặc Save Changes) -> đợi service `gearvn-api` redeploy xong trạng thái **Live**.

### Bước 4 — Kiểm Chứng Live E2E & Hoàn Kho Sạch
1. Kiểm tra `GET https://gearvn-api.onrender.com/api/health` -> `200 OK` (`dbConnected: true`).
2. Kiểm tra bảo mật webhook: gọi `POST https://gearvn-api.onrender.com/api/payments/sepay-webhook` với key sai -> bắt buộc trả `401 Unauthorized`.
3. Vào live website `https://gearvn-iota.vercel.app`, đăng nhập tài khoản `customer@gearvn.vn` (`Customer@123!`), tạo 1 đơn hàng thử thanh toán **SePay VietQR**:
   - Xác nhận ảnh QR (`https://qr.sepay.vn/img?acc=...&bank=...&amount=...&des=GVN...`) tải `200 OK` (`naturalWidth > 0`) và thông tin ngân hàng hiển thị khớp Bước 1.
   - Chụp ảnh `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\task19_sepay_qr.png`.
4. Bắn 1 request webhook mô phỏng hợp lệ (`Authorization: Apikey <WEBHOOK_API_KEY>`, `transferType: "in"`, `transferAmount` = tổng đơn, `content: "Thanh toan <OrderCode>"`, `id` ngẫu nhiên) tới `POST https://gearvn-api.onrender.com/api/payments/sepay-webhook`:
   - Xác nhận API trả `200 OK` (`CONFIRMED`) và trang `/orders/<OrderCode>` trên Chrome tự nhảy trạng thái **Đã xác nhận / Đã thanh toán**.
   - Chụp ảnh `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\task19_sepay_paid.png`.
5. Vào trang quản trị `https://gearvn-iota.vercel.app/admin/orders` (bằng `admin@gearvn.vn` / `Admin@123!`) **Hủy (Cancel)** đơn hàng test đó để hoàn trả nguyên vẹn tồn kho trên Somee DB (và ghi chú rõ đã dọn sạch đơn test).
6. Tự mở xem 2 ảnh screenshot qua `read_file`, rồi gửi báo cáo kết quả cho Orchestrator (`cc9804a2-5f96-4a09-8b61-0e9fc0df9a51`).
