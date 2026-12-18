# Implementation Plan: GEARVN Atelier — Backend Core Upgrade

Source spec: `Prompt.md` ("GEARVN ATELIER — BACKEND CORE: COMPREHENSIVE BUG FIX, BUSINESS LOGIC & PERFORMANCE UPGRADE")

## Overview
Thực hiện kiểm tra toàn diện (Audit), khắc phục 6 nhóm lỗi nghiệp vụ trọng yếu (`BUG 01`–`BUG 06`), nâng cấp bảo mật xác thực/phân quyền, tối ưu truy vấn EF Core SQL Server, đồng bộ giỏ hàng/vận chuyển/voucher/đơn hàng, hoàn thiện các tính năng trải nghiệm mua hàng (`Wishlist`, `Compare 4`, `Back-in-Stock`, `Reviews`, `Return & Warranty`, `Admin MFA`), chạy kiểm thử tự động + SQL Server thực + E2E và chuẩn bị bộ tài liệu đồ án (`docs/backend-core/`) cho GEARVN Atelier — trong khi bảo toàn toàn bộ giao diện hiện tại, ML/AI Advisor, Studio 3D, Booking, SePay và phần bản vá ML chưa commit trong working tree.

## Dependency Graph
```text
Database Schema / Migrations & Constraints
  ├── OrderIdempotency, RefreshToken/UserSession, PasswordReset/EmailVerification,
  │   WishlistItem, BackInStockSubscription, ReturnWarrantyRequest, SearchNormalizedCols
  │
  ├── Core Entities / DTOs / Fluent/Data Validation / ErrorCodes
  │     │
  │     ├── Infrastructure Services & SQL Queries
  │     │     ├── AuthService, JwtTokenService, GoogleTokenValidator, IEmailSender
  │     │     ├── CatalogService (SQL-pushed search/filter/sort/paging + caching)
  │     │     ├── CartService (idempotent merge, strict stock, 3D isolation)
  │     │     ├── VoucherService (availability, best voucher, concurrency)
  │     │     └── OrderService (quote API, idempotency, atomic stock, tracking token, lifecycle)
  │     │
  │     └── API Controllers & Global Exception / CorrelationId / RateLimit Middleware
  │           │
  │           └── Frontend API Client, Types & Zustand Stores
  │                 │
  │                 └── Shared UI Components & Pages
  │                       ├── Shared Vietnam Address Picker (Checkout + Account)
  │                       ├── AuthModal (Forgot/Reset, Verify Email, Sessions, MFA)
  │                       ├── ProductsCatalog & ProductDetail (Search, Filters, Variants, Compare 4, Wishlist, Reviews)
  │                       ├── CartDrawer, CartPage, CheckoutClient (Quote, Free-ship bar, Voucher picker, Idempotency)
  │                       └── OrderTracking & Account (Timeline, Cancel, Reorder, Return/Warranty)
  │
  └── Verification (Unit, Integration, Real SQL Server, Playwright/CDP E2E, Perf) & docs/backend-core/
```

## Architecture Decisions
1. **Bảo toàn tuyệt đối hiện trạng & Working Tree:** Giữ nguyên enum/giá trị DB hiện tại, tương thích ngược API đang chạy, bảo toàn Navbar, Footer, Homepage, Hero Banner (`9/11`), Studio 3D, Booking Showroom, Google Login, SePay Webhook, Admin Dashboard và toàn bộ bản vá ML/AI chưa commit + migration `20261218121903_PolishDatabaseConstraints`. Không tự ý `git commit`, `git push`, deploy hay chạm DB production.
2. **Order Idempotency (`BUG 02`):** Dùng bảng `OrderIdempotencyRecords` với khóa duy nhất `(ScopeKey, IdempotencyKey)` + `PayloadHash` (SHA-256 chuẩn hóa). Cùng key + cùng payload trả lại đơn cũ (HTTP 200/201 không trừ tồn kho/voucher lần 2); cùng key + khác payload trả `409 IDEMPOTENCY_CONFLICT`. Giảm tồn kho dùng cập nhật nguyên tử tại SQL (`StockQty >= qty`) kết hợp transaction phù hợp để chặn overselling khi đặt hàng đồng thời.
3. **Order Tracking Privacy (`BUG 03`):** Thay thế việc truyền `guestEmail` trên URL bằng tracking token ngẫu nhiên/ký HMAC-SHA256 có thời hạn, gắn với `OrderCode` và mục đích tra cứu, gửi qua header (`X-Order-Tracking-Token`) hoặc POST body/storage an toàn; thu gọn tối đa payload `GET /api/orders/{orderCode}/payment-status` kèm rate-limit hợp lý mà không phá luồng SePay QR polling.
4. **Backend-pushed Vietnamese Search (`BUG 04`):** Bổ sung cột/trường chuẩn hóa không dấu đánh index + từ điển đồng nghĩa có kiểm soát ở backend (`CatalogService`), đẩy `Where` / `OrderBy` / `Skip` / `Take` / `CountAsync` xuống SQL Server với `AsNoTracking` + DTO projection + secondary sort theo `Id`, loại bỏ giới hạn quét 5 trang × 50 sản phẩm ở frontend và thêm debounce 300ms + `AbortController`.
5. **Unified Checkout Quote (`BUG 06`):** Tạo `POST /api/orders/quote` làm nguồn sự thật duy nhất về `Subtotal`, `DiscountAmount`, `ShippingFee`, `GrandTotal`, `FreeShippingThreshold`, `RemainingForFreeShipping`, `IsFreeShipping`, thông tin voucher và cảnh báo tồn kho/giá để Cart Drawer, Cart Page, Checkout và `OrderService.CreateOrderAsync` dùng chung một chính sách.
6. **Cross-Domain Auth, Email Abstraction & Sessions (`Vercel ↔ Render`):** Giữ luồng JWT Bearer tương thích cross-origin giữa Vercel và Render, bổ sung `RefreshToken` rotation + bảng `UserSessions` quản lý thiết bị/thu hồi phiên, không phá đăng nhập khi reload hoặc cross-domain cookie bị chặn. Dùng abstraction `IEmailSender` với sandbox/fake sender trong dev/test và cảnh báo trung thực khi SMTP production chưa cấu hình.
7. **P3 Opt-in Safety:** Chính sách `Return & Warranty` tham số hóa trong `appsettings`; `Admin MFA` (TOTP + recovery codes) ở chế độ opt-in an toàn để không khóa các tài khoản Admin hiện hữu.

## Task List

### Phase 1: P0 — Critical Business, Concurrency & Security Fixes
- [ ] Task 1: Baseline audit Backend Core & chạy baseline tests
- [ ] Task 2: Sửa lỗi địa chỉ giao hàng không đồng nhất (BUG 01)
- [ ] Task 3: Triển khai Order Idempotency & Inventory Concurrency (BUG 02 & Transaction)
- [ ] Task 4: Bảo mật tra cứu đơn hàng & Payment Status (BUG 03)
- [ ] Task 5: Siết chặt Order Lifecycle & Payment Consistency (COD / SePay)

### Checkpoint 1: P0 Critical Gate
- [ ] Không còn địa chỉ mâu thuẫn trên Frontend/Backend; `POST /api/orders` idempotent không tạo trùng/trừ kho 2 lần; tracking đơn hàng phân quyền chặt chẽ; `dotnet test` pass toàn bộ.

### Phase 2: P1 — Core Commerce, Search, Cart & Auth Security
- [ ] Task 6: Đưa tìm kiếm tiếng Việt về Backend & tối ưu EF Core Catalog (BUG 04 & Catalog Perf)
- [ ] Task 7: Sửa Merge Cart, tồn kho & nâng cấp giỏ hàng đa kênh (BUG 05 & Phase 4)
- [ ] Task 8: Đồng bộ phí vận chuyển qua API Quote & thanh miễn phí vận chuyển (BUG 06)
- [ ] Task 9: Hoàn thiện Voucher Rules, Concurrency & Picker chọn mã giảm giá (Phase 5)
- [ ] Task 10: Củng cố Đăng ký/Đăng nhập, Quên mật khẩu & Xác thực Email (Phase 2.1–2.3)
- [ ] Task 11: Refresh Token Rotation, Quản lý phiên đăng nhập, Audit Google Login & RBAC (Phase 2.4–2.6)

### Checkpoint 2: P1 Core & Security Gate
- [ ] Search có/không dấu đồng bộ không giới hạn 250 item; Cart merge an toàn khi `stock = 0`; Checkout Quote khớp 100% Cart/Checkout/Order; Auth/Voucher/RBAC pass đủ test.

### Phase 3: P2 — Order UX, Shopping Experience & API Quality
- [ ] Task 12: Nâng cấp Order History Timeline, Hủy đơn & Mua lại đơn hàng (Phase 6.4–6.5)
- [ ] Task 13: Đồng bộ Wishlist, So sánh 4 sản phẩm & nâng cấp Product Variant UX (Phase 7.1–7.2, 3.4)
- [ ] Task 14: Chuẩn hóa API Error Codes, Correlation ID, Logging & Catalog Caching (Phase 8 & 3.5)

### Checkpoint 3: P2 Feature & API Gate
- [ ] Timeline đơn hàng thật, Reorder kiểm tra tồn/giá, Wishlist + Compare 4 đồng bộ, error response chuẩn hóa không lộ secret, caching invalidate đúng khi Admin sửa giá/tồn.

### Phase 4: P3 — Enhancements
- [ ] Task 15: Triển khai Back In Stock Notification & Product Reviews xác nhận mua hàng (Phase 7.3–7.4)
- [ ] Task 16: Triển khai Return & Warranty có cấu hình & Admin MFA opt-in (Phase 7.5 & 2.6)

### Checkpoint 4: P3 Enhancement Gate
- [ ] Toàn bộ tính năng mới có validation, RBAC backend và regression tests; không làm hỏng các tài khoản/đơn hàng hiện có.

### Phase 5: SQL Server Real Testing, E2E, Performance & Project Docs
- [ ] Task 17: Kiểm thử SQL Server thực (constraints/concurrency), đo Performance & Playwright/CDP E2E 8 Journeys (320px–1920px)
- [ ] Task 18: Biên soạn bộ tài liệu `docs/backend-core/`, UML/Mermaid diagrams, Deployment Checklist & Báo cáo 11 mục

### Checkpoint 5: Final Definition of Done
- [ ] Toàn bộ checklist mục XIX đạt chuẩn (mục nào thiếu provider/env ngoài ghi rõ `BLOCKED`/`NOT VERIFIED`), `dotnet build`, `dotnet test`, `tsc`, `eslint`, `npm test`, `next build` và hồi quy ML `unittest` đều PASS, working tree sạch rác và tuyệt đối chưa push.

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Cross-domain Vercel ↔ Render chặn third-party cookie | High | Giữ header `Authorization: Bearer` làm kênh chính cho API client; refresh token dùng endpoint/cookie cấu hình `SameSite=None; Secure` có fallback an toàn, test kỹ CORS |
| EF Core InMemory bỏ qua SQL concurrency & unique constraint | High | Bổ sung bộ test chạy trực tiếp trên SQL Server test DB (hoặc LocalDB/Docker SQL) để kiểm tra overselling, deadlock và unique index |
| Dữ liệu địa chỉ hành chính cũ của User vs danh mục mới | Medium | Chuẩn hóa địa chỉ mới theo dữ liệu hành chính Việt Nam hiện hành nhưng giữ khả năng đọc snapshot đơn/địa chỉ cũ và hỗ trợ chế độ nhập hợp lệ có kiểm soát |
| Uncommitted ML fixes & pre-existing migration trong working tree | High | Không `git checkout`/`git reset` diện rộng; chỉ tạo migration mới nối tiếp snapshot hiện tại nếu cần thêm bảng |
| Thiếu SMTP thực / SePay Live credentials ở local | Medium | Dùng `IEmailSender` abstraction + sandbox/fake sender trong test; SePay chỉ dùng sandbox/mock provider, đánh dấu rõ phần cần xác nhận trên production |

## Open Questions
- Chủ dự án cần cung cấp/cấu hình SMTP credentials thật (`Email:*`) trước khi bật gửi email Reset Password / Email Verification trên môi trường Production.
- Cần xác nhận tham số nghiệp vụ cho Return & Warranty (số ngày đổi trả, chính sách hoàn tiền/bảo hành) trước khi kích hoạt chính thức cho khách hàng.
- Xác nhận thời điểm và quyền áp dụng DB migrations lên SQL Server Somee production, đồng thời xác nhận trước khi `git commit` / `git push` / deploy.
