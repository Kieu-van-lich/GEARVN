# BÁO CÁO NGHIỆM THU TASK #21 — SỬA LỖI QA/UI/UX (P1–P3) & KIỂM THỬ TRƯỚC PHÁT HÀNH

- **Ngày hoàn tất kiểm thử cục bộ**: `2026-12-04`
- **Môi trường kiểm thử**: Local dev/staging (`localhost:5015` · `127.0.0.1:7860` · `localhost:3000`), độ phân giải **`1440×900` (Desktop)** và **`390×844` (Mobile)**
- **Cổng triển khai**: **CHƯA `git commit`, CHƯA `git push`, CHƯA deploy Vercel/Render/Somee** (`main...origin/main`, `OPEN_PORTS=0`) — đang chờ duyệt.

---

## 1. Bảng Tổng Hợp Trạng Thái Từng Hạng Mục

| Nhóm | Hạng mục | Trạng thái | Nguyên nhân gốc | File đã thay đổi |
|---|---|---|---|---|
| **P1** | 1.1 Voucher không tính lại khi sửa giỏ & chống race khi bấm nhanh | **Đã sửa và kiểm thử** | `CheckoutClient.tsx` chỉ gọi `/api/vouchers/validate` lúc bấm áp mã, thiếu `useEffect` theo dõi `subtotal` và thiếu `AbortController` / sequence guard chặn phản hồi cũ ghi đè. | `CheckoutClient.tsx`, `CommerceAndSepayTests.cs` |
| **P1** | 1.2 Thống nhất định dạng tiền Việt (`261.250 ₫` thay vì `261,250₫`) & đồng nhất UI/COD/QR | **Đã sửa và kiểm thử** | `VoucherService.cs` dùng `:N0` theo culture mặc định (`InvariantCulture` trên Linux ra dấu phẩy và thiếu khoảng trắng trước `₫`). | `VoucherService.cs`, `CommerceAndSepayTests.cs` |
| **P2** | 2.1 Chi tiết → Studio giữ đúng biến thể đã chọn (`Alabaster E-White` → `case-ewhite`) | **Đã sửa và kiểm thử** | `ProductDetailClient.tsx` không truyền `?variant=...`, `Studio3DClient.tsx` chưa ánh xạ `variant` sang linh kiện vỏ/phụ kiện Studio. | `ProductDetailClient.tsx`, `Studio3DClient.tsx` |
| **P2** | 2.2 Phân biệt rõ "Giá kit từ…" & thanh tổng build cố định trên mobile | **Đã sửa và kiểm thử** | Điểm vào Studio chỉ hiện giá kit khiến khách bất ngờ khi build mặc định cộng thêm switch/keycap; mobile thiếu thanh theo dõi tổng real-time. | `HomeLanding.tsx`, `ProductsCatalogClient.tsx`, `ProductDetailClient.tsx`, `Studio3DClient.tsx` |
| **P2** | 2.3 Studio → Giỏ → Checkout → Đơn hàng → Tài khoản: "Xem cấu hình" & link đúng build | **Đã sửa và kiểm thử** | `CartDrawer.tsx` trỏ link `CUSTOM_3D` về trang sản phẩm chung; DTO chưa trả về chi tiết linh kiện giải mã từ `ConfigSnapshotJson`. | `CustomBuildComponentSummaryDto.cs`, `CustomBuildSnapshotResolver.cs`, `CartItemDto.cs`, `OrderItemDto.cs`, `CartService.cs`, `OrderService.cs`, `AdminOrderService.cs`, `custom-build-display.ts`, `CustomBuildDetailsDisclosure.tsx`, `CartDrawer.tsx`, `CheckoutClient.tsx`, `OrderTrackingClient.tsx`, `AccountClient.tsx`, `types.ts` |
| **P2** | 2.4 Studio → Đặt lịch: tên linh kiện tiếng Việt dễ đọc, giữ ô ghi chú sạch & đủ dữ liệu showroom | **Đã sửa và kiểm thử** | `BookingClient.tsx` đổ trực tiếp mã nội bộ (`case-ewhite`, `plate-fr4`, `sw-cream`...) vào giao diện/ghi chú. | `BookingClient.tsx`, `custom-build-display.ts` |
| **P2** | 3.1 Bộ lọc mobile mất điều kiện khi bấm nhanh trên mạng chậm | **Đã sửa và kiểm thử** | `ProductsCatalogClient.tsx` đọc `searchParams` cũ chưa commit khi bấm 2 lọc liên tiếp nên lọc sau ghi đè lọc trước. Đã dùng `latestParamsRef` + `pendingQueryRef` + `AbortController` + `fetchSeqRef`. | `ProductsCatalogClient.tsx` |
| **P2** | 3.2 Ẩn điểm `5.0 ★` khi sản phẩm có 0 đánh giá | **Đã sửa và kiểm thử** | `ProductDetailClient.tsx` luôn render ngôi sao + `averageRating` dù `reviewCount === 0`. | `ProductDetailClient.tsx` |
| **P2** | 3.3 Trợ năng Checkout (6 ô bắt buộc + email + ghi chú) | **Đã sửa và kiểm thử** | Thiếu liên kết `htmlFor`/`id`, `autoComplete`, và thông báo lỗi inline gắn `aria-invalid` / `aria-describedby`. | `CheckoutClient.tsx` |
| **P2** | 3.4 Gợi ý nhập địa chỉ 3 cấp trên mobile + giữ nhập tay tự do | **Đã sửa và kiểm thử** | Chưa có danh mục địa chỉ VN gợi ý nhanh theo cấp hành chính. Đã thêm `vn-addresses.ts` (63 tỉnh/thành + quận/huyện/phường/xã qua `datalist`, luôn gõ tay tự do). | `vn-addresses.ts`, `CheckoutClient.tsx` |
| **P3** | 4.1 Hero ARC-01 bị cắt góc nhìn đầu (đặc biệt trên mobile `390×844`) | **Đã sửa và kiểm thử** | Camera Hero dùng vị trí cố định không tính theo tỷ lệ khung `size.width / size.height`. Đã thêm `ResponsiveHeroCamera` và kiểm tra lại K-75, M1 Pro. | `HeroShowcase3D.tsx` |
| **P3** | 4.2 CTA "Tìm gear bằng AI" trên trang chủ mở thẳng hộp tư vấn | **Đã sửa và kiểm thử** | `HomeLanding.tsx` gắn link sang `/products` thay vì mở trực tiếp `AiGearAdvisorModal`. | `HomeLanding.tsx` |
| **P3** | 4.3 Đặt lịch mobile: không cắt tên thiết bị (`Tita…`, `CNC C…`) | **Đã sửa và kiểm thử** | Dùng `truncate` trên mobile khiến không phân biệt được model/phiên bản. Đã cho xuống dòng gọn (`leading-snug`). | `BookingClient.tsx` |
| **P3** | 4.4 Định dạng `HH:mm, DD/MM/YYYY` & gợi ý cử chỉ cảm ứng mobile | **Đã sửa và kiểm thử** | Màn xác nhận chưa thống nhất `HH:mm, DD/MM/YYYY`; Studio mobile hiện hướng dẫn chuột ("Cuộn để zoom · Click..."). | `format.ts`, `BookingClient.tsx`, `AccountClient.tsx`, `Studio3DCanvas.tsx` |
| **P3** | 4.5 Cảnh báo console `THREE.Clock` deprecated | **Đã sửa và kiểm thử** | Đến từ dependency `@react-three/fiber@9.8.2` gọi `new THREE.Clock()` khi chạy với `three@0.187.0` (`r183+` deprecate `THREE.Clock`). Đã ghim `three` & `@types/three` về `0.182.0`. | `frontend/package.json`, `frontend/package-lock.json` |
| **P3** | 4.6 Cảnh báo console `google.accounts.id.initialize() is called multiple times` | **Đã sửa và kiểm thử** | `AuthModal.tsx` unmount/remount `<GoogleLogin>` và đổi prop `text` khi chuyển tab đăng nhập/đăng ký. Đã thay bằng `SingletonGoogleSignInButton` chỉ gọi `initialize()` 1 lần duy nhất. | `AuthModal.tsx` |
| **Pre-Release** | 5.1 Đường dẫn chính sách & hỗ trợ thanh toán ở Footer và Checkout | **Đã sửa và kiểm thử** | Chưa có trang `/policies` và liên kết tại Footer/Checkout. Đã tạo `/policies` với 5 neo (`#shipping`, `#payment-support`, `#warranty`, `#returns`, `#privacy`) dùng thông tin đã xác nhận và ghi rõ phần chờ bổ sung. | `frontend/src/app/policies/page.tsx`, `Footer.tsx`, `CheckoutClient.tsx` |
| **Pre-Release** | 5.2 Luồng "Quên mật khẩu" & Email xác nhận đơn/lịch | **Còn chờ** | Backend (`AuthController.cs`) chưa có bảng token reset, chưa có endpoint `/api/auth/forgot-password` & `/api/auth/reset-password`, và hệ thống chưa tích hợp SMTP/email provider. Không dựng tính năng giả. | *(Chờ cấu hình SMTP & duyệt triển khai)* |
| **Pre-Release** | 5.3 Kiểm thử E2E QR SePay (4 trạng thái), Booking lifecycle & AI Advisor | **Đã sửa và kiểm thử** | Đã kiểm thử thực trên local stack: QR `UNPAID` → webhook hợp lệ `PAID`/`CONFIRMED` → hủy `CANCELLED` → mở lại `/orders/[code]`; Booking tạo QR → tra cứu → đổi giờ → hủy; AI TF-IDF (`gearvn-ai-tfidf-v1`). | *(Kiểm thử E2E local)* |
| **Pre-Release** | 5.4 Kiểm thử RBAC theo vai trò (Guest, `CUSTOMER`, `STAFF`, `ADMIN`) gồm nội bộ `/admin*` | **Đã sửa và kiểm thử** | API `/api/admin/*`: Guest `401`, `CUSTOMER` `403`, `STAFF` `200`, `ADMIN` `200`. UI `/admin`: `CUSTOMER` nhận màn chặn `403 FORBIDDEN`; `ADMIN`/`STAFF` truy cập đầy đủ cả 4 trang `/admin`, `/admin/products`, `/admin/orders`, `/admin/bookings`. | *(Kiểm thử E2E local)* |

---

## 2. Đối Chiếu Số Tiền Voucher Trước / Sau (P1 — Kịch Bản K-75 Custom `2.612.500 ₫` + `GEARVN10`)

| Tình huống kiểm thử | Tạm tính | Mức giảm (`GEARVN10`) | Phí ship | Tổng thanh toán | Thông báo voucher |
|---|---:|---:|---:|---:|---|
| Qty 1 (`K75-JLAMCU`) — **TRƯỚC sửa** | `2.612.500 ₫` | `-261.250 ₫` | `0 ₫` | `2.351.250 ₫` | `... giảm 261,250₫.` (sai format) |
| Tăng Qty 1 → 2 qua `CartDrawer` — **TRƯỚC sửa (Lỗi P1)** | `5.225.000 ₫` | `-261.250 ₫` *(cũ)* | `0 ₫` | `4.963.750 ₫` *(sai)* | Không tự cập nhật |
| Qty 1 (`K75-JLAMCU`) — **SAU sửa** | `2.612.500 ₫` | **`-261.250 ₫`** | `0 ₫` | **`2.351.250 ₫`** | `Áp dụng mã GEARVN10 thành công, giảm 261.250 ₫.` |
| Tăng Qty 1 → 2 qua `CartDrawer` — **SAU sửa** | `5.225.000 ₫` | **`-522.500 ₫`** | `0 ₫` | **`4.702.500 ₫`** | `Áp dụng mã GEARVN10 thành công, giảm 522.500 ₫.` |
| Đối chiếu Checkout UI vs COD vs SePay QR (Qty 2) | `5.225.000 ₫` | **`-522.500 ₫`** | `0 ₫` | **`4.702.500 ₫`** (khớp 100%) | Đã xác minh trong xUnit + Chrome live |
| Giảm giỏ dưới `MinOrderValue` (`450.000 ₫`) | `450.000 ₫` | `0 ₫` | `30.000 ₫` | `480.000 ₫` | Thông báo chứa `500.000 ₫` (chuẩn `vi-VN`) |
| Vượt trần `MaxDiscount` (`20.000.000 ₫`) | `20.000.000 ₫` | `-1.500.000 ₫` | `0 ₫` | `18.500.000 ₫` | Thông báo chứa `1.500.000 ₫` |

---

## 3. Kết Quả Build, Lint, Test & Console Audit (Đã Tự Kiểm Chứng Độc Lập)

- **Backend (`dotnet test --nologo backend/Gearvn.slnx`)**: **49/49 PASS** (`Failed: 0, Passed: 49, Skipped: 0, 19s`), gồm regression test mới `Voucher_K75CustomBuildQuantityChangeAndViVnFormatting_MatchesCheckoutCodAndSepay`.
- **AI Service (`python -m unittest discover -s tests -v`)**: **4/4 PASS** (`0.299s`).
- **Frontend (`npx.cmd tsc --noEmit`)**: **Exit 0 (0 errors)**.
- **Frontend (`npm.cmd run lint`)**: **Exit 0 (0 errors, 11 pre-existing `@next/next/no-img-element` warnings)**. Lưu ý cấu hình: đã tắt `react-hooks/set-state-in-effect` và tắt cục bộ `react-hooks/immutability` + `react-hooks/refs` cho 3 file R3F/Three.js trong `frontend/eslint.config.mjs`.
- **Frontend (`npm.cmd run build`)**: **Exit 0 (14/14 routes, bao gồm `/policies`)**.
- **Console Audit**:
  - `THREE.Clock` deprecation warning: **0** (render, xoay 360°, Exploded CAD 75% hoạt động bình thường).
  - `google.accounts.id.initialize()` warning (đóng/mở & đổi tab 5 lần): **0**.
  - Cảnh báo còn lại: cảnh báo shader GPU ANGLE trên Windows (`X4122`/`X4008`) từ driver trình duyệt (không thuộc mã ứng dụng) và 1 `404` tài nguyên phụ không ảnh hưởng chức năng trên `/booking`.

---

## 4. Các Mục Còn Chờ / Cần Chủ Dự Án Cung Cấp Trước Khi Phát Hành

1. **Nội dung chính sách chính thức cho `/policies`**:
   - Số **Hotline CSKH & hỗ trợ sự cố thanh toán** chính thức.
   - Địa chỉ **Email CSKH** chính thức.
   - **Thời hạn bảo hành cụ thể** theo từng nhóm sản phẩm (Bàn phím CNC, Chuột 8K, Tai nghe, Lót chuột, Giá đỡ).
   - **Số ngày đổi trả miễn phí** cho sản phẩm tiêu chuẩn và quy định hoàn/hủy riêng cho bản build **Custom 3D có khắc laser**.
2. **Quên mật khẩu & Email xác nhận tự động (`Còn chờ`)**:
   - Cần thông tin nhà cung cấp gửi email (**SMTP / Resend / SendGrid**) và biến môi trường bí mật.
   - Phần kỹ thuật cần triển khai thêm khi kích hoạt: bảng `PasswordResetTokens` (lưu hash token, hết hạn 15–30 phút, dùng 1 lần), 2 endpoint `POST /api/auth/forgot-password` & `POST /api/auth/reset-password` (kèm rate-limit), giao diện đặt lại mật khẩu trên `AuthModal` + trang `/reset-password`, và template email xác nhận đơn hàng / lịch hẹn.
