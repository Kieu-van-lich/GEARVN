# BÁO CÁO AUDIT, SỬA LỖI & ỔN ĐỊNH HỆ THỐNG MACHINE LEARNING PRODUCTION — GEARVN ATELIER

> **Ngày lập báo cáo:** 19/12/2026  
> **Trạng thái tổng thể:** `FIXED LOCALLY` · `VERIFIED LOCALLY` · `READY TO DEPLOY` · Deploy lên Production (`BLOCKED` — chưa được phép `git commit`/`git push`/deploy theo quy tắc phiên làm việc)  
> **Cơ sở tham chiếu:** Production snapshot commit `25c83cb` + mã nguồn workspace `d:\Learning\C#\GEARVN`

---

## 1. Executive Summary

- **Khảo sát Production (`25c83cb`, chỉ đọc):** Tại thời điểm audit trực tiếp trên Render (`gearvn-ai-service.onrender.com/health` và `gearvn-api.onrender.com/api/health`), cả hai dịch vụ trả `HTTP 200 OK` (`dbConnected: true`, `modelVersion: "gearvn-hybrid-ml-v2.0"`, `catalogVersion: "cat-8dc7649cf5bc"`, `indexed_items: 11`, `indexed_categories: 6`, `catalogFreshness: "fresh"`, `degradedMode: false`). Nhiều bug lõi ML nâng cấp (`BUG 04`–`BUG 11`, `BUG 14` online) đã hoạt động đúng trên backend/AI `25c83cb`.
- **Các lỗ hổng còn tồn tại trong mã nguồn trước bản sửa này:**
  1. **P0 — Studio 3D Layer-3 Fallback (`Studio3DClient.tsx`):** Khi backend không trả về `builds` hoặc rơi vào fallback trình duyệt, `CURATED_AI_FALLBACKS` tĩnh bỏ qua `lockedComponentCodes` (`BUG 10`), dùng sai `catalog.basePrice` thay vì `minRequiredBudget` BOM (`BUG 11`), không làm mất hiệu lực preview khi người dùng đổi tiêu chí/khóa (`stale`), không kiểm tra lại khóa trước khi **Áp dụng**, và nút **Hoàn tác** chưa khôi phục đồng thời trạng thái `lockedCodes` + `engravingText`.
  2. **P0 — Ràng buộc khóa ở tầng `HttpAiAdvisorService`:** Chưa hậu kiểm danh sách `builds` từ Python để loại bỏ/fallback nếu bất kỳ cấu hình nào làm rơi linh kiện trong `LockedComponentCodes`.
  3. **P1 — Chuẩn hóa trạng thái khóa xung đột & rò rỉ enum thô:** `build_optimizer.py` và `MockAiAdvisorService.cs` trả `"incompatible_locked"` thay vì `"incompatible_locks"` + `ConflictingComponentCodes`; `build_optimizer.py` chưa bỏ qua `soundPreference` của bàn phím trên thiết bị không phải bàn phím (ví dụ `gearvn-arc-01`, `gearvn-m1-pro`); `hybrid.py` và `MockAiAdvisorService.cs` còn rò rỉ chuỗi tiếng Anh (`Study`, `Audio`, `Gaming`) vào `summaryReason`.
  4. **P1/P2 — Frontend UX & Tách bạch Lỗi/Rỗng:** `AiAdvisorDialog.tsx` nhảy số bước `1 -> 2 -> 4` khi ẩn bước 3 ở chế độ `"Tất cả thiết bị"`; `ProductsCatalogClient.tsx` hiển thị chồng chéo thông báo `"Không tìm thấy sản phẩm phù hợp"` ngay khi API `/api/products` lỗi; các màn hình AI thiếu cờ `isFallback` nhất quán từ backend/Python và chú thích minh bạch về telemetry `in-memory`.
  5. **P2 — Version Observability (`/api/health`):** Backend thiếu `applicationVersion`, `gitCommit`, `buildTimestamp`, `aiContractVersion`.
- **Kết quả sau sửa cục bộ (`VERIFIED LOCALLY`):**
  - Python `ai-service`: **21/21** unit/regression tests PASS; `app.evaluation.evaluate` đạt `ndcg@3 = 1.0`, `mrr = 1.0`, `100%` tuân thủ danh mục/ngân sách/build 3D, `0.0` bão hòa điểm `0.99`.
  - Backend `.NET 10`: Debug build **0 errors**, Release build **0 errors**, `dotnet test` **68/68** PASS.
  - Frontend `Next.js 16.5.0`: `tsc --noEmit` **0 errors**, `npm run lint` **0 errors**, `npm test` **8/8** PASS, `npm run build` **15/15** route PASS.
  - Live 3-Tier E2E Chrome CDP (`:7861` → `:5015` → `:3005`): **24/24** kiểm tra PASS (10/10 API, 9/9 UI online + tách lỗi `/products` + Admin AI Insights, 5/5 AI-offline fallback + responsive `390×844` overflow `0px`), `0` console error, `0` page error.

---

## 2. Trạng thái hệ thống trước khi sửa

| Thành phần | Trạng thái trên Production `25c83cb` (Đã kiểm tra) | Trạng thái mã nguồn cục bộ trước Phase 2 |
|---|---|---|
| Python AI Service (`https://gearvn-ai-service.onrender.com/health`) | **VERIFIED ON PRODUCTION**: `200 OK`, `modelVersion: "gearvn-hybrid-ml-v2.0"`, `catalogVersion: "cat-8dc7649cf5bc"`, `indexed_items: 11`, `catalogFreshness: "fresh"`, `degradedMode: false` | Dùng `"incompatible_locked"`, chưa có `isFallback`, `hybrid.py` in enum thô `Study`/`Audio`, `beam_width=80`, `soundPreference` ảnh hưởng cả non-keyboard |
| .NET API (`https://gearvn-api.onrender.com/api/health`) | **VERIFIED ON PRODUCTION**: `200 OK`, `dbConnected: true`, `environment: "Production"` | Thiếu `applicationVersion`/`gitCommit`/`buildTimestamp`/`aiContractVersion`, thiếu `IsFallback` & `ConflictingComponentCodes`, `HttpAiAdvisorService` chưa hậu kiểm lock, `AiCatalogSyncService` thiếu `.AsSplitQuery()` |
| Frontend Studio 3D & AI (`Studio3DClient`, `AiAdvisorDialog`, `ProductsCatalogClient`) | Chưa deploy các bản vá Phase 2 | Dùng `CURATED_AI_FALLBACKS` tĩnh làm mất khóa linh kiện ở Layer-3, nhảy bước `1 -> 2 -> 4`, hiển thị song song trạng thái lỗi & rỗng tại `/products` |

---

## 3. Root Cause Analysis cho từng lỗi

1. **Mất linh kiện đã khóa & sai giá tối thiểu ở Studio 3D khi fallback (`BUG 10`, `BUG 11` Layer-3):** `Studio3DClient.tsx` gọi mảng tĩnh `CURATED_AI_FALLBACKS` theo preset cố định khi remote/backend không trả build, dẫn đến bỏ qua `lockedCodes`, bỏ qua quy tắc xung đột 2 chiều `incompatibleWith`, và tính `minRequiredBudget = catalog.basePrice` (chưa cộng tùy chọn rẻ nhất của các nhóm bắt buộc).
2. **Backend chưa hậu kiểm khóa ở `HttpAiAdvisorService.Suggest3DBuildAsync` (`BUG 10` Layer-2):** Khi Python trả `200 OK`, backend kiểm tra giá & tương thích qua `ICustomizerService` nhưng chưa loại bỏ build thiếu phần tử trong `request.LockedComponentCodes`.
3. **Không khớp mã trạng thái xung đột khóa (`incompatible_locks` vs `incompatible_locked`):** Python và Mock Backend dùng chuỗi `"incompatible_locked"` và không trả `conflictingComponentCodes`, khiến UI không bóc tách được cặp linh kiện đối nghịch.
4. **Rò rỉ nhãn enum nội bộ (`Study`, `Audio`, `Gaming`) vào `summaryReason`:** `hybrid.py` và `MockAiAdvisorService.cs` nối trực tiếp danh sách `gameGenres` gốc từ request vào câu tóm tắt hiển thị cho khách.
5. **Nhảy số bước AI Advisor (`1 -> 2 -> 4`) & chồng lấn trạng thái `/products`:** `AiAdvisorDialog.tsx` gắn cứng tiêu đề `"4. Ngân sách tối đa"` kể cả khi bước 3 (cụm câu hỏi theo danh mục) bị ẩn ở chế độ `"Tất cả"`. `ProductsCatalogClient.tsx` chỉ kiểm tra `products.length === 0` để render `EmptyStatePanel`, vô tình hiển thị `"Không tìm thấy sản phẩm phù hợp"` ngay bên dưới banner `loadError`.

---

## 4. Danh sách file đã thay đổi

| Tầng | File | Trạng thái | Tóm tắt vai trò |
|---|---|---|---|
| Python AI | `ai-service/app/ranking/hybrid.py` | Modified | Việt hóa nhãn `summaryReason` (không rò rỉ enum thô), thêm `isFallback: False` |
| Python AI | `ai-service/app/optimization/build_optimizer.py` | Modified | `beam_width=128`, chuẩn hóa `"incompatible_locks"` + `conflictingComponentCodes`, bỏ qua keyboard `soundPreference` trên non-keyboard, `isFallback: False` |
| Python AI | `ai-service/app/nlp/chat_engine.py` | Modified | Thêm `isFallback: False` vào mọi phản hồi chat |
| Python AI | `ai-service/app/optimization/bundle_optimizer.py` | Modified | Thêm `isFallback: False` vào phản hồi bundle |
| Python AI | `ai-service/tests/test_ml_upgrade_regression.py` | Modified | Thêm 3 nhóm test hồi quy (`TC02`, `TC07/TC10`, `TC17/TC25`, `TC39/TC41`) |
| Backend .NET | `backend/Gearvn.Api/Controllers/HealthController.cs` | Modified | Thêm `ApplicationVersion`, `GitCommit`, `BuildTimestamp`, `AiContractVersion` (`gearvn-hybrid-ml-v2.0`) |
| Backend .NET | `backend/Gearvn.Core/DTOs/Ai/GearRecommendResponse.cs` | Modified | Thêm `IsFallback` |
| Backend .NET | `backend/Gearvn.Core/DTOs/Ai/AiAdvancedDtos.cs` | Modified | Thêm `IsFallback`, `ConflictingComponentCodes` |
| Backend .NET | `backend/Gearvn.Infrastructure/Services/Ai/AiCatalogSyncService.cs` | Modified | Dùng `.AsSplitQuery()` trên relational DB |
| Backend .NET | `backend/Gearvn.Infrastructure/Services/Ai/HttpAiAdvisorService.cs` | Modified | Đặt `IsFallback=false`; ép kiểm tra `LockedComponentCodes` & fallback an toàn |
| Backend .NET | `backend/Gearvn.Infrastructure/Services/Ai/MockAiAdvisorService.cs` | Modified | `IsFallback=true`, Việt hóa `BuildSummaryReason`, `"incompatible_locks"` + `ConflictingComponentCodes`, beam `128`, lọc SARGable, ưu tiên còn hàng cho Bundle |
| Backend .NET | `backend/Gearvn.Tests/AiMlUpgradeTests.cs` | Modified | Thêm 4 test (`HealthController`, lock enforcement fallback, `incompatible_locks`, `[Authorize]` RBAC) |
| Frontend | `frontend/src/lib/types.ts` | Modified | Thêm `isFallback?`, `conflictingComponentCodes?` |
| Frontend | `frontend/src/components/studio/offline-build-optimizer.ts` | **NEW** | Bộ giải Studio 3D Layer-3 (`verifyBuildPreservesLocks`, `buildOfflineStudioPreview`) |
| Frontend | `frontend/src/components/studio/Studio3DClient.tsx` | Modified | Thay `CURATED_AI_FALLBACKS` bằng `buildOfflineStudioPreview`, invalidation `stale`, pre-apply lock guard, khôi phục đủ `{ codes, locked, engraving }` khi Undo |
| Frontend | `frontend/src/components/ai/AiAdvisorDialog.tsx` | Modified | Đánh số bước tuần tự (`3`/`4`), nút `"Đặt lại"`, banner fallback |
| Frontend | `frontend/src/components/ai/AiRecommendationCard.tsx` | Modified | `resolveFriendlyProductName` chặn hiển thị slug thô |
| Frontend | `frontend/src/components/ai/AiChatPanel.tsx` | Modified | Nút thử lại lỗi + thông báo fallback |
| Frontend | `frontend/src/components/ai/AiBundlePanel.tsx` | Modified | Thông báo fallback |
| Frontend | `frontend/src/components/products/ProductsCatalogClient.tsx` | Modified | Tách bạch tuyệt đối 4 trạng thái Loading/Error/Empty/Success + nút `"Thử lại"` |
| Frontend | `frontend/src/components/admin/AdminAiInsightsClient.tsx` | Modified | Ghi rõ telemetry là `in-memory` (reset khi restart/Render spin-down) |
| Frontend | `frontend/tests/frontend-core.test.mts` | Modified | Thêm unit test cho `buildOfflineStudioPreview` & `verifyBuildPreservesLocks` |
| Docs | `plan/ai-ml-docs/AI_*.md` & `plan/BAO_CAO/BAO_CAO_MACHINE_LEARNING_PRODUCTION_FIX.md` | Modified / **NEW** | Đồng bộ tài liệu kỹ thuật & báo cáo nghiệm thu |

---

## 5. Chi tiết thay đổi từng tầng

- **Frontend:**
  - Tạo [offline-build-optimizer.ts](file:///d:/Learning/C%23/GEARVN/frontend/src/components/studio/offline-build-optimizer.ts) chạy deterministic beam search trên catalog thực, tôn trọng `lockedCodes`, kiểm tra đồ thị xung đột 2 chiều (`incompatibleWith`), trả `"incompatible_locks"` kèm `conflictingComponentCodes` nếu cặp khóa xung đột, và tính `minRequiredBudget` dựa trên các nhóm bắt buộc.
  - Cập nhật `Studio3DClient.tsx` kiểm tra khóa ngay khi nhận response từ server, gắn cờ `isAiPreviewStale` khóa nút **Áp dụng** khi thông số/khóa bị thay đổi sau khi gợi ý, kiểm tra lại trước Apply, và Undo phục hồi chính xác `{ codes, locked, engraving }`.
  - Cập nhật `AiAdvisorDialog.tsx`, `AiChatPanel.tsx`, `AiBundlePanel.tsx`, `ProductsCatalogClient.tsx`, `AiRecommendationCard.tsx`, `AdminAiInsightsClient.tsx`.
- **Backend (.NET 10):**
  - `HealthController.cs` bổ sung metadata phiên bản (`ApplicationVersion`, `GitCommit`, `BuildTimestamp`, `AiContractVersion`) không chứa secret.
  - `HttpAiAdvisorService.cs` hậu kiểm mọi build trả về phải chứa đủ `LockedComponentCodes` (không phân biệt hoa thường) và qua `ICustomizerService.CalculatePriceAsync`; nếu remote vi phạm sẽ fallback sang `MockAiAdvisorService`.
  - `MockAiAdvisorService.cs` chuẩn hóa `IsFallback = true`, `"incompatible_locks"`, Việt hóa lý do và ưu tiên còn hàng cho Bundle.
- **Python AI Service (`FastAPI`):**
  - `hybrid.py` map enum sang nhãn tiếng Việt tự nhiên và gắn `isFallback: False`.
  - `build_optimizer.py` tăng `beam_width` từ 80 lên 128, dùng `"incompatible_locks"` + `conflictingComponentCodes`, bỏ qua `soundPreference` cho thiết bị không phải bàn phím.
  - `chat_engine.py`, `bundle_optimizer.py` gắn `isFallback: False`.
- **Deployment:** Chưa deploy thay đổi mới lên Render/Vercel (`BLOCKED` theo ràng buộc không commit/push/deploy). Cấu hình biến môi trường production không thay đổi.

---

## 6. Bảng Bug Fix Matrix

| Bug ID | Mô tả | Nguyên nhân | Cách sửa | Kết quả |
|---|---|---|---|---|
| `BUG 01`–`03` | Kết nối 3 tầng & `/api/health` | Trước đây thiếu metadata phiên bản `/api/health` | Thêm version fields vào `HealthController.cs` | **VERIFIED LOCALLY** (`API-01` PASS) |
| `BUG 04`–`06` | Đúng danh mục, `budget_exceeded`, `suggestedCustomBuild=null` | Đã xử lý trên `25c83cb`; `hybrid.py`/`Mock` còn lộ `"Study"`/`"Audio"` | Thêm mapping tiếng Việt ở Python & Mock C# | **VERIFIED ON PRODUCTION** (cũ) + **VERIFIED LOCALLY** (`API-02`, `API-03`, `OFF-01` PASS) |
| `BUG 07` | Chat UTF-8 + không nhầm `8K`/`49g` thành ngân sách | Regex ngân sách + replay lịch sử | Gắn `isFallback: False` & giữ regex mặt nạ thông số | **VERIFIED LOCALLY** (`API-04`, `test_tc39_tc41` PASS) |
| `BUG 08` | Setup Bundle tối ưu đa danh mục ≤ 5M | Đã hoạt động; Mock fallback có thể chọn nhầm hàng hết stock | Ưu tiên item còn tồn kho ở Mock, thêm `isFallback` | **VERIFIED LOCALLY** (`API-05` PASS) |
| `BUG 09` | K-75 Clack ≤ 3M không vượt ngân sách | Layer-3 Studio từng dùng preset tĩnh vượt giá | Thay bằng `buildOfflineStudioPreview` | **VERIFIED LOCALLY** (`API-06`, frontend unit test PASS) |
| `BUG 10` | Studio 3D giữ nguyên linh kiện đã khóa | Layer-3 bỏ qua `lockedCodes`; Layer-2 chưa hậu kiểm remote; tên trạng thái lệch `"incompatible_locked"` | Đồng nhất `"incompatible_locks"`, hậu kiểm ở `HttpAiAdvisorService` & `Studio3DClient`, giữ lock trên cả 3 tầng + stale + Undo | **VERIFIED LOCALLY** (`API-07`, `API-08`, `UI-04..06`, `OFF-02`, `OFF-04` PASS) |
| `BUG 11` | ARC-01 6M thất bại / tính sai ngân sách tối thiểu | `soundPreference` bàn phím rò sang ARC-01; Layer-3 tính sai `minRequiredBudget` | Lọc keyboard-only `soundPreference` & tính BOM thật | **VERIFIED LOCALLY** (`API-09`, frontend unit test PASS) |
| `BUG 12`–`13` | Bước Advisor nhảy `1 -> 2 -> 4` & tách lỗi/rỗng `/products` | Hardcode số `4` ở UI Advisor; kiểm tra `items.length === 0` đè lên `loadError` | Đánh số động `budgetStepNumber`; tách 4 nhánh UI ở `/products` | **VERIFIED LOCALLY** (`UI-01`, `UI-07`, `UI-08` PASS) |
| `BUG 14` | Similar & Complementary chính xác | Đã có trên `25c83cb` | Bổ sung `isFallback` nhất quán | **VERIFIED LOCALLY** (`API-10` PASS) |

---

## 7. Bảng API Verification

| Endpoint | Trước (Local pre-fix) | Sau (Local verified `127.0.0.1:5015` & `:7861`) | Source | Model Version |
|---|---|---|---|---|
| `GET /api/health` | Thiếu `applicationVersion`/`aiContractVersion` | `200 OK`, `dbConnected=true`, `applicationVersion="1.0.0"`, `aiContractVersion="gearvn-hybrid-ml-v2.0"` | `Gearvn.Api` | N/A |
| `POST /api/ai/recommend-gear` | `summaryReason` lộ `"Study"` | Chỉ trả `gearvn-arc-studio`, `isFallback=false`, summary thuần Việt | `gearvn-ai-tfidf-v1` / `mock-rule-v1` (fallback) | `gearvn-hybrid-ml-v2.0` |
| `POST /api/ai/chat` | Thiếu `isFallback` | Hiểu `1_000_000` (không nhầm `8K`/`49g`), `isFallback=false` | `gearvn-ai-tfidf-v1` | `gearvn-hybrid-ml-v2.0` |
| `POST /api/ai/suggest-3d-build` | `"incompatible_locked"`, không có `ConflictingComponentCodes` | K-65 giữ `k65-case-frost`; K-75 xung đột trả `"incompatible_locks"` + `["case-pc","plate-brass"]`; ARC-01 6M `ok` | `gearvn-ai-tfidf-v1` / `mock-rule-v1` | `gearvn-hybrid-ml-v2.0` |
| `POST /api/ai/recommend-bundle` | Thiếu `isFallback` | Trả 2 bundle (`2.188.000`, `4.084.000` ≤ 5M), `isFallback=false` | `gearvn-ai-tfidf-v1` | `gearvn-hybrid-ml-v2.0` |
| `POST /api/ai/recommend-similar` / `complementary` | Thiếu `isFallback` | K-75 -> `gearvn-k65-he`; M1 Pro -> `Có thể dùng cùng` | `gearvn-ai-tfidf-v1` | `gearvn-hybrid-ml-v2.0` |

---

## 8. Bảng Test Case (Kịch bản trọng yếu đã xác minh cục bộ)

| TC | Input | Expected | Actual (Observed) | PASS/FAIL |
|---|---|---|---|---|
| `TC02` | `tai-nghe`, `Study`, `Closed-back`, `700k` | Trả `gearvn-arc-studio`, loại `gearvn-arc-01`, không lộ `Study`/`Audio` | `slugs=gearvn-arc-studio`, summary tiếng Việt tự nhiên | **PASS** |
| `TC05` | `tai-nghe`, `300k` | `resultStatus="budget_exceeded"`, `recommendedProducts=[]` | `status=budget_exceeded, count=0` | **PASS** |
| `TC07` | `lot-chuot`, `1.5M` | Chỉ trả sản phẩm ≤ `1.5M` | Toàn bộ item trả về có `actualPrice <= 1_500_000` | **PASS** |
| `TC10` | `ban-phim-co`, `budgetVnd=0` | Coi `0` là không giới hạn ngân sách | `resultStatus="ok"`, trả sản phẩm bàn phím | **PASS** |
| `TC16` | `K-75`, `Clack`, `3M` | Mọi build ≤ `3.000.000 ₫` | `2.832.500 ₫`, `2.442.500 ₫` | **PASS** |
| `TC17` | `K-65`, lock `k65-case-frost`, `Creamy` | Giữ `k65-case-frost` trên mọi tier (cả online & AI-offline fallback) | Online & Offline fallback đều giữ `k65-case-frost` | **PASS** |
| `TC18` | `K-75`, lock `["case-pc","plate-brass"]` | `status="incompatible_locks"`, liệt kê cả 2 mã xung đột | `status=incompatible_locks`, `conflicts=case-pc,plate-brass` | **PASS** |
| `TC24` | `ARC-01`, `6M`, kèm `soundPreference="Clack"` | Bỏ qua sound bàn phím, trả build `ok` ≤ 6M | `status=ok`, `configurationTotal=3.190.000` | **PASS** |
| `TC25` | `gearvn-arc-studio` (non-3D) | Không gợi ý build 3D giả | Trả `unsupported` | **PASS** |
| `TC39`/`41` | `"Chuột không dây 8K 49g dưới 1 triệu"` | `categorySlug="chuot-gaming"`, `budgetVnd=1_000_000` | Trích xuất đúng `chuot-gaming` & `1000000` | **PASS** |
| `TC52` | Studio 3D đổi tiêu chí sau Preview | Hiện stale banner & vô hiệu nút Áp dụng | `stale=true`, `apply.disabled=true`, Undo khớp `1.072.500 ₫` | **PASS** |
| `TC64` | `/products` khi API lỗi 503/Failed | Chỉ hiện trạng thái Lỗi + nút Thử lại (không lẫn Empty text) | Có nút `"Thử lại"`, Recovery tải lại catalog thành công | **PASS** |
| `TC72` | `GET /api/ai/insights`, `POST /api/ai/sync-catalog` | Phải có `[Authorize]` attribute & role `ADMIN`/`STAFF` | Kiểm tra unit test & live UI Admin PASS | **PASS** |

---

## 9. Kết quả Unit Test

- **Python (`ai-service`):** `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` → **PASS 21/21** (`4` legacy + `17` ML regression).
- **Backend (`.NET 10`):** `dotnet test --verbosity minimal` → **PASS 68/68** (`0 Failed`, `0 Skipped`). Debug & Release build đều **0 errors** (còn 1 cảnh báo nullability `CS8601` không chặn biên dịch ở `HttpAiAdvisorService.cs` và cảnh báo NuGet pre-existing).
- **Frontend (`Next.js`):** `npm.cmd test` → **PASS 8/8**; `npx.cmd tsc --noEmit` → **0 errors**; `npm.cmd run lint` → **0 errors** (`26` cảnh báo `<img>` có sẵn); `npm.cmd run build` → **PASS (15/15 routes)**.

---

## 10. Kết quả Integration Test

- Thực thi qua cặp `.NET 10` (`Gearvn.Api` trên `:5015` nối SQL Server thực địa phương) ↔ Python `ai-service` (`:7861`, xác thực `X-API-Key`):
  - **10/10 API checks** (`API-01`..`API-10`) PASS.
  - **Giả lập gián đoạn Python AI Service** (dừng tiến trình `:7861` giữa phiên): `.NET Backend` chuyển tiếp an toàn sang `MockAiAdvisorService` với `isFallback=true`, giữ khóa `k65-case-frost` trên `K-65`, giữ ngữ nghĩa tiếng Việt tự nhiên ở `/recommend-gear` (`OFF-01`, `OFF-02`).

---

## 11. Kết quả E2E Test

- Chạy bằng Headless Chrome CDP (`:9225`) trên stack 3 tầng đầy đủ (`Next.js dev :3005` → `.NET :5015` → `Python :7861`), tổng **24/24 PASS**, **`0` consoleErrors**, **`0` pageErrors**:
  - `UI-01..03`: AI Advisor đánh số bước đúng (`3. Ngân sách tối đa` ở chế độ Tất cả), tư vấn Tai nghe 700k không rò enum, nút `"Đặt lại"` khôi phục trạng thái ban đầu.
  - `UI-04..06`: Studio 3D `K-65` khóa `k65-case-frost`, hiện stale banner khóa nút Áp dụng khi sửa ngân sách, gợi ý lại mở khóa và Apply + Undo khôi phục đúng `1.072.500 ₫`.
  - `UI-07..08`: Ngắt mạng `/api/products` qua CDP `Fetch` → hiện đúng nút `"Thử lại"` không lẫn văn bản rỗng; khôi phục mạng bấm Retry tải lại đầy đủ catalog.
  - `UI-09`: Trang `/admin/ai-insights` xác thực JWT admin thành công, hiển thị `gearvn-hybrid-ml-v2.0` và ghi chú telemetry `in-memory`.
  - `OFF-03..05`: Khi tắt Python AI Service, cả AI Advisor và Studio 3D đều hiện banner thông báo dự phòng, Studio 3D vẫn giữ khóa `k65-case-frost`, kiểm tra viewport `390×844` đạt `0px` tràn ngang.
- Các tiến trình thử nghiệm tạm (`3005`, `5015`, `7861`, `9225`) đã được dừng sạch sau kiểm thử (`Get-NetTCPConnection` xác nhận đã đóng).

---

## 12. Kết quả ML Evaluation

Lệnh thực thi: `.\.venv\Scripts\python.exe -m app.evaluation.evaluate` (16 kịch bản benchmark):

| Mô hình | Precision@3 | Recall@3 | HitRate@3 | NDCG@3 | MRR | Catalog Coverage | Tuân thủ Danh mục | Tuân thủ Ngân sách | Tuân thủ Build 3D | Bão hòa 99% |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Legacy v1 (Pre-Upgrade) | 0.5000 | 0.8750 | 0.8750 | 0.7597 | 0.7188 | 1.0000 | 94.12% | 76.47% | 50.00% | 50.00% |
| Rule-Based Baseline | 0.7500 | 1.0000 | 1.0000 | 0.8847 | 0.8438 | 1.0000 | 100.00% | 100.00% | 100.00% | 0.00% |
| Pure TF-IDF Baseline | 0.3333 | 0.8750 | 0.8750 | 0.8519 | 0.8438 | 1.0000 | 60.42% | 70.83% | 100.00% | 0.00% |
| **GEARVN Hybrid ML v2.0** | **0.7500** | **1.0000** | **1.0000** | **1.0000** | **1.0000** | **1.0000** | **100.00%** | **100.00%** | **100.00%** | **0.00%** |

---

## 13. Tình trạng deployment từng service

| Service | Trạng thái bản vá mới | Ghi chú |
|---|---|---|
| Python AI Service (`ai-service/`) | `FIXED LOCALLY` / `VERIFIED LOCALLY` / `READY TO DEPLOY` — Deploy live: **`BLOCKED`** | Production đang chạy bản `25c83cb`; chưa được cấp quyền `git push`/deploy |
| ASP.NET Core Backend (`backend/`) | `FIXED LOCALLY` / `VERIFIED LOCALLY` / `READY TO DEPLOY` — Deploy live: **`BLOCKED`** | Production đang chạy bản `25c83cb` (thiếu các trường mới `/api/health` & hậu kiểm lock); đang có migration `20261218121903_PolishDatabaseConstraints` ở working tree từ đợt ghép trước |
| Next.js Frontend (`frontend/`) | `FIXED LOCALLY` / `VERIFIED LOCALLY` / `READY TO DEPLOY` — Deploy live: **`BLOCKED`** | Chưa deploy bản vá Studio 3D offline solver & UI lên Vercel |

---

## 14. Thông tin commit thực tế đang chạy

- **Production đang phục vụ lúc audit (Phase 1):** Commit tham chiếu `25c83cb` (Python `/health` và `.NET /api/health` cũ chưa có trường `gitCommit`).
- **Workspace local hiện tại:** Các thay đổi mới nằm trên working tree chưa `git commit` (tuân thủ nghiêm ngặt quy tắc không tự ý commit/push trong phiên này).

---

## 15. Các vấn đề chưa giải quyết

1. **`BLOCKED` — Triển khai & Kiểm thử hậu triển khai trên Production thật:** Render (`gearvn-api`, `gearvn-ai-service`) và Vercel chưa nhận các bản sửa Phase 2 do phiên làm việc không được phép `git commit`/`git push`/deploy hoặc sửa env production.
2. **Telemetry `AiObservabilityStore` vẫn lưu trong bộ nhớ tiến trình (`in-memory`):** Số liệu trên `/admin/ai-insights` sẽ đặt lại về 0 khi Backend khởi động lại hoặc Render Web Service spin-down; UI đã chú thích rõ cơ chế này thay vì giả lập số liệu.
3. **1 cảnh báo nullability `CS8601`** ở `HttpAiAdvisorService.cs(431,54)` (không gây lỗi runtime, có thể dọn gọn ở lần refactor sau nếu muốn 0 compiler warning).

---

## 16. Hướng dẫn rollback

Nếu sau khi deploy lên Production phát sinh sự cố ở bất kỳ tầng nào:
1. **Frontend (Vercel):** Vào Vercel Dashboard → Deployments → chọn deployment trước đó (`25c83cb`) → **Instant Rollback**.
2. **Backend & Python AI Service (Render):** Vào từng Web Service → **Deploys** → chọn deploy ổn định trước đó để redeploy; hoặc chạy `git revert <merge-commit>` trên nhánh phát hành rồi đẩy lại.
3. **Cô lập khẩn cấp Python AI Service:** Đặt env backend `AiService__UseRemote=false` — `.NET Backend` sẽ tự chuyển ngay 100% lưu lượng sang `MockAiAdvisorService` chạy trực tiếp trên SQL Server mà không cần downtime website.

---

## 17. Hướng dẫn kiểm tra lại hệ thống

1. Chạy bộ kiểm định tự động 3 tầng cục bộ:
   - Python: `cd ai-service; .\.venv\Scripts\python.exe -m unittest discover -s tests -v; .\.venv\Scripts\python.exe -m app.evaluation.evaluate`
   - Backend: `cd backend; dotnet build -c Release --verbosity minimal; dotnet test --verbosity minimal`
   - Frontend: `cd frontend; npx.cmd tsc --noEmit; npm.cmd run lint; npm.cmd test; npm.cmd run build`
2. Sau khi chủ dự án deploy lên Production:
   - Xác minh `GET https://<backend>/api/health` trả `applicationVersion`, `gitCommit`, `aiContractVersion = "gearvn-hybrid-ml-v2.0"`, `dbConnected = true`.
   - Xác minh `GET https://<ai-service>/health` trả `modelReady = true`, `catalogFreshness = "fresh"`, `indexed_items >= 11`.
   - Test nhanh bằng **JSON UTF-8** (không dùng default ANSI/PowerShell chưa set encoding) cho `recommend-gear`, `chat`, `suggest-3d-build` (K-65 khóa `k65-case-frost` + `Creamy`, K-75 khóa xung đột `incompatible_locks`, ARC-01 6M) và tải trang `/studio-3d/gearvn-k65-he` trên trình duyệt thật.

---

## 18. Bằng chứng kiểm thử

- Kết quả chụp màn hình xác minh Chrome CDP (không chứa key bí mật):
  - `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\ml_prod_fix\01_advisor_online_1440.png` (AI Advisor tư vấn tai nghe 700k, nút Đặt lại, số bước chuẩn)
  - `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\ml_prod_fix\02_studio_k65_online_preview_1440.png` (Studio 3D K-65 giữ khóa `Frost Titanium Bạc Xước`, Preview trước Apply)
  - `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\ml_prod_fix\03_products_error_state_1440.png` (`/products` khi API lỗi chỉ hiện màn hình lỗi + nút Thử lại)
  - `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\ml_prod_fix\04_admin_ai_insights_1440.png` (`/admin/ai-insights` với `gearvn-hybrid-ml-v2.0` và ghi chú telemetry `in-memory`)
  - `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\ml_prod_fix\05_studio_k65_fallback_1440.png` (Studio 3D K-65 khi Python AI Service bị ngắt kết nối vẫn giữ khóa `Frost Titanium Bạc Xước` và hiện thông báo dự phòng)
- Lưu ý: Trên các lệnh PowerShell gọi API có ký tự tiếng Việt cần cấu hình `[Console]::InputEncoding` / `UTF8` hoặc dùng HTTP client đặt `charset=utf-8` để tránh lỗi encode phía client (bản thân API xử lý UTF-8 chuẩn).
