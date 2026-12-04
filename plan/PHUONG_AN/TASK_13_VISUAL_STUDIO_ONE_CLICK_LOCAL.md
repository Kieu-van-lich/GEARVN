# ĐẶC TẢ KỸ THUẬT TASK #13 — BONUS LOCAL DX: ONE-CLICK VISUAL STUDIO F5 (`Gearvn.slnx`)

- **Mục tiêu**: Biến dự án thành trải nghiệm **1-click từ Visual Studio** (`backend/Gearvn.slnx` -> `Gearvn.Api` -> nhấn `F5` hoặc `Ctrl+F5`): tự động Migrate & Seed SQL Server (`GearvnGearDb`), khởi chạy Python AI Service (`127.0.0.1:7860`), khởi chạy Backend API (`localhost:5015`), khởi chạy Next.js Frontend (`localhost:3000`), tự mở trình duyệt `http://localhost:3000`, và **tự động dọn sạch toàn bộ tiến trình con** khi nhấn Stop trong Visual Studio.
- **Phụ thuộc**: Tasks #1–#12 đã hoàn tất (`DONE`).
- **Ràng buộc tuyệt đối**:
  - **Không làm ảnh hưởng môi trường Production (Render/Vercel) hay `Testing` (`WebApplicationFactory<Program>`)**: Mọi cấu hình auto-launcher & auto-migrate chỉ kích hoạt khi `IsDevelopment()` **VÀ** cờ cấu hình `LocalDevLauncher:Enabled` / `AutoMigrateAndSeed` trong `appsettings.Development.json` là `true`.
  - **Không rò rỉ `.env.local` lên Git**: `.gitignore` đã có `.env.local`; không xóa hay sửa quy tắc `.gitignore` này.
  - **GitHub Gate**: Tuyệt đối KHÔNG `git push`, KHÔNG deploy.

---

## 1. Đồng bộ Port & Cấu hình Môi trường (`frontend/` & `backend/`)

1. **Frontend (`d:\Learning\C#\GEARVN\frontend\`)**:
   - `frontend/src/lib/api-client.ts`: Cập nhật URL fallback mặc định từ `"http://localhost:5000"` sang **`"http://localhost:5015"`** (khớp `launchSettings.json` của Visual Studio).
   - `frontend/.env.example`: Cập nhật `NEXT_PUBLIC_API_URL=http://localhost:5015`.
   - Tạo mới `frontend/.env.local` với nội dung:
     ```env
     NEXT_PUBLIC_API_URL=http://localhost:5015
     NEXT_PUBLIC_GOOGLE_CLIENT_ID=
     ```
2. **Backend (`backend/Gearvn.Api/appsettings.Development.json`)**:
   - Đặt `"AiService:UseRemote": true` (cùng `"BaseUrl": "http://localhost:7860"`).
   - Bổ sung `"http://127.0.0.1:3000"` vào `"Cors:AllowedOrigins"` cùng `"http://localhost:3000"` và `"https://datmall.vercel.app"`.
   - Thêm section:
     ```json
     "LocalDevLauncher": {
       "Enabled": true,
       "AutoMigrateAndSeed": true,
       "AutoStartAiService": true,
       "AutoStartFrontend": true,
       "AutoOpenBrowser": true,
       "FrontendUrl": "http://localhost:3000",
       "AiServicePort": 7860
     }
     ```
   - Giữ nguyên `appsettings.json` (`AiService:UseRemote: false`, không có `LocalDevLauncher:Enabled`) để Deploy Render & xUnit `Testing` hoàn toàn không bị ảnh hưởng.

---

## 2. Auto-Migrate & Seed SQL Server khi nhấn F5 (`backend/Gearvn.Api/Program.cs`)

- Khi `app.Environment.IsDevelopment()` và `app.Configuration.GetValue<bool>("LocalDevLauncher:AutoMigrateAndSeed")` là `true` (và không phải nhánh `--seed`):
  - Tạo scope, lấy `AppDbContext` và logger, chạy `await db.Database.MigrateAsync()` + `await GearvnDbSeeder.SeedAsync(db, logger)` (với kiểm tra idempotent đã có sẵn trong `GearvnDbSeeder`).
  - Bọc `try/catch` an toàn: nếu SQL Server local gặp sự cố tạm thời thì ghi log Error rõ ràng (hướng dẫn bật service `MSSQLSERVER`), không crash âm thầm.

---

## 3. Windows Job Object Quản Lý Tiến Trình Con (`backend/Gearvn.Api/Services/WindowsProcessJob.cs`)

- Tạo wrapper P/Invoke Win32 gọn nhẹ (bảo vệ bằng `OperatingSystem.IsWindows()`):
  - `CreateJobObject(nint.Zero, null)`
  - `SetInformationJobObject` với `JobObjectExtendedLimitInformation` (`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x2000`)
  - `AssignProcessToJobObject(handle, process.Handle)`
  - `IDisposable` giải phóng `CloseHandle`.
- Mục đích: Khi anh Tris bấm **Stop Debugging (`Shift+F5`)** trong Visual Studio (thường tắt tiến trình cứng nên `StopAsync` có thể không chạy hết), hệ điều hành Windows tự động tiêu diệt toàn bộ cây tiến trình `python`/`uvicorn` và `node`/`next` gắn trong Job Object — không bao giờ bị kẹt port `:7860` hay `:3000`.

---

## 4. Hosted Orchestrator (`backend/Gearvn.Api/Services/LocalDevOrchestratorHostedService.cs` & `Program.cs`)

- Đăng ký `builder.Services.AddHostedService<LocalDevOrchestratorHostedService>();` trong `Program.cs` **chỉ khi** `builder.Environment.IsDevelopment() && builder.Configuration.GetValue<bool>("LocalDevLauncher:Enabled")`.
- Logic trong `LocalDevOrchestratorHostedService`:
  1. **Tìm Repo Root**: Đi ngược từ `IHostEnvironment.ContentRootPath` lên cha cho tới khi tìm thấy thư mục chứa đồng thời cả `frontend` và `ai-service`.
  2. **Khởi chạy Python AI Service (`:7860`)** (nếu `AutoStartAiService` = `true`):
     - Ping nhanh `http://127.0.0.1:7860/health` (timeout 1.5s); nếu đã chạy và trả 200 OK thì tái sử dụng, không spawn trùng.
     - Nếu chưa chạy: ưu tiên `ai-service\.venv\Scripts\python.exe` (fallback `python`) với đối số `-m uvicorn app.main:app --host 127.0.0.1 --port 7860`, working directory = `ai-service/`, chuyển stdout/stderr về `ILogger` với prefix `[AI-Service]`, gắn vào `WindowsProcessJob`.
  3. **Khởi chạy Frontend Next.js (`:3000`)** (nếu `AutoStartFrontend` = `true`):
     - Kiểm tra cổng `3000` (qua TCP connect hoặc HTTP `GET http://localhost:3000`); nếu đã lắng nghe thì tái sử dụng.
     - Nếu chưa chạy: spawn `cmd.exe /c npm.cmd run dev -- --port 3000` (hoặc `npm.cmd`) tại `frontend/`, inject biến môi trường `NEXT_PUBLIC_API_URL=http://localhost:5015` (kèm đọc đúng `.env.local`), chuyển stdout/stderr về `ILogger` với prefix `[Frontend]`, gắn vào `WindowsProcessJob`.
  4. **Tự động mở trình duyệt** (nếu `AutoOpenBrowser` = `true`):
     - Poll `http://localhost:3000` mỗi `500ms` (tối đa `45s`) cho đến khi sẵn sàng rồi mở trình duyệt mặc định (`Process.Start(new ProcessStartInfo(frontendUrl) { UseShellExecute = true })`).
  5. **Dọn dẹp khi Stop (`StopAsync` & `Dispose`)**:
     - Gọi `process.Kill(entireProcessTree: true)` cho các tiến trình do service spawn, rồi `Dispose()` `WindowsProcessJob`.

---

## 5. Tiêu chuẩn Kiểm chứng Bắt buộc (Verification Gates)

1. **xUnit Tests**: Chạy `dotnet test --nologo` trong `d:\Learning\C#\GEARVN\backend` -> **PASS 48/48 tests** (chứng minh `Testing` environment vẫn sạch sẽ).
2. **Frontend Build**: Chạy `npx.cmd tsc --noEmit` + `npm.cmd run build` trong `d:\Learning\C#\GEARVN\frontend` -> **PASS (0 errors, 13/13 routes)**.
3. **Kiểm chứng Live 1-Click Local (bắt buộc chạy thực tế rồi tắt sạch)**:
   - Khởi động duy nhất tiến trình Backend: `dotnet run --project Gearvn.Api --launch-profile http` (kèm env override `LocalDevLauncher__AutoOpenBrowser=false` để không bật tab ngoài ý muốn trong lúc test tự động).
   - Chờ đến khi cả 3 dịch vụ sẵn sàng và kiểm tra bằng request thật:
     - `GET http://localhost:5015/api/health` -> HTTP `200`
     - `GET http://localhost:5015/api/products` -> HTTP `200` trả sản phẩm từ SQL Server `GearvnGearDb`
     - `GET http://127.0.0.1:7860/health` -> HTTP `200` (`phase-5-ml-ready`)
     - `POST http://localhost:5015/api/ai/recommend-gear` -> HTTP `200` trả `"source": "gearvn-ai-tfidf-v1"` (chứng minh Backend gọi trực tiếp Python AI Service thành công)
     - `GET http://localhost:3000/` và `GET http://localhost:3000/products` -> HTTP `200`
   - Dừng tiến trình `dotnet` và kiểm tra lại cổng `5015`, `7860`, `3000`: **tất cả đều đã giải phóng**, không còn tiến trình mồ côi `python`/`node` nào sót lại.
4. **An toàn GitHub Gate**: Kiểm tra `git status --untracked-files=all --short` xác nhận `frontend/.env.local` KHÔNG bị lộ vào git untracked; KHÔNG chạy `git push` hay deploy.
