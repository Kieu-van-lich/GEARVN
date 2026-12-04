# ĐẶC TẢ KỸ THUẬT TASK #15 — PURE PROCEDURAL THREE.JS CHUẨN ARC-01 & BỘ ẢNH STUDIO ĐÁ TRAVERTINE

- **Mục tiêu**:
  1. **Phần A (Pure Procedural Three.js Engine)**: Loại bỏ hoàn toàn sự phụ thuộc runtime vào 2 file `.glb` thô (`k75-keyboard.glb`, `m1-mouse.glb`), dựng lại toàn bộ 4 mô hình 3D (`ARC-01 Titanium`, `K-75 CNC`, `K-65 HE 65%`, `M1 Pro 8K`) bằng **Pure Procedural Three.js điêu khắc chi tiết** + hệ đèn **PMREM 4 tấm Softbox** + **ACESFilmicToneMapping** + bộ **Procedural Micro-Textures** (`brushedMetal`, `acousticMesh`, `leatherBump`, `pbtKeycapBump`, `carbonWeave`, `createKeycapLegendTexture`) chuẩn mực như `Headphone/js/three-product.js` & `three-textures.js`, dùng chung cho **cả Hero Trang chủ (`/`) và Studio 3D (`/studio-3d/[slug]`)**.
  2. **Phần B (Bộ ảnh sản phẩm đặt trên bệ đá Travertine / Đá phiến tối đồng bộ với ARC-01)**: Nạp toàn bộ ảnh chụp studio bệ đá travertine sắc nét do Orchestrator cung cấp vào `d:\Learning\C#\GEARVN\frontend\public\images\products\*.jpg` (tuyệt đối không thay thế bằng ảnh render khối 3D thô), kiểm chứng hiển thị thực tế trên `/products` và `/products/[slug]`.
- **Phụ thuộc**: Task #14 (`DONE`), tham chiếu chuẩn gốc từ `Headphone/js/three-textures.js`, `Headphone/js/three-product.js`, `Headphone/js/three-stages.js`.
- **Ràng buộc tuyệt đối**:
  - Giữ nguyên **GitHub Gate**: KHÔNG chạy `git push`, KHÔNG deploy đám mây.
  - Chỉ dùng `npm.cmd` và `npx.cmd` trong `d:\Learning\C#\GEARVN\frontend\`.
  - Mọi model 3D đều giữ `CanvasErrorBoundary`, `IntersectionObserver` frameloop gating (`frameloop={isVisible ? "always" : "never"}`), smooth PBR `lerp` trong `useFrame`, Exploded CAD đa tầng mượt mà, camera presets, và click-to-sound-test.

---

## 1. Phần A — Kiến Trúc Pure Procedural Three.js Dùng Chung (`frontend/src/components/three/`)

Tạo thư mục module dùng chung `frontend/src/components/three/` để cả `HeroShowcase3D.tsx` (`/`) và `Studio3DCanvas.tsx` (`/studio-3d/[slug]`) đều gọi chung một engine:

### 1.1. `studio-environment.ts` (Port chuẩn từ `Headphone/js/three-textures.js` & `three-stages.js`)
- **`getProceduralTextures()`** (cached singleton trên client để tránh cấp phát trùng `CanvasTexture`):
  - `brushedMetal`: `512x512` micro-grooves phay CNC (`RepeatWrapping`, dùng cho `bumpMap` + `roughnessMap`).
  - `acousticMesh`: `512x512` lưới thép đan woven stainless radial gradient cho `ARC-01`.
  - `leatherBump`: `256x256` vân da cừu Ý hạt mịn (`RepeatWrapping` 5x5).
  - `pbtKeycapBump`: `256x256` vân nhám hạt PBT mịn chống bóng dầu cho bề mặt keycap.
  - `carbonWeave`: `256x256` họa tiết sợi carbon 2x2 twill tinh tế cho chuột / plate carbon.
  - `createKeycapLegendTexture(label, fgHex, bgHex)`: helper `128x128` `CanvasTexture` vẽ ký tự sắc nét (Esc, Enter, Fn, Del...) khi cần nhấn mạnh trên keycap đặc biệt.
- **`<StudioEnvironmentRig />`** (dùng `useThree()`):
  - Dựng `PMREMGenerator` với **4 tấm Softbox** (`Warm Chalk Top-Right #FFF8EE`, `Cool Studio Rim Strip Left-Back #DCE6F7`, `Overhead Hairline Strip #FFFFFF`, `Warm Architectural Bounce Bottom-Right #5C3424`) trên nền `#09090B`, gán thẳng vào `scene.environment` (`pmrem.fromScene(envScene, 0.035)`) và dọn tài nguyên sạch khi unmount!
  - Thiết lập `gl.toneMapping = THREE.ACESFilmicToneMapping` và `gl.toneMappingExposure = 1.08`.
- **`<StudioThreePointLights accentHex={...} />`**:
  - Key light (`#FFF7ED`, intensity `2.35`), Front fill (`#FEF6EC`, `1.2`), Rim light (`#DBE8FF`, `1.8`), và PointLight accent (`accentHex`, `2.4`) khớp tinh thần `three-stages.js`.

### 1.2. `Arc01ProceduralModel.tsx` (Tai nghe kiểm âm `HEADPHONE_ARC` — Chuẩn `Headphone/js/three-product.js`)
- Port đầy đủ độ chi tiết của bản gốc `SONANCE — ARC-01`:
  - Gọng kép Titanium đàn hồi + đệm da cừu khâu chỉ trên đỉnh đầu.
  - Thanh trượt thép xước `rodAlloy`, càng CNC anodized, trục chốt bản lề hai bên.
  - Cúp tai `LatheGeometry` hợp kim Titanium Grade-5 vát cạnh với `brushedMetal` bump/roughness, vòng dẫn âm `accentRing`, lưới âm học `acousticMesh`, củ loa **Beryllium Dome 50mm** + cuộn dây đồng `copperCoil` + vòng nam châm bên trong khi Exploded CAD tách ngang theo trục X, đệm da cừu `lambskin` dày ôm trọn.

### 1.3. `K75ProceduralModel.tsx` (Bàn phím cơ 75% `KEYBOARD_75` — Thay hoàn toàn `k75-keyboard.glb`)
- Dựng **100% Pure Procedural Three.js** với **góc nghiêng công thái học 6.5°** tinh tế:
  - **Vỏ CNC đa khối**: Khung trên `ExtrudeGeometry` vát cạnh CNC **bevel 45°** (`bevelThickness: 0.028`, `bevelSize: 0.025`), thân đáy vát khối vương vức gắn `brushedMetal` bump/roughness + thanh **tạ đồng PVD mặt đáy** khắc rãnh + 4 chân đệm silicone.
  - **Núm xoay CNC góc phải trên (`LatheGeometry` + khía răng cưa dọc xung quanh)**: Đồng bộ màu vật liệu với `keycapAccent` / `caseFinish`, xoay mượt nhẹ khi tương tác.
  - **Keycap Cherry-profile lõm mặt + vát cạnh mượt** (82 phím chuẩn 75% gồm hàng F1–F12 tách nhóm, cụm điều hướng + cột phải bên dưới núm xoay), phủ `pbtKeycapBump` + ký tự sắc nét trên `ESC` / `ENTER`.
  - **Exploded CAD đa tầng**: Lower CNC Case & Brass Weight -> Acoustic Silicone Pad -> Hotswap PCB (vân mạch vàng + hotswap sockets) -> Silicone Gasket Tabs -> Plate (FR4 / PC mờ / Brass CNC phản chiếu softbox) -> 82 Switch (housing bán trong + stem chữ thập màu switch) -> Top CNC Frame & Rotary Knob -> 82 Sculpted Keycaps.

### 1.4. `K65ProceduralModel.tsx` (Bàn phím từ tính 65% `KEYBOARD_65` — Nâng cấp sắc nét thay cho khối hộp thô)
- Dựng **100% Pure Procedural Three.js** chuyên biệt cho Esports 65% Hall Effect:
  - Chuẩn **5 hàng thu gọn 65%** (tuyệt đối **KHÔNG có hàng F1–F12** và **KHÔNG có núm xoay**), góc nghiêng 6°, cổng USB-C CNC góc trái sau kèm đầu nối dây bện `TubeGeometry` tinh gọn.
  - Vỏ CNC vát cạnh `ExtrudeGeometry` + `brushedMetal` + dải khuếch tán **LED Rapid-Trigger perimeter underglow** phát sáng dịu tinh tế quanh viền trước/hông.
  - **Exploded CAD đa tầng**: Lower CNC Base -> Hall Effect Magnetic Sensor PCB (cảm biến Hall & vòng từ đồng trên từng vị trí switch) -> Top-Mount Plate (`alu`/`cf`/`fr4` dùng `carbonWeave` khi chọn Carbon Fiber!) -> 68 Switch nam châm Hall Effect (housing trong mờ + stem tròn) -> Top CNC Bezel vát cạnh -> 68 Sculpted Keycaps có ký tự `ESC`.

### 1.5. `M1MouseProceduralModel.tsx` (Chuột siêu nhẹ 49g `MOUSE_PRO` — Thay hoàn toàn `m1-mouse.glb`)
- Dựng **100% Pure Procedural Three.js** cho chuột gaming đối xứng 49g:
  - Thân chuột hữu cơ đa mảnh bằng `ExtrudeGeometry` / `LatheGeometry` / parametric profile: tách bạch rõ **Lưng chuột đối xứng (Dorsal Shell)**, **2 cánh phím Click Trái & Phải tách rãnh chữ Y với đường hõm ngón tay**, rãnh cụm nút hông **2 nút bấm phụ bên hông trái vát cạnh** + khe LED DPI nhỏ.
  - **Con lăn CNC khía rãnh**: Trục nhôm anodized + vòng cao su khía khấc (`carbonWeave`/grip bump) + khe rãnh con lăn gọn gàng.
  - **Exploded CAD nội thất Esports thực thụ**: PTFE / Aluminosilicate Glass Skates -> Baseplate nhẹ cắt rãnh tổ ong -> Esports PCB (cảm biến quang học PAW3950 lens ở giữa + 2 switch Omron Optical + encoder TTC Gold + khối pin Li-Po bọc bạc) -> Vỏ lưng chuột 49g + 2 cánh nút Click tách biệt.

### 1.6. Gắn đồng bộ vào `HeroShowcase3D.tsx` & `Studio3DCanvas.tsx`
- Cập nhật `HeroShowcase3D.tsx` và `Studio3DCanvas.tsx` cùng bọc `<StudioEnvironmentRig />` + `<StudioThreePointLights />` + `ACESFilmicToneMapping` và gọi 4 component trên (`Arc01ProceduralModel`, `K75ProceduralModel`, `K65ProceduralModel`, `M1MouseProceduralModel`).
- Xóa các `useGLTF` gọi `/models/k75-keyboard.glb` và `/models/m1-mouse.glb` khỏi hai file trên (vẫn có thể giữ 2 file `.glb` trong `public/models/` làm dự phòng nếu cần, nhưng runtime 100% dùng Pure Procedural Three.js).

---

## 2. Phần B — Nạp Bộ Ảnh Studio Đá Travertine / Slate Đồng Bộ (`frontend/public/images/products/*.jpg`)

- Orchestrator đang chụp lại bộ 13 ảnh sản phẩm theo đúng phong cách `ARC-01 Titanium` (sản phẩm đặt trên **bệ đá travertine thô** hoặc nền đá phiến kiến trúc tối, ánh sáng rim studio ấm/lạnh sắc nét, tuyệt đối không text/watermark) và sẽ gửi các đường dẫn `.jpg` hoàn chỉnh sang Worker.
- Worker copy đúng tên vào `d:\Learning\C#\GEARVN\frontend\public\images\products\*.jpg` và kiểm tra trực tiếp hiển thị trên `http://localhost:3000/products` & `/products/[slug]` (không dùng lại bất kỳ ảnh render 3D thô nào!).

---

## 3. Tiêu Chuẩn Kiểm Chứng Bắt Buộc (Verification Gates)

1. `npx.cmd tsc --noEmit` & `npm.cmd run build` trong `d:\Learning\C#\GEARVN\frontend` -> **PASS (exit code 0)**.
2. **Kiểm chứng trực quan mô hình Three.js mới trên trình duyệt Headless Chrome CDP** (`http://localhost:3000/` & `/studio-3d/*`):
   - Chụp ảnh màn hình **từng mô hình ở cả góc 3/4 mặc định lẫn Exploded CAD** (`HeroShowcase3D`, `K-75`, `K-65 HE`, `ARC-01`, `M1 Pro`) và **mở xem bằng `read_file`** để xác nhận kim loại phản chiếu PMREM đẹp, keycap/chuột có hình khối chi tiết, không lỗi WebGL/console/hydration, không tràn ngang ở `1440x900` và `390x844`.
   - Kiểm tra trang `/products` và `/products/*` load sạch bộ ảnh đá travertine mới (`naturalWidth > 0`, HTTP 200).
   - Sau khi test xong, tắt sạch toàn bộ server tạm (`ALL_PORTS_FREE: 5015, 7860, 3000`) và giữ nguyên GitHub Gate.
