# BÁO CÁO NGHIỆM THU TASK #18 — TRIỂN KHAI FULL-STACK CLOUD MIỄN PHÍ (0 VNĐ)

- **Ngày nghiệm thu**: `2026-12-04`
- **Tài liệu đặc tả đối chiếu**: [`TASK_18_CLOUD_DEPLOY_FREE_TIER.md`](file:///d:/Learning/C%23/GEARVN/plan/PHUONG_AN/TASK_18_CLOUD_DEPLOY_FREE_TIER.md)
- **Kết luận**: **ĐẠT (APPROVED — LIVE PRODUCTION VERIFIED)** — Toàn bộ 4 tầng (`Vercel` $\leftrightarrow$ `Render C# API` $\leftrightarrow$ `Somee MS SQL` + `Render Python AI` + `Google Cloud OAuth 2.0`) liên thông hoàn chỉnh, `0` lỗi CORS/console, `0` secrets lộ trong git.

---

## 1. Danh Sách Hạ Tầng Live (Chi Phí: 0 VNĐ)

| Tầng hệ thống | Nền tảng | Địa chỉ / Định danh Live | Trạng thái kiểm chứng độc lập |
| :--- | :--- | :--- | :--- |
| **Frontend (Next.js 16 + Three.js 3D)** | Vercel | `https://gearvn-iota.vercel.app` | **HTTP 200** · WebGL 3D, 10 sản phẩm & ảnh `.webp` tải sạch |
| **Backend (.NET 10 Web API)** | Render Free (Docker · 512MB) | `https://gearvn-api.onrender.com` | **HTTP 200** · `dbConnected: true`, `environment: "Production"`, CORS khớp `https://gearvn-iota.vercel.app` |
| **AI/ML Service (FastAPI + scikit-learn TF-IDF)** | Render Free (Docker · 512MB) | `https://gearvn-ai-service.onrender.com` | **HTTP 200** · `tfidf_ready: true`, `indexed_items: 10`, không OOM |
| **Database (MS SQL 2022 Express)** | Somee.com (30MB Free) | `GearvnAtelierDb.mssql.somee.com` / `GearvnAtelierDb` | **Đã Migrate & Seed đủ 22 bảng** (`3` Users, `5` Categories, `10` Products, `22` Variants, `66` Images, `23` Groups, `71` Components, `2` Vouchers, `2` Showrooms, `6` Stations) |
| **Google OAuth 2.0** | Google Cloud Console | Project `GEARVN Atelier` (`consummate-gift-341312`) · Client `GEARVN Atelier Web` | **Đã cấu hình Authorized Origins**: `http://localhost:3000` & `https://gearvn-iota.vercel.app`; 11 project cũ (gồm `agrishield-auth`) đã `pendingDeletion` |

*(Ghi chú bảo mật: Toàn bộ mật khẩu SQL Server, `Jwt__SecretKey` và `AI_API_KEY` chỉ lưu trong Environment Variables của Render, tuyệt đối không lưu trong repo GitHub.)*

---

## 2. Kết Quả Kiểm Chứng Độc Lập Của Orchestrator

1. **Sức khỏe các dịch vụ Cloud (live HTTP check ngày `2026-12-04`)**:
   - `GET https://gearvn-ai-service.onrender.com/health` $\rightarrow$ `{"status":"ok","service":"gearvn-ai-service","phase":"phase-5-ml-ready","tfidf_ready":true,"indexed_items":10}`
   - `GET https://gearvn-api.onrender.com/api/health` $\rightarrow$ `{"status":"ok","service":"Gearvn.Api","dbConnected":true,"dbError":null,"environment":"Production"}`
   - `HEAD https://gearvn-iota.vercel.app` $\rightarrow$ `HTTP 200`
2. **Kiểm tra trực quan 5 ảnh chụp Live Chrome E2E trên `https://gearvn-iota.vercel.app`**:
   - Trang chủ `/` ([task18_home.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task18_home.png)): Hero 3D WebGL K-75 Obsidian hiển thị sắc nét, giá `4.290.000 ₫`, 0 lỗi console.
   - Danh mục `/products` ([task18_products.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task18_products.png)): Đủ `10 sản phẩm`, 5 danh mục, 100% ảnh `.webp` hiển thị đầy đủ.
   - Trợ lý AI Live ([task18_ai_advisor.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task18_ai_advisor.png)): Frontend gọi sang Render API $\rightarrow$ Render AI Service trả kết quả `gearvn-ai-tfidf-v1` (`93% phù hợp · gearvn-m1-pro`).
   - Studio 3D `/studio-3d/gearvn-k75-pro` ([task18_studio3d.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task18_studio3d.png)): Mô hình K-75 84 phím đủ ký tự, `Esc` đỏ, tồn kho thực từ Somee DB (`Còn 18`, `Còn 9`, `Còn 25`).
   - Quản trị `/admin` ([task18_admin.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task18_admin.png)): Đăng nhập `admin@gearvn.vn` (RBAC `ADMIN`) tải dashboard vận hành trực tiếp từ Somee DB.
3. **Vệ sinh Git & Secrets**:
   - Toàn bộ mã nguồn trên `origin/main` (`Kieu-van-lich/GEARVN`) không chứa `.env.local` hay bất kỳ secret production nào.

---

## 3. Lưu Ý Vận Hành Thực Tế (Gói Miễn Phí)

- **Cold Start (Render Free)**: Sau 15 phút không truy cập, `gearvn-api` và `gearvn-ai-service` tự ngủ và cần ~25–50 giây để đánh thức ở request đầu tiên (Frontend đã có sẵn Cold Start banner thân thiện; Backend có fallback sang `MockAiAdvisorService` nếu AI service đang thức dậy).
- **Duy trì Somee DB (30 ngày)**: Chỉ cần mở trang web tối thiểu 1 lần mỗi 30 ngày để có 1 truy vấn SQL giữ DB miễn phí không bị thu hồi.
- **Google OAuth `Testing` mode**: Hiện đang cho phép tài khoản test `lichchoilienquan@gmail.com` đăng nhập Google; nếu muốn **mọi tài khoản Gmail bất kỳ** đều đăng nhập được, chỉ cần vào Google Cloud Console (`GEARVN Atelier` $\rightarrow$ *Google Auth Platform* $\rightarrow$ *Audience*) bấm nút **Publish App**.
