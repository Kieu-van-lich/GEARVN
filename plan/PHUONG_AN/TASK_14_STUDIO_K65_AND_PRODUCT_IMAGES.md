# ĐẶC TẢ KỸ THUẬT TASK #14 — SỬA LỖI STUDIO 3D (`K-65 HE`) & THAY TOÀN BỘ ẢNH SẢN PHẨM CHUẨN XÁC

- **Mục tiêu**: Xử lý triệt để cả 2 lỗi điều hướng/mô hình Studio 3D và lỗi hình ảnh sản phẩm dùng nhầm ảnh tai nghe trên toàn hệ thống (Database `GearvnGearDb` + Seed C# + AI Service + Next.js Frontend + thư mục `frontend/public/images/products/`), đồng thời kiểm thử live trên trình duyệt thật.
- **Phụ thuộc**: Tasks #1–#13 (`DONE`).
- **Ràng buộc tuyệt đối**:
  - Giữ nguyên **GitHub Gate**: KHÔNG chạy `git push`, KHÔNG deploy đám mây.
  - Mọi script render ảnh tạm phải đặt ở thư mục scratch ngoài repo (tuyệt đối không để rác trong repo).
  - Sau khi kiểm chứng live, phải dừng sạch toàn bộ server tạm và xác nhận 3 cổng `5015`, `7860`, `3000` được giải phóng.

---

## 1. Phân Tích Nguyên Nhân Gốc Rễ (Root Causes)

### Vấn đề 1 — `/studio-3d/gearvn-k65-he` tải nhầm nội dung & mô hình của `gearvn-k75-pro`
1. Trong `GearvnDbSeeder.cs`:
   - `gearvn-k65-he` được đặt `IsCustomizable3D = true` và `Model3DType = "KEYBOARD_75"`, nhưng trong `SeedCustomizerCatalogAsync()` **chưa hề seed bất kỳ dòng nào** trong `CUSTOM_COMPONENT_GROUPS` / `CUSTOM_COMPONENTS` cho `gearvn-k65-he` (và `gearvn-m2-ergo` cũng bị đặt `IsCustomizable3D = true` dù không có dữ liệu 3D).
2. Khi Frontend gọi `GET /api/customizer/gearvn-k65-he`, `CustomizerService.LoadCustomizableProductAsync()` kiểm tra `product.CustomComponentGroups.Count == 0` -> trả về **`404 Not Found`**.
3. `Studio3DClient.tsx` bắt lỗi `404` và gọi `getOfflineCatalog("gearvn-k65-he")`, hàm này lại **fallback im lặng về `OFFLINE_CUSTOMIZER_CATALOGS["gearvn-k75-pro"]`**, khiến trang `/studio-3d/gearvn-k65-he` biến hoàn toàn thành `GEARVN K-75 CNC Custom`!

### Vấn đề 2 — Sản phẩm ngoài tai nghe bị hiển thị nhầm ảnh tai nghe `ARC-01`
1. `GearvnDbSeeder.cs` trỏ các sản phẩm phím/chuột/pad/giá đỡ về `/images/products/*.webp`, nhưng thư mục `frontend/public/images/products/` **chưa từng được tạo** (chỉ có 5 ảnh tai nghe ARC-01 trong `frontend/public/assets/images/`).
2. `frontend/src/lib/format.ts` (`getFallbackProductImage`) chỉ chấp nhận `primaryImageUrl` bắt đầu bằng `http://`, `https://`, hoặc **`/assets/`** — **bỏ qua mọi đường dẫn `/images/...`** từ API và ép rơi về `/assets/images/gallery-*.jpg` (toàn là ảnh tai nghe ARC-01!).
3. Ngoài ra `gearvn-arc-studio` (tai nghe planar đóng) đang trỏ nhầm sang `/assets/images/gallery-case.jpg`, và `gearvn-k65-he` thiếu ảnh riêng cho biến thể Frost Titanium (`GVN-K65-FRS`).

---

## 2. Yêu Cầu Sửa Lỗi Chi Tiết

### Phần A — Sửa triệt để Studio 3D & ERD Consistency (`K-65 HE` 65% & `M2 Ergo`)

1. **`backend/Gearvn.Infrastructure/Data/GearvnDbSeeder.cs`**:
   - Cập nhật định nghĩa sản phẩm:
     - `gearvn-k65-he`: `IsCustomizable3D = true`, **`Model3DType = "KEYBOARD_65"`**.
     - `gearvn-m2-ergo`: **`IsCustomizable3D = false`**, **`Model3DType = "NONE"`** (chỉ hỗ trợ đặt lịch thử Showroom `IsExperienceable = true`, không mở Studio 3D).
   - Trong `SeedProductsAsync`: Khi `bySlug.TryGetValue(item.Slug, out var existingProduct)` đã tồn tại trong DB live (`GearvnGearDb`), đồng bộ lại các trường `IsCustomizable3D`, `Model3DType`, `Model3DUrl` theo `definitions` để bản seed/chạy F5 tự động sửa luôn dữ liệu cũ trong SQL Server.
   - Trong `SeedCustomizerCatalogAsync`: Seed đầy đủ **6 nhóm linh kiện riêng biệt cho `gearvn-k65-he`** (`CUSTOM_COMPONENT_GROUPS` & `CUSTOM_COMPONENTS`) đúng chuẩn ERD và spec 65% Hall Effect:
     - `caseFinish` (`"01. Vỏ Case Nhôm CNC 65% Top-Mount"`, `SINGLE`, required):
       - `k65-case-stealth` ("Stealth Carbon Đen Nhám", `0`, stock `18`, `#1A1B1F`, `{"metalness":0.84,"roughness":0.30,"underglowHex":"#EA5A3D"}`)
       - `k65-case-frost` ("Frost Titanium Bạc Xước", `200_000`, stock `10`, `#9EA2A8`, `{"metalness":0.90,"roughness":0.26,"underglowHex":"#4D82B8"}`)
       - `k65-case-vermilion` ("Signal Vermilion Esports", `350_000`, stock `6`, `#8C2819`, `{"metalness":0.82,"roughness":0.28,"underglowHex":"#EA5A3D"}`)
     - `plate` (`"02. Tấm Định Vị Từ Tính (Plate)"`, `SINGLE`, required):
       - `k65-plate-alu` ("Nhôm Anodized CNC (Mặc định Top-Mount)", `0`, stock `24`, `#26282E`, `{"metalness":0.86,"roughness":0.28}`, `"clack"`)
       - `k65-plate-cf` ("Carbon Fiber 1.5mm Siêu Cứng 8K", `290_000`, stock `15`, `#141518`, `{"metalness":0.35,"roughness":0.38}`, `"clack"`)
       - `k65-plate-fr4` ("FR4 Vàng Đen Giảm Chấn", `180_000`, stock `19`, `#1E2024`, `{"metalness":0.22,"roughness":0.52}`, `"creamy"`)
     - `switchType` (`"03. Bộ 68 Switch Nam Châm Hall Effect"`, `SINGLE`, required):
       - `k65-sw-jade` ("Gateron Magnetic Jade Pro (0.1mm Rapid Trigger)", `0`, stock `26`, `#7DA88B`, `{"stemHex":"#5D9C76"}`, `"clack"`)
       - `k65-sw-lekker` ("Lekker L45 Tuyến Tính Siêu Nhẹ", `190_000`, stock `20`, `#D84A2E`, `{"stemHex":"#EA5A3D"}`, `"creamy"`)
       - `k65-sw-amber` ("Raptor HE Hall Effect Đậm Âm", `250_000`, stock `14`, `#C89B6E`, `{"stemHex":"#C89B6E"}`, `"thock"`)
     - `keycapAlpha` (`"04. Keycap PBT Gaming 65%"`, `SINGLE`, required):
       - `k65-kc-carbon` ("PBT Smoked Carbon Đen Khói", `0`, stock `25`, `#25272D`, `{"material":"PBT Double-shot"}`)
       - `k65-kc-chalk` ("PBT Chalk Xám Trắng Tương Phản", `220_000`, stock `17`, `#DEDAD0`, `{"material":"PBT Double-shot"}`)
       - `k65-kc-cobalt` ("PBT Cobalt Esports", `260_000`, stock `12`, `#2C4363`, `{"material":"PBT Double-shot"}`)
     - `keycapAccent` (`"05. Cụm Phím Điều Hướng & Esc HE"`, `SINGLE`, required):
       - `k65-ac-vermilion` ("Đỏ Chu Sa Signal Vermilion", `0`, stock `30`, `#EA5A3D`, `{"material":"PBT Accent"}`)
       - `k65-ac-cobalt` ("Xanh Cobalt Ice", `90_000`, stock `20`, `#4D82B8`, `{"material":"PBT Accent"}`)
       - `k65-ac-gold` ("Vàng Champagne CNC", `180_000`, stock `11`, `#C89B6E`, `{"material":"CNC Aluminum Artisan"}`)
     - `services` (`"06. Hiệu Chuẩn Rapid Trigger & Khắc Tên"`, `MULTI`, optional):
       - `k65-srv-calib` ("Cân chỉnh Deadzone 0.1mm + Lube Stabilizer", `190_000`, stock `999`, `#C89B6E`, `{"service":true}`)
       - `k65-srv-engrave` ("Khắc Laser Tên Tuyển Thủ mặt đáy", `180_000`, stock `999`, `#D84A2E`, `{"service":true,"supportsText":true}`)

2. **`backend/Gearvn.Infrastructure/Services/Customizer/CustomizerService.cs`**:
   - Bổ sung `"gearvn-k65-he" => "K65"` vào `GenerateUniqueShareCodeAsync()`.

3. **`backend/Gearvn.Tests/CatalogAndAiAdvisorTests.cs` & `backend/Gearvn.Tests/CustomizerTests.cs`**:
   - Cập nhật assertion `/api/products?customizable3d=true` từ `5` thành `4` (4 sản phẩm có đủ Studio 3D catalog: `gearvn-k75-pro`, `gearvn-k65-he`, `gearvn-arc-01`, `gearvn-m1-pro`).
   - Bổ sung `"gearvn-k65-he"` vào test `GetCatalog_ReturnsActiveGroupsFor3DProducts_And404ForUnsupportedOrMissing`, đồng thời xác nhận `gearvn-k65-he` trả `Model3DType == "KEYBOARD_65"` với mã linh kiện `k65-*`, còn `gearvn-m2-ergo` trả `404`.

4. **`ai-service/app/recommender.py`**:
   - Đặt `has_seeded_customizer=True` cho `gearvn-k65-he` và thêm `suggestedCustomBuild` hợp lệ dùng bộ mã `k65-*` của `gearvn-k65-he`.

5. **`frontend/src/components/studio/Studio3DCanvas.tsx`**:
   - Bổ sung mô hình 3D riêng **`Keyboard65StudioModel`** cho `modelType === "KEYBOARD_65"`:
     - Dựng hình **layout 65% thu gọn đúng 5 hàng phím** (tuyệt đối **KHÔNG có hàng F1–F12** và **KHÔNG có núm xoay**, cụm điều hướng sát mép phải, cổng USB-C góc trái trên), khung nhôm vát CNC Top-Mount sắc nét, dải LED hắt sáng mặt trước + stem switch Hall Effect lộ rõ khi kéo thanh **Exploded CAD**, phản ứng PBR `lerp` mượt theo các lựa chọn `caseFinish`, `plate`, `switchType`, `keycapAlpha`, `keycapAccent`, và click phát âm thanh Test Sound.

6. **`frontend/src/components/studio/offline-catalog.ts` & `Studio3DClient.tsx`**:
   - Thêm `gearvn-k65-he` (`K-65 HE 65%`, `"Phím Từ Tính 8K"`) vào `FLAGSHIP_STUDIO_TABS`, `OFFLINE_CUSTOMIZER_CATALOGS`, và `CURATED_AI_FALLBACKS`.
   - Thêm `findOfflineCatalog(slug): CustomizerCatalogDto | null` và **loại bỏ hành vi fallback ngầm sang `gearvn-k75-pro`** cho slug lạ/không hỗ trợ 3D.
   - Trong `Studio3DClient.tsx`: nếu Backend trả `404` hoặc `findOfflineCatalog(slug)` trả `null`, hiển thị khung trạng thái rõ ràng `"Sản phẩm này không hỗ trợ Tùy chỉnh 3D"` kèm nút quay lại `/products/${slug}` và các nút chuyển nhanh tới 4 mẫu Studio 3D được hỗ trợ. Hỗ trợ đầy đủ `KEYBOARD_65` trong Sound Test & AI Suggest Build.

---

### Phần B — Thay Toàn Bộ Ảnh Sản Phẩm Đúng Chủng Loại (`frontend/public/images/products/*.jpg`)

1. **Tạo thư mục `d:\Learning\C#\GEARVN\frontend\public\images\products\` chứa đủ 13 ảnh `.jpg` đồng bộ phong cách Dark Obsidian `#0A0A0C`**:
   - **3 ảnh Studio Photography đã tạo sẵn** — copy nguyên trạng vào thư mục đích:
     1. `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\k75_pro_ewhite_1796313682549.jpg` -> `d:\Learning\C#\GEARVN\frontend\public\images\products\k75-pro-ewhite.jpg`
     2. `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\k75_pro_titanium_1796313679249.jpg` -> `d:\Learning\C#\GEARVN\frontend\public\images\products\k75-pro-titanium.jpg`
     3. `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\k65_he_frost_1796313682064.jpg` -> `d:\Learning\C#\GEARVN\frontend\public\images\products\k65-he-frost.jpg`
   - **10 ảnh Studio 3D PBR độ phân giải cao (`1200x900`, `.jpg`)** — tạo bằng script WebGL Three.js + Headless Chrome đặt tạm ngoài repo (dùng `RoomEnvironment` PMREM + `ACESFilmicToneMapping` + chiếu sáng rim architectural 3 điểm trên nền `#0A0A0C` + sàn phản chiếu nhẹ):
     4. `k75-pro-obsidian.jpg`: Render từ `/models/k75-keyboard.glb` (khung đen Obsidian Anodized + keycap than chì/trắng ấm + điểm nhấn đỏ chu sa Esc/Enter/Space + núm xoay).
     5. `k65-he-stealth.jpg`: Render mô hình 65% CNC Stealth Carbon Đen Nhám (5 hàng, không hàng F, không núm xoay, dây bện USB-C góc trái, LED đỏ chu sa hắt gầm, phím Esc đỏ).
     6. `m1-pro-carbon.jpg`: Render từ `/models/m1-mouse.glb` (chuột đối xứng Carbon đen mờ + con lăn nhôm đỏ chu sa).
     7. `m1-pro-chalk.jpg`: Render từ `/models/m1-mouse.glb` (chuột đối xứng Chalk Trắng Sứ + con lăn đỏ chu sa + nút hông đen).
     8. `m2-ergo-slate.jpg`: Render mô hình chuột công thái học bất đối xứng Palm-grip thân Xám Slate mờ + viền nhấn đồng Champagne.
     9. `arc-studio-closed.jpg`: Render tai nghe Planar **Closed-back** (cúp tai nhôm Graphite đặc khép kín, không lưới mở, đệm da đen dày + cần micro boom rời + vòng nhấn đỏ chu sa).
     10. `pad-obsidian.jpg`: Render lót chuột vải dệt Obsidian XL (tấm phẳng bo góc góc nhìn 3/4 trên bàn tối, vân vải micro-weave mịn + viền khâu chìm chỉ mảnh, có độ dày 4mm Poron).
     11. `pad-glass-speed.jpg`: Render lót chuột kính cường lực Smoked Glass Speed (mặt kính xám khói bán phản chiếu, cạnh vát CNC 2.5D bắt sáng xanh cobalt nhẹ).
     12. `stand-monolith-cnc.jpg`: Render giá đỡ Laptop Monolith nhôm CNC nguyên khối (hình khối vát nghiêng kiến trúc màu Obsidian + đệm silicone).
     13. `stand-slim-fold.jpg`: Render giá đỡ Laptop gập gọn siêu mỏng nhôm xước Graphite cùng bản lề thép không gỉ mở góc nghiêng tinh gọn.
   - **Kiểm tra trực quan ảnh**: Worker phải mở kiểm tra (`read_file`) các ảnh vừa render để chắc chắn ảnh sáng rõ, đúng vật thể, không bị khung đen rỗng hoặc cắt góc trước khi đưa vào sử dụng.

2. **Cập nhật DB Seed (`backend/Gearvn.Infrastructure/Data/GearvnDbSeeder.cs`)**:
   - Cập nhật toàn bộ `imageDefs` trong `SeedVariantsAndImagesAsync()`:
     - `gearvn-k75-pro`: `/images/products/k75-pro-obsidian.jpg`, `k75-pro-titanium.jpg`, `k75-pro-ewhite.jpg`
     - `gearvn-k65-he`: `/images/products/k65-he-stealth.jpg` (`GVN-K65-STL`, primary) + `/images/products/k65-he-frost.jpg` (`GVN-K65-FRS`)
     - `gearvn-m1-pro`: `/images/products/m1-pro-carbon.jpg` (`GVN-M1P-CAR`, primary) + `/images/products/m1-pro-chalk.jpg` (`GVN-M1P-CHK`)
     - `gearvn-m2-ergo`: `/images/products/m2-ergo-slate.jpg`
     - `gearvn-arc-01`: giữ nguyên `/assets/images/gallery-profile.jpg`, `gallery-material.jpg`, `gallery-construction.jpg`, `lifestyle-editorial.jpg`, `gallery-case.jpg` (đây chính là ảnh tai nghe ARC-01 chuẩn).
     - `gearvn-arc-studio`: `/images/products/arc-studio-closed.jpg`
     - `gearvn-pad-obsidian`: `/images/products/pad-obsidian.jpg`
     - `gearvn-pad-speed`: `/images/products/pad-glass-speed.jpg`
     - `gearvn-stand-cnc`: `/images/products/stand-monolith-cnc.jpg`
     - `gearvn-stand-fold`: `/images/products/stand-slim-fold.jpg`
   - Quan trọng đối với DB `GearvnGearDb` đã tồn tại: Nếu các bản ghi `ProductImages` hiện có trong DB vẫn đang giữ đường dẫn `.webp` cũ hoặc ảnh sai (`/assets/images/gallery-case.jpg` ở `gearvn-arc-studio`), `GearvnDbSeeder` phải cập nhật/thay thế idempotent sang các URL `/images/products/*.jpg` mới!

3. **Cập nhật Frontend Image Helpers & Fallbacks**:
   - `frontend/src/lib/format.ts` (`getFallbackProductImage`): Cho phép `primaryImageUrl.startsWith("/images/")` (bên cạnh `http://`, `https://`, `/assets/`), và sửa fallback theo slug trỏ đúng sang `/images/products/*.jpg` (tuyệt đối không trả `/assets/images/gallery-*.jpg` cho phím, chuột, lót chuột, giá đỡ).
   - Cập nhật đường dẫn fallback tương ứng trong:
     - `frontend/src/components/home/HomeLanding.tsx`
     - `frontend/src/components/products/ProductDetailClient.tsx`
     - `frontend/src/components/booking/offline-showrooms.ts`

---

## 3. Tiêu Chuẩn Kiểm Chứng Live (Verification Gates)

1. `dotnet test --nologo` (`backend/`) -> **PASS 100%** (bao gồm test mới cho `gearvn-k65-he` & `gearvn-m2-ergo`).
2. `.venv\Scripts\python.exe -m unittest discover -s tests -v` (`ai-service/`) -> **PASS 100%**.
3. `npx.cmd tsc --noEmit` + `npm.cmd run build` (`frontend/`) -> **PASS 100%** (0 lỗi, build sạch toàn bộ routes).
4. **Kiểm chứng Live trên trình duyệt thật** (khởi chạy `dotnet run --project Gearvn.Api --launch-profile http` với `LocalDevLauncher__AutoOpenBrowser=false` để Backend `:5015` tự sync SQL Server `GearvnGearDb` + chạy cùng AI `:7860` & Frontend `:3000`):
   - `http://localhost:3000/products`: Toàn bộ 10 sản phẩm load ảnh HTTP `200`, `naturalWidth > 0`, đúng từng loại thiết bị (không còn dùng nhầm ảnh tai nghe).
   - `http://localhost:3000/products/gearvn-k65-he`: Hiển thị ảnh phím K-65 HE 65%, bấm "Tùy chỉnh 3D ngay" chuyển sang `/studio-3d/gearvn-k65-he`.
   - `http://localhost:3000/studio-3d/gearvn-k65-he`: Hiển thị đúng `GEARVN K-65 Hall Effect`, giá nền `3.490.000 ₫`, nhóm linh kiện `k65-*`, model 3D layout 65% không hàng F / không núm xoay, không fallback nhầm sang K-75 Pro.
   - `http://localhost:3000/studio-3d/gearvn-k75-pro`: Hiển thị đúng `GEARVN K-75 CNC Custom`, giá nền `4.290.000 ₫`, model GLB 75%.
   - `http://localhost:3000/products/gearvn-m2-ergo` & `http://localhost:3000/studio-3d/gearvn-m2-ergo`: Trang chi tiết ẩn nút "Tùy chỉnh 3D"; truy cập trực tiếp `/studio-3d/gearvn-m2-ergo` hiện thông báo không hỗ trợ 3D thay vì hiện nhầm K-75 Pro.
   - Chụp/kiểm tra không có lỗi console/hydration/4xx/5xx, sau đó **tắt sạch server** và xác nhận cả 3 cổng `5015`, `7860`, `3000` rảnh hoàn toàn.
