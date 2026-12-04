# TASK #21 — Sửa Toàn Diện QA/UI/UX (P1, P2, P3) & Kiểm Thử Trước Phát Hành (Local/Staging — CHỜ DUYỆT TRƯỚC KHI DEPLOY)

- **Ngày giao**: `2026-12-04`
- **Người thực thi**: `[Worker]` (`a482f5d3-7649-4051-ab12-9ff8f4bc4aa9`)
- **CỔNG TRIỂN KHAI (BẮT BUỘC)**: **CHỈ thực hiện và kiểm thử trong môi trường phát triển cục bộ (`localhost:3000` / `:5015` / `:7860`). TUYỆT ĐỐI KHÔNG `git push`, KHÔNG deploy Vercel/Render/Somee cho đến khi chủ dự án duyệt báo cáo nghiệm thu!**

---

## Nhóm 1 — P1: Voucher Không Tính Lại Khi Thay Đổi Giỏ Hàng (Ưu Tiên Số 1)

### Nguyên nhân đã khoanh vùng
1. [`CheckoutClient.tsx`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/checkout/CheckoutClient.tsx): `appliedVoucher` chỉ gọi `/api/vouchers/validate` khi bấm nút áp mã; không có `useEffect` tự tính lại khi `cart.subtotal` đổi qua `CartDrawer` (tăng/giảm/xóa), và không có request sequence guard / `AbortController` chống response cũ ghi đè response mới khi bấm nhanh.
2. [`VoucherService.cs`](file:///d:/Learning/C%23/GEARVN/backend/Gearvn.Infrastructure/Services/Commerce/VoucherService.cs) (dòng 73, 90): dùng `{amount:N0}₫` theo `InvariantCulture` của Linux (ra `261,250₫`), lệch với `formatVnd()` của Frontend (`261.250 ₫`).

### Yêu cầu sửa & nghiệm thu
- Trong `VoucherService.cs`: định dạng toàn bộ số tiền trong message bằng `CultureInfo.GetCultureInfo("vi-VN")` + khoảng trắng trước `₫` (ví dụ `261.250 ₫`, `500.000 ₫`).
- Trong `CheckoutClient.tsx`:
  - Lưu `activeVoucherCode` và tự động gọi lại `POST /api/vouchers/validate` với `subtotal` mới mỗi khi `subtotal` thay đổi (kèm `requestSeqRef` + `AbortController` để phản hồi cũ bị hủy/bỏ qua, tuyệt đối không ghi đè kết quả mới).
  - Xử lý đầy đủ: tăng số lượng, giảm số lượng, xóa sản phẩm, giỏ về `0` (gỡ mã), giỏ giảm xuống dưới `MinOrderValue` (chuyển `discountAmount = 0` và hiện thông báo điều kiện tối thiểu đúng chuẩn tiếng Việt), và tôn trọng `MaxDiscount` (ví dụ `GEARVN10` giảm 10% tối đa `1.500.000 ₫`).
  - Đối chiếu bằng thực nghiệm trên local: số tiền hiển thị ở Checkout == số tiền khi tạo đơn COD == số tiền khi tạo đơn & QR SePay.
- **Kiểm thử hồi quy bắt buộc**:
  - Thêm xUnit test trong `backend/Gearvn.Tests/CommerceAndSepayTests.cs` kiểm tra đúng kịch bản K-75 custom `2.612.500 ₫` (qty 1 $\rightarrow$ giảm `261.250 ₫`, tổng `2.351.250 ₫`; qty 2 `5.225.000 ₫` $\rightarrow$ giảm `522.500 ₫`, tổng `4.702.500 ₫`; dưới min order $\rightarrow$ `0 ₫`; định dạng `vi-VN` có dấu chấm & khoảng trắng `₫`).
  - Chạy kiểm thử live trên Chrome cục bộ tái hiện đúng 5 bước QA (áp mã trước khi tăng số lượng vs áp mã sau khi tăng số lượng $\rightarrow$ ghi chính xác bảng tạm tính / mức giảm / tổng cuối trước và sau).

---

## Nhóm 2 — P2: Giữ Đúng Cấu Hình Từ Trang Sản Phẩm Đến Đặt Hàng / Đặt Lịch

1. **Chi tiết $\rightarrow$ Studio (`ProductDetailClient.tsx` & `Studio3DClient.tsx`)**:
   - Trên `ProductDetailClient.tsx`: nút `"Tùy chỉnh 3D ngay"` truyền thêm `?variant=${encodeURIComponent(activeVariant.variantCode)}` (ví dụ chọn Alabaster E-White `GVN-K75-EWH` $\rightarrow$ `/studio-3d/gearvn-k75-pro?variant=k75-ewhite`).
   - Trên `Studio3DClient.tsx`: đọc `variant` param và ánh xạ sang đúng linh kiện Studio tương ứng cho cả 4 sản phẩm (ví dụ `k75-ewhite` $\rightarrow$ `case-ewhite` + keycap tương xứng nếu có hoặc giữ vỏ `case-ewhite`; `k75-titanium` $\rightarrow$ `case-titanium`; `k75-obsidian` $\rightarrow$ `case-obsidian`; `k65-frost` $\rightarrow$ `k65-case-frost`; `k65-stealth` $\rightarrow$ `k65-case-stealth`; `m1-chalk` $\rightarrow$ `ms-s-chalk`; `m1-cobalt` $\rightarrow$ `ms-w-cobalt`; `raw-titanium` $\rightarrow$ `hp-m-raw`; `cobalt-nocturne` $\rightarrow$ `hp-m-carbon` + `hp-r-cobalt`; `sage-mineral` $\rightarrow$ `hp-m-sage`). Vào thẳng `/studio-3d/[slug]` không có `variant` vẫn giữ mặc định hợp lệ.
2. **Giá kit vs Giá build & Mobile Sticky Bar**:
   - Ghi rõ **`Giá kit từ {formatVnd(basePrice)}`** tại các điểm vào Studio (`ProductDetailClient.tsx`, thẻ sản phẩm hỗ trợ Studio 3D trong `ProductsCatalogClient.tsx` và `HomeLanding.tsx`, cùng header trong `Studio3DClient.tsx`) để khách hiểu vì sao build mặc định gồm switch + keycap cao hơn giá kit.
   - Trên mobile (`390×844`) trong `Studio3DClient.tsx`: bổ sung thanh tổng build cố định gọn gàng ở đáy màn hình (`lg:hidden`) cập nhật real-time khi khách đổi linh kiện, kèm nút hành động nhanh.
3. **Studio $\rightarrow$ Giỏ $\rightarrow$ Checkout $\rightarrow$ Tài khoản (`CartService.cs`, `OrderService.cs`, `CartDrawer.tsx`, `CheckoutClient.tsx`, `OrderTrackingClient.tsx`, `AccountClient.tsx`)**:
   - Kiểm tra & bổ sung vào `CartItemDto` và `OrderItemDto` thông tin cấu hình chi tiết đã lưu (từ `SavedConfiguration.ConfigSnapshotJson` / `OrderItem.ConfigSnapshotJson`: mã build `shareCode`, danh sách linh kiện dễ đọc theo nhóm: vỏ, plate, switch, keycap, khắc tên, phụ phí từng mục).
   - Trên `CartDrawer.tsx`: liên kết tên của dòng `CUSTOM_3D` mở đúng `/studio-3d/${item.productSlug}?build=${item.skuOrBuildCode}` (không trỏ nhầm sang trang sản phẩm chung); có nút **"Xem cấu hình"** mở chi tiết linh kiện & phân biệt rõ 2 build khác nhau của cùng mẫu.
   - Trên `CheckoutClient.tsx`, `OrderTrackingClient.tsx` và `AccountClient.tsx`: hiển thị mã build + nút **"Xem cấu hình"** chi tiết (thay vì chỉ hiện `"Custom 3D × 1"`).
4. **Studio $\rightarrow$ Đặt lịch (`BookingClient.tsx`)**:
   - Không đổ mã nội bộ (`plate-fr4`, `sw-cream`, `kc-a-graphite`, `case-ewhite`) vào ô ghi chú `setupNotes` hoặc hiển thị thô ở Bước 2 & Bước 4.
   - Ánh xạ mã linh kiện sang **tên tiếng Việt dễ đọc** (lấy từ catalog API `/api/customizer/{slug}` hoặc `OFFLINE_CUSTOMIZER_CATALOGS`), hiển thị trong khung riêng **"Cấu hình build sẽ chuẩn bị"**; giữ trống ô ghi chú cho yêu cầu riêng của khách.
   - Đảm bảo payload gửi lên `POST /api/bookings` vẫn truyền đủ `SavedConfigurationId` / chi tiết cấu hình (và xem trong `/admin/bookings` Prep Checklist kỹ thuật viên vẫn thấy đủ build để chuẩn bị!).

---

## Nhóm 3 — P2: Danh Mục, Đánh Giá & Biểu Mẫu

1. **Bộ lọc Mobile (`ProductsCatalogClient.tsx`)**:
   - Sửa lỗi mất bộ lọc khi bấm nhanh `"Bàn phím cơ"` rồi `"1tr – 3tr"` trên mạng chậm: dùng ref/state trung gian giữ tập query params mới nhất thay vì đọc `searchParams` cũ chưa commit, kết hợp `AbortController` / request sequence ID khi fetch `/api/products` để kết quả cũ không ghi đè kết quả mới.
   - Đồng bộ số đếm kết quả nhất quán giữa bên trong ngăn lọc và bên ngoài. Kiểm thử thực tế dưới điều kiện **mạng chậm (Slow 3G / network throttle)** trên mobile `390×844`: chọn `"Bàn phím cơ"` + `"1tr – 3tr"` $\rightarrow$ giữ đủ 2 điều kiện, còn đúng 1 `K-75`, số đếm khớp 100%.
2. **Đánh giá (`ProductDetailClient.tsx`)**:
   - Khi `reviewCount === 0`: **không** hiển thị điểm `5.0 ★`, chỉ hiện trạng thái `"Chưa có đánh giá nào"`. Khi `reviewCount > 0`: hiển thị điểm trung bình thực. (Rà soát cả `ProductsCatalogClient.tsx` & `FALLBACK_PRODUCTS` để không hiển thị điểm giả khi `reviewCount === 0`.)
3. **Trợ năng Checkout (`CheckoutClient.tsx`)**:
   - Liên kết `htmlFor` + `id` cho toàn bộ 6 ô bắt buộc (Họ tên, Số điện thoại, Tỉnh/Thành phố, Quận/Huyện, Phường/Xã, Số nhà/Đường) + Email khách + Ghi chú; gắn `autoComplete` chuẩn (`name`, `tel`, `address-level1`, `address-level2`, `address-level3`, `street-address`, `email`); thêm validation inline có `aria-invalid` + `aria-describedby` nối tới lỗi từng trường. Kiểm thử bằng bàn phím (`Tab`) và Accessibility Tree trên Chrome DevTools.
4. **Nhập địa chỉ nhiều cấp trên mobile**:
   - Tạo danh mục địa chỉ Việt Nam gọn nhẹ (`frontend/src/lib/vn-addresses.ts`: 63 tỉnh/thành + gợi ý quận/huyện, phường/xã phổ biến tại TP.HCM, Hà Nội, Đà Nẵng, Hải Phòng, Cần Thơ, Bình Dương, Đồng Nai...) để gợi ý nhanh trên mobile (`datalist` hoặc dropdown gợi ý), đồng thời **luôn cho phép nhập tay tự do** khi khách không tìm thấy.

---

## Nhóm 4 — P3: Giao Diện, Điều Hướng & Console

1. **Hero ARC-01 (`HeroShowcase3D.tsx`)**:
   - Tính lại khoảng cách/FOV camera theo kích thước khung thực tế (`useThree((s) => s.size)`) để trên mobile `390×844` lẫn desktop `1440×900`, tai nghe **ARC-01** không bị cắt mép trên/dưới ở góc nhìn đầu tiên; kiểm tra lại cả **K-75** và **M1 Pro** sau khi chỉnh.
2. **CTA "Tìm gear bằng AI" (`HomeLanding.tsx` & `ProductsCatalogClient.tsx`)**:
   - Bấm `"Tìm gear bằng AI"` trên trang chủ mở thẳng `AiGearAdvisorModal` ngay lập tức (không phải qua `/products` rồi bấm thêm lần nữa). Liên kết `"Xem toàn bộ 10+ thiết bị →"` vẫn dẫn đến `/products` bình thường.
3. **Đặt lịch mobile (`BookingClient.tsx`)**:
   - Bỏ `truncate` cắt tên thiết bị (`"GEARVN ARC-01 Tita..."`, `"GEARVN K-75 CNC C..."`) ở Bước 2; cho xuống dòng gọn (`leading-snug`) phân biệt rõ model & phiên bản, giữ viền/trạng thái chọn nổi bật.
4. **Ngày giờ & cử chỉ cảm ứng**:
   - Màn xác nhận lịch (`BookingClient.tsx` & `AccountClient.tsx`): hiển thị định dạng **`HH:mm, DD/MM/YYYY`** (ví dụ `09:30, 05/12/2026`).
   - Mobile Studio 3D (`Studio3DCanvas.tsx`): thay dòng `"Cuộn để zoom · Click mô hình để thử âm"` trên màn cảm ứng/mobile thành `"Kéo để xoay · Chụm 2 ngón để zoom · Chạm mô hình để thử âm"` (khớp đúng cử chỉ OrbitControls hỗ trợ).
5. **Console `THREE.Clock` deprecation**:
   - Xác định rõ cảnh báo đến từ `@react-three/fiber` (khi chạy với `three@0.183.x`) hay mã ứng dụng; xử lý đúng gốc (ví dụ kiểm tra bản `@react-three/fiber` tương thích hoặc hạ/chốt bản `three` tương thích không deprecation mà vẫn giữ sạch `@react-three/drei`, render, xoay 360°, Exploded CAD — kiểm chứng `0` cảnh báo `THREE.Clock` trên Chrome!).
6. **Console Google Sign-In (`AuthModal.tsx`)**:
   - Sửa dứt điểm cảnh báo `"google.accounts.id.initialize() is called multiple times"` khi đóng/mở modal hoặc đổi tab Đăng nhập $\leftrightarrow$ Đăng ký (khởi tạo GSI 1 lần duy nhất ở vòng đời app / không remount hoặc đổi `text` khiến `initialize()` bị gọi lặp). Kiểm chứng bằng cách mở/đóng hộp thoại và đổi tab 5 lần liên tiếp $\rightarrow$ `0` cảnh báo GSI.

---

## Nhóm 5 — Hoàn Thiện Trước Khi Phát Hành & Kiểm Thử Vai Trò (Local/Staging)

1. **Trang Chính Sách & Liên Hệ Hỗ Trợ Thanh Toán**:
   - Tạo trang `/policies` (hoặc `/chinh-sach`) với các mục neo `#shipping`, `#warranty`, `#returns`, `#privacy`, `#payment-support`, liên kết rõ ràng từ `Footer.tsx` và ngay màn hình `CheckoutClient.tsx` (khu vực hỗ trợ khi thanh toán gặp sự cố).
   - **Chỉ dùng thông tin đã xác nhận trong dự án** (miễn phí vận chuyển từ `1.000.000 ₫`, tiêu chuẩn `30.000 ₫`; COD & SePay VietQR; Showroom TP.HCM 142 Nguyễn Thị Minh Khai Q1 & Hà Nội 28 Lý Thường Kiệt Hoàn Kiếm, 09:30–21:00); đánh dấu rõ các thông tin còn thiếu để báo chủ dự án cung cấp (hotline chính thức, email CSKH chính thức, số tháng bảo hành từng nhóm, số ngày đổi trả).
2. **Luồng "Quên mật khẩu"**:
   - Xác nhận Backend chưa có endpoint reset password & chưa có SMTP/email provider; KHÔNG bịa tính năng giả. Liệt kê rõ các hạng mục cần triển khai để hoàn thiện khôi phục mật khẩu qua email trong báo cáo cuối.
3. **Kiểm thử E2E bằng dữ liệu thử trên Local Stack (`:5015`, `:7860`, `:3000`)**:
   - **QR SePay**: kiểm thử đủ 4 trạng thái: chờ thanh toán (`UNPAID`), đã nhận tiền (webhook hợp lệ $\rightarrow$ `PAID`/`CONFIRMED`), hết hạn / hủy đơn (`CANCELLED`), mở lại trang `/orders/[code]`. Ghi rõ trạng thái gửi email xác nhận (chưa tích hợp SMTP).
   - **Booking**: phát hành QR check-in, tra cứu bằng mã, đổi giờ (`reschedule`), hủy lịch (`cancel`).
   - **AI Advisor**: kiểm tra đầu ra thực từ Python TF-IDF service (`:7860`).
   - **RBAC đầy đủ**: kiểm thử cả **Khách vãng lai**, **CUSTOMER** (`customer@gearvn.vn`, xác nhận 403 ở `/admin` + `/account` hoạt động), **ADMIN** (`admin@gearvn.vn`) và **STAFF** (`staff@gearvn.vn`) — kiểm tra thực tế bên trong cả 4 trang `/admin`, `/admin/products`, `/admin/orders`, `/admin/bookings` (xem KPI, BOM 3D, Prep Checklist, block-slot)!

---

## Bằng Chứng Nghiệm Thu Bắt Buộc Worker Phải Bàn Giao

1. **Ảnh Trước / Sau** ở cả **`1440×900` (desktop)** và **`390×844` (mobile)** lưu vào `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\task21_*.png` (chụp **TRƯỚC** khi sửa ở các khu vực UI chính: Hero ARC-01 mobile/desktop, Booking mobile, Studio mobile, Checkout/Cart/Admin, và **SAU** khi sửa) — Worker tự xem lại từng ảnh qua `read_file`.
2. **Kết quả build / lint / test**:
   - `dotnet test --nologo d:\Learning\C#\GEARVN\backend\Gearvn.slnx` (100% PASS, kèm test hồi quy Voucher mới).
   - `ai-service`: `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` (4/4 PASS).
   - `frontend`: `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd run build` (Exit 0).
3. **Console Audit**: ghi rõ mọi cảnh báo console còn lại (kỳ vọng `0` `THREE.Clock`, `0` `google.accounts.id.initialize()`, `0` errors).
4. **Dọn sạch server local tạm** sau kiểm thử (`5015`, `7860`, `3000` FREE) và **KHÔNG `git push` / KHÔNG deploy** (giữ nguyên chờ duyệt!).
5. Báo cáo chi tiết từng mục theo đúng 3 trạng thái: `Đã sửa và kiểm thử`, `Chưa tái hiện`, hoặc `Còn chờ` kèm nguyên nhân, danh sách file đã sửa, bảng số tiền voucher trước/sau và danh sách thông tin chính sách/SMTP cần chủ dự án cung cấp.
