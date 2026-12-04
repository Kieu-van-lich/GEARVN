# Task #8: Phase 2 Frontend — Trang Sản Phẩm, Chi Tiết, Thanh Toán SePay VietQR, Tra Cứu Đơn & Tài Khoản

- **Trạng thái**: `IN_PROGRESS` (Đang giao cho Worker — Cuộc trò chuyện 1)
- **Phạm vi**: Chỉ thao tác trong thư mục `frontend/` (`src/app/`, `src/components/`, `src/lib/`). **TUYỆT ĐỐI KHÔNG sửa** bất kỳ file nào trong `backend/`, `demo/`, `ai-service/`, `Headphone/`.

---

## 1. Mục Tiêu

Xây dựng trọn vẹn 5 nhóm trang E-commerce cốt lõi trên Next.js 16.5 kết nối trực tiếp vào REST API của `Gearvn.Api`:
1. **`/products`**: Danh mục sản phẩm & Bộ lọc thông số động theo ngành hàng (`specSchemaJson`), đồng bộ 2 chiều lên URL query parameters, Bottom-sheet filter trên mobile (`390px`), tìm kiếm, sắp xếp, phân trang, và **AI Gear Advisor Modal** gọi `POST /api/ai/recommend-gear`.
2. **`/products/[slug]`**: Chi tiết sản phẩm — gallery ảnh đổi theo biến thể đang chọn, bảng thông số kỹ thuật tiếng Việt, chọn màu/biến thể, 3 CTA (`Thêm vào giỏ`, `Tùy chỉnh 3D` nếu `isCustomizable3D`, `Đặt lịch thử tại Showroom` nếu `isExperienceable`), đánh giá khách hàng.
3. **`/checkout`**: Trang thanh toán đầy đủ — chọn địa chỉ từ Sổ địa chỉ (nếu đã login) hoặc nhập địa chỉ giao hàng + `guestEmail`, áp mã voucher (`POST /api/vouchers/validate`), chọn **COD** hoặc **SePay VietQR**, tạo đơn (`POST /api/orders`) và hiển thị màn hình QR SePay động kèm polling `GET /api/orders/{orderCode}/payment-status` mỗi 3 giây tự động chuyển sang trạng thái *"Thanh toán thành công"* khi `paymentStatus === "PAID"`.
4. **`/orders/[code]`**: Tra cứu hành trình đơn hàng (hỗ trợ cả user đã login lẫn khách vãng lai qua query/input `guestEmail`), hiển thị timeline trạng thái đơn, danh sách sản phẩm (kèm BOM nếu là `CUSTOM_3D`), và QR SePay nếu đơn `SEPAY_VIETQR` chưa thanh toán.
5. **`/account`**: Hồ sơ cá nhân, quản lý Sổ địa chỉ (`GET/POST/PUT/DELETE /api/auth/addresses`), Lịch sử đơn hàng (`GET /api/orders/my`), Bộ sưu tập Build 3D đã lưu (`GET /api/customizer/configurations/my`), và Lịch hẹn Showroom (`GET /api/bookings/my`).

---

## 2. Phạm Vi File Dự Kiến Tạo / Sửa (Chỉ trong `frontend/`)

1. **`frontend/src/lib/types.ts`** (bổ sung nếu thiếu DTO cho `SavedConfigurationDto`, `BookingDto`, `OrderPaymentStatusDto`, `CreateAddressRequest`, `CreateOrderRequest`).
2. **`frontend/src/components/products/`**:
   - `ProductsCatalogClient.tsx`:
     - Đọc `categories` từ `GET /api/categories`, parse `specSchemaJson` để render bộ lọc thông số động theo danh mục đang chọn (`layout`, `switchType`, `mount`, `connection`, `weightClass`, `pollingRate`, `gripShape`, `acousticType`, `driverType`, `surface`, `material`, `angle`).
     - Đồng bộ filter (`categorySlug`, `search`, `minPrice`, `maxPrice`, `customizable3d`, `experienceable`, `inStockOnly`, `sortBy`, `page`, và `specs[...]`) lên URL query (`useSearchParams` / `useRouter`) — bọc `<Suspense>` đúng chuẩn Next.js 16.5 để `next build` không báo lỗi `useSearchParams()`.
     - Mobile (`< 1024px`): nút `Bộ lọc` mở Bottom-Sheet drawer gọn nhẹ + dải filter chips bấm `×` gỡ từng điều kiện.
     - Nút **Gợi ý bằng AI (`POST /api/ai/recommend-gear`)**: mở Modal chọn thể loại game, kiểu cầm chuột, gu âm thanh bàn phím, ngân sách VNĐ $\rightarrow$ hiển thị danh sách sản phẩm khớp nhất (`MatchScore` %) + link mở thẳng `/products/[slug]` hoặc `/studio-3d/[slug]?build=...` (truyền `codes` hoặc gợi ý cấu hình).
   - `ProductDetailClient.tsx`:
     - Chọn biến thể (`ProductVariantDetailDto`): tự lọc/highlight ảnh tương ứng `variantId` trong gallery (fallback sang ảnh primary nếu variant không có ảnh riêng), cập nhật `effectivePrice` và tồn kho `stockQty`.
     - Render bảng thông số từ `specsJson` qua `formatSpecLabel` trong `src/lib/format.ts`.
     - 3 CTA: `Thêm vào giỏ` (gọi `useCartStore().addItem({ variantId, quantity })`), `Tùy chỉnh 3D ngay` (`/studio-3d/${slug}`), `Đặt lịch test mẫu này` (`/booking?product=${slug}&variant=${variantId}`).
3. **`frontend/src/components/checkout/`**:
   - `CheckoutClient.tsx`:
     - Nếu giỏ trống và chưa vừa tạo đơn xong $\rightarrow$ hiện trạng thái trống dẫn về `/products`.
     - Nếu user đã đăng nhập: cho chọn nhanh từ `user.addresses` hoặc nhập địa chỉ mới.
     - Nhập mã voucher (gợi ý sẵn `GEARVN10` / `CHAOHE300`) + nút `Áp dụng` gọi `POST /api/vouchers/validate`.
     - Chọn phương thức `COD` hoặc `SEPAY_VIETQR`.
     - Sau khi `POST /api/orders` thành công:
       - Làm mới giỏ hàng (`useCartStore().fetchCart()`).
       - Nếu `COD`: hiện xác nhận đơn + link xem chi tiết `/orders/${order.orderCode}?email=...`.
       - Nếu `SEPAY_VIETQR`: hiển thị mã QR (`order.sepayQr.qrImageUrl`), số tiền, nội dung chuyển khoản `order.orderCode` (kèm nút copy), bộ đếm thời gian và `setInterval` mỗi 3 giây gọi `GET /api/orders/${order.orderCode}/payment-status` — khi `paymentStatus === "PAID"` tự động chuyển UI sang trạng thái **Thanh toán thành công** và hiện nút tới `/orders/${order.orderCode}`.
   - `OrderTrackingClient.tsx`: Tra cứu theo `orderCode` (kèm form nhập `guestEmail` nếu đơn của khách vãng lai chưa login), hiển thị `OrderStatus`, `PaymentStatus`, danh sách `OrderItems` (phân biệt `STANDARD` vs `CUSTOM_3D` BOM) và thông tin giao hàng.
4. **`frontend/src/components/account/`**:
   - `AccountClient.tsx`: Nếu chưa đăng nhập hiện CTA mở `AuthModal`. Khi đã đăng nhập hiển thị 4 tab:
     - **Hồ sơ & Sổ địa chỉ**: CRUD địa chỉ gọi `/api/auth/addresses` (thêm, đặt mặc định, sửa, xóa) và cập nhật lại `hydrateAuth()`.
     - **Đơn hàng của tôi**: Gọi `GET /api/orders/my`, link tới `/orders/[code]`.
     - **Bản build 3D đã lưu**: Gọi `GET /api/customizer/configurations/my`, hiện `ShareCode`, giá `ComputedPrice`, nút mở `/studio-3d/${productSlug}?build=${shareCode}` và nút `Thêm vào giỏ`.
     - **Lịch hẹn Showroom**: Gọi `GET /api/bookings/my`, hiện `BookingCode`, trạng thái, `QrToken`, nút tới `/booking` hoặc xem lịch.
5. **Các App Router Pages (`frontend/src/app/`)**:
   - `frontend/src/app/products/page.tsx`
   - `frontend/src/app/products/[slug]/page.tsx`
   - `frontend/src/app/checkout/page.tsx`
   - `frontend/src/app/orders/[code]/page.tsx`
   - `frontend/src/app/account/page.tsx`

---

## 3. Ràng Buộc Kỹ Thuật Bắt Buộc

1. **Next.js 16.5 App Router & Suspense**:
   - Mọi client component dùng `useSearchParams()` (như `ProductsCatalogClient`, `OrderTrackingClient`) **phải được bọc trong `<Suspense>`** ở `page.tsx` để `npm.cmd run build` không lỗi prerender!
   - Với dynamic routes (`/products/[slug]`, `/orders/[code]`): đọc `params` theo chuẩn Next 16 (`params: Promise<{ slug: string }>` + `await params` trong Server Component hoặc `useParams()` trong Client Component).
2. **Thẩm mỹ đồng bộ**: Giữ nhất quán 100% bảng màu Obsidian `#0A0A0C` / Slate `#131317` / Vermilion `#D84A2E` / Chalk `#F4F1EB` / Titanium `#9E9A91` và typography GEARVN.
3. **Graceful Offline Handling**: Khi Backend chưa chạy hoặc trả lỗi, hiển thị thông báo rõ ràng + nút thử lại thay vì màn hình trắng / crash runtime.
4. **Kiểm chứng bắt buộc**:
   - `npx.cmd tsc --noEmit` PASS 0 lỗi.
   - `npm.cmd run build` PASS 0 lỗi.
   - Kiểm thử headless Chrome trên `next start` cho tất cả các route `/products`, `/products/gearvn-k75-pro`, `/checkout`, `/orders/GVN-TEST`, `/account` tại `1440x900` và `390x844` (0 lỗi JS/React hydration, 0 lỗi HTTP 5xx, 0 horizontal overflow, tắt server tạm sau khi test).

---

## 4. Tiêu Chí Nghiệm Thu

- [ ] `npx.cmd tsc --noEmit` & `npm.cmd run build` PASS 100% với đầy đủ 5 route mới.
- [ ] Bộ lọc `/products` parse được `specSchemaJson`, sync 2 chiều lên URL query, có Bottom-Sheet trên mobile `390px` và AI Advisor modal.
- [ ] `/products/[slug]` đổi ảnh/giá theo variant và có đủ 3 CTA chuẩn.
- [ ] `/checkout` hỗ trợ voucher, COD & SePay VietQR kèm polling `/payment-status`.
- [ ] `/orders/[code]` và `/account` đầy đủ tính năng tra cứu, CRUD sổ địa chỉ, lịch sử đơn, build 3D & lịch hẹn.
- [ ] Headless browser check PASS tại `1440x900` và `390x844` trên toàn bộ route mới; không sửa file ngoài `frontend/`.
