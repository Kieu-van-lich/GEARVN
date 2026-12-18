# GEARVN Atelier — Backend Core Architecture (`BACKEND_CORE_ARCHITECTURE.md`)

## 1. Kiến trúc tổng thể
- **Backend API**: ASP.NET Core .NET 10 (`Gearvn.Api` -> `Gearvn.Infrastructure` -> `Gearvn.Core`), Entity Framework Core 10 (SQL Server).
- **Frontend**: Next.js 16.5 (App Router, Turbopack, TypeScript, Tailwind CSS, Zustand).
- **AI / ML Service**: FastAPI + TF-IDF Hybrid v2 (`ai-service/`).
- **Payment**: SePay VietQR Webhook + Sandbox Simulator (không tự mark `PAID` phía client).

## 2. Sơ đồ hệ thống
- [customer-use-case.puml](file:///d:/Learning/C%23/GEARVN/docs/backend-core/diagrams/customer-use-case.puml)
- [functional-decomposition.mmd](file:///d:/Learning/C%23/GEARVN/docs/backend-core/diagrams/functional-decomposition.mmd)
- [authentication-sequence.mmd](file:///d:/Learning/C%23/GEARVN/docs/backend-core/diagrams/authentication-sequence.mmd)
- [checkout-sequence.mmd](file:///d:/Learning/C%23/GEARVN/docs/backend-core/diagrams/checkout-sequence.mmd)
- [order-state.mmd](file:///d:/Learning/C%23/GEARVN/docs/backend-core/diagrams/order-state.mmd)

## 3. Các tầng & thành phần mới (29 Entities)
- **Auth & Sessions**: `User` (`EmailVerified`, `EmailVerifiedAt`, `IsLocked`, `MfaEnabled`, `MfaSecretKey`, `MfaRecoveryCodesJson`), `Address`, `UserSession` (hashed refresh token + reuse detection), `AuthToken` (single-use hashed token cho reset password & verify email), `TotpHelper` (RFC 6238 HMAC-SHA1).
- **Catalog & Engagement**: `Category`, `Product` (`SearchNormalized`), `ProductVariant`, `ProductImage`, `Review` (`Status`, `UpdatedAt`), `WishlistItem` (unique `UserId + ProductId`), `BackInStockSubscription` (unique `VariantId + Email`).
- **Commerce & Post-Sale**: `Cart`, `CartItem` (`UnitPriceSnapshot`), `Voucher` (`Description`, `MaxUsagePerUser`, scope JSON, `NewCustomersOnly`, `IsPublic`), `VoucherUsage` (unique `VoucherId + OrderId`), `Order` (`InventoryRestoredAt`, `VoucherRestoredAt`), `OrderItem`, `OrderStatusHistory`, `OrderIdempotencyRecord` (unique `ScopeKey + IdempotencyKey`), `PaymentTransaction`, `ReturnWarrantyRequest` (config-driven policy snapshot).
- **Showroom & 3D Customizer**: `CustomComponentGroup`, `CustomComponent`, `SavedConfiguration`, `Showroom`, `ExperienceStation`, `StationBlockedSlot`, `ExperienceBooking`, `BookingItem`.

## 4. Middleware, Caching & Bảo mật
- `RequestObservabilityAndExceptionMiddleware`: sinh/echo `X-Correlation-ID`, ghi structured log thời gian xử lý (không log token/PII), bắt ngoại lệ trả `ApiErrorResponse` (`INTERNAL_SERVER_ERROR`, ẩn stack trace).
- `MemoryCatalogCacheInvalidator` + `IMemoryCache`: cache `GetCategoriesAsync` (5 phút) & `GetProductsAsync` (60 giây theo version + query key), invalidate tức thì trên mọi thao tác ghi của `AdminCatalogService`. Không bao giờ dùng cache khi tạo đơn hàng.
- **Rate Limiting**: `"order-tracking"`, `"payment-polling"`, `"auth-sensitive"`.
- **Anti-IDOR & Cascade Safety**: Mọi khóa ngoại xung đột trên SQL Server dùng `DeleteBehavior.NoAction` để tránh Error 1785.

## 5. Migrations (Additive, Zero Destructive Drops in `Up()`)
1. `20261203100523_InitialCreate`
2. `20261218121903_PolishDatabaseConstraints`
3. `20261218194539_AddOrderIdempotencyAndRestoreGuards`
4. `20261218195401_AddPhase2SearchVoucherAuthSessions`
5. `20261218200231_AddPhase3And4WishlistReviewsReturnsMfa`
