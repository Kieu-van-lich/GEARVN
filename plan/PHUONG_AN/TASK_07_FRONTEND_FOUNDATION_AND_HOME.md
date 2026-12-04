# Task #7: Phase 0/2 Frontend — Next.js Design System GEARVN, API Client (Cold Start), Auth + Cart Store & Trang Chủ `/`

- **Trạng thái**: `IN_PROGRESS` (Đang giao cho Worker — Cuộc trò chuyện 1)
- **Phạm vi**: Chỉ thao tác trong thư mục `frontend/` (chỉ copy asset tĩnh từ `Headphone/assets/` và `demo/models/*.glb` vào `frontend/public/`, **TUYỆT ĐỐI KHÔNG sửa** bất kỳ file nào trong `backend/`, `demo/`, `ai-service/`, `Headphone/`).

---

## 1. Mục Tiêu

Dựng nền tảng **Frontend Next.js 16.5 (App Router, TypeScript, Tailwind CSS v4)** mang trọn DNA **Editorial Dark Luxury** của GEARVN:
1. Port hoàn chỉnh hệ thống token màu (`#0A0A0C`, `#131317`, `#F5F2EC`, `#D84A2E`, `#F4F1EB`, `#9E9A91`) và 4 font tiếng Việt (`Space Grotesk`, `Plus Jakarta Sans`, `EB Garamond`, `JetBrains Mono`).
2. Tích hợp lớp API Client chuẩn xác với DTO của `Gearvn.Api` kèm **Render Cold-Start Detector** (hiển thị thông báo thân thiện khi Backend đang wake up 15–30s).
3. Xây dựng Auth State (Email/Password + Google OAuth `@react-oauth/google` + JWT) và Cart Drawer đồng bộ DB (`X-Cart-Session` + tự gọi `POST /api/cart/merge` khi đăng nhập).
4. Hoàn thiện **Header**, **Footer**, **AuthModal**, **CartDrawer** và **Trang chủ `/`** (kèm 3D Flagship Switcher `GEARVN K-75` / `GEARVN ARC-01` / `GEARVN M1 Pro` dùng model `.glb` thật & `ARC-01`).

---

## 2. Phạm Vi File Dự Kiến Tạo / Sửa (Chỉ trong `frontend/`)

1. **`frontend/package.json`**:
   - Cài đặt các dependency: `lucide-react`, `zustand`, `@react-oauth/google`, `three`, `@types/three`, `@react-three/fiber`, `@react-three/drei`.
   - *Lưu ý Windows*: Luôn chạy bằng `npm.cmd` / `npx.cmd`. Kiểm tra tương thích với React `19.3.1` (`@react-three/fiber@^9` & `@react-three/drei@^10` hỗ trợ React 19; nếu gặp peer conflict thì xử lý gọn và verify `npm.cmd run build` pass).
2. **`frontend/public/`**:
   - Copy từ `Headphone/assets/images/*.jpg` và `Headphone/assets/favicon.svg` sang `frontend/public/assets/images/` và `frontend/public/assets/favicon.svg`.
   - Copy từ `demo/models/k75-keyboard.glb` và `demo/models/m1-mouse.glb` sang `frontend/public/models/`.
3. **`frontend/next.config.ts` & `frontend/.env.example`**:
   - `images: { unoptimized: true }` để hiển thị mượt ảnh từ mọi nguồn URL (local static + backend + Cloudinary).
   - Đảm bảo cấu hình build không lỗi khi client fetch lúc runtime (nếu `cacheComponents: true` trong Next 16.5 gây conflict với các trang dynamic/client, điều chỉnh cho hợp lý).
   - `.env.example` chứa `NEXT_PUBLIC_API_URL=http://localhost:5000` và `NEXT_PUBLIC_GOOGLE_CLIENT_ID=`.
4. **`frontend/src/app/globals.css` & `frontend/src/app/layout.tsx`**:
   - Khai báo `Space_Grotesk`, `Plus_Jakarta_Sans`, `EB_Garamond`, `JetBrains_Mono` với subset `vietnamese` + `latin` qua `next/font/google`.
   - Khai báo `@theme inline` và CSS variables đồng bộ 100% với `Headphone/css/tokens.css` & `demo/demo.css`.
5. **`frontend/src/lib/`**:
   - `types.ts`: TypeScript DTOs khớp chính xác schema JSON camelCase của `Gearvn.Api` (`AuthResponse`, `UserProfileDto`, `CategoryDto`, `ProductSummaryDto`, `ProductDetailDto`, `CartDto`, `OrderDto`, `ShowroomDto`, `GearRecommendResponse`, ...).
   - `format.ts`: `formatVnd(amount)` (`vi-VN` + `₫`), nhãn tiếng Việt cho thông số kỹ thuật (`layout`, `switchType`, `weightG`, `pollingRate`...).
   - `api-client.ts`:
     - Đọc `NEXT_PUBLIC_API_URL` (fallback `http://localhost:5000` ở dev).
     - Tự động gắn `Authorization: Bearer <token>` và `X-Cart-Session` (UUIDv4 sinh & lưu ở `localStorage`).
     - Theo dõi request chậm > 2.5s để bật trạng thái Cold Start banner (`cold-start-store.ts`), tự tắt khi response về.
     - Trả lỗi rõ ràng từ `{ error }` của Backend.
6. **`frontend/src/stores/`** (`zustand`):
   - `cold-start-store.ts`: `isWakingUp`, `activeRequests`, `lastError`.
   - `auth-store.ts`: Lưu `accessToken`, `user`, modal `isAuthModalOpen`, `loginWithEmail`, `register`, `loginWithGoogle(idToken)`, `logout`, `hydrateAuth` (gọi `GET /api/auth/me`); tự động gọi `POST /api/cart/merge` sau khi login/register thành công rồi tải lại giỏ hàng.
   - `cart-store.ts`: `cart`, `isDrawerOpen`, `isLoading`, `openDrawer`, `closeDrawer`, `fetchCart`, `addItem`, `updateQuantity`, `removeItem`.
7. **`frontend/src/components/`**:
   - `providers/AppProviders.tsx`: Bọc `GoogleOAuthProvider` (an toàn nếu `NEXT_PUBLIC_GOOGLE_CLIENT_ID` rỗng bằng fallback clientId placeholder không crash UI), khởi tạo `hydrateAuth()` + `fetchCart()`, render `ColdStartBanner`, `Header`, `CartDrawer`, `AuthModal`, `Footer`.
   - `layout/ColdStartBanner.tsx`: Thanh thông báo tinh tế xuất hiện khi Backend Render đang đánh thức (> 2.5s).
   - `layout/Header.tsx`: Sticky header chuẩn Editorial (`GEARVN`, links: `Trang chủ`, `Sản phẩm`, `Studio 3D`, `Đặt lịch Showroom`, và `Admin` khi role là `ADMIN`/`STAFF`), badge Giỏ hàng, nút Tài khoản/Đăng nhập + Drawer menu mobile (`390px`).
   - `layout/CartDrawer.tsx`: Slide-over drawer phân biệt rõ item `STANDARD` và `CUSTOM_3D`, tăng/giảm/xóa item, hiển thị tổng tiền VNĐ và nút `Thanh toán → /checkout`.
   - `layout/AuthModal.tsx`: Modal Đăng nhập / Đăng ký (Email + Password) + nút `GoogleLogin` (hoặc thông báo nhẹ nếu chưa cấu hình `NEXT_PUBLIC_GOOGLE_CLIENT_ID`).
   - `layout/Footer.tsx`: Footer Editorial GEARVN với thông tin 2 Showroom Atelier (TP.HCM Q1, Hà Nội Hoàn Kiếm) & liên kết nhanh.
   - `home/HeroShowcase3D.tsx`: Component client WebGL (dynamic import `ssr: false` hoặc R3F `<Canvas>` có `IntersectionObserver` + ErrorBoundary fallback ảnh) cho phép chuyển nhanh giữa 3 flagship **`K-75`** (`k75-keyboard.glb`), **`ARC-01`** (procedural titanium headphone hoặc visual studio), **`M1 Pro`** (`m1-mouse.glb`), xoay 3D tương tác, đổi màu nhanh, xem giá VNĐ và bấm `Tùy chỉnh 3D` / `Đặt lịch thử`.
   - `home/HomeLanding.tsx`:
     - Hero Editorial (`GEARVN` watermark lớn, 3D Flagship Switcher, hiển thị gọn gàng trước khi cuộn trên mobile `390x844` & desktop `1440x900`).
     - Hàng 3 sản phẩm chủ lực (`GEARVN K-75 CNC Custom`, `GEARVN ARC-01 Titanium`, `GEARVN M1 Pro 8K`) đồng bộ dữ liệu thật từ `GET /api/products` (có fallback data tĩnh khi Backend offline lúc build/SSR để không bao giờ trắng trang).
     - Section Craftsmanship & Engineering (tận dụng bộ ảnh `/assets/images/gallery-*.jpg`).
     - Alabaster contrast band (`#F5F2EC`) giới thiệu **3D Customizer Studio** (`/studio-3d/gearvn-k75-pro`) & **Showroom Experience Booking** (`/booking`).
8. **`frontend/src/app/page.tsx`**: Render `HomeLanding`.

---

## 3. Ràng Buộc Kỹ Thuật Bắt Buộc

1. **Tương thích Build Tĩnh & SSR trên Vercel**: Khi chạy `npm.cmd run build` mà Backend C# chưa chạy ở `localhost:5000`, `HomeLanding` / `page.tsx` **không được throw exception làm fail build** — luôn fallback graceful sang dữ liệu showcase mặc định và re-fetch ở client khi có Backend.
2. **Không tạo lỗi Hydration**: Các thao tác đọc `localStorage` (`token`, `X-Cart-Session`) chỉ thực hiện trong `useEffect` / client actions.
3. **Responsive**: Sạch sẽ ở cả `1440x900` và `390x844`, `overflow-x: hidden` không tràn ngang, trên mobile `390px` các tab switcher 3D và CTA nằm gọn trước khi cuộn.
4. **Kiểm chứng bắt buộc**:
   - `npx.cmd tsc --noEmit` PASS 0 lỗi.
   - `npm.cmd run build` PASS 0 lỗi.
   - Kiểm thử render thực tế qua headless Chrome / Playwright trên `next start` (desktop `1440x900` và mobile `390x844`): 0 lỗi console / uncaught pageerror, không overflow ngang, mở được `AuthModal` & `CartDrawer`. (Chú ý tắt server tạm sau khi test xong!).

---

## 4. Tiêu Chí Nghiệm Thu

- [ ] Toàn bộ file trong `frontend/` compile sạch: `npx.cmd tsc --noEmit` & `npm.cmd run build` PASS 100%.
- [ ] Trang `/` load sạch không lỗi console ở cả `1440x900` và `390x844`, giữ đúng bảng màu Obsidian + Vermilion + Alabaster + 4 font tiếng Việt của GEARVN.
- [ ] `HeroShowcase3D` chuyển đổi mượt giữa `K-75`, `ARC-01`, `M1 Pro`.
- [ ] `AuthModal` (Email + Google hook), `CartDrawer`, `ColdStartBanner`, `Header`/`Footer` hoạt động đúng state và gắn đúng contract API của `Gearvn.Api`.
- [ ] Không sửa bất kỳ file nào ngoài `frontend/`.
