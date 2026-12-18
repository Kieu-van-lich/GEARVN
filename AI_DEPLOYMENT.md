# GEARVN Atelier — Hướng dẫn Triển khai & Vận hành AI/ML (`AI_DEPLOYMENT.md`)

> Lưu ý: Tài liệu này chỉ cung cấp cấu hình triển khai chuẩn. Không lưu khóa bí mật thật trong mã nguồn và không chạy lệnh deploy từ phiên phát triển khi chưa được chủ dự án phê duyệt.

## 1. Biến môi trường bắt buộc theo từng tầng

### 1.1 Python AI Service (`ai-service/` — Render Web Service / Docker)

| Biến môi trường | Bắt buộc (Prod) | Giá trị mẫu / Mặc định | Mục đích |
|---|---|---|---|
| `AI_API_KEY` | **Có** | `<strong-random-32+chars>` | Khóa nội bộ xác thực header `X-API-Key` từ `.NET` Backend. Nếu để trống trên production, toàn bộ endpoint `/internal/*` sẽ **từ chối (fail-closed `401`)**. |
| `AI_ALLOW_INSECURE_DEV` | Không | `false` (mặc định) | Chỉ đặt `true` khi chạy thử cục bộ không có key (bị bỏ qua hoàn toàn nếu `RENDER=true` hoặc `AI_ENV=production`). |
| `AI_ENV` | Khuyến nghị | `production` | Đánh dấu môi trường production để cưỡng chế chế độ fail-closed. |
| `AI_ENABLE_SEMANTIC_EMBEDDING` | Không | `false` | Bật/tắt tầng embedding ngữ nghĩa tùy chọn (mặc định tắt để giữ RAM nhẹ và khởi động nhanh). |
| `PORT` | Tự động (Render) | `7860` | Cổng HTTP lắng nghe của `uvicorn app.main:app`. |

### 1.2 ASP.NET Core Backend (`backend/Gearvn.Api` — Render / IIS / Somee)

| Khóa cấu hình / Env Var | Bắt buộc | Giá trị mẫu | Mục đích |
|---|---|---|---|
| `AiService__UseRemote` | Có | `true` | Bật kết nối tới Python AI Service; nếu `false` hệ thống tự chạy `MockAiAdvisorService` đọc trực tiếp từ SQL Server. |
| `AiService__BaseUrl` | Có (khi `UseRemote=true`) | `https://<gearvn-ai-service>.onrender.com` | Địa chỉ gốc của Python AI Service. |
| `AiService__ApiKey` | **Có** (khi `UseRemote=true`) | Khớp chính xác `AI_API_KEY` của Python | Được đính kèm vào header `X-API-Key` bởi `HttpClient` của `.NET`. |
| `AiService__TimeoutSeconds` | Không | `15` | Ngưỡng timeout trước khi tự chuyển xuống lớp fallback cấp 3 (`MockAiAdvisorService`). |
| `AiService__SyncIntervalMinutes` | Không | `15` | Chu kỳ tự đồng bộ catalog thương mại từ SQL Server sang Python AI. |

### 1.3 Next.js Frontend (`frontend/` — Vercel)

- Chỉ cần `NEXT_PUBLIC_API_URL` trỏ về URL ASP.NET Core Backend.
- **Tuyệt đối không** cấu hình `AI_API_KEY`, `AI_SERVICE_URL` hay bất kỳ bí mật nội bộ nào với tiền tố `NEXT_PUBLIC_`.

## 2. Chạy kiểm thử cục bộ (Local 3-Tier)

```powershell
# 1. Python AI Service (terminal 1)
cd d:\Learning\C#\GEARVN\ai-service
$env:AI_API_KEY = "dev-local-ai-key"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 7860

# 2. ASP.NET Core Backend (terminal 2)
cd d:\Learning\C#\GEARVN\backend\Gearvn.Api
$env:AiService__UseRemote = "true"
$env:AiService__BaseUrl = "http://127.0.0.1:7860"
$env:AiService__ApiKey = "dev-local-ai-key"
dotnet run --urls "http://localhost:5015"

# 3. Next.js Frontend (terminal 3)
cd d:\Learning\C#\GEARVN\frontend
npm run dev
```

## 3. Quy trình Đồng bộ Catalog & Xử lý Sự cố

1. **Tự động khi khởi động**: `AiCatalogSyncHostedService` tự đẩy toàn bộ sản phẩm đang `ACTIVE`, biến thể, thông số `specsJson` và cây linh kiện Studio 3D sang `POST /internal/catalog/sync`.
2. **Tự động khi Admin sửa dữ liệu**: Mọi thao tác tạo/cập nhật/xóa sản phẩm, biến thể, linh kiện 3D hoặc danh mục trong `AdminCatalogService` đều kích hoạt đồng bộ nền không chặn.
3. **Đồng bộ thủ công**: Đăng nhập tài khoản `ADMIN` → mở `/admin/ai-insights` → bấm **Đồng bộ Catalog sang AI** (`POST /api/ai/sync-catalog`).
4. **Cơ chế chống sập (Graceful Degradation 3 tầng)**:
   - Nếu Python AI Service ngủ đông (cold-start) hoặc mất kết nối, `HttpAiAdvisorService` tự chuyển sang `MockAiAdvisorService` (chạy trực tiếp trên SQL Server với đầy đủ Hard Constraints & `lockedComponentCodes`, đặt `isFallback = true`). Nếu Frontend mất kết nối Backend trên Studio 3D, `offline-build-optimizer.ts` tự giải tổ hợp hợp lệ theo BOM/lock cục bộ.
   - Nếu một lần đồng bộ catalog gửi dữ liệu lỗi, `AtomicCatalogStore` giữ nguyên snapshot hợp lệ trước đó.
5. **Kiểm tra sức khỏe sau khi triển khai**:
   - `GET <ai-service>/health` hoặc `/health/ready` → kỳ vọng `200`, `modelReady: true`, `catalogFreshness: "fresh"`, `indexed_items >= 11`.
   - `GET <api>/api/health` → kỳ vọng `200`, `dbConnected: true`, `applicationVersion`, `gitCommit`, `aiContractVersion: "gearvn-hybrid-ml-v2.0"`.
   - `GET <api>/api/ai/insights` (kèm JWT `ADMIN`) → kiểm tra `remoteAiHealthy: true`, `indexedProducts` khớp DB, `overBudgetViolationRate = 0` (lưu ý telemetry lưu `in-memory`, tự reset khi backend restart/spin-down).
