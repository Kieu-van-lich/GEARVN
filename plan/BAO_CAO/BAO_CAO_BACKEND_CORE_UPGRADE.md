# BÁO CÁO TỔNG KẾT NÂNG CẤP BACKEND CORE — GEARVN ATELIER

## 1. Mục tiêu & Phạm vi thực hiện
Hoàn tất nâng cấp toàn diện Backend Core và tích hợp Frontend tương ứng cho hệ thống **GEARVN Atelier** theo đặc tả `Prompt.md` (Phase 1–5, Tasks 1–18), tập trung sửa triệt để 6 lỗi cốt lõi (`BUG 01`–`BUG 06`), siết bảo mật Auth/Tracking/Payment, tối ưu SQL Server EF Core, bổ sung tính năng hậu mãi & trải nghiệm người dùng, đồng thời **bảo toàn 100%** các sửa đổi ML trước đó và giao diện cửa hàng.

## 2. Mốc Audit ban đầu & Bug đã phát hiện
- Baseline: Backend `68/68` PASS, Frontend `8/8` PASS (`tsc` 0 lỗi), Python ML `21/21` PASS.
- 6 lỗi đã xác nhận (`BUG 01`–`BUG 06`): địa chỉ VN không đồng bộ, thiếu Order Idempotency bền vững, lộ PII qua `?guestEmail=` & thiếu bảo mật `payment-status`, tìm kiếm tiếng Việt quét in-memory tối đa 250 SP, merge cart ép `stock=0 -> qty=1`, hardcode phí ship `1.000.000đ` ở frontend.
- **Lỗi thực tế bổ sung phát hiện nhờ test SQL Server LocalDB thực**: `CatalogService.ApplyStableOrdering` dùng `p.Variants.Select(v => v.PriceOverride ?? p.BasePrice).Min()` bị SQL Server từ chối (`outer reference inside aggregate`). Đã khắc phục triệt để và pass trên `(localdb)\MSSQLLocalDB`.

## 3. Các nâng cấp Phase 1 — P0 Critical (Tasks 1–5)
- **Địa chỉ VN (`BUG 01`)**: `VietnamAddressValidator.cs` (63 tỉnh, 2/3 cấp, alias `TP.HCM`/`HN`, phone check) + `VietnamAddressPicker.tsx` dùng chung ở Checkout & Account.
- **Order Idempotency & Atomic Stock (`BUG 02`)**: `OrderIdempotencyRecord` (unique `(ScopeKey, IdempotencyKey)`, dual SHA-256 hash) + header `Idempotency-Key` ở Checkout.
- **Tracking Privacy (`BUG 03`)**: `OrderTrackingTokenService` (HMAC-SHA256 TTL token qua header `X-Order-Tracking-Token`), loại bỏ `?email=` trên URL, rate limit `"order-tracking"` & `"payment-polling"`.
- **Order Lifecycle & SePay Consistency**: Guard `InventoryRestoredAt`/`VoucherRestoredAt`; SePay webhook tới muộn trả `200 late_payment_reconciliation` (không mark `PAID` sai).

## 4. Các nâng cấp Phase 2 — Search, Cart, Quote, Voucher & Auth (Tasks 6–11)
- **Search & Catalog SQL (`BUG 04`)**: `VietnameseSearchNormalizer` + `Products.SearchNormalized`, SQL-pushed filter/order/`OFFSET-FETCH`, frontend single-call + debounce 300ms + `AbortController` + clear + gợi ý nhanh + lịch sử gần đây.
- **Cart Merge & Stock (`BUG 05`)**: Bỏ ép `Math.Max(1, stock)`, thêm `UnitPriceSnapshot`, `IsUnavailable`, `PriceChanged`, `StockAdjusted`, `MergeLock`; frontend `seqMap` rollback & undo xóa dòng.
- **Quote & Free-Ship Bar (`BUG 06`)**: `POST /api/orders/quote` dùng chung `ReadShippingPolicy`, `expectedTotalAmount` (`409 PRICE_CHANGED`), thanh tiến trình Free-Ship tại CartDrawer & Checkout.
- **Voucher Rules & Picker**: `VoucherUsage`, `MaxUsagePerUser`, `NewCustomersOnly`, scope JSON, `IsPublic`, `POST /api/vouchers/available` và `"Chọn mã giảm giá"` tại Checkout.
- **Auth, Reset/Verify Email & Refresh Rotation**: `UserSession`, `AuthToken`, `IEmailSender` (`InMemorySandboxEmailStore` cho dev/test, trung thực trả `Sent = false` khi SMTP Production chưa cấu hình), xoay vòng refresh token + reuse detection (`TOKEN_REUSE_DETECTED`), `logout-all`, CRUD phiên, eye toggle & strength meter & forgot/reset password trên `AuthModal.tsx`, tab Phiên đăng nhập & xác thực email trên `AccountClient.tsx`.

## 5. Các nâng cấp Phase 3 & 4 — Post-Sale, Engagement, Observability & MFA (Tasks 12–16)
- **Order Timeline, Cancel & Reorder**: `OrderDto.StatusHistory` từ `OrderStatusHistory` thật; `POST /api/orders/{code}/cancel` (chặn hủy sau giao, hoàn tồn & voucher 1 lần); `POST /api/orders/{code}/reorder` (giá hiện tại, bỏ qua món hết hàng).
- **Wishlist & Compare 4**: Entity `WishlistItem` + `WishlistController` + guest `localStorage` merge; `CompareProductsModal.tsx` nâng lên 4 SP (`"Chưa có thông tin"`).
- **Observability & Caching**: `ApiErrorResponse`, `RequestObservabilityAndExceptionMiddleware` (`X-Correlation-ID`, structured duration log, che stack trace), `IMemoryCache` + `MemoryCatalogCacheInvalidator` invalidate ngay khi Admin sửa catalog.
- **Back-in-Stock & Verified Reviews**: `BackInStockSubscription` (trigger email CHỈ khi `0 -> >0`); `Review` bắt buộc đã mua không hủy, 1 review/user/SP, histogram 1–5★, kiểm duyệt Admin (`/api/admin/reviews`).
- **Return/Warranty & Opt-in Admin TOTP MFA**: `ReturnWarrantyRequest` đọc hạn ngày từ `appsettings.json`; `TotpHelper` (RFC 6238 HMAC-SHA1) + `AdminMfaController` (mặc định tắt `MfaEnabled = false`).

## 6. Database Schema & Migrations (100% Additive)
Tổng **29 entities** (đã xác minh trong `DatabaseModelAndSeederTests.cs` và trên `(localdb)\MSSQLLocalDB`). 5 migrations liên tiếp không phá hủy dữ liệu cũ:
1. `20261203100523_InitialCreate`
2. `20261218121903_PolishDatabaseConstraints`
3. `20261218194539_AddOrderIdempotencyAndRestoreGuards`
4. `20261218195401_AddPhase2SearchVoucherAuthSessions`
5. `20261218200231_AddPhase3And4WishlistReviewsReturnsMfa`

## 7. Kết quả Kiểm thử & Benchmark thực tế (Verified)
- **Backend Release Build**: 0 Errors.
- **Backend Release Tests**: **80/80 PASS** (bao gồm `SqlServerIsolatedIntegrationTests` trên `(localdb)\MSSQLLocalDB` thực).
- **Frontend**: `tsc --noEmit` 0 Errors, `npm.cmd test` **9/9 PASS**, `npm.cmd run build` PASS (15/15 routes), ESLint `ProductDetailClient.tsx` 0 Errors (fixed `product` temporal dead zone).
- **Python ML Regression**: **21/21 PASS** (giữ nguyên `ndcg@3 = 1.0`, `mrr = 1.0`).
- **Chrome CDP E2E (Journeys 1–8 + Responsive 320–1920px)**: **34/34 PASS**, **0 console errors**, **0 uncaught page errors**, **0px overflow**.
- **Warm Perf Benchmark (Real LocalDB, 5 warmup + 30 runs)**:
  - Products list: P50 `4.11 ms`, P95 `6.35 ms` (`11,779 B`)
  - Search `"ban phim"`: P50 `3.66 ms`, P95 `5.70 ms` (`2,614 B`)
  - Filtered catalog: P50 `3.30 ms`, P95 `5.24 ms` (`2,478 B`)
  - Product detail: P50 `8.11 ms`, P95 `9.49 ms` (`3,244 B`)
  - Cart: P50 `6.70 ms`, P95 `8.42 ms` (`885 B`)
  - Available vouchers: P50 `6.24 ms`, P95 `38.39 ms` (`656 B`)
  - Order quote: P50 `9.51 ms`, P95 `41.99 ms` (`529 B`)
  - Order idempotent replay: P50 `10.58 ms`, P95 `37.81 ms` (`1,350 B`)

## 8. Tài liệu & Sơ đồ bàn giao
- `docs/backend-core/`: `BACKEND_CORE_AUDIT.md`, `BACKEND_CORE_ARCHITECTURE.md`, `BACKEND_CORE_API_CONTRACT.md`, `BACKEND_CORE_TEST_REPORT.md`, `BACKEND_CORE_UPGRADE_REPORT.md`, `BACKEND_CORE_DEPLOYMENT.md`
- `docs/backend-core/diagrams/`: `customer-use-case.puml`, `functional-decomposition.mmd`, `authentication-sequence.mmd`, `checkout-sequence.mmd`, `order-state.mmd`
- `backend/.env.example` & `frontend/.env.example` (chỉ placeholder, zero secrets)
- `tasks/todo.md`

## 9. Hạng mục `NOT VERIFIED / BLOCKED`
- **SMTP Email Production**: chưa cấu hình credential SMTP thật (dev/test xác minh qua `InMemorySandboxEmailStore`).
- **SePay Live Webhook (tiền thật)**: chỉ xác minh trên SePay Sandbox simulator và test tự động.
- **Deploy / Migrate Production (Render, Vercel, Hosted SQL Server)**: giữ nguyên chưa thực hiện theo ràng buộc an toàn (chưa `git commit` / `git push` / deploy).

## 10. Rủi ro kỹ thuật & lưu ý trước khi lên Production
- Xác nhận giá trị `ReturnWarrantyPolicy` (`7` ngày đổi trả / `365` ngày bảo hành đang là cấu hình mẫu).
- Cấu hình `Email__SmtpHost` + credential trên Render trước khi bật luồng gửi mail xác thực/quên mật khẩu cho người dùng cuối.
- Có 17 warning NuGet cũ (`Microsoft.OpenApi` 2.3.0, `System.Security.Cryptography.Pkcs` 9.0.4) và 29 ESLint warning cũ (`<img>`, v.v.) — không nằm trong phạm vi nâng cấp chức năng này.

## 11. Kết luận
Toàn bộ 18/18 tasks theo `Prompt.md` đã được triển khai, kiểm chứng local end-to-end trên SQL Server thực (`(localdb)\MSSQLLocalDB`) và trình duyệt Chrome thật với **0 lỗi build, 80/80 backend tests PASS, 9/9 frontend unit tests PASS, 21/21 Python ML tests PASS, 34/34 Chrome CDP E2E PASS**. Mọi tiến trình tạm (`:5019`, `:3009`, `:9229`) và DB tạm `GearvnE2ETmp` đã được dọn sạch.
