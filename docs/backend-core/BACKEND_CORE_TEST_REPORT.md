# GEARVN Atelier — Backend Core Test & Performance Report (`BACKEND_CORE_TEST_REPORT.md`)

Tất cả số liệu dưới đây được chạy và quan sát trực tiếp trong phiên trên máy local.

## 1. Tổng hợp kết quả kiểm thử tự động (Verified)

| Hạng mục | Lệnh chạy | Kết quả |
|---|---|---|
| **Backend Release Build** | `dotnet build -c Release Gearvn.slnx` | **0 Errors** (17 cảnh báo cũ NuGet `NU1902`/`NU1903` + `CS8601` ở `HttpAiAdvisorService.cs`) |
| **Backend Unit & Integration Tests** | `dotnet test -c Release Gearvn.slnx` | **80/80 PASS** (0 failed, 0 skipped; bao gồm test SQL Server LocalDB thực) |
| **Real SQL Server LocalDB Test** | `SqlServerIsolatedIntegrationTests` | **PASS** — 5/5 migrations (0 Error 1785), seeder idempotent, unique constraint `(ScopeKey, IdempotencyKey)`, tìm kiếm tiếng Việt & `OFFSET/FETCH` 260+ SP, atomic race last-item (`StockQty = 1` -> 1×201, 1×409, tồn cuối = 0) |
| **Frontend TypeScript Check** | `npx.cmd tsc --noEmit` | **0 Errors** |
| **Frontend ESLint (file sửa chính)** | `npx.cmd eslint src/components/products/ProductDetailClient.tsx` | **0 Errors** (3 cảnh báo `<img>` cũ; toàn repo còn 29 warning cũ `<img>`/`exhaustive-deps`/`combobox`) |
| **Frontend Unit Tests** | `npm.cmd test` | **9/9 PASS** |
| **Frontend Production Build** | `npm.cmd run build` | **PASS** (15/15 routes compile sạch) |
| **Python AI/ML Regression** | `python -m unittest discover -s tests -v` | **21/21 PASS** (bảo toàn 100% nâng cấp ML trước đó) |
| **Chrome CDP E2E & Responsive** | `scratch/e2e_backend_core.mjs` trên `:3009` ↔ `:5019` (LocalDB `GearvnE2ETmp`) | **34/34 PASS** (Journeys 1–8 + responsive `320/768/1280/1440/1920px` `overflow=0px`, **0 console errors**, **0 page errors**) |

## 2. Benchmark hiệu năng Warm trên SQL Server LocalDB thực (5 warmup + 30 vòng lặp / endpoint)

| Endpoint | HTTP | P50 (ms) | P95 (ms) | Payload (bytes) |
|---|---:|---:|---:|---:|
| `GET /api/products?page=1&pageSize=12` | 200 | 4.11 | 6.35 | 11,779 |
| `GET /api/products?search=ban%20phim` | 200 | 3.66 | 5.70 | 2,614 |
| `GET /api/products?categorySlug=chuot-gaming&minPrice=500000&maxPrice=1000000&inStockOnly=true` | 200 | 3.30 | 5.24 | 2,478 |
| `GET /api/products/gearvn-k75-pro` | 200 | 8.11 | 9.49 | 3,244 |
| `GET /api/cart` | 200 | 6.70 | 8.42 | 885 |
| `POST /api/vouchers/available` | 200 | 6.24 | 38.39 | 656 |
| `POST /api/orders/quote` | 200 | 9.51 | 41.99 | 529 |
| `POST /api/orders (idempotent replay)` | 200 | 10.58 | 37.81 | 1,350 |

*(Ghi chú: đo trực tiếp trên `127.0.0.1:5019` + `(localdb)\MSSQLLocalDB` ephemeral DB `GearvnE2ETmp`, đã drop sạch sau test.)*

## 3. Hạng mục `NOT VERIFIED / BLOCKED` (Chủ động không thực thi hoặc thiếu provider thật)
- **SMTP Email thực tế trên Production**: `NOT VERIFIED` — chưa có thông tin SMTP host/credential; dev/test dùng `InMemorySandboxEmailStore`, production để trống sẽ trung thực trả `Sent = false`.
- **SePay Live Webhook (tiền thật)**: `NOT VERIFIED` — không tạo đơn/giao dịch thật trên production; đã verify đầy đủ trên SePay Sandbox simulator + webhook unit/integration tests.
- **Deploy & Migrate Production (Render / Vercel / Hosted SQL Server)**: `BLOCKED by safety rule` — không tự ý deploy, `git commit`, `git push` hoặc chạy migration trên DB production khi chưa có phê duyệt.
