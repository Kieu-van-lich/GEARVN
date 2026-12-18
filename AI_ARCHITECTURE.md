# GEARVN Atelier — Kiến trúc Hệ thống AI & Machine Learning (`gearvn-hybrid-ml-v2.0`)

## 1. Tổng quan Kiến trúc 3 Tầng

Hệ thống AI tư vấn và tối ưu cấu hình của GEARVN Atelier được vận hành theo mô hình **3 tầng tách biệt trách nhiệm**, đảm bảo Frontend không bao giờ gọi trực tiếp Python AI Service và không giữ bất kỳ khóa bí mật nào:

```text
[Next.js 16 Frontend]
   │  (AiAdvisorDialog, AiChatPanel, AiBundlePanel,
   │   Studio3DClient AI Optimizer, RelatedProductsSections,
   │   AdminAiInsightsClient)
   ▼  HTTPS + Bearer JWT (chỉ cho Admin/Staff)
[ASP.NET Core 10 Backend — Gearvn.Api]
   │  AiAdvisorController -> HttpAiAdvisorService (Primary)
   │                      -> MockAiAdvisorService (DB-backed Fallback)
   │  AiCatalogSyncService + AiCatalogSyncHostedService
   │  AiObservabilityStore (Real Runtime Telemetry)
   │  Re-verify Live Price / Stock / Active Status / ICustomizerService
   ▼  Internal HTTP + X-API-Key (hmac.compare_digest, fail-closed)
[Python FastAPI ML Service — ai-service/]
   │  AtomicCatalogStore (Text Hash vs Live Price/Stock Fast-Path)
   │  Vietnamese NLP + Currency Parser + 12-Intent Classifier + Multi-turn Chat
   │  Structured Feature Extractor + Dual TF-IDF (word 1-2 + char_wb 3-5)
   │  Hybrid Ranker (Hard Constraints -> Category-Aware Soft Scoring -> MMR)
   │  Beam Search 3D Build Optimizer + Multi-Category Setup Bundle Optimizer
```

## 2. Cấu trúc Module Python AI Service (`ai-service/app/`)

| Module | File chính | Vai trò kỹ thuật |
|---|---|---|
| Cấu hình & Bảo mật | `core/config.py`, `core/security.py` | Fail-closed `verify_api_key` dùng `hmac.compare_digest`; chỉ cho phép chạy không key khi `AI_ALLOW_INSECURE_DEV=true` và không ở môi trường production/`RENDER=true`. Giới hạn body 2MB. |
| Đồng bộ Catalog nguyên tử | `catalog/models.py`, `catalog/store.py`, `catalog/fixtures.py` | `AtomicCatalogStore` tách `text_hash` (tái huấn luyện vector khi tên/mô tả/thông số đổi) khỏi `live_price/stock/status` (cập nhật tức thời không cần rebuild TF-IDF). Luôn giữ snapshot hợp lệ gần nhất nếu sync lỗi. |
| Xử lý Ngôn ngữ Tiếng Việt | `nlp/vietnamese.py`, `nlp/budget_parser.py`, `nlp/intent.py`, `nlp/chat_engine.py` | Chuẩn hóa có/không dấu, mã mẫu (`K75` ↔ `K-75`, `ARC01` ↔ `ARC-01`), phủ định (`không thích chuột nặng`), phân biệt cách âm thụ động vs chống ồn chủ động (ANC). Parser ngân sách tiếng Việt (`củ`, `triệu`, `tr`, `k`, `500k`, `2tr5`) che mặt nạ thông số kỹ thuật (`8K`, `8000Hz`, `49g`, `75%`, `30.000 DPI`) để không nhầm giá. Chat đa lượt stateless replay toàn bộ lịch sử mỗi request. |
| Trích xuất Đặc trưng & Vector | `features/extractor.py`, `features/vectorizer.py` | Trích xuất thông số đã xác thực từ `specsJson` (thiếu = `None`, không bịa mặc định). Dual TF-IDF (`word` n-gram 1–2 + `char_wb` n-gram 3–5) có giảm trọng số boilerplate chung; hỗ trợ hook embedding ngữ nghĩa bật qua feature flag `AI_ENABLE_SEMANTIC_EMBEDDING`. |
| Xếp hạng Lai & Liên quan | `ranking/hybrid.py`, `ranking/related.py` | **Tầng 1 (Hard Constraints)**: lọc cứng `isActive`, tồn kho, đúng danh mục (không bao giờ tự mở rộng sang danh mục khác), đúng trần ngân sách (`actualPrice <= budgetVnd`). **Tầng 2 (Soft Scoring)**: trọng số thích ứng từng danh mục, tái chuẩn hóa động theo tiêu chí khách thực sự chọn, loại bỏ hoàn toàn thưởng theo slug và bão hòa điểm `0.99`. **Tầng 3**: giải thích tiếng Việt tự nhiên + điểm cần cân nhắc (`tradeoffs`). `related.py` tách rõ `Sản phẩm tương tự` (mặc định cùng danh mục) và `Có thể dùng cùng` (bổ trợ thực tế). |
| Tối ưu Hóa Tổ hợp | `optimization/build_optimizer.py`, `optimization/bundle_optimizer.py` | **Beam Search 3D**: kiểm tra ràng buộc tương thích 2 chiều (ví dụ `case-pc` không tương thích `plate-brass`), khóa linh kiện (`lockedComponentCodes`), đảm bảo `basePrice + sum(priceDelta) <= budgetVnd`, trả tối đa 3 phương án (`Tiết kiệm` / `Phù hợp nhất` / `Nâng cấp`). **Bundle Optimizer**: chọn tổ hợp đa danh mục trong ngân sách, thông báo thiếu ngân sách trung thực (`insufficient_budget` + mức tối thiểu từng nhóm) và giữ giới hạn tối đa 3 sản phẩm khi chuyển sang Đặt lịch Showroom. |
| Đánh giá Mô hình | `evaluation/evaluate.py` | Bộ benchmark tái lập 16 kịch bản so sánh `Legacy v1` vs `Rule-Based` vs `Pure TF-IDF` vs `GEARVN Hybrid ML v2.0` theo `Precision@3`, `Recall@3`, `HitRate@3`, `NDCG@3`, `MRR`, `Catalog Coverage`, tỷ lệ tuân thủ danh mục/ngân sách/build và tỷ lệ bão hòa 99%. |

## 3. Tầng Backend ASP.NET Core (`backend/`)

- **`HttpAiAdvisorService`**: gọi Python AI Service với timeout có kiểm soát, phân biệt rõ kết quả hợp lệ rỗng (`no_match`, `budget_exceeded`) với lỗi kết nối/JSON hỏng để chỉ fallback khi dịch vụ gặp sự cố thật. Trước khi trả về Frontend, luôn **đối soát lại giá thực, tồn kho, trạng thái mở bán** trực tiếp từ SQL Server, đối soát giá/tương thích cấu hình 3D qua `ICustomizerService`, và **hậu kiểm danh sách linh kiện khóa (`LockedComponentCodes`)** (tự fallback xuống `MockAiAdvisorService` nếu bản ghi remote làm rơi linh kiện đã khóa). Đánh dấu `isFallback: false`.
- **`MockAiAdvisorService`**: lớp fallback cấp 3 truy vấn trực tiếp `AppDbContext`, áp dụng đầy đủ bộ lọc cứng (đúng danh mục, đúng ngân sách, không trả build 3D cho sản phẩm không hỗ trợ 3D, kiểm tra tương thích 2 chiều, trả `"incompatible_locks"` kèm `ConflictingComponentCodes` khi khóa xung đột, ưu tiên hàng còn tồn kho cho Bundle, Việt hóa nhãn lý do và đánh dấu `isFallback: true`).
- **`AiCatalogSyncService` & `AiCatalogSyncHostedService`**: đồng bộ đơn luồng (`SemaphoreSlim`), dùng `.AsSplitQuery()` trên DB quan hệ để tránh cartesian explosion, chỉ gửi catalog thương mại đang hoạt động (không gửi dữ liệu người dùng, đơn hàng hay bí mật). Tự động chạy khi khởi động, định kỳ mỗi 15 phút và chạy nền không chặn khi Admin cập nhật sản phẩm/biến thể/linh kiện 3D trong `AdminCatalogService`.
- **`AiObservabilityStore`**: ghi nhận số liệu vận hành thực tế trong bộ nhớ tiến trình backend (`in-memory`, tự đặt lại khi restart hoặc Render spin-down). Khi chưa có lượt tư vấn nào, trả trung thực `"Chưa đủ dữ liệu để đánh giá."`.

## 4. Tầng Frontend (`frontend/src/components/ai/`, `studio/`, `admin/`)

- **`AiAdvisorDialog`**: hộp thoại 2 cột desktop (`max-w-[1060px]`) + mobile bottom sheet (`safe-area-inset-bottom`), mở ở trạng thái **trung tính** (không tự chọn sẵn FPS/Claw/Thock), đánh số bước tuần tự động (`3`/`4`), có nút `"Đặt lại"`, câu hỏi tự động thích ứng theo danh mục, có banner cảnh báo tiêu chí đã đổi (`stale criteria`), `AbortController` + bộ đếm tuần tự chống race condition, hiển thị rõ banner dự phòng khi `isFallback = true` / `source = "mock-rule-v1"`, tách biệt rõ trạng thái tải/lỗi/rỗng/vượt ngân sách.
- **`AiChatPanel` & `AiBundlePanel`**: hội thoại tiếng Việt đa lượt có nút đặt lại, nút thử lại khi lỗi vẫn giữ lịch sử, và gợi ý mở đầu; tối ưu trọn bộ setup có khóa/đổi mẫu, tự cộng lại tổng tiền và kiểm soát giới hạn 3 thiết bị đặt lịch showroom.
- **`Studio3DClient` & `offline-build-optimizer.ts` (Layer-3 Solver)**: gọi riêng `/api/ai/suggest-3d-build` hoặc bộ giải cục bộ `buildOfflineStudioPreview` khi offline/fallback, tôn trọng tuyệt đối `lockedCodes` & quy tắc `incompatibleWith` (báo `incompatible_locks`), vô hiệu nút Áp dụng kèm `stale` banner khi khóa hoặc tiêu chí thay đổi, hậu kiểm khóa trước Apply (`verifyBuildPreservesLocks`), và nút **Hoàn tác** khôi phục chính xác `{ codes, locked, engraving }`.
- **`RelatedProductsSections`, `ProductsCatalogClient` & `AdminAiInsightsClient`**: nhúng `"Sản phẩm tương tự"` + `"Có thể dùng cùng"` trên trang chi tiết sản phẩm; trang `/products` tách biệt tuyệt đối 4 trạng thái Loading/Error(Retry)/Empty/Success; trang `/admin/ai-insights` (RBAC `ADMIN,STAFF`) hiển thị số liệu thực kèm chú thích `in-memory` và nút `Đồng bộ Catalog sang AI` (`ADMIN`).
