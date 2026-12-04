# ĐẶC TẢ KỸ THUẬT TASK #12 — PHASE 5C: AI ML SERVICE + HTTP CLIENT FALLBACK + E2E LOCAL & GITHUB GATE

- **Mục tiêu**:
  1. Nâng cấp `ai-service/` từ Phase 0 skeleton lên dịch vụ ML **TF-IDF + Cosine Similarity** (scikit-learn) thực sự trên CPU, sẵn sàng chạy port `7860` cho Hugging Face Spaces.
  2. Hiện thực `HttpAiAdvisorService` trong `backend/` gọi sang `ai-service` qua named `HttpClient("AiService")` với timeout/an toàn **tự động fallback về `MockAiAdvisorService`** khi remote timeout (`> 20s`), lỗi mạng, hoặc phản hồi rỗng.
  3. Kiểm thử tổng hợp toàn hệ thống (Backend xUnit + AI Python tests + Frontend Typecheck/Build + rà soát `.gitignore`/secrets/dung lượng DB), sau đó **DỪNG TẠI GITHUB GATE** — tuyệt đối **KHÔNG** push git hay chạy lệnh deploy nào lên Vercel/Render/Somee/HF Spaces.
- **Phụ thuộc**: Tasks #1–#11 đã hoàn tất (`DONE`).
- **Ràng buộc tuyệt đối**:
  - **KHÔNG** thực hiện `git push`, `vercel deploy`, hay thao tác deploy đám mây nào trong Task này (tuân thủ *Quy Tắc Dừng Trước Khi Deploy (GitHub Gate)*).
  - Dùng `npm.cmd` / `npx.cmd` trong `frontend/`; dùng `dotnet` trong `backend/`; dùng Python `.venv` hoặc `python` sạch trong `ai-service/` (không cài package thừa ngoài `requirements.txt` trừ khi cần `pytest` trong môi trường test local hoặc viết test bằng `unittest` chuẩn của Python).

---

## 1. Hoàn thiện `ai-service/` (`d:\Learning\C#\GEARVN\ai-service\`)

1. **Bộ máy gợi ý TF-IDF + Rule Scoring (`ai-service/app/recommender.py` + preload trong `lifespan` ở `app/main.py`)**:
   - Xây dựng kho dữ liệu sản phẩm & custom build đồng bộ với các flagship & sản phẩm đã seed trong `GearvnDbSeeder.cs` (gồm ít nhất `gearvn-k75-pro`, `gearvn-k65-he`, `gearvn-m1-pro`, `gearvn-arc-01`, cùng các sản phẩm cùng catalog như chuột/tai nghe/bàn phím khác nếu cần — đối chiếu slug chính xác với `GearvnDbSeeder.cs`).
   - Fit sẵn `TfidfVectorizer` + ma trận TF-IDF một lần duy nhất trong `lifespan` của FastAPI (tránh fit lại mỗi request).
   - Xếp hạng theo kết hợp TF-IDF cosine similarity (từ `gameGenres`, `gripStyle`, `soundPreference`, `categorySlug`), ngân sách (`budgetVnd`), và điều chỉnh điểm hợp lý (`matchScore` trong `[0, 1]`).
   - Sinh `suggestedCustomBuild` (`productSlug` + `componentCodes`) dùng **đúng mã linh kiện của `GearvnDbSeeder.cs`**, tuyệt đối **tránh cặp xung đột `case-pc` + `plate-brass`** (ví dụ: ưu tiên `plate-pc`/`plate-fr4` khi `thock`/`creamy`/`silent`; `case-titanium` + `plate-brass` khi `clack`).
2. **Endpoints chuẩn Contract**:
   - `GET /health`: trả `"phase": "phase-5-ml-ready"`, `"tfidf_ready": true`, số lượng item đã index.
   - `POST /internal/recommend-gear`: trả đúng `GearRecommendResponse` (`source: "gearvn-ai-tfidf-v1"`, `summaryReason` tiếng Việt tự nhiên giải thích rõ theo `soundPreference` / `gripStyle` / `budgetVnd`, `recommendedProducts`, `suggestedCustomBuild`).
   - Nâng cấp `POST /internal/recommend`, `POST /internal/suggest-3d-build`, `POST /internal/chat` dùng chung engine TF-IDF (loại bỏ text `"Giai đoạn 0"`).
3. **Kiểm thử Python (`ai-service/tests/test_ai_service.py`)**:
   - Dùng `fastapi.testclient.TestClient` + `unittest` (hoặc `pytest`) kiểm tra `/health`, `X-API-Key` auth (401 khi sai key, 200 khi đúng/trống), `/internal/recommend-gear` với các tổ hợp `thock`/`clack`/FPS `Claw`/Audio/ngân sách, và khẳng định không bao giờ sinh cặp xung đột `case-pc` + `plate-brass`.

---

## 2. Hoàn thiện `HttpAiAdvisorService` & Fallback trong `backend/`

1. **`backend/Gearvn.Infrastructure/Services/Ai/HttpAiAdvisorService.cs`**:
   - Implement `IAiAdvisorClient`.
   - Inject `IHttpClientFactory`, `MockAiAdvisorService` (hoặc concrete fallback class để tránh vòng lặp DI), `ILogger<HttpAiAdvisorService>`.
   - Đọc `HttpClient` tên `"AiService"`:
     - Nếu `BaseAddress == null` -> fallback thẳng về `MockAiAdvisorService`.
     - Tạo timeout riêng tối đa `20` giây (`CancellationTokenSource.CreateLinkedTokenSource(ct)` với `TimeSpan.FromSeconds(20)`) khi `POST internal/recommend-gear` (`JsonNamingPolicy.CamelCase`).
     - Nếu non-2xx, `TaskCanceledException` / `OperationCanceledException` (timeout `> 20s`), JSON lỗi, hoặc `RecommendedProducts` rỗng -> log Warning và fallback an toàn sang `MockAiAdvisorService` (với `ct` gốc).
2. **`backend/Gearvn.Api/Program.cs`**:
   - Đăng ký `builder.Services.AddScoped<MockAiAdvisorService>();`
   - Khi `AiService:UseRemote` là `true`: đăng ký `builder.Services.AddScoped<IAiAdvisorClient, HttpAiAdvisorService>();`; khi `false`: vẫn dùng `MockAiAdvisorService` làm default hoặc `IAiAdvisorClient -> MockAiAdvisorService`.
3. **xUnit Tests (`backend/Gearvn.Tests/AiAdvisorFallbackTests.cs`)**:
   - Test `HttpAiAdvisorService` trả về kết quả từ remote FastAPI DTO khi mock HTTP `200 OK` (xác nhận `Source` remote được giữ nguyên).
   - Test `HttpAiAdvisorService` tự động fallback sang `MockAiAdvisorService` khi remote trả `500` hoặc timeout/throw `HttpRequestException`.

---

## 3. Kiểm chứng Tổng Hợp E2E Cục Bộ & Chuẩn Bị GitHub Gate

1. **Backend**: `dotnet test` trong `d:\Learning\C#\GEARVN\backend` -> PASS 100% toàn bộ xUnit tests (gồm cả test mới).
2. **AI Service**: Cài/dùng môi trường Python có sẵn hoặc tạo `.venv` trong `ai-service/` (nhớ đảm bảo `.venv` nằm trong `.gitignore`!) chạy test suite -> PASS 100%, và test khởi động `uvicorn` check `/health` rồi tắt sạch.
3. **Frontend**: `npx.cmd tsc --noEmit` + `npm.cmd run build` trong `frontend/` -> PASS 100% 13/13 routes.
4. **Kiểm tra An toàn trước GitHub Gate**:
   - Rà soát `.gitignore` gốc & từng thư mục (`backend/`, `frontend/`, `ai-service/`): chắc chắn bỏ qua `.env`, `.env.local`, `appsettings.Development.json` (nếu có secret), `bin/`, `obj/`, `node_modules/`, `.next/`, `__pycache__/`, `.venv/`.
   - Ghi rõ tình trạng dung lượng DB seed / schema (xác nhận gói gọn cho giới hạn Somee 30MB) và **DỪNG TẠI ĐÂY**, KHÔNG `git push`, KHÔNG deploy, báo cáo chi tiết về Orchestrator.
