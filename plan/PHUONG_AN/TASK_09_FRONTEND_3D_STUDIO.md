# ĐẶC TẢ KỸ THUẬT TASK #9 — PHASE 3B FRONTEND: 3D CUSTOMIZER STUDIO (`/studio-3d/[slug]`)

- **Mục tiêu**: Xây dựng không gian tùy biến 3D thời gian thực (`/studio-3d/[slug]` + `/studio-3d`) tích hợp đầy đủ 3 dòng sản phẩm flagship (`gearvn-k75-pro`, `gearvn-arc-01`, `gearvn-m1-pro`), Web Audio API Sound Test, Exploded CAD View, tính giá Client 0ms + đối soát Backend BOM & tương thích linh kiện, lưu/chia sẻ mã `ShareCode`, và nút *Gợi ý Build bằng AI*.
- **Phụ thuộc**: Task #4 (Backend Customizer APIs), Task #7 (Frontend Foundation + `HeroShowcase3D`), Task #8 (E-Commerce & Cart Store).
- **Ràng buộc tuyệt đối**:
  - Chỉ dùng `npm.cmd` và `npx.cmd` trên Windows PowerShell.
  - Dynamic route `/studio-3d/[slug]/page.tsx` dùng `await params` và bọc client component dùng `useSearchParams()` trong `<Suspense>`.
  - Không bao giờ gửi chuỗi `data:` base64 hoặc URL > 500 ký tự vào `previewImageUrl` khi gọi `POST /api/customizer/configurations` (truyền `null` hoặc đường dẫn tĩnh `/assets/images/...`).

---

## 1. Bổ sung TypeScript Contracts (`frontend/src/lib/types.ts`)

Thêm đầy đủ các DTO khớp 100% với Backend Customizer API:
- `CustomComponentOptionDto`: `id`, `code`, `name`, `priceDelta`, `stockQty`, `swatchHex`, `pbrMaterialJson`, `soundProfile`, `compatibilityRulesJson`
- `CustomComponentGroupDto`: `id`, `groupKey`, `label`, `selectionType` (`"SINGLE" | "MULTI" | "TEXT_INPUT"`), `isRequired`, `sortOrder`, `options`
- `CustomizerCatalogDto`: `productId`, `productSlug`, `productName`, `basePrice`, `model3DType`, `model3DUrl`, `groups`
- `CalculatePriceRequest` (`{ productSlug, selectedComponentCodes, engravingText }`) & `CalculatePriceResponse`
- `SaveConfigurationRequest` (`{ productSlug, selectedComponentCodes, engravingText, previewImageUrl }`) & `SavedConfigurationDto`

---

## 2. Web Audio API Sound Test (`frontend/src/components/studio/sound-engine.ts`)

- Port bộ tổng hợp âm thanh switch từ `demo/demo-3d.js` sang TypeScript thuần (tự tạo `AudioContext` lazy theo tương tác người dùng, dọn tài nguyên hợp lệ).
- Hỗ trợ tối thiểu 4 profile: `thock`, `clack`, `creamy`, `silent` (kèm biến thiên pitch nhẹ mỗi lần nhấn để chân thực).
- Hỗ trợ phát thử âm thanh khi:
  - Người dùng bấm nút **Test Sound** hoặc chọn switch mới.
  - Người dùng click trực tiếp lên phím / vùng tương tác trong canvas 3D (khi chế độ Sound Test bật hoặc click switch).

---

## 3. Canvas 3D Chuyên sâu (`frontend/src/components/studio/Studio3DCanvas.tsx`)

- Render client-only (`next/dynamic` với `ssr: false`), bọc trong `CanvasErrorBoundary` và tối ưu hiệu năng bằng `IntersectionObserver` / `frameloop` gating.
- Hỗ trợ đầy đủ 3 model theo `model3DType` / `productSlug`:
  1. `KEYBOARD_75` (`gearvn-k75-pro`): nạp `/models/k75-keyboard.glb`.
  2. `HEADPHONE_ARC` (`gearvn-arc-01`): dựng/tái sử dụng model procedural Titanium ARC-01 chuẩn xác từ `HeroShowcase3D.tsx`.
  3. `MOUSE_PRO` (`gearvn-m1-pro`): nạp `/models/m1-mouse.glb`.
- **PBR Material & Color Lerp**: Đọc `swatchHex` và `pbrMaterialJson` (`metalness`, `roughness`, `opacity`, `transmission`, `clearcoat`...) từ các option đang chọn để cập nhật mượt mà màu/vật liệu trên từng cụm mesh tương ứng (`caseFinish`, `plate`, `keycapAlpha`, `keycapMod`, `keycapAccent`, `metalFinish`, `waveguideRing`, `earpadLeather`, `shellFinish`, `scrollWheel`, `sideButtons`, `gripFeet`).
- **Exploded CAD View**: Nhận prop `explodeFactor` (`0` -> `1`) để tách lớp các thành phần theo trục Y/Z mượt mà bằng `lerp` trong `useFrame`.
- **Camera Presets**: Hỗ trợ nút chuyển góc nhìn `hero`, `top`, `side`, `exploded` với chuyển động camera mượt (`OrbitControls` + target lerp).
- **Khắc laser / Engraving overlay** (nếu sản phẩm có `TEXT_INPUT` hoặc `engravingText`): hiển thị preview text tinh tế trên khung/badge UI hoặc bề mặt 3D.

---

## 4. Trang & Luồng Tương tác Chính (`/studio-3d` & `/studio-3d/[slug]`)

1. **`frontend/src/app/studio-3d/page.tsx`**: Server redirect sang `/studio-3d/gearvn-k75-pro`.
2. **`frontend/src/app/studio-3d/[slug]/page.tsx`**: Đọc `await params`, bọc `<Studio3DClient slug={slug} />` trong `<Suspense>`.
3. **`frontend/src/components/studio/Studio3DClient.tsx`**:
   - **Chuyển nhanh giữa 3 flagship**: Tabs/pill switcher cho `K-75 Pro`, `ARC-01`, `M1 Pro` giữ nguyên trải nghiệm studio.
   - **Nạp Catalog (`GET /api/customizer/{slug}`)**: Có **fallback dữ liệu offline chuẩn** khớp `GearvnDbSeeder.cs` (`caseFinish`, `plate`, `switchType`, `keycapAlpha`, `keycapMod`, `keycapAccent`, `services` cho `gearvn-k75-pro`; `metalFinish`, `waveguideRing`, `earpadLeather`, `cableKit`, `services` cho `gearvn-arc-01`; `shellFinish`, `scrollWheel`, `sideButtons`, `gripFeet`, `services` cho `gearvn-m1-pro`) để UI luôn hoạt động mượt ngay cả khi backend cold-start hoặc offline.
   - **Khôi phục cấu hình qua URL**:
     - `?build=SHARE_CODE`: Gọi `GET /api/customizer/configurations/{shareCode}` để khôi phục nguyên trạng `selectedComponentCodes` và `engravingText`.
     - `?codes=c1,c2,...`: Áp dụng danh sách mã linh kiện truyền từ trang AI/Product Detail.
   - **Tính giá 0ms Client + Đối soát Backend BOM**:
     - Client cộng `basePrice + sum(priceDelta)` tức thì mỗi khi click option.
     - Debounce (~250ms) gọi `POST /api/customizer/calculate-price` để đồng bộ BOM, cảnh báo tồn kho và kiểm tra quy tắc tương thích (ví dụ cặp xung đột `case-pc` + `plate-brass` trên `gearvn-k75-pro` phải hiển thị cảnh báo rõ ràng và chặn lưu/mua nếu không hợp lệ).
   - **Nút "Gợi ý Build bằng AI"**: Gọi `POST /api/ai/recommend-gear` với ngữ cảnh sản phẩm đang mở / nhu cầu nhanh, áp dụng `suggestedCustomBuild.componentCodes` vào 3D Studio kèm giải thích ngắn.
   - **Hành động đầu ra**:
     - **Lưu & Chia sẻ (`POST /api/customizer/configurations`)**: Sinh `shareCode`, cập nhật URL `?build={shareCode}`, hỗ trợ copy link chia sẻ (`previewImageUrl: null` hoặc static path, tuyệt đối không gửi `data:`).
     - **Thêm Build vào giỏ hàng**: Đẩy cấu hình lên `useCartStore().addItem(...)` kèm `customConfigurationId` / `shareCode`.
     - **Đặt lịch thử Showroom**: Chuyển hướng `/booking?product=${slug}&build=${shareCode || ""}`.

---

## 5. Tiêu chuẩn Kiểm chứng (Verification Gates)

Thực hiện toàn bộ lệnh trong `d:\Learning\C#\GEARVN\frontend`:
1. `npx.cmd tsc --noEmit` -> Exit code `0`, 0 lỗi TypeScript.
2. `npm.cmd run build` -> Exit code `0`, các route `/studio-3d` và `/studio-3d/[slug]` build thành công.
3. Kiểm tra thực tế bằng trình duyệt headless trên dev/start server cục bộ (sau đó tắt server sạch sẽ):
   - Mở `/studio-3d/gearvn-k75-pro`, `/studio-3d/gearvn-arc-01`, `/studio-3d/gearvn-m1-pro` ở `1440x900` và `390x844`.
   - Kiểm tra 0 lỗi console/hydration nghiêm trọng, 0 lỗi tràn ngang (`scrollWidth <= clientWidth`).
   - Test chọn linh kiện cập nhật giá BOM, kéo thanh Exploded CAD, kiểm tra cảnh báo xung đột `case-pc` + `plate-brass`, và bấm nút "Gợi ý Build bằng AI".
