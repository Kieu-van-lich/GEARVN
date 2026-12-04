# ĐẶC TẢ KỸ THUẬT TASK #16 — ĐỒNG BỘ 66 ẢNH WEBP CHUẨN, DỌN DẸP PROJECT & HOÀN THIỆN FRONTEND TRƯỚC TEST/DEPLOY

- **Mục tiêu**:
  1. **Phần 1 — Quy hoạch & tối ưu đồng bộ toàn bộ 66 ảnh sản phẩm (gồm 61 ảnh mới anh Tris tạo + 5 ảnh `GEARVN ARC-01 Titanium`)** về cùng một cấu trúc chuẩn không dấu `frontend/public/images/products/<product-slug>/*.webp` dùng `sharp` (`quality: 90`, `maxWidth: 1600`), cập nhật đồng bộ DB `GearvnDbSeeder.cs` + SQL Server `GearvnGearDb` + toàn bộ code Frontend.
  2. **Phần 2 — Quét & dọn dẹp triệt để thư mục dự án cũ / file thừa** tại `d:\Learning\C#\GEARVN`: xóa `Headphone/`, `demo/`, `frontend/public/models/` (`.glb` thô đã bỏ), `frontend/public/assets/images/` (sau khi đã di cư ảnh `ARC-01` sang `products/gearvn-arc-01/`), các thư mục ảnh thô cũ tên tiếng Việt, các `.jpg` lẻ ngoài root `products/`, các SVG template Next.js thừa, và sắp xếp `ki_n_tr_c_deploy_d_n_mi_n_ph.md` vào `plan/`.
  3. **Phần 3 — Hoàn thiện & làm mượt giao diện Frontend trước giai đoạn Test & Deploy**: nâng cấp Gallery + Lightbox modal trên trang chi tiết sản phẩm (`/products/[slug]`), làm mới 4 ảnh Craft Gallery trên Trang chủ (`/`), chỉnh nhẹ phối màu mặc định K-75 / K-65 HE 3D cho ăn khớp hoàn toàn với ảnh chụp mới.
- **Phụ thuộc**: Task #15.
- **Ràng buộc tuyệt đối**:
  - Giữ nguyên **GitHub Gate**: KHÔNG chạy `git push`, KHÔNG chạy deploy đám mây.
  - Script Node/sharp chuyển đổi ảnh tạm phải đặt trong thư mục scratch ngoài repo (tuyệt đối không để script rác trong repo).
  - Bắt buộc kiểm chứng toàn bộ **66/66 file `.webp`** tồn tại, dung lượng hợp lệ (`> 10KB`) trước khi xóa thư mục PNG gốc và `frontend/public/assets/images/`.
  - Giữ lại `frontend/public/assets/favicon.svg` (vì `frontend/src/app/layout.tsx` đang gắn `icon: "/assets/favicon.svg"`).

---

## 1. Phần 1 — Di Cư & Tối Ưu Toàn Bộ 66 Ảnh Sang `frontend/public/images/products/<slug>/*.webp`

Sử dụng `sharp` (đã có sẵn tại `frontend/node_modules/sharp`) chuyển đổi qua script tạm ngoài repo (`fit: "inside"`, `width: 1600`, `withoutEnlargement: true`, `.webp({ quality: 90, effort: 5 })`) theo bảng ánh xạ 100% chính xác dưới đây:

1. **`gearvn-arc-01/`** *(nguồn từ `frontend/public/assets/images/`)*:
   - `gallery-profile.jpg` -> `01-profile.webp` (**Primary**, `GVN-ARC01-OBS`)
   - `gallery-material.jpg` -> `02-material.webp` (`GVN-ARC01-RAW`)
   - `gallery-construction.jpg` -> `03-construction.webp` (`GVN-ARC01-COB`)
   - `lifestyle-editorial.jpg` -> `04-lifestyle.webp` (`null`)
   - `gallery-case.jpg` -> `05-case.webp` (`GVN-ARC01-SAG`)

2. **`gearvn-k75-pro/`** *(nguồn từ `frontend/public/images/products/K-75 CNC Custom/`)*:
   - `Bàn phím obsidian điểm đỏ son-1.png` -> `01-obsidian.webp` (**Primary**, `GVN-K75-OBS`)
   - `Bàn phím trắng sứ trên đế travertine-2.png` -> `02-ewhite.webp` (`GVN-K75-EWH`)
   - `Bàn phím cơ titanium bạc trên travertine-6.png` -> `03-titanium.webp` (`GVN-K75-TIT`)
   - `Góc phải bàn phím Obsidian Vermilion-3.png` -> `04-detail-right.webp`
   - `Công tắc cơ học tháo rời-4.png` -> `05-switches.webp`
   - `K-75_ nội thất bàn phím trên đá phiến-5.png` -> `06-exploded-slate.webp`

3. **`gearvn-k65-he/`** *(nguồn từ `frontend/public/images/products/K-65 Hall Effect/`)*:
   - `k65-he-stealth.png` -> `01-stealth.webp` (**Primary**, `GVN-K65-STL`)
   - `k65-he-frost.png` -> `02-frost.webp` (`GVN-K65-FRS`)
   - `Cận cảnh góc phải Stealth Carbon-2.png` -> `03-detail-right.webp`
   - `Bàn phím Stealth Carbon dưới nắng ấm-3.png` -> `04-sunlight.webp`
   - `Giải phẫu switch Hall effect GEARVN-4.png` -> `05-switch-anatomy.webp`
   - `K-65 Hall Effect tháo rời-6.png` -> `06-exploded.webp`

4. **`gearvn-m1-pro/`** *(nguồn từ `frontend/public/images/products/GEARVN M1 Pro 8K/`)*:
   - `m1-pro-carbon.png` -> `01-carbon.webp` (**Primary**, `GVN-M1P-CAR`)
   - `m1-pro-chalk.png` -> `02-chalk.webp` (`GVN-M1P-CHK`)
   - `Cận cảnh mặt đáy chuột Carbon Vermilion-2.png` -> `03-bottom-macro.webp`
   - `Bộ phận chuột gaming carbon đỏ-4.png` -> `04-parts-carbon.webp`
   - `Cận cảnh cơ cấu cuộn đỏ son-5.png` -> `05-scroll-macro.webp`
   - `Linh kiện chuột không dây sắp đặt-6.png` -> `06-components-flatlay.webp`
   - `Mặt đáy chuột Carbon Vermilion-7.png` -> `07-bottom-view.webp`
   - `Cận cảnh bánh xe chuột đỏ-8.png` -> `08-wheel-closeup.webp`

5. **`gearvn-m2-ergo/`** *(nguồn từ `frontend/public/images/products/GEARVN M2 Ergo Pro/`)*:
   - `m2-ergo-slate.png` -> `01-slate.webp` (**Primary**, `GVN-M2E-SLT`)
   - `Bánh xe cuộn đồng trong ánh ấm-2.png` -> `02-copper-wheel.webp` (`GVN-M2E-SAG`)
   - `GEARVN M2 tháo rời trên đá phiến-3.png` -> `03-exploded-slate.webp`
   - `Chuột công thái học trong nắng ấm-4.png` -> `04-warm-sunlight.webp`
   - `Cận cảnh hông chuột GEARVN M2-5.png` -> `05-side-profile.webp`
   - `Chuột gaming công thái học tháo rời-6.png` -> `06-exploded-parts.webp`
   - `Cận cảnh nút hông chuột xám than-7.png` -> `07-side-buttons.webp`
   - `Chuột gaming GEARVN trong nắng chiều-8.png` -> `08-afternoon-sun.webp`

6. **`gearvn-arc-studio/`** *(nguồn từ `frontend/public/images/products/GEARVN Studio Planar Closed/`)*:
   - `Tai nghe planar graphite trên travertine-1.png` -> `01-travertine.webp` (**Primary**, `GVN-ARCST-GRF`)
   - `Tai nghe graphite trong hộp du lịch-2.png` -> `02-carry-case.webp`
   - `Màng loa planar hổ phách-3.png` -> `03-planar-driver.webp`
   - `Cận cảnh tai nghe graphite viền đồng-4.png` -> `04-copper-ring.webp`
   - `Nữ game thủ đeo tai nghe-5.png` -> `05-lifestyle.webp`
   - `Cận cảnh micro boom rời trên slate-6.png` -> `06-boom-mic.webp`
   - `Giải phẫu tai nghe planar graphite-7.png` -> `07-exploded.webp`

7. **`gearvn-pad-obsidian/`** *(nguồn từ `frontend/public/images/products/GEARVN Obsidian Control XL/`)*:
   - `Lót chuột Obsidian trên đá travertine-1.png` -> `01-travertine.webp` (**Primary**, `GVN-PADOBS-BLK`)
   - `Bộ đôi pad Obsidian và chuột M2-2.png` -> `02-pair-m2.webp` (`GVN-PADOBS-RED`)
   - `Kết cấu sợi dệt than chì-3.png` -> `03-weave-macro.webp`
   - `Obsidian Control XL lộ đế cao su-4.png` -> `04-poron-base.webp`
   - `Góc bo với đường chỉ đen-5.png` -> `05-stitching-corner.webp`

8. **`gearvn-pad-speed/`** *(nguồn từ `frontend/public/images/products/GEARVN Glass Speed/`)*:
   - `Góc kính khói trên đá travertine-1.png` -> `01-travertine-corner.webp` (**Primary**, `GVN-PADGLS-OBS`)
   - `Ánh sáng lướt trên kính graphite-2.png` -> `02-light-glide.webp` (`GVN-PADGLS-ALB`)
   - `Tấm lót chuột kính GEARVN trên travertine-3.png` -> `03-travertine-full.webp`
   - `Góc cạnh kính và silicone-4.png` -> `04-edge-silicone.webp`
   - `Chuột GEARVN trên kính khói-5.png` -> `05-with-mouse.webp`

9. **`gearvn-stand-cnc/`** *(nguồn từ `frontend/public/images/products/GEARVN Monolith CNC/`)*:
   - `Giá đỡ laptop sáu nấc-1.png` -> `01-six-level.webp` (**Primary**, `GVN-STDCNC-OBS`)
   - `Giá đỡ laptop nhôm gấp sáu nấc-2.png` -> `02-angle-view.webp` (`GVN-STDCNC-SLV`)
   - `Giá đỡ laptop nhôm gập sáu nấc-3.png` -> `03-side-fold.webp`
   - `Cận cảnh giá đỡ laptop nhôm gập-4.png` -> `04-hinge-macro.webp`
   - `Giá đỡ laptop nhôm gập sáu nấc-5.png` -> `05-profile.webp`
   - `Giá đỡ laptop nhôm gập gọn-6.png` -> `06-folded.webp`

10. **`gearvn-stand-fold/`** *(nguồn từ `frontend/public/images/products/GEARVN Slim Fold/`)*:
    - `Đế tản nhiệt gaming hai quạt-1.png` -> `01-dual-fan-hero.webp` (**Primary**, `GVN-STDFLD-GRF`)
    - `Laptop gaming trên đế tản nhiệt kép-2.png` -> `02-laptop-on-stand.webp`
    - `Đế tản nhiệt nâng năm nấc-3.png` -> `03-five-levels.webp`
    - `Đế tản nhiệt hai quạt gập phẳng-4.png` -> `04-folded-flat.webp`
    - `Cận cảnh lưới thép, quạt viền đồng-5.png` -> `05-mesh-fan-macro.webp`
    - `Linh kiện đế tản nhiệt hai quạt-6.png` -> `06-components-flatlay.webp`
    - `Cận cảnh núm quạt và cổng USB-C-7.png` -> `07-knob-usbc.webp`
    - `Laptop trên bàn dưới nắng cửa sổ-8.png` -> `08-lifestyle-desk.webp`
    - `Phần cứng trên đá travertine-9.png` -> `09-travertine-hardware.webp`
    - `Ray điều chỉnh trên bệ phẫu thuật-10.png` -> `10-adjust-rail.webp`

- **Cập nhật DB & Seeder (`backend/Gearvn.Infrastructure/Data/GearvnDbSeeder.cs`)**:
  - Cập nhật toàn bộ `imageDefs` trong `SeedVariantsAndImagesAsync` chứa đủ **66 đường dẫn `.webp`** trên với `AltText` tiếng Việt tự nhiên, `SortOrder`, `IsPrimary` chuẩn.
  - Ở DB đã tồn tại (`GearvnGearDb`): xóa idempotent mọi dòng `ProductImage` cũ thuộc 10 sản phẩm seeded mà URL **không nằm trong bộ 66 URL `.webp` mới** (xóa sạch đường dẫn `/assets/images/...` và `.jpg` cũ ở root `products/`) rồi seed bù toàn bộ 66 bản ghi mới.
- **Cập nhật toàn bộ tham chiếu Frontend**:
  - `frontend/src/lib/format.ts`: bỏ check `/assets/` (chỉ nhận `http://`, `https://`, `/images/`), trỏ toàn bộ fallback về `/images/products/<slug>/01-*.webp`.
  - `frontend/src/components/home/HomeLanding.tsx`, `frontend/src/components/products/ProductDetailClient.tsx`, `frontend/src/components/booking/offline-showrooms.ts`, `frontend/src/components/studio/offline-catalog.ts` (`model3DUrl: null` cho mọi item).

---

## 2. Phần 2 — Quét & Dọn Dẹp Cấu Trúc Project (`d:\Learning\C#\GEARVN`)

1. Xóa triệt để thư mục dự án cũ không còn dùng:
   - `d:\Learning\C#\GEARVN\Headphone\`
   - `d:\Learning\C#\GEARVN\demo\`
2. Xóa các tài sản thừa trong `frontend/public/`:
   - `frontend/public/models/` (`k75-keyboard.glb`, `m1-mouse.glb` — đã thay 100% bằng Pure Procedural Three.js).
   - `frontend/public/assets/images/` (toàn bộ ảnh `ARC-01` đã chuyển sang `frontend/public/images/products/gearvn-arc-01/*.webp`; **giữ lại** `frontend/public/assets/favicon.svg`).
   - 9 thư mục PNG thô tên tiếng Việt & 13 file `.jpg` cũ nằm trực tiếp trong `frontend/public/images/products/` (chỉ giữ lại 10 thư mục `<slug>` chứa 66 `.webp`).
   - Kiểm tra xem `file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg` trong `frontend/public/` không còn được tham chiếu trong `frontend/src/` rồi xóa sạch.
3. Di chuyển `d:\Learning\C#\GEARVN\ki_n_tr_c_deploy_d_n_mi_n_ph.md` vào `d:\Learning\C#\GEARVN\plan\ki_n_tr_c_deploy_d_n_mi_n_ph.md` để thư mục gốc gọn gàng đúng chuẩn (`backend/`, `frontend/`, `ai-service/`, `plan/`, `.gitignore`).

---

## 3. Phần 3 — Hoàn Thiện & Làm Mượt Giao Diện Frontend

1. **Nâng cấp Gallery & Lightbox trên `/products/[slug]` (`ProductDetailClient.tsx`)**:
   - Hỗ trợ nút **Prev / Next** chuyển ảnh ngay trên khung ảnh chính 4:3, hiển thị bộ đếm (`01 / 08`) và caption chú thích góc ảnh (`img.altText`).
   - Click vào ảnh chính mở **Lightbox Modal toàn màn hình** tối sang trọng (đóng bằng `Escape` hoặc nút `X`, chuyển ảnh bằng mũi tên bàn phím `ArrowLeft` / `ArrowRight` hoặc nút trái/phải).
   - Dải thumbnail 5–10 ảnh xếp gọn gàng mượt mà (`flex gap-2.5 overflow-x-auto pb-1` hoặc grid cuộn mượt), active highlight viền đỏ chu sa `#D84A2E`, giữ `0` tràn ngang trên mobile `390px`.
2. **Làm mới Trang chủ (`HomeLanding.tsx`) & Danh mục (`ProductsCatalogClient.tsx`)**:
   - `CRAFT_GALLERY` trên `/` sử dụng 4 ảnh nghệ thuật sắc nét từ bộ mới:
     - `gearvn-arc-01/02-material.webp` (Cận cảnh khung Titanium Grade-5 & da cừu)
     - `gearvn-k75-pro/06-exploded-slate.webp` (Nội thất K-75 tháo rời trên đá phiến)
     - `gearvn-m1-pro/06-components-flatlay.webp` (Sắp đặt linh kiện M1 Pro 8K)
     - `gearvn-arc-studio/05-lifestyle.webp` (Trải nghiệm âm thanh thực tế)
   - Tinh chỉnh hiệu ứng hover mượt mà (`transition-transform duration-500`), `loading="lazy"` cho thẻ ảnh danh mục dưới màn hình.
3. **Đồng bộ phối màu mặc định Studio 3D cho khớp ảnh mới**:
   - Đảm bảo `gearvn-k75-pro` mặc định chọn điểm nhấn đỏ chu sa (`kc-ac-vermilion` — khớp `01-obsidian.webp`) và tinh chỉnh `K65ProceduralModel.tsx` để ở cấu hình mặc định chỉ nút `Esc` + viền LED gầm mang sắc đỏ chu sa (khớp `01-stealth.webp`, tránh phím Space/mũi tên quá rực gây lệch tông với ảnh chụp thực tế).

---

## 4. Phần 4 — Kiểm Chứng Toàn Diện (Trước Giai Đoạn Test & Deploy)

1. `dotnet test --nologo` (`backend/`) -> **PASS 100%** (bao gồm cập nhật assertion `DatabaseModelAndSeederTests.cs` nếu cần với `Assert.Equal(66, await db.ProductImages.CountAsync())` hoặc `>= 66`).
2. `.venv\Scripts\python.exe -m unittest discover -s tests -v` (`ai-service/`) -> **PASS 100%**.
3. `npx.cmd tsc --noEmit` + `npm.cmd run build` (`frontend/`) -> **PASS 100%**.
4. Chạy live full-stack (`dotnet run --project Gearvn.Api --launch-profile http` với `LocalDevLauncher__AutoOpenBrowser=false`) và kiểm tra thực tế bằng Chrome CDP ở `1440x900` & `390x844`:
   - Kiểm tra cấu trúc root (`Get-ChildItem d:\Learning\C#\GEARVN`) sạch sẽ không còn `Headphone`, `demo`, hay `.glb`.
   - Kiểm tra `/` (`HeroShowcase3D` + `CRAFT_GALLERY`), `/products` (10 sản phẩm đều nạp ảnh `.webp` HTTP 200, `naturalWidth > 0`), `/products/gearvn-k75-pro`, `/products/gearvn-m1-pro`, `/products/gearvn-arc-01`, `/products/gearvn-arc-studio`, `/studio-3d/gearvn-k75-pro`, `/studio-3d/gearvn-k65-he` (mở Lightbox, bấm Next ảnh, kiểm tra 0 tràn ngang, 0 lỗi console/HTTP `>= 400`).
   - Đo tổng dung lượng thư mục `frontend/public/images/products/` sau tối ưu WebP để báo cáo.
   - Tắt sạch server tạm (`ALL_PORTS_FREE: 5015, 7860, 3000`) và giữ nguyên GitHub Gate (KHÔNG `git push`, KHÔNG deploy).
