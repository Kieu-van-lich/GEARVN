# GEARVN Atelier — Báo cáo Kiểm thử & Đánh giá AI/ML (`AI_TEST_REPORT.md`)

Báo cáo này chỉ ghi nhận các kết quả đã được thực thi và quan sát trực tiếp trong phiên kiểm thử hiện tại.

## 1. Tổng hợp Cổng kiểm định 3 Tầng (Automated Gates — Verified 19/12/2026)

| Tầng | Lệnh thực thi | Kết quả | Chi tiết |
|---|---|---|---|
| Python AI Unit & Regression | `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` | **PASS (21/21)** | 4 test tương thích ngược cũ + 17 test hồi quy ML (`BUG 01`–`11`, bảo mật fail-closed, NLP tiếng Việt, `8K/49g` false budget trap, `incompatible_locks`, non-keyboard `soundPreference`, bundle, similar/complementary, eval). |
| Python Offline ML Benchmark | `.\.venv\Scripts\python.exe -m app.evaluation.evaluate` | **PASS (Exit 0)** | 16 kịch bản đánh giá lặp lại được trên 4 cấu hình mô hình (bảng mục 2). |
| ASP.NET Core Backend | `dotnet build -c Release --verbosity minimal` & `dotnet test --verbosity minimal` | **PASS (68/68)** | Debug & Release build 0 lỗi; `68/68` unit/integration tests PASS (`HealthController` version metadata, `HttpAiAdvisorService` lock fallback guard, `MockAiAdvisorService` `incompatible_locks` & Việt hóa lý do, Admin `[Authorize]` RBAC). |
| Frontend TypeScript | `npx.cmd tsc --noEmit` | **PASS (Exit 0)** | `0` lỗi kiểu dữ liệu trên toàn bộ workspace. |
| Frontend Unit Tests | `npm.cmd test` | **PASS (8/8)** | Bao gồm test mới cho Studio 3D offline solver (`buildOfflineStudioPreview`, `verifyBuildPreservesLocks`, K-65 frost lock, `incompatible_locks`, ARC-01 6M BOM budget). |
| Frontend ESLint | `npm.cmd run lint` | **PASS (0 errors)** | `0` lỗi ESLint (`26` cảnh báo `<img>` pre-existing). |
| Frontend Production Build | `npm.cmd run build` | **PASS (Exit 0)** | Build Next.js 16.5.0 thành công tất cả 15 route bao gồm `/admin/ai-insights` và `/studio-3d/[slug]`. |

## 2. Kết quả Đánh giá Offline ML (`app.evaluation.evaluate`, 16 kịch bản)

| Mô hình | Precision@3 | Recall@3 | HitRate@3 | NDCG@3 | MRR | Coverage | Tuân thủ Danh mục | Tuân thủ Ngân sách | Tuân thủ Build 3D | Bão hòa 99% |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Legacy v1 (Pre-Upgrade) | 0.5000 | 0.8750 | 0.8750 | 0.7597 | 0.7188 | 1.0000 | 94.12% | 76.47% | 50.00% | 50.00% |
| Rule-Based Baseline | 0.7500 | 1.0000 | 1.0000 | 0.8847 | 0.8438 | 1.0000 | 100.00% | 100.00% | 100.00% | 0.00% |
| Pure TF-IDF Baseline | 0.3333 | 0.8750 | 0.8750 | 0.8519 | 0.8438 | 1.0000 | 60.42% | 70.83% | 100.00% | 0.00% |
| **GEARVN Hybrid ML v2.0** | **0.7500** | **1.0000** | **1.0000** | **1.0000** | **1.0000** | **1.0000** | **100.00%** | **100.00%** | **100.00%** | **0.00%** |

## 3. Kiểm thử Live 3-Tier E2E (`Python :7861` → `.NET :5015` + SQL Server → `Next.js :3005` + Headless Chrome CDP)

- **16/16 kịch bản Live API PASS**:
  - `SEC-01` / `SEC-02`: Python AI từ chối thiếu/sai `X-API-Key` (`401`).
  - `SEC-03`: `.NET GET /api/ai/insights` không JWT bị chặn (`401`).
  - `TEST-01`: Tai nghe Studio ≤ 3 triệu trả đúng 2 mẫu `tai-nghe` (`2.190.000 ₫`, `649.000 ₫`), `suggestedCustomBuild = null`.
  - `TEST-02`: Bàn phím ≤ 100.000 ₫ trả `resultStatus = "budget_exceeded"`, `0` sản phẩm, không nhảy danh mục.
  - `TEST-03`: K-75 Clack ≤ 3 triệu trả tổ hợp hợp lệ (`2.832.500 ₫`, `2.442.500 ₫`), không vượt trần.
  - `TEST-04`: K-75 khóa `case-pc` không bao giờ ghép `plate-brass`, `compatible = true`.
  - `TEST-05`: FPS + Rapid Trigger xếp `gearvn-k65-he` hạng 1 (`score = 0.73`), không bão hòa `0.99`.
  - `TEST-06`: K-65 HE chỉ trả các mã linh kiện `k65-*`.
  - `TEST-07`: Lót chuột chỉ trả nhóm `lot-chuot`, `suggestedCustomBuild = null`.
  - `TEST-08`: Chat đa lượt nhớ ngữ cảnh `tai-nghe` ở lượt 1 và ép trần `<= 3.000.000 ₫` ở lượt 2.
  - `TEST-09`: Setup Bundle 5.5 triệu trả 2 phương án hợp lệ; ngân sách 500k trả `insufficient_budget`.
  - `TEST-10`: `recommend-similar` trên `gearvn-m1-pro` chỉ trả `gearvn-m2-ergo` (cùng nhóm chuột); `recommend-complementary` trả lót chuột & bàn phím bổ trợ.
  - `ADMIN-SYNC` & `ADMIN-INSIGHTS`: Đồng bộ thành công 11 sản phẩm thực từ SQL Server (`cat-e0b51a2c690f`), đo được `27` lượt tư vấn thực tế, độ trễ trung bình `86 ms` (P50 `52 ms`, P95 `336 ms`), `100.0%` thành công, `0.0%` vi phạm ngân sách / danh mục / tương thích.

- **11/11 kiểm định giao diện Chrome CDP PASS**:
  - Trạng thái mở trung tính, không rò rỉ slug kỹ thuật hay điểm cosine (`hasRawLeak = false`), banner `stale criteria`, Bundle panel, Chat đa lượt, Studio 3D Preview không tự ghi đè + Apply + Undo hoàn nguyên chính xác `2.362.500 ₫`, 2 cụm sản phẩm liên quan trên trang chi tiết, Admin `/admin/ai-insights`.
  - **Console Errors**: `0` | **Uncaught Page Errors**: `0`.

## 3B. Kiểm thử Hồi quy Sau Vá Lỗi Production ML (19/12/2026 — 24/24 PASS)

Chạy bằng `verify_ml_prod_fix_cdp.mjs` trên stack tạm thời `:7861` ↔ `:5015` ↔ `:3005` + Chrome CDP `:9225` (đã thu dọn sạch port sau chạy):
- **API (`10/10 PASS`)**: `/api/health` có đủ `applicationVersion`/`gitCommit`/`buildTimestamp`/`aiContractVersion="gearvn-hybrid-ml-v2.0"`; tai nghe 700k không rò enum `Study`/`Audio`/`Gaming`; `300k` trả `budget_exceeded`; chat `8K 49g dưới 1 triệu` trả `budgetVnd=1000000`; K-65 khóa `k65-case-frost` giữ nguyên ở mọi build; K-75 khóa xung đột `["case-pc","plate-brass"]` trả `status="incompatible_locks"` + `conflictingComponentCodes`; ARC-01 6M build hợp lệ bỏ qua `soundPreference` bàn phím; Similar/Complementary tách bạch.
- **UI Online & Error Separation (`9/9 PASS`)**: AI Advisor bước tuần tự (`3. Ngân sách tối đa`) + nút `Đặt lại`; Studio 3D `K-65` khóa `k65-case-frost` + stale banner vô hiệu nút Áp dụng + Undo khớp `1.072.500 ₫`; `/products` ngắt mạng qua CDP `Fetch` chỉ hiện trạng thái lỗi + `Thử lại` (không lẫn text rỗng) và khôi phục bình thường; `/admin/ai-insights` hiển thị ghi chú telemetry `in-memory`.
- **AI-Offline Fallback (`5/5 PASS`)**: Sau khi dừng tiến trình Python `:7861`, backend trả `isFallback=true` vẫn giữ `k65-case-frost` và summary thuần Việt; UI Advisor & Studio 3D hiển thị banner dự phòng và giữ khóa ở viewport `1440×900` lẫn `390×844` (`0px` overflow), `0` console errors, `0` page errors.

## 4. Ma trận Kiểm thử Responsive 9 Viewport

| Viewport | `/products` OverflowX | AI Advisor Modal OverflowX | `/products/gearvn-m1-pro` OverflowX | Trạng thái |
|---|---:|---:|---:|---|
| `1920x1080` | 0px | 0px | 0px | PASS |
| `1440x900` | 0px | 0px | 0px | PASS |
| `1366x768` | 0px | 0px | 0px | PASS |
| `1024x768` | 0px | 0px | 0px | PASS |
| `768x1024` | 0px | 0px | 0px | PASS |
| `430x932` | 0px | 0px | 0px | PASS |
| `390x844` | 0px | 0px | 0px | PASS |
| `375x812` | 0px | 0px | 0px | PASS |
| `320x568` | 0px | 0px | 0px | PASS |

## 5. Giới hạn & Phần chưa kiểm thử trên môi trường thật

- Toàn bộ kiểm thử được chạy trên local stack (`MSSQLSERVER` local + Python `.venv` + `.NET 10` + `Next.js 16`). Chưa thực hiện deploy hay đo tải trên Render/Vercel/Somee production.
- Tùy chọn Semantic Embedding (`AI_ENABLE_SEMANTIC_EMBEDDING`) để mặc định `false` để giữ RAM thấp và cold-start nhanh cho gói Free/Starter; chỉ bật khi hạ tầng Python có đủ RAM/bộ nhớ đệm model.
