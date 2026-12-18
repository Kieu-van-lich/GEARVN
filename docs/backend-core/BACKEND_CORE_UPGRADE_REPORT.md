# GEARVN Atelier — Backend Core Upgrade Report (`BACKEND_CORE_UPGRADE_REPORT.md`)

Báo cáo tóm tắt toàn bộ các thay đổi nâng cấp Backend Core & tích hợp Frontend tương ứng qua 4 Phase (Tasks 1–16).

## Phase 1 — P0 Critical Fixes & Order Consistency (Tasks 1–5)
- **BUG 01 (Vietnam Address Validation)**:
  - Thêm `backend/Gearvn.Core/Validation/VietnamAddressValidator.cs` (63 tỉnh/thành, phân cấp Quận/Huyện & Phường/Xã, hỗ trợ 2 cấp không huyện, chuẩn hóa dấu/alias `TP.HCM`/`HN`, kiểm tra số điện thoại).
  - Thêm `frontend/src/components/shared/VietnamAddressPicker.tsx` dùng chung ở `CheckoutClient.tsx` và `AccountClient.tsx` (cascade reset sạch khi đổi tỉnh/huyện).
- **BUG 02 (Order Idempotency & Atomic Stock)**:
  - Thêm entity `OrderIdempotencyRecord` (unique `(ScopeKey, IdempotencyKey)`, dual SHA-256 `envelopeHash` + `payloadHash`).
  - Frontend `CheckoutClient.tsx` gửi header `Idempotency-Key` (giữ nguyên khi retry, tạo mới khi đổi nội dung đơn).
- **BUG 03 (Order Tracking Privacy)**:
  - Thêm `IOrderTrackingTokenService` / `OrderTrackingTokenService` (HMAC-SHA256 Base64Url TTL token qua header `X-Order-Tracking-Token`).
  - Loại bỏ hoàn toàn `?guestEmail=` khỏi URL và query auth; thêm rate-limit `"order-tracking"` & `"payment-polling"`.
- **Order Lifecycle & SePay Consistency**:
  - Thêm guard `InventoryRestoredAt` & `VoucherRestoredAt` chống hoàn tồn/voucher 2 lần.
  - SePay webhook tới muộn trên đơn `CANCELLED`/`RETURNED`/`EXPIRED`/`REFUNDED` trả `200 late_payment_reconciliation` (không mark `PAID` sai).
- **Migration**: `20261218194539_AddOrderIdempotencyAndRestoreGuards`.

## Phase 2 — Search Perf, Cart Merge, Quote, Voucher & Auth Security (Tasks 6–11)
- **BUG 04 (Search Vietnamese & SQL-pushed Paging)**:
  - Thêm `VietnameseSearchNormalizer` + cột `Products.SearchNormalized`.
  - Đẩy filter, sắp xếp ổn định (đã fix lỗi SQL Server aggregate outer reference trong `ApplyStableOrdering`), `OFFSET/FETCH` xuống SQL Server.
  - Frontend `ProductsCatalogClient.tsx`: gọi 1 request `/api/products`, debounce 300ms, `AbortController`, nút xóa từ khóa, gợi ý nhanh & lịch sử tìm kiếm gần đây (`localStorage`).
- **BUG 05 (Cart Merge & Strict Stock)**:
  - Loại bỏ ép `Math.Max(1, stock)`; thêm `UnitPriceSnapshot`, `IsUnavailable`, `PriceChanged`, `StockAdjusted`, `MergeLock` và tách biệt cấu hình 3D.
  - Frontend `cart-store.ts` & `CartDrawer.tsx`: `seqMap` loại bỏ response out-of-order, rollback khi API lỗi, Undo xóa sản phẩm, khóa nút checkout nếu còn món `isUnavailable`.
- **BUG 06 (Unified Quote & Free-Ship Bar)**:
  - Thêm `POST /api/orders/quote` (cùng `ReadShippingPolicy` với `CreateOrderAsync`) + `expectedTotalAmount` (`409 PRICE_CHANGED`).
  - Xóa hardcode `1_000_000`/`30_000` ở `CartDrawer.tsx` & `CheckoutClient.tsx`, hiển thị thanh tiến trình miễn phí vận chuyển từ backend.
- **Voucher Rules & Picker**:
  - Mở rộng `Voucher` + thêm `VoucherUsage` (`MaxUsagePerUser`, `NewCustomersOnly`, scope JSON, `IsPublic`).
  - Thêm `POST /api/vouchers/available` & giao diện `"Chọn mã giảm giá"` tại Checkout (sắp xếp theo mức tiết kiệm, badge `Tốt nhất`).
- **Auth Hardening, Reset/Verify Email, Refresh Rotation & Sessions**:
  - Thêm `UserSession`, `AuthToken`, `IEmailSender` / `InMemorySandboxEmailStore` (trung thực trả `Sent = false` nếu SMTP Production chưa cấu hình).
  - Xoay vòng refresh token + phát hiện reuse (`TOKEN_REUSE_DETECTED`), `logout-all`, CRUD phiên đăng nhập.
  - `api-client.ts` deduplicate 401 refresh single-flight; `AuthModal.tsx` thêm ẩn/hiện mật khẩu, thước đo độ mạnh, luồng Quên/Đặt lại mật khẩu; `AccountClient.tsx` thêm trạng thái xác thực email & tab Phiên đăng nhập.
- **Migration**: `20261218195401_AddPhase2SearchVoucherAuthSessions` (`EmailVerified` & `IsPublic` mặc định `true` để tương thích ngược).

## Phase 3 — Post-Sale, Wishlist, Compare 4 & Observability (Tasks 12–14)
- **Order Timeline, Cancel & Reorder**: `OrderDto.StatusHistory` từ `OrderStatusHistory` thật; `POST /api/orders/{code}/cancel` (hoàn tồn & voucher 1 lần, chặn hủy sau khi giao); `POST /api/orders/{code}/reorder` (giá hiện tại, bỏ qua món hết hàng, không tự checkout).
- **Wishlist & Compare 4**: Entity `WishlistItem` + `WishlistController` + guest `localStorage` merge khi đăng nhập; nâng cấp `CompareProductsModal.tsx` lên **4 sản phẩm** (`"Chưa có thông tin"` cho thông số thiếu).
- **Error Codes, Correlation ID & Cache**: `ApiErrorResponse`, `RequestObservabilityAndExceptionMiddleware` (`X-Correlation-ID`, structured duration log, che stack trace), `IMemoryCache` + `MemoryCatalogCacheInvalidator` invalidate tức thì khi Admin sửa catalog.

## Phase 4 — Back-in-Stock, Verified Reviews, Return/Warranty & Opt-in MFA (Tasks 15–16)
- **Back-in-Stock & Verified Reviews**: `BackInStockSubscription` kích hoạt email CHỈ khi tồn kho chuyển `0 -> >0`; `Review` bắt buộc đã mua (đơn không hủy), 1 review/user/SP, histogram 1–5★, kiểm duyệt Admin (`/api/admin/reviews`).
- **Return/Warranty & Opt-in Admin TOTP MFA**: `ReturnWarrantyRequest` đọc hạn ngày từ `appsettings.json` (`ReturnWarrantyPolicy`); `TotpHelper` (RFC 6238 HMAC-SHA1) + `AdminMfaController` mặc định tắt (`MfaEnabled = false`) để không khóa tài khoản Admin hiện có.
- **Migration**: `20261218200231_AddPhase3And4WishlistReviewsReturnsMfa` (100% additive).
