# GEARVN Atelier — Bảng Theo Dõi Thiết Kế Lại Frontend (Theo `Prompt.md`)

Ngày hoàn tất kiểm thử & bàn giao: 2026-12-16
Repo commit gốc: `727d50cc69a9f45ca6f9a235fc1635f3e6ffd29b` (`main`, chưa commit/chưa push/chưa deploy)
Tài liệu đính kèm `GEARVN-UI-UX.html`: Không tồn tại trong workspace — triển khai trực tiếp theo toàn bộ đặc tả trong `Prompt.md`.

## 1. Stack kỹ thuật thực tế & môi trường kiểm thử

- **Framework & Router**: Next.js `16.5.0` (App Router, Turbopack), React `19.3.1`, TypeScript `5`.
- **Styling**: Tailwind CSS `4.3.3` (`@tailwindcss/postcss`, `@import "tailwindcss"` trong `src/app/globals.css`).
- **State**: Zustand `5.1.0` (`auth-store.ts`, `cart-store.ts`, `cold-start-store.ts`).
- **3D & Audio**: Three.js `0.182.0`, `@react-three/fiber` `9.8.2`, `@react-three/drei` `10.7.9`, Web Audio API (`sound-engine.ts`).
- **Unit test runner**: Node `v24.21.0` built-in `node --test` (`npm test` -> `node --import ./tests/ts-alias-loader.mjs --test tests/frontend-core.test.mts`, 0 dependency ngoài).
- **Lưu ý môi trường local (cần nêu rõ khi bàn giao)**: Host Windows thiếu `C:\Program Files\dotnet\host\fxr` (`hostfxr.dll`), nên không thể chạy trực tiếp tiến trình ASP.NET Core `dotnet run`. Toàn bộ kiểm thử trình duyệt & chụp ảnh AFTER được chạy trên bản production Next.js (`next build` + `next start --port 3000`) kết hợp Local API Mirror (`http://localhost:5015`) sao chép trung thực dữ liệu seed `GearvnDbSeeder.cs` và hành vi tìm kiếm phân biệt dấu của `CatalogService.cs`. Chưa chạy E2E trực tiếp với ASP.NET Core live process hoặc môi trường production.

## 2. Toàn bộ lỗi Baseline đã xử lý dứt điểm

1. **Tìm kiếm không dấu / `đ/d` / mã model (`ban phim` == `bàn phím`, `K75` == `K-75`)**: Đã triển khai `src/lib/search-normalize.ts` (`normalizeViSearch`, `compactCodeSearch`, `matchesProductSearch`, `fetchCatalogWithSmartSearch`) dùng chung cho cả `ProductsCatalogClient` và `QuickSearchModal`. Đã xác minh trên trình duyệt: `"ban phim"` và `"bàn phím"` đều trả `"2 sản phẩm"`, `"K75"` và `"K-75"` đều trả `"1 sản phẩm"`.
2. **Deep link biến thể `?variant=` trên `/products/[slug]`**: Đã dùng `resolveVariantFromParam` hỗ trợ ID, `variantCode` và `sku`, đồng bộ lại URL khi người dùng đổi màu. Đã xác minh `/products/gearvn-k75-pro?variant=k75-titanium` mở đúng `Raw Titanium Silver`, ảnh `03-titanium.webp`, giá `1.147.500 ₫`, `SKU: GVN-K75-TIT`.
3. **Ngăn giỏ hàng (`CartDrawer`) chuẩn A11y + ảnh đúng màu + chống gửi trùng**: Đã thêm `useDialogFocusTrap` (giữ `Tab`/`Shift+Tab`, đóng bằng `Escape`, trả focus về nút giỏ hàng, `inert` nền `#atelier-app-shell`, khóa cuộn), hiển thị ảnh theo biến thể/cấu hình, trạng thái `"Đang thêm sản phẩm vào giỏ…"` và dedup/reconcile trong `cart-store.ts`.
4. **Loại bỏ hoàn toàn nhắc tới hạ tầng "Render"**: `ColdStartBanner.tsx` đổi sang thông báo chờ kết nối thân thiện tiếng Việt; quét toàn bộ `frontend/src` xác nhận 0 chuỗi `Render` / `render.com`.
5. **Chuẩn hóa nhãn `"Giá kit"` và bỏ lặp giá**: Chỉ sản phẩm kit bàn phím (`isKitProduct`) mới hiển thị `"Giá kit"`; tai nghe `ARC-01 Titanium` và chuột `M1 Pro 8K` không còn nhãn kit sai; trang chi tiết chỉ hiển thị 1 khối giá rõ ràng.
6. **Hero 2D-first & thẩm mỹ nhất quán**: Bỏ `.editorial-grid-bg` và chữ chìm `"GEARVN"`; Hero mở bằng ảnh thật sắc nét (LCP `608ms`, CLS `0`), có nút `"Xoay 3D"` bật WebGL theo yêu cầu; giữ nhịp tối (Hero, Studio 3D) – sáng ấm `#F6F5F2`/`#FFFFFF` (Danh mục, Chi tiết, Giỏ hàng, Thanh toán, Đơn hàng, Đặt lịch, Tài khoản, Chính sách).
7. **Studio 3D gom bước + ghim tổng giá & CTA + fallback 2D thật khi tắt WebGL**:
   - Gom 7 nhóm K-75 thành 5 bước có thu gọn + tóm tắt cấu hình từng bước;
   - Khối tổng tiền, trạng thái hợp lệ/tồn kho và nút `"Thêm cấu hình vào giỏ"` luôn ghim gọn trong khung `1440x900` desktop và thanh đáy safe-area trên mobile;
   - Kiểm thử trên Chrome tắt WebGL thật (`--disable-webgl --disable-webgl2 --disable-gpu`): hiển thị gallery 2D cập nhật đúng ảnh màu vỏ (`case-titanium` -> `03-titanium.webp`), ẩn hoàn toàn thanh góc máy 3D và thanh trượt tách lớp giả, hiển thị nút `"Thử lại 3D"` và vẫn cho chọn linh kiện / tính BOM / thêm vào giỏ;
   - Đổi toàn bộ nhãn sang tiếng Việt tự nhiên (`Xem cấu tạo`, `Tách lớp cấu tạo`, `Nghe thử âm gõ`, `Tư vấn cấu hình`, `Thêm cấu hình vào giỏ`).
8. **Độ tương phản WCAG 2.2 AA**: Dùng `#C7381E` (`5.23:1` trên trắng, `4.82:1` trên `#F6F5F2`, hover `#AE2E17` `6.38:1`) cho nút CTA/chữ trên nền sáng và `#F05A3E` (`5.16:1`) cho nhấn trên nền tối, giữ `#E3482B` cho viền/icon/active ring.
9. **Showroom `/booking`**: Thiết kế lại tông kiến trúc ấm với hero ảnh không gian thật; dùng `"Thử bàn phím"`, `"Thử chuột"`, `"Thử tai nghe"` làm nhãn chính và tên phòng (`Keyboard & Switch Lab`, ...) làm dòng phụ; bỏ hoàn toàn badge tiếng Anh `BLOCKED`/`FULL` sang `Tạm khóa` / `Đã kín chỗ` / `Sắp đầy` / `Còn chỗ`.
10. **Bổ sung đầy đủ tiện ích thiếu**: `QuickSearchModal` (Ctrl/Cmd+K), Mega-menu danh mục có ảnh, `QuickViewModal`, `CompareProductsModal` (so sánh tối đa 3 sản phẩm cùng danh mục với thông số thật), và trang `404` (`src/app/not-found.tsx`).

## 3. Bảng trạng thái hoàn tất toàn bộ Route, Modal, Drawer & Bề mặt UI

| Đường dẫn / Bề mặt | Trạng thái triển khai | Kết quả kiểm thử đã xác minh |
|---|---|---|
| `Header` + `MegaMenu` + `QuickSearchModal` | Hoàn tất | PASS — tìm `"ban phim"` trả 2 kết quả, Escape đóng modal, focus trap OK |
| `Footer` | Hoàn tất | PASS — giữ đủ 2 địa chỉ Showroom + 5 anchor `/policies#*`, thu gọn mobile |
| `/` (Trang chủ) | Hoàn tất | PASS — LCP `608ms`, CLS `0`, 0 tràn ngang trên 9 viewport, ảnh AFTER đã kiểm tra |
| `/products` + `QuickViewModal` + `CompareProductsModal` | Hoàn tất | PASS — tìm không dấu & `K75`/`K-75`, lọc + sắp xếp + Back giữ URL, LCP `320ms`, CLS `0` |
| `/products/[slug]` | Hoàn tất | PASS — `?variant=k75-titanium` & đổi màu đồng bộ ảnh/giá/SKU/URL, ghi chú ảnh minh họa M1 Pro Cobalt, LCP `468ms`, CLS `0.0777` |
| `/studio-3d` & `/studio-3d/[slug]` | Hoàn tất | PASS — WebGL hoạt động + tắt WebGL (`--disable-webgl`) fallback 2D đúng màu, chặn combo không tương thích (`case-pc` + `plate-brass`), lưu & tải lại `?build=BLD-F3E969`, LCP `628ms`, CLS `0.065` |
| `CartDrawer` & `cart-store.ts` | Hoàn tất | PASS — Tab trap, tăng/giảm số lượng, Escape đóng & trả focus nút giỏ hàng, ảnh đúng màu |
| `ColdStartBanner` | Hoàn tất | PASS — 0 chuỗi `Render` trong toàn bộ source và DOM thực tế |
| `/checkout` & `/orders/[code]` | Hoàn tất | PASS — báo lỗi inline 7 trường trống, tạo đơn `GVN-004AF2`, SePay VietQR Sandbox + simulate webhook -> `"Đã thanh toán"`, `/orders/GVN-004AF2` hiển thị đúng |
| `/booking` | Hoàn tất | PASS — `?product=gearvn-k75-pro` chọn sẵn `Thử bàn phím`, tạo vé QR `BK-876347`, đổi khung giờ sang `17:00` thành công |
| `/account` & `AuthModal` | Hoàn tất | PASS — nền sáng `#F6F5F2`, AuthModal focus trap, đăng nhập khách hàng hiển thị hồ sơ |
| `/policies` | Hoàn tất | PASS — giữ đủ 5 anchor `#shipping`, `#payment-support`, `#warranty`, `#returns`, `#privacy` |
| `not-found.tsx` (404) | Hoàn tất | PASS — route lạ trả giao diện 404 đồng bộ design system |
| `/admin/*` (4 routes) | Bảo toàn nguyên vẹn | PASS — nền tối `rgb(13, 13, 15)` và giao diện quản trị nguyên vẹn (có ảnh `admin_1440.png`) |

## 4. Kết quả lệnh kiểm tra bắt buộc (Tất cả EXIT=0)

- `npm test` (`node --import ./tests/ts-alias-loader.mjs --test tests/frontend-core.test.mts`): **7/7 PASS**
- `npx tsc --noEmit`: **0 lỗi**
- `npm run lint`: **0 lỗi** (28 cảnh báo `@next/next/no-img-element` sẵn có của dự án)
- `npm run build`: **0 lỗi** (biên dịch & prerender sạch toàn bộ 14 route)
- E2E trình duyệt Chrome CDP 10 kịch bản (trên `next start` production build): **10/10 PASS**, `0` console error, `0` uncaught exception
- Ma trận responsive 9 kích thước (`360`, `390`, `844x390` xoay ngang, `720x450` zoom 200%, `768`, `1024`, `1366`, `1440`, `1920`) × 5 route = 45 tổ hợp: **0 tràn ngang**

## 5. Bộ ảnh Before / After

- **Before (14 ảnh)**: `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\redesign_screenshots\before\`
- **After (16 ảnh)**: `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\redesign_screenshots\after\`
  - Đủ 7 màn hình × 2 khung (`1440x900` & `390x844`): `home`, `products`, `product_k75`, `studio_k75`, `cart`, `checkout`, `booking`
  - Thêm 2 ảnh xác minh: `studio_k75_2d_fallback_1440.png` (Chrome `--disable-webgl`) và `admin_1440.png` (hồi quy cổng quản trị tối)

## 6. Ghi chú nghiệp vụ & đề xuất Backend cho vòng sau (không sửa trong phạm vi này)

1. **Chính sách giá K-75 Raw Titanium Silver vs Studio 3D**:
   - Kit barebone sẵn có `GVN-K75-TIT` (`1.147.500 ₫`, `+75.000 ₫` so với Obsidian) và linh kiện Studio 3D `case-titanium` (`+450.000 ₫` trên nền `1.072.500 ₫`) hiện là 2 bảng giá độc lập trong DB (`GearvnDbSeeder.cs`). Frontend đã giải thích minh bạch sự khác nhau giữa "Bộ kit barebone đóng gói sẵn" và "Cấu hình tùy chọn lắp ráp Studio 3D". Cần chủ dự án quyết định có muốn đồng nhất mức phụ thu vỏ Titanium ở DB hay giữ tách riêng.
2. **Tìm kiếm không dấu phía Backend khi vượt quá 250 sản phẩm**:
   - Giải pháp hiện tại ở frontend (`fetchCatalogWithSmartSearch`) quét tối đa 5 trang × 50 sản phẩm (`250` sản phẩm) và khớp chuẩn hóa ở client, xử lý hoàn hảo cho danh mục hiện tại. Khi danh mục mở rộng vượt 250 sản phẩm, nên bổ sung cột chuẩn hóa không dấu + index tìm kiếm trong `CatalogService.cs` (PostgreSQL `unaccent` hoặc cột `search_text`).
3. **Ảnh màu riêng còn thiếu trong kho ảnh**:
   - Các tùy chọn `M1 Pro Nocturne Blue (m1-cobalt)`, `K-75 Polycarbonate (case-pc)`, `K-75 Cobalt (case-cobalt)`, `ARC-01 Carbon/Sage` và `K-65 Vermilion` chưa có ảnh render màu riêng trong `public/images/products/`. Frontend hiện tự động hiển thị dòng chú thích `"Ảnh minh họa · Màu đang chọn: ..."`. Đề xuất bổ sung ảnh render đúng màu khi có tài nguyên thiết kế.
4. **Môi trường .NET trên máy local**:
   - Cài đặt/khôi phục .NET 8/9 runtime (`C:\Program Files\dotnet\host\fxr`) để chạy thêm một lượt smoke test kết nối trực tiếp vào ASP.NET Core live backend trước khi commit & deploy.

## 7. Cập nhật Khôi phục Chọn lọc Header & Hero Banner nguyên bản (18/12/2026)

Theo phiên bản cập nhật của `Prompt.md` (483 dòng), đã khôi phục chính xác giao diện gốc từ Git `HEAD` (`727d50c`) cho **đúng 2 thành phần** là `Header` và `Hero Banner` trang chủ, đồng thời **giữ nguyên 100%** toàn bộ giao diện mới sau redesign ở tất cả các khu vực bên dưới Hero và mọi trang khác.

- **Tệp chỉnh sửa / tạo mới trong vòng khôi phục chọn lọc (4 tệp, 0 chỉnh sửa `globals.css`)**:
  - `frontend/src/components/layout/Header.tsx` — khôi phục nền `#0A0A0C/88`, logo `GEARVN [ATELIER]`, 4 mục điều hướng căn giữa (`Trang chủ`, `Sản phẩm`, `Studio 3D` kèm icon `Sparkles`, `Đặt lịch Showroom`, thêm `Admin` cho `STAFF`/`ADMIN`), gạch chân cam đỏ active, nút pill `Giỏ hàng` và `Đăng nhập`; vẫn bảo toàn `QuickSearchModal` qua `Ctrl/Cmd+K`, `Escape`, focus trap & trả focus.
  - `frontend/src/components/home/HeroOriginal.module.css` (mới, CSS Module scope riêng cho Hero) — khôi phục đúng Layer 2 lưới nền `64px × 64px` (`rgba(244,241,235,0.03)`) và Layer 3 chữ `GEARVN` khổng lồ (`22vw` / `18rem`, `pointer-events: none`) không rò rỉ sang section/trang khác.
  - `frontend/src/components/home/HeroShowcase3D.tsx` — khôi phục khung 3D WebGL gốc (`300/380/440px`, ambient accent halo, `Vuốt để xoay 360°`, nhãn màu dưới phải), tích hợp dọn context probe + lắng nghe `webglcontextlost` + fallback ảnh 2D đúng màu từ `variant-media.ts` (ẩn hướng dẫn xoay 3D khi tắt/lỗi WebGL).
  - `frontend/src/components/home/HomeLanding.tsx` (chỉ chỉnh Band 1 Hero; giữ nguyên 100% Bands 2–7) — khôi phục đúng 6 layer gốc, pill Product Switcher (`K-75`, `ARC-01`, `M1 Pro`), Eyebrow/Headline/Description gốc từng mẫu, thẻ Giá & Chọn màu động từ API thật (chỉ gắn `"Giá kit từ"` cho K-75, `"Giá phiên bản"` cho ARC-01 & M1 Pro), 2 nút CTA pill gốc (`Tùy chỉnh K-75` + `Đặt lịch thử`).
- **Kết quả kiểm chứng**:
  - `npm test`: **7/7 PASS** | `npx tsc --noEmit`: **0 lỗi** | `npm run lint`: **0 lỗi** | `npm run build`: **0 lỗi (14/14 route)**
  - E2E trình duyệt (`RESTORE_VERIFY_ALL_PASS=true`): 14/14 tiêu chí Mục 10 PASS, 7 độ phân giải (`360, 390, 768, 1024, 1366, 1440, 1920`) × 2 tuyến = **0px tràn ngang**, **0 console error**, **0 uncaught exception**.
  - Bộ ảnh đối chiếu (10 ảnh) lưu tại `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\restore_header_hero\`.
