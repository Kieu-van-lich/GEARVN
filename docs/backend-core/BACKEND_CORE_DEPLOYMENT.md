# GEARVN Atelier — Backend Core Deployment Guide (`BACKEND_CORE_DEPLOYMENT.md`)

> Lưu ý an toàn: Tài liệu này chỉ hướng dẫn quy trình chuẩn; KHÔNG thực hiện migration hoặc deploy lên production trong phiên này khi chưa được phê duyệt.

## 1. Biến môi trường cần thiết
Tham chiếu chi tiết (placeholder only, zero secrets):
- [backend/.env.example](file:///d:/Learning/C%23/GEARVN/backend/.env.example)
- [frontend/.env.example](file:///d:/Learning/C%23/GEARVN/frontend/.env.example)

Các nhóm biến chính mới bổ sung:
- `Shipping__FreeShippingThresholdVnd`, `Shipping__StandardFeeVnd`
- `ReturnWarrantyPolicy__ReturnWindowDays`, `ReturnWarrantyPolicy__WarrantyWindowDays`, `ReturnWarrantyPolicy__PolicyStatusNote` (cần chủ dự án xác nhận trước khi bật production)
- `Email__SmtpHost`, `Email__SmtpPort`, `Email__SmtpUsername`, `Email__SmtpPassword`, `Email__FromAddress`, `Email__EnableSsl` (trên Production nếu để trống `SmtpHost`, hệ thống trung thực trả `Sent = false` chứ không giả vờ đã gửi email)

## 2. Thứ tự Migrations (100% Additive)
1. `20261203100523_InitialCreate`
2. `20261218121903_PolishDatabaseConstraints`
3. `20261218194539_AddOrderIdempotencyAndRestoreGuards`
4. `20261218195401_AddPhase2SearchVoucherAuthSessions` (`EmailVerified` & `IsPublic` mặc định `true` để tương thích ngược tài khoản & voucher cũ)
5. `20261218200231_AddPhase3And4WishlistReviewsReturnsMfa` (`MfaEnabled` mặc định `false` để không khóa tài khoản Admin hiện có)

## 3. Thứ tự Deploy Production khuyến nghị
1. **Backup Database** hiện tại trước khi chạy migration.
2. **Apply Migrations** (`dotnet ef database update`) — toàn bộ thay đổi chỉ thêm cột/bảng/index, tương thích ngược với code cũ.
3. **Deploy Backend (Render)** với đầy đủ biến môi trường (`Jwt__SecretKey`, `SePay__*`, `Email__*`, `Cors__AllowedOrigins__*`).
4. **Kiểm tra Smoke Test Backend**: `/api/health`, `/api/categories`, `/api/products?search=ban%20phim`, `POST /api/orders/quote`.
5. **Deploy Frontend (Vercel)** với `NEXT_PUBLIC_API_URL` trỏ về URL Backend Render và `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
6. **Kiểm tra End-to-End** luồng đặt hàng, tracking token, đăng nhập & refresh token cross-domain.

## 4. Rollback Plan
- Code Backend & Frontend có thể rollback về build trước đó mà không mất dữ liệu (do schema additive).
- Chỉ chạy `dotnet ef database update <PreviousMigration>` khi bắt buộc phải hoàn tác schema và đã có bản backup đầy đủ.
