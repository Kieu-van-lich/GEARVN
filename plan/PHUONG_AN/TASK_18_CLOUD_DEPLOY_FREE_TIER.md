# TASK #18 — Triển Khai Full-Stack Lên Cloud Miễn Phí (Somee · Render Docker x2 · Google Cloud · Vercel)

- **Ngày lập**: `2026-12-04`
- **Mục tiêu**: Đưa toàn bộ hệ thống GEARVN Atelier lên mạng miễn phí (`0 VNĐ`) với kiến trúc ổn định dưới giới hạn 512MB RAM của Render Free, nối Chrome Remote Debugging (`chrome-devtools` MCP).
- **Trạng thái GitHub Gate**: **ĐÃ ĐƯỢC CHỦ DỰ ÁN MỞ KHÓA** cho repo `https://github.com/Kieu-van-lich/GEARVN.git` (nhánh `main`).

---

## Phần A — Việc Giao Cho Worker (Tối Ưu 512MB RAM `ai-service` & Push GitHub)

Worker thực hiện trọn vẹn phần mã nguồn sau đây, chạy test và push lên `origin main`:

### 1. Sửa `ai-service/requirements.txt` & thêm `ai-service/requirements-dev.txt`
- Trong `ai-service/requirements.txt`: giữ lại đúng các gói runtime đang import thực tế (`fastapi`, `uvicorn`, `pydantic`, `scikit-learn`, `numpy`), bỏ `joblib`, `httpx` và bỏ extra `[standard]` của `uvicorn`:
  ```txt
  fastapi>=0.115.0
  uvicorn>=0.32.0
  pydantic>=2.9.0
  scikit-learn>=1.5.0
  numpy>=1.26.0
  ```
- Tạo `ai-service/requirements-dev.txt` phục vụ unit test cục bộ (`TestClient` dùng `httpx`):
  ```txt
  -r requirements.txt
  httpx>=0.27.0
  ```

### 2. Tạo `ai-service/.dockerignore`
```gitignore
.venv/
venv/
__pycache__/
*.py[cod]
tests/
.env
.env.*
```

### 3. Cập nhật `ai-service/Dockerfile`
- Khóa luồng OpenBLAS/OMP/MKL/NumExpr về `1` và `MALLOC_ARENA_MAX=2` để `scikit-learn` TF-IDF nằm gọn ~110–130MB / 512MB RAM trên Render Free.
- Chỉ copy `app/ ./app/`, lắng nghe đúng `${PORT:-7860}` của Render, khóa `--workers 1 --limit-concurrency 16 --no-access-log`:
```dockerfile
FROM python:3.10-slim

RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    OPENBLAS_NUM_THREADS=1 \
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    NUMEXPR_NUM_THREADS=1 \
    MALLOC_ARENA_MAX=2

WORKDIR $HOME/app

COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=user app/ ./app/

EXPOSE 10000

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860} --workers 1 --limit-concurrency 16 --no-access-log"]
```

### 4. Kiểm thử & Push GitHub `origin main`
1. Chạy trong `d:\Learning\C#\GEARVN\ai-service`:
   ```powershell
   .\.venv\Scripts\python.exe -m unittest discover -s tests -v
   ```
   -> Bắt buộc **4/4 PASS**.
2. Chạy `dotnet test --nologo d:\Learning\C#\GEARVN\backend\Gearvn.slnx` -> Bắt buộc **48/48 PASS**.
3. Rà soát `git status` bảo đảm tuyệt đối không có `.env.local`, `appsettings.Production.json` hay secrets.
4. Commit & Push (Worker được phép push trực tiếp cho commit tối ưu này + phần `plan/` nếu đã stage):
   - Message: `chore(ai): harden Dockerfile and requirements for Render 512MB RAM`
   - `git push origin main`
5. Báo lại cho Orchestrator kèm output test & mã commit vừa push.

---

## Phần B — Việc Orchestrator Thực Thi Trên Chrome Remote Debugging (`chrome-devtools` MCP)

> Tuyệt đối không vượt CAPTCHA / 2FA / đăng nhập; nếu gặp hộp kiểm bảo mật phải dừng ngay để anh Thao tác trên cửa sổ Chrome.

1. **Somee.com (`https://somee.com/doka/DOU`)**:
   - Tạo MS SQL Server Database miễn phí (`30MB`), lấy chuỗi kết nối kèm `Encrypt=True;TrustServerCertificate=True;MultipleActiveResultSets=True;`.
   - Chạy từ máy local 1 lần `dotnet run --project d:\Learning\C#\GEARVN\backend\Gearvn.Api -- --seed` để migrate 22 bảng + seed toàn bộ dữ liệu gốc.
2. **Google Cloud Console**:
   - Tạo Project mới `GEARVN Atelier`, thiết lập OAuth Consent Screen (`External`), tạo OAuth 2.0 Web Client `GEARVN Atelier Web` lấy `GOOGLE_CLIENT_ID`.
   - Thực hiện **Shut down (Xóa)** project cũ `agrishield-auth` theo yêu cầu của anh.
3. **Render Free Service #1 (`gearvn-ai-service`)**:
   - Nối `Kieu-van-lich/GEARVN` (`main`), Root Directory `ai-service`, Runtime `Docker`, Free 512MB, Health Check `/health`, biến `AI_API_KEY`.
   - Kiểm chứng `GET https://<ai-service>.onrender.com/health` $\rightarrow$ `200 OK` (`tfidf_ready: true`).
4. **Render Free Service #2 (`gearvn-api`)**:
   - Nối `Kieu-van-lich/GEARVN` (`main`), Root Directory `backend`, Runtime `Docker`, Free 512MB, Health Check `/api/health`, nạp đủ biến môi trường (`ASPNETCORE_ENVIRONMENT`, `ConnectionStrings__DefaultConnection`, `Jwt__*`, `AiService__*`, `Google__ClientId`, `SePay__*`, `Cors__AllowedOrigins__*`).
   - Kiểm chứng `/api/health` & `/api/products` trả `200 OK`.
5. **Vercel (`frontend`) & Đóng vòng CORS/OAuth**:
   - Import `Kieu-van-lich/GEARVN`, Root `frontend`, nạp `NEXT_PUBLIC_API_URL` & `NEXT_PUBLIC_GOOGLE_CLIENT_ID` $\rightarrow$ Deploy.
   - Gắn URL Vercel vừa nhận vào `Cors__AllowedOrigins__1` trên Render (`gearvn-api`) và Authorized JavaScript origins trên Google Cloud (`GEARVN Atelier Web`).
   - Kiểm chứng E2E trực tiếp trên trình duyệt Chrome.
