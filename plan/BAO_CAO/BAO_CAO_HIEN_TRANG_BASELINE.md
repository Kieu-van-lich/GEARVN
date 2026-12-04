# Báo Cáo Hiện Trạng Dự Án GEARVN (Baseline)

- **Ngày lập**: `2026-12-03`
- **Vai trò lập báo cáo**: Orchestrator / Tech Lead (Cuộc trò chuyện 2)
- **Nguồn đối chiếu**:
  - Kế hoạch tổng thể: `implementation_plan.md` (Worker `a482f5d3-7649-4051-ab12-9ff8f4bc4aa9`)
  - Kiến trúc triển khai miễn phí: `ki_n_tr_c_deploy_d_n_mi_n_ph.md`
  - Workspace thực tế: `d:\Learning\C#\GEARVN`
  - Kiểm thử tự động: `dotnet test d:\Learning\C#\GEARVN\backend\Gearvn.slnx` (PASS **6/6 tests**)

---

## 1. Tổng Hợp Hiện Trạng Từng Phân Hệ

| Phân hệ | Công nghệ / Cấu trúc | Trạng thái hiện tại | Chi tiết đã hoàn thành | Khoảng trống / Việc cần làm |
| :--- | :--- | :--- | :--- | :--- |
| **`Headphone/`** | HTML5 + CSS3 + Vanilla JS + `three.min.js` (UMD) | **Hoàn tất (Reference)** | Đã tách toàn bộ Landing Page `SONANCE ARC-01` gốc từ root vào `Headphone/` làm nguồn tham chiếu thiết kế Editorial Dark Luxury, token màu/font và ảnh studio. | Không chỉnh sửa; dùng làm tài liệu tham khảo port sang `frontend/`. |
| **`demo/`** | Static SPA (`demo-app.js`, `demo-data.js`, `demo-3d.js`, Three.js r158 ES Modules + `GLTFLoader`) | **Hoàn tất vòng 3D `.glb`** | Có đủ luồng mẫu: Home 3D, Catalog + Filter Bottom-Sheet, Chi tiết sản phẩm, Studio 3D (`k75-keyboard.glb`, `m1-mouse.glb`, `ARC-01`), Booking mẫu, Checkout SePay giả lập, Admin mẫu, AI Mock. Kiểm thử trình duyệt 0 lỗi console tại `390x844` và `1440x900`. | Chỉ là bản demo tĩnh dùng dữ liệu mock cục bộ; các chức năng thật sẽ triển khai trên `backend/` + `frontend/`. |
| **`backend/`** | ASP.NET Core `.NET 10` (`Gearvn.slnx`: `Api`, `Core`, `Infrastructure`, `Tests`) | **Xong Phase 0 + Phase 1A** | Đã có `Dockerfile`, `GlobalExceptionMiddleware`, `HealthController` (`GET /api/health` chạy `SELECT 1`), CORS (`localhost:3000`, `datmall.vercel.app`), cấu hình JWT Bearer & `HttpClient` (`AiService`), **22 Entity EF Core** + Fluent API Configurations (`NoAction` tránh SQL Server Error 1785, filtered unique index cho `GoogleSub` / `SepayTransactionId` / `Cart.UserId`, computed columns `SpecLayout` / `SpecSwitchType` / `SpecWeightG`), Migration `20261203100523_InitialCreate`, `GearvnDbSeeder` (`--seed`, idempotent), `IAiAdvisorClient` + DTOs. | **Chưa có Controller/Service nghiệp vụ**: `Auth`, `Categories`, `Products`, `Cart`, `Vouchers`, `Orders`, `Payments/SePay`, `Customizer`, `Showrooms`, `Bookings`, `AiAdvisor`, `Admin/*`. |
| **`frontend/`** | Next.js `16.5.0` (App Router, TypeScript), React `19.3.1`, Tailwind CSS `4.3.3` | **Mới khởi tạo khung (`create-next-app`)** | Đã có `package.json`, `tsconfig.json`, `next.config.ts`, trang mặc định `src/app/page.tsx`. | Chưa cài `@react-three/fiber`, `@react-three/drei`, `three`, `zustand`, `@react-oauth/google`; chưa port Design System GEARVN hay bất kỳ trang nghiệp vụ nào. |
| **`ai-service/`** | Python FastAPI + `Dockerfile` | **Khung sẵn sàng cho Phase 5** | Đã có `app/main.py` với `lifespan` và `verify_api_key` (`X-API-Key`). | Chờ giai đoạn cuối (Task #12) để huấn luyện & nạp model ML/TF-IDF thật. |

---

## 2. Kết Quả Kiểm Chứng Kỹ Thuật Tại Mốc Baseline

- **Backend Unit Tests (`dotnet test d:\Learning\C#\GEARVN\backend\Gearvn.slnx`)**:
  - `Gearvn.Tests.AiContractTests` (3 tests): **PASS**
  - `Gearvn.Tests.HealthControllerTests` (1 test): **PASS**
  - `Gearvn.Tests.DatabaseModelAndSeederTests` (2 tests — xác nhận đủ 22 entity, filtered unique indexes, computed columns, `DeleteBehavior.NoAction` và seeder idempotent): **PASS**
  - **Tổng**: **6/6 PASS**, `0 Error(s)`.
  - **Cảnh báo cần lưu ý**: Có 16 warning NuGet (`NU1902`/`NU1903`) từ gói transitive `System.Security.Cryptography.Pkcs` `9.0.4` và `Microsoft.OpenApi` `2.3.0` (ghi nhận để đánh giá nâng cấp gói khi dọn dẹp/hardening).

---

## 3. Ràng Buộc Kiến Trúc Cần Tuân Thủ Xuyên Suốt

1. **SQL Server Somee (30MB Free)**: Không lưu `VARBINARY` hoặc `base64` vào database; chỉ lưu URL ngắn. Giữ endpoint `GET /api/health` (`SELECT 1`) hoạt động nhẹ.
2. **Render (Docker, 512MB RAM, Cold Start 15–30s)**: Giữ `ResponseCompression`, tránh cache in-memory phình RAM; Frontend cần xử lý loading/banner khi Backend đang wake up.
3. **SQL Server trên Linux Container**: Connection String luôn giữ `Encrypt=True;TrustServerCertificate=True;MultipleActiveResultSets=True;`.
4. **Thanh toán & Bảo mật**: Tiền tệ thống nhất **VNĐ (`BIGINT`)**; SePay Webhook phải xác thực `Authorization: Apikey ...`, đối chiếu `transferAmount >= total_amount` và xử lý idempotent qua `sepay_transaction_id`.

---

## 4. Mốc Tiếp Theo

- Bắt đầu triển khai **Task #1 (Phase 1B)**: Auth Email/Password, Google OAuth 2.0 (`id_token`), JWT nội bộ, Sổ địa chỉ (`/api/auth/addresses`) và kiểm chứng RBAC (`ADMIN` / `STAFF` / `CUSTOMER`) trong `backend/`.
