# GEARVN Atelier — Hợp đồng API AI & ML (`AI_API_CONTRACT.md`)

Tất cả endpoint công khai và quản trị đều đi qua **ASP.NET Core Backend (`/api/ai/*`)**. Frontend **không bao giờ** gọi trực tiếp `/internal/*` của Python AI Service.

## 1. Public Backend Endpoints (`Gearvn.Api` — `[AllowAnonymous]`)

### 1.1 `POST /api/ai/recommend-gear`
Tư vấn sản phẩm bằng Hybrid ML (tương thích ngược hoàn toàn với DTO v1).

- **Request**:
```json
{
  "categorySlug": "tai-nghe",
  "gameGenres": ["Studio"],
  "gripStyle": null,
  "soundPreference": null,
  "budgetVnd": 3000000,
  "preferredColor": null,
  "prompt": "Tai nghe kiểm âm phòng thu dưới 3 triệu",
  "extraTraits": ["closed-back"],
  "userProfile": {
    "preferredCategories": ["tai-nghe"],
    "viewedSlugs": ["gearvn-arc-01"]
  }
}
```
- **Response (`200 OK`)**:
  - `source`: `"gearvn-ai-tfidf-v1"` (giữ tương thích) hoặc `"mock-rule-v1"` (fallback)
  - `modelVersion`: `"gearvn-hybrid-ml-v2.0"`
  - `catalogVersion`: mã băm phiên bản catalog đồng bộ
  - `isFallback`: `boolean` (`false` khi phục vụ từ Python AI Service; `true` khi chạy qua `MockAiAdvisorService` hoặc bộ giải offline frontend)
  - `recommendationId`: ID lượt gợi ý dùng cho feedback/telemetry
  - `resultStatus`: `"ok"` | `"no_match"` | `"budget_exceeded"`
  - `summaryReason`: tóm tắt tiếng Việt dễ hiểu
  - `recommendedProducts`: danh sách `RecommendedProductDto` đã kiểm chứng giá thực, tồn kho, `matchLevel`, `matchReasons`, `tradeoffs`, `budgetStatus`, `isCustomizable3D`, `isShowroomAvailable`
  - `alternativeProducts`: phương án nâng cấp/thay thế tách biệt rõ ràng (khi có)
  - `suggestedCustomBuild`: `null` nếu sản phẩm không hỗ trợ Studio 3D hoặc vượt ngân sách
  - `minCategoryPrice` & `suggestedAdjustments`: xuất hiện khi `resultStatus = "budget_exceeded"` hoặc `"no_match"`

### 1.2 `POST /api/ai/chat`
Hội thoại tư vấn tiếng Việt đa lượt (stateless replay lịch sử).

- **Request**:
```json
{
  "message": "Giảm xuống dưới 3 triệu thôi",
  "history": [
    { "role": "user", "content": "Tư vấn tai nghe kiểm âm dưới 5 triệu" },
    { "role": "assistant", "content": "..." }
  ],
  "userProfile": null
}
```
- **Response (`200 OK`)**: `intent` (12 ý định: `recommend`, `refine_budget`, `refine_attribute`, `compare`, `specs`, `compatibility`, `bundle`, `custom_3d`, `showroom`, `reset`, `clarify`, `greeting`), `reply`, `followUpQuestion`, `extractedCriteria`, `recommendedProducts`, `suggestedCustomBuild`, `bundleResult`.

### 1.3 `POST /api/ai/suggest-3d-build`
Tối ưu tổ hợp linh kiện 3D bằng Beam Search cho đúng mẫu sản phẩm đang mở trong Studio 3D.

- **Request**:
```json
{
  "productSlug": "gearvn-k75-pro",
  "categorySlug": "ban-phim-co",
  "soundPreference": "thock",
  "budgetVnd": 6500000,
  "selectedComponentCodes": ["case-obsidian", "plate-fr4"],
  "lockedComponentCodes": ["case-pc"],
  "optimizationMode": "balanced",
  "preserveSelectedComponents": true
}
```
- **Response (`200 OK`)**: `status` (`"ok"` | `"budget_exceeded"` | `"incompatible_locks"` | `"unsupported"` / `"unsupported_product"`), `isFallback`, `conflictingComponentCodes` (danh sách mã khóa xung đột 2 chiều khi `status = "incompatible_locks"`), `compatible`, `summaryReason`, `recommendedBuild`, `builds` (tối đa 3 phương án: `budget`, `recommended`, `upgrade`), `minRequiredBudget`. Mỗi build bao gồm `componentCodes`, `changedComponentCodes`, `configurationTotal`, `priceDeltaFromCurrent`, `budgetStatus`, `reasons`, `tradeoffs`, `bomItems`. (`soundPreference` chỉ áp dụng cho bàn phím cơ `ban-phim-co` / `KEYBOARD`.)

### 1.4 `POST /api/ai/recommend-similar` & `POST /api/ai/recommend-complementary`
- **Request**: `{ "productSlug": "gearvn-m1-pro", "category": "chuot-gaming", "limit": 4 }`
- **Response (`200 OK`)**: `baseProductSlug`, `sectionLabel`, `items[]` (không bao gồm sản phẩm gốc; `recommend-similar` mặc định lọc chặt cùng danh mục; `recommend-complementary` gợi ý phụ kiện/thiết bị bổ trợ khác danh mục).

### 1.5 `POST /api/ai/recommend-bundle`
Tối ưu trọn bộ góc setup đa danh mục.

- **Request**:
```json
{
  "categories": ["ban-phim-co", "chuot-gaming", "tai-nghe", "lot-chuot"],
  "totalBudgetVnd": 5000000,
  "usage": "FPS",
  "lockedSlugs": []
}
```
- **Response (`200 OK`)**: `status` (`"ok"` | `"insufficient_budget"`), `totalBudgetVnd`, `minRequiredBudget`, `shortfallVnd`, `categoryMinimums`, `bundles[]` (mỗi bundle có `items[]`, `alternatives[]`, `bookableSlugs` tối đa 3 sản phẩm showroom, `bookingLimitNote`).

### 1.6 `POST /api/ai/feedback`
Ghi nhận tín hiệu hành vi và đánh giá người dùng (non-blocking).

- **Request**: `{ "recommendationId": "...", "productSlug": "...", "feedbackType": "helpful | too_expensive | wrong_category | not_matching_need | want_3d_custom | want_showroom_demo | click_product | add_to_cart | studio_build_apply", "sessionId": "..." }`
- **Response (`200 OK`)**: `{ "recorded": true }`

---

## 2. Admin / Staff RBAC Endpoints (`Gearvn.Api`)

| Method & Path | Phân quyền | Mô tả |
|---|---|---|
| `GET /api/ai/insights` | `[Authorize(Roles = "ADMIN,STAFF")]` | Trả số liệu vận hành thực tế (`hasSufficientData`, `modelVersion`, `catalogFreshness`, `totalConsultations`, `avgLatencyMs`, `p50LatencyMs`, `p95LatencyMs`, `successRate`, `errorRate`, `fallbackRate`, `noMatchRate`, tỷ lệ vi phạm Hard Constraints, `recommendationCtr`, `addToCartRate`, `helpfulFeedbackRate`, `feedbackBreakdown`, `endpointCounts`). Không JWT trả `401 Unauthorized`. |
| `POST /api/ai/sync-catalog` | `[Authorize(Roles = "ADMIN")]` | Kích hoạt đồng bộ catalog thương mại đang hoạt động từ SQL Server sang Python AI Service ngay lập tức. Trả `AiCatalogSyncResultDto`. |

---

## 3. Internal Python AI Service Endpoints (`ai-service/`)

Mọi endpoint `/internal/*` bắt buộc header `X-API-Key` khớp `AI_API_KEY` (so sánh hằng thời gian `hmac.compare_digest`). Thiếu hoặc sai trả `401 Unauthorized`.

- `GET /health`, `GET /health/live`, `GET /health/ready` (không trả bí mật; báo `modelVersion`, `catalogVersion`, `indexed_items`, `indexed_categories`, `catalogFreshness`, `modelReady`, `degradedMode`).
- Backend `GET /api/health` trả thêm `applicationVersion`, `gitCommit`, `buildTimestamp`, `aiContractVersion` (`"gearvn-hybrid-ml-v2.0"`).
- `POST /internal/catalog/sync` — đồng bộ catalog nguyên tử từ `.NET`.
- `GET /internal/metrics` — số liệu nội bộ Python AI.
- `POST /internal/recommend-gear`, `/internal/recommend` (legacy alias), `/internal/chat`, `/internal/suggest-3d-build`, `/internal/recommend-similar`, `/internal/recommend-complementary`, `/internal/recommend-bundle`, `/internal/feedback`.
