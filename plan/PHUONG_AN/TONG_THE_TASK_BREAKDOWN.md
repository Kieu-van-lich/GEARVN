# Lộ Trình Phân Rã Công Việc Tổng Thể (12 Tasks) — GEARVN

- **Ngày lập**: `2026-12-03`
- **Cơ chế vận hành**: Orchestrator (Cuộc trò chuyện 2) điều phối & nghiệm thu; Worker (Cuộc trò chuyện 1) thực thi code.
- **Mốc trước đó (Đã xong)**: Phase 0 (khởi tạo repo, tách `Headphone/`, dựng `demo/`, khung `backend/` + `frontend/` + `ai-service/`) và Phase 1A (`22 Entity EF Core`, Migration `InitialCreate`, `GearvnDbSeeder`, `HealthController`).

---

## Bảng Tổng Hợp 12 Task

| Task | Giai đoạn | Phạm vi chính | Trạng thái | Phụ thuộc | Tiêu chí nghiệm thu (DoD) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Task #1** | **Phase 1B (Backend)** | Auth Email/Password + Google OAuth 2.0 (`id_token`), JWT nội bộ, Sổ địa chỉ (`/api/auth/addresses`) & RBAC (`ADMIN`/`STAFF`/`CUSTOMER`) + xUnit tests | `DONE` | Baseline (Phase 1A) | Đủ endpoint `/api/auth/*`, `/api/admin/ping`, chặn `CUSTOMER` -> `403`, không migration mới, `dotnet test` PASS 100%. |
| **Task #2** | **Phase 2 (Backend)** | Catalog API (`/api/categories`, `/api/products` lọc thông số động + phân trang, `/api/products/{slug}`) + `MockAiAdvisorService` & `POST /api/ai/recommend-gear` | `DONE` | Task #1 | Lọc theo `specs_json`/computed columns + phân trang chuẩn; AI endpoint trả đúng `GearRecommendResponse` contract; có xUnit test. |
| **Task #3** | **Phase 2 (Backend)** | Cart API (session + gộp giỏ khi login), Voucher Validation, Orders API (trừ kho nguyên tử trong EF Core transaction) & SePay VietQR Webhook | `DONE` | Task #1, #2 | Không oversell khi concurrent order; tạo QR SePay động theo `order_code`; webhook kiểm tra `Apikey`, `transferAmount >= total_amount` và idempotent theo `sepay_transaction_id`. |
| **Task #4** | **Phase 3A (Backend)** | Customizer 3D API (`/api/customizer/{productSlug}`, `POST /api/customizer/calculate-price` BOM + luật tương thích + check tồn kho, Save/Load build theo `shareCode`) | `DONE` | Task #2 | Giá server tính chuẩn VNĐ, bắt lỗi tương thích & thiếu kho linh kiện, khôi phục đúng build từ `shareCode`; có xUnit test. |
| **Task #5** | **Phase 4A (Backend)** | Showroom & Booking API (`/api/showrooms`, `/api/bookings/availability`, `POST /api/bookings` chống trùng slot `UPDLOCK/HOLDLOCK`, đổi giờ/hủy lịch trước 2 tiếng) | `DONE` | Task #1, #2 | Test concurrent slot cuối cùng chỉ 1 request thành công, request còn lại nhận `409 Conflict`; hủy lịch trả slot trống ngay. |
| **Task #6** | **Phase 5A (Backend)** | Admin APIs (`analytics/overview`, CRUD Products/Variants/CustomComponents, Order workflow + hoàn kho khi hủy, Booking management + Prep Checklist + Block-slot) | `DONE` | Task #1–#5 | Tất cả route `/api/admin/*` bảo vệ bằng RBAC (`ADMIN`/`STAFF`), hủy đơn hoàn kho nguyên tử, block-slot chặn availability đúng. |
| **Task #7** | **Phase 0/2 (Frontend)** | Next.js Design System GEARVN (Tailwind v4 `@theme` từ `tokens.css`/`demo.css`, 4 font Việt), API Client xử lý Render Cold Start, Auth Provider (Google + JWT), Header/Footer/Cart Drawer & Trang chủ `/` | `DONE` | Task #1, #2 | `npm.cmd run build` sạch; `/` giữ trọn DNA Editorial Dark Luxury, hiển thị Cold Start banner/skeleton khi Backend đang wake up. |
| **Task #8** | **Phase 2 (Frontend)** | Trang `/products` (Faceted Search + URL sync + mobile filter sheet), `/products/[slug]`, `/checkout` (COD + SePay VietQR polling), `/orders/[code]`, `/account` | `DONE` | Task #3, #7 | E2E giỏ hàng -> voucher -> tạo đơn -> QR SePay polling -> cập nhật trạng thái; lọc URL query sync mượt trên desktop & `390px`. |
| **Task #9** | **Phase 3B (Frontend)** | Trang `/studio-3d/[slug]` (`@react-three/fiber` + `@react-three/drei`, nạp `k75-keyboard.glb`, `m1-mouse.glb` & `ARC-01`, PBR lerp, Exploded CAD, Web Audio Sound Test, BOM real-time, Save/Share link, nút *"Gợi ý bằng AI"*) | `DONE` | Task #4, #7 | Đổi màu/linh kiện mượt 60fps, giá client khớp 100% Backend `calculate-price`, load `?build=CODE` khôi phục nguyên trạng. |
| **Task #10** | **Phase 4B (Frontend)** | Trang `/booking` (Wizard 4 bước, pre-fill từ sản phẩm/3D build, real-time availability, mã QR Check-in, đổi giờ/hủy lịch) | `DONE` | Task #5, #7 | Luồng pre-fill từ `/products/[slug]` và `/studio-3d/[slug]` hoạt động; hiển thị đúng trạng thái slot & QR check-in. |
| **Task #11** | **Phase 5B (Frontend)** | Trang quản trị `/admin`, `/admin/products` (kèm Kho linh kiện 3D), `/admin/orders` (kèm BOM lắp ráp & snapshot 3D), `/admin/bookings` (Lịch theo Station + Prep Checklist + Block-slot) | `DONE` | Task #6, #7 | Đủ CRUD & workflow quản trị, responsive trên `1440px` và `390px`, chặn role `CUSTOMER` ở middleware/guard. |
| **Task #12** | **Phase 5C (AI ML & Go-Live)** | Hoàn thiện `/ai-service` (Python FastAPI ML/TF-IDF cho Hugging Face Spaces), bổ sung `HttpAiAdvisorService` có fallback về Mock trong Backend, kiểm thử E2E toàn hệ thống & kiểm tra deploy Vercel + Render + Somee (`< 30MB`) | `DONE` | Task #1–#11 | AI gọi sang FastAPI trả đúng DTO Contract (fallback an toàn khi timeout > 20s); kiểm tra dung lượng DB Somee `< 10MB`, toàn bộ test & build pass. |
| **Task #13** | **Bonus — Local DX (Visual Studio F5)** | One-click khởi động từ Visual Studio (`Gearvn.slnx` -> `Gearvn.Api` F5): tự Migrate/Seed SQL Server, chạy Python AI (`:7860`) + Backend (`:5015`) + Next.js Frontend (`:3000`), tự mở trình duyệt & tự dọn tiến trình con qua Windows Job Object | `DONE` | Task #1–#12 | Nhấn Run/F5 trong Visual Studio mở `http://localhost:3000` hoạt động full 4 tầng; Stop giải phóng sạch cổng `5015`, `7860`, `3000`. |
| **Task #14** | **Hotfix — Studio 3D (`K-65 HE`) & Product Images** | Sửa triệt để định tuyến/dữ liệu 3D riêng cho `gearvn-k65-he` (layout 65% HE + `CUSTOM_COMPONENT_GROUPS` riêng) & `gearvn-m2-ergo`, tạo đủ 13 ảnh sản phẩm đúng chủng loại vào `public/images/products/`, cập nhật `ProductImages` & `format.ts` | `DONE` | Task #13 | `/studio-3d/gearvn-k65-he` hiển thị đúng K-65 HE 65%; `/products` & `/products/*` hiển thị 100% ảnh đúng loại thiết bị (`naturalWidth > 0`), kiểm chứng live qua trình duyệt. |
| **Task #15** | **Nâng cấp — Pure Procedural Three.js & Ảnh Bệ Đá Travertine** | Bỏ hẳn 2 file `.glb` thô; dựng lại toàn bộ 4 mô hình 3D (`ARC-01`, `K-75`, `K-65 HE`, `M1 Pro`) bằng Pure Procedural Three.js + PMREM 4 Softbox + `CanvasTexture` micro-textures cho cả Hero `/` và Studio 3D; thay toàn bộ 13 ảnh sản phẩm theo phong cách bệ đá travertine như `ARC-01` | `PARTIAL (Three.js DONE · 2/13 ảnh Travertine)` | Task #14 | Cả 4 mô hình Three.js đạt chuẩn (đã duyệt 3/4 + Exploded CAD); xong 2/13 ảnh Travertine (`k75-pro-obsidian.jpg`, `k65-he-stealth.jpg`), còn 11 ảnh chờ quota `image-generator` hồi lại để chụp tiếp. |
| **Task #16** | **Đồng bộ 66 Ảnh WebP, Dọn Project & Polish Frontend** | Chuyển 61 ảnh PNG mới của anh Tris + 5 ảnh `ARC-01` sang `.webp` gọn trong `public/images/products/<slug>/`; xóa `Headphone/`, `demo/`, `.glb`, SVG thừa; nâng cấp Gallery/Lightbox `/products/[slug]` & làm mượt Frontend chuẩn bị Test & Deploy | `DONE` | Task #15 | Đủ 66/66 ảnh `.webp` load HTTP 200 trên toàn bộ 10 sản phẩm (`15.89 MB`); root project chỉ còn `backend/`, `frontend/`, `ai-service/`, `plan/`; Lightbox & build/test PASS 100%. |
| **Task #17** | **Chuẩn Hóa & Nâng Cấp Studio 3D Theo Chuẩn ARC-01 Titanium** | Trích xuất chuẩn dựng 3D/PBR/PMREM từ `ARC-01`; đối chiếu ảnh `.webp` và tái thiết kế 100% mô hình `K-75 CNC` (bỏ núm xoay, 84 phím đủ ký tự, chỉ viền đỏ, mặc định Obsidian), `K-65 HE` (bỏ dây thò, 67 phím đủ ký tự, chỉ đồng + logo `GEARVN`, mặc định Stealth), `M1 Pro 8K` (sửa lỗi cụt mũi thành vỏ lụa mờ teardrop liền khối, con lăn viền đỏ, nút hông viên thuốc, đáy carbon) + `<ContactShadows>` & đối chiếu Chrome CDP song song ảnh/3D | `DONE` | Task #16 | 100% mô hình mặc định khớp ảnh `.webp` về hình khối/tỷ lệ/ký tự/màu sắc, customizer & Exploded CAD mượt 60fps, `dotnet test` (48/48) + `tsc` + `npm run build` + 14 ảnh Chrome CDP PASS 100%. |
| **Task #18** | **Tối Ưu 512MB RAM & Deploy Cloud Miễn Phí (Somee + Render x2 + GCP + Vercel)** | **Phần A**: Tối ưu `ai-service/` (bỏ `joblib`/`httpx`/`uvicorn[standard]`, khóa 1 worker/1 thread OpenBLAS, `MALLOC_ARENA_MAX=2`, bind `${PORT:-7860}`, thêm `requirements-dev.txt` & `.dockerignore`), chạy `unittest` + `dotnet test`, push `main`. **Phần B**: Tạo MS SQL Somee (`GearvnAtelierDb`) + seed 22 bảng, cấu hình GCP `GEARVN Atelier` (`consummate-gift-341312` + OAuth Web Client) & xóa 11 project cũ (gồm `agrishield-auth`), deploy `gearvn-ai-service` & `gearvn-api` lên Render Free, deploy `frontend` lên Vercel (`gearvn-iota.vercel.app`), đóng vòng CORS/OAuth & kiểm chứng E2E. | `DONE` | Task #17 | Đủ 4 dịch vụ Cloud (`Somee`, `Render AI`, `Render API`, `Vercel`) live HTTP 200, AI TF-IDF end-to-end hoạt động (`gearvn-ai-tfidf-v1`), 0 lỗi CORS/console trên 5 màn hình live E2E. |

---

## Quy Ước Cập Nhật Tiến Độ

- Mỗi khi Worker hoàn thành một Task và được Orchestrator nghiệm thu đạt:
  1. Cập nhật trạng thái trong bảng này từ `IN_PROGRESS` $\rightarrow$ `DONE` và chuyển Task kế tiếp sang `IN_PROGRESS`.
  2. Tạo file đặc tả `TASK_XX_...md` tại `plan/PHUONG_AN/` cho Task mới trước khi giao.
  3. Cập nhật báo cáo nghiệm thu giai đoạn tương ứng tại `plan/BAO_CAO/`.

---

## Quy Tắc Dừng Trước Khi Deploy (GitHub Gate)

- **Bắt buộc tạm dừng trước mọi bước Deploy**: Sau khi Worker hoàn thành code và kiểm thử E2E cục bộ (Tasks #9 $\rightarrow$ #12 phần code & test local), **tuyệt đối không tự ý chạy deploy** lên Vercel / Render / Somee / Hugging Face Spaces.
- **Quy trình bàn giao GitHub trước khi Deploy**:
  1. Dừng lại báo cáo hoàn thiện toàn bộ mã nguồn + kết quả kiểm thử cục bộ.
  2. Chờ anh gửi link repository GitHub.
  3. Kiểm tra kỹ `.gitignore`, rà soát không để lộ secrets / key / `.env` / chuỗi kết nối thật, rồi mới `push` code lên GitHub.
  4. Chỉ bắt đầu quy trình Deploy khi đã push GitHub xong và nhận được xác nhận triển khai từ anh.
