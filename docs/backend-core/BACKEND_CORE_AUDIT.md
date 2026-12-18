# GEARVN Atelier — Backend Core Audit (`BACKEND_CORE_AUDIT.md`)

Tài liệu đối chiếu hiện trạng ban đầu (Baseline Audit) trước và sau khi nâng cấp Backend Core theo `Prompt.md` và `tasks/plan.md`.

## 1. Mốc Baseline Ban đầu (Verified)
- **Backend (.NET 10 / EF Core 10)**: 68/68 unit/integration tests PASS trước nâng cấp.
- **Frontend (Next.js 16.5 / TypeScript)**: `tsc --noEmit` 0 lỗi, 8/8 unit tests PASS.
- **AI / ML Service (FastAPI / TF-IDF Hybrid v2)**: 21/21 Python `unittest` PASS (`ndcg@3 = 1.0`, `mrr = 1.0`, 100% compliance — được bảo toàn nguyên vẹn 100%).

## 2. Phân loại Bug & Rủi ro (`BUG 01` – `BUG 06`)

| Mã | Mô tả | Phân loại ban đầu | Cách khắc phục | Trạng thái |
|---|---|---|---|---|
| **BUG 01** | Địa chỉ giao hàng thiếu đồng bộ, cho phép chọn chéo tỉnh/quận/phường và input rời rạc | Confirmed Bug (P0) | `VietnamAddressValidator.cs` (63 tỉnh, hỗ trợ 2 cấp & alias) + `VietnamAddressPicker.tsx` dùng chung ở Checkout & Account | Fixed & Verified |
| **BUG 02** | Không có Order Idempotency bền vững; retry tạo trùng đơn/trừ kho 2 lần | Confirmed Bug (P0) | `OrderIdempotencyRecord` (unique `ScopeKey + IdempotencyKey`, dual SHA-256 hash) + atomic stock deduction + header `Idempotency-Key` ở Checkout | Fixed & Verified |
| **BUG 03** | Lộ PII qua `?guestEmail=` trên URL và thiếu bảo mật ở `GET /api/orders/{code}/payment-status` | Confirmed Bug (P0) | `OrderTrackingTokenService` (HMAC-SHA256 TTL token qua header `X-Order-Tracking-Token`), loại bỏ `?email=` khỏi URL, thêm rate limit | Fixed & Verified |
| **BUG 04** | Tìm kiếm tiếng Việt quét in-memory sau `.ToListAsync()` và frontend loop tối đa 250 SP | Confirmed Bug (P1) | `VietnameseSearchNormalizer` + cột `Products.SearchNormalized`, SQL-pushed filter/order/`OFFSET-FETCH`, frontend single-call + debounce 300ms + `AbortController` | Fixed & Verified (cả SQL Server thực) |
| **BUG 05** | `CartService` ép `Math.Max(1, guestItem.Variant.StockQty)` khi merge giỏ gặp `stock == 0` | Confirmed Bug (P1) | Bỏ ép `qty=1`, đánh dấu `IsUnavailable`, lưu `UnitPriceSnapshot`, cô lập build 3D, `MergeLock`, frontend `seqMap` rollback & undo remove | Fixed & Verified |
| **BUG 06** | Ngưỡng miễn phí vận chuyển `1.000.000đ` hardcode tại frontend, lệch với backend | Confirmed Bug (P1) | `POST /api/orders/quote` dùng chung `ReadShippingPolicy` + `expectedTotalAmount` (`409 PRICE_CHANGED`) + thanh tiến trình Free-Ship | Fixed & Verified |

## 3. Phát hiện bổ sung khi kiểm thử SQL Server thực (LocalDB)
- `CatalogService.ApplyStableOrdering` dùng `p.Variants.Select(v => v.PriceOverride ?? p.BasePrice).Min()` gây lỗi SQL Server: *"Multiple columns are specified in an aggregated expression containing an outer reference"*.
- Đã viết lại biểu thức không chứa outer reference bên trong `MIN(...)` và xác minh pass trên `(localdb)\MSSQLLocalDB`.

## 4. Phần không đụng chạm / bảo toàn
- Toàn bộ thay đổi ML (`ai-service/`, `HttpAiAdvisorService.cs`, `MockAiAdvisorService.cs`, `Studio3DClient.tsx`, `offline-build-optimizer.ts`, `plan/ai-ml-docs/`, `plan/BAO_CAO/BAO_CAO_MACHINE_LEARNING_PRODUCTION_FIX.md`).
- File gốc `Prompt.md`, `MAUBAOCAO_LAPTRINHWEBNANGCAO.doc`, `plan/ERD_GEARVN_ATELIER.md`, `thanh_vien/`.
- Giao diện chính: Navbar, Footer, Homepage, Hero Banner (`9/11`), Typography, màu sắc, Studio 3D, Booking Showroom, Google Login, Admin Dashboard, SePay Webhook.
