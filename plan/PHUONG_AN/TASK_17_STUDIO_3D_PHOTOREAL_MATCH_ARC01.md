# TASK #17 — Chuẩn Hóa & Tái Thiết Kế Studio 3D Theo Chuẩn GEARVN ARC-01 Titanium

- **Ngày giao**: `2026-12-04`
- **Phạm vi**: `frontend/src/components/three/*`, `frontend/src/components/studio/*`, `frontend/src/components/home/*`, `backend/Gearvn.Infrastructure/Data/GearvnDbSeeder.cs`
- **Nguyên tắc Orchestrator/Worker**: Worker thực thi toàn bộ code + build + test + kiểm chứng trình duyệt Chrome CDP song song ảnh sản phẩm `.webp` và mô hình 3D; giữ nguyên **GitHub Gate** (tuyệt đối **không** `git push` hay deploy).

---

## 1. Chuẩn Mực Kỹ Thuật & Thẩm Mỹ Của GEARVN ARC-01 Titanium

Từ mã nguồn chuẩn [`Arc01ProceduralModel.tsx`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/three/Arc01ProceduralModel.tsx) và [`studio-environment.ts`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/three/studio-environment.ts):

1. **Hình khối tham số mượt mà (High-Tessellation Smooth Geometry)**:
   - Không dùng khối hộp thô hoặc mặt cắt phẳng gãy; sử dụng đường cong tham số nhiều đoạn (`LatheGeometry` 72–80 segments, bo góc `RoundedRect` / chamfer CNC mượt, các hốc âm và khe rãnh sát khít).
2. **Ánh sáng & Môi trường Studio (`StudioEnvironmentRig` + `StudioThreePointLights`)**:
   - Bản đồ phản xạ `PMREMGenerator` 4 softbox (`StudioEnvironmentRig`), `ACESFilmicToneMapping` (exposure `1.08–1.14`), kết hợp Key Light ấm, Rim Light lạnh và đèn bounce nhẹ theo màu điểm nhấn.
3. **Vật liệu PBR & Vi Kết Cấu (`CanvasTexture`)**:
   - Dùng procedural micro-texture được cache (`brushedMetal`, `leatherBump`, `acousticMesh`, `pbtKeycapBump`, `carbonWeave`) kết hợp `metalness`, `roughness`, `clearcoat` chuẩn vật lý cho nhôm CNC anodized, nhựa PBT double-shot mờ, lớp phủ UV lụa mờ của chuột và kim loại phay xước.
4. **Điểm tựa không gian (`<ContactShadows>`)**:
   - Bổ sung `<ContactShadows>` từ `@react-three/drei` bên dưới cả 4 mô hình trong [`Studio3DCanvas.tsx`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/studio/Studio3DCanvas.tsx) và [`HeroShowcase3D.tsx`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/home/HeroShowcase3D.tsx) để sản phẩm có bóng đổ tiếp xúc thật trên nền studio tối thay vì lơ lửng.

---

## 2. Đối Chiếu Sai Lệch Thực Tế: Ảnh `.webp` Mới vs Mô Hình 3D Hiện Tại

| Sản phẩm | Ảnh tham chiếu `.webp` | Sai lệch trên mô hình 3D hiện tại | Yêu cầu tái thiết kế bắt buộc |
| :--- | :--- | :--- | :--- |
| **`gearvn-k75-pro`**<br>(GEARVN K-75 CNC Custom) | `01-obsidian.webp`<br>`02-ewhite.webp`<br>`03-titanium.webp`<br>`04-detail-right.webp` | 1. Có **núm xoay tròn** ở góc trên phải (ảnh thật không có núm xoay, mà là 2 phím `Ins` + `Del`).<br>2. Màu mặc định đang dùng **Alpha trắng + Space/Enter cam** (ảnh `01-obsidian.webp` toàn bộ phím xám than chì đồng nhất, **chỉ duy nhất `Esc` đỏ sẫm**).<br>3. Thiếu **đường chỉ mảnh anodized đỏ** chạy vòng quanh hông thân máy dưới và vát sáng CNC.<br>4. ~80 phím bị để **trống ký tự** (chỉ có 2 phím `ESC`, `ENTER`). | - Bỏ hoàn toàn núm xoay; dựng đúng layout **84 phím 75% ANSI** (`Esc \| F1–F4 \| F5–F8 \| F9–F12 \| Ins Del` ở hàng trên + `Home`, `PgUp`, `PgDn`, `End`).<br>- In ký tự **rõ nét trên toàn bộ 84 phím** với độ tương phản tự động (chữ trắng ngà trên nền tối, chữ than chì trên E-White).<br>- Bo tròn đáy case CNC khớp khung trên + thêm **chỉ viền mảnh anodized đỏ (`#C82820`)** vòng quanh thân máy.<br>- Mặc định load khớp `01-obsidian.webp`: `case-obsidian` + `kc-a-graphite` + `kc-m-obsidian` + `kc-ac-vermilion` (tô đỏ `Esc` + chỉ viền CNC). |
| **`gearvn-k65-he`**<br>(GEARVN K-65 Hall Effect) | `01-stealth.webp`<br>`02-frost.webp`<br>`03-detail-right.webp` | 1. Mặc định phím **`Esc` bị cam** và có **đoạn dây cáp thò ra** phía sau (ảnh `01-stealth.webp` là đơn sắc đen than chì toàn bộ 100% kể cả `Esc`, không thò dây cáp).<br>2. Thiếu **đường chỉ đồng phay mảnh (`#D08D5B`)** chạy quanh 1/3 dưới khung nhôm CNC.<br>3. Thiếu chữ khắc **`GEARVN`** tinh tế ở mép môi trước phía trên chỉ đồng.<br>4. Thiếu ký tự sắc nét trên toàn bộ phím 65%. | - Xóa `cableGeo` thò ra; giữ cổng USB-C âm gọn ở cạnh sau trái.<br>- Dựng khung case bo tròn CNC cả phần dưới & phần trên + **chỉ viền đồng ấm phay xước (`#D08D5B`, `metalness: 0.92`, `roughness: 0.24`)** chạy liên tục quanh thân + chữ khắc **`GEARVN`** chính giữa môi trước.<br>- Dựng đúng layout **67 phím 65% nhỏ gọn** (có khoảng blocker `0.5u` giữa `Fn` và `←`) + ký tự sắc nét tự đổi tương phản trên **toàn bộ 67 phím**.<br>- Mặc định dùng `k65-ac-stealth` (**Đơn sắc Stealth + Chỉ Đồng CNC**, `0₫`) để lúc mới mở khớp 100% `01-stealth.webp`; chọn `k65-ac-vermilion` / `cobalt` / `gold` vẫn tô màu `Esc` + cụm mũi tên mượt. |
| **`gearvn-m1-pro`**<br>(GEARVN M1 Pro 8K) | `01-carbon.webp`<br>`02-chalk.webp`<br>`03-bottom-macro.webp` | 1. **Lỗi cắt cụt mũi chuột** (`mouseHalfWidth(u)` ở `u=1` dừng tại `0.426` thay vì `0`), khiến phần đầu bị vuông phẳng thay vì bo tròn thuôn mượt.<br>2. Hai nút click LMB/RMB hiện là 2 tấm cánh bóng lộn nhô cao rời rạc (ảnh thật là **vỏ lụa mờ liền khối Soft-touch Matte**, chỉ có rãnh khe mỏng ở giữa).<br>3. Nút hông bị thô cứng dạng hộp nhô; con lăn & logo `GEARVN` bên hông chưa sát ảnh thật. | - Viết lại hàm tham số hình vỏ trên & đế dưới dạng **teardrop/superellipsoid liên tục mượt mà** (`halfWidth(0)=0`, `halfWidth(1)=0`, `segU >= 52`, `segV >= 44`, smooth normals).<br>- Xóa 2 cánh bóng rời; dùng vỏ lụa mờ (`roughness: 0.56`, `metalness: 0.06`, `clearcoat: 0.04`, micro-grain bump) với **rãnh khe click giữa mảnh tối màu** nối vào hốc con lăn oval và rãnh hông chia thân trên/dưới.<br>- Con lăn nằm gọn trong hốc oval: lốp cao su khía ngang màu đen mờ kẹp giữa **2 vòng kim loại anodized đỏ bóng (`#C4251E`)** mặc định (hoặc vàng đồng / xanh cobalt).<br>- 2 nút hông dạng viên thuốc bo tròn ôm sát đường cong hông trái + chữ **`GEARVN`** tinh tế phía hông sau.<br>- Mặt đáy (`03-bottom-macro.webp`): **vân carbon 2×2**, mắt đọc kính oval **PAW3950**, và feet **PTFE trắng sữa** hình lưỡi liềm (hoặc kính xanh khi chọn `ms-f-glass`). |

---

## 3. Kế Hoạch Sửa Mã Nguồn Chi Tiết Cho Worker

Trước khi code, Worker **bắt buộc đọc trực tiếp** qua `read_file` các ảnh tham chiếu:
- `frontend/public/images/products/gearvn-k75-pro/01-obsidian.webp`, `02-ewhite.webp`, `04-detail-right.webp`
- `frontend/public/images/products/gearvn-k65-he/01-stealth.webp`, `02-frost.webp`, `03-detail-right.webp`
- `frontend/public/images/products/gearvn-m1-pro/01-carbon.webp`, `02-chalk.webp`, `03-bottom-macro.webp`

### 3.1. `frontend/src/components/three/studio-environment.ts`
- Thêm hàm tạo & cache texture ký tự keycap: `getKeycapLegendTexture(legend: string, bgHex: string)` và `getContrastLegendHex(bgHex: string)`:
  - Tự tính độ sáng (luminance) của `bgHex` để chọn màu chữ `#24252A` (trên keycap sáng như Alabaster E-White, Chalk, Champagne) hoặc `#EBE7DF` (trên keycap tối như Obsidian, Graphite, Smoked Carbon, Vermilion).
  - Hỗ trợ đầy đủ: ký tự đơn (`Q..Z`, `A..L`, `Z..M`), phím 2 tầng (`!\n1`, `@\n2`, ... `+\n=`, `{\n[`, `}\n]`, `|\n\`, `:\n;`, `"\n'`, `<\n,`, `>\n.`, `?\n/`, `~\n\``), mũi tên (`← ↑ ↓ →`), và phím chức năng (`Esc`, `F1..F12`, `Ins`, `Del`, `Home`, `PgUp`, `PgDn`, `End`, `Tab`, `Caps`, `Shift`, `Ctrl`, `Win`, `Alt`, `Fn`, `Enter`, `Backspace`).
  - Cache theo khóa `${legend}__${bgHex}` để không tốn CPU/VRAM khi rerender hoặc lerp.
- Thêm `createBrandWordmarkTexture(text: string, colorHex: string)` vẽ logo mảnh `GEARVN` trên canvas nền trong suốt (dùng cho mép trước K-65 HE và hông sau M1 Pro 8K).

### 3.2. `frontend/src/components/three/keyboard-common.ts`
- Nâng cấp `createSculptedKeycapGeometry(...)` sao cho:
  - Phân rõ **2 material groups** trên cùng 1 `BufferGeometry`:
    - `group 0`: 4 mặt bên vát chéo (`ring0 -> ring1 -> ring2`), dùng vật liệu PBR trơn/nhám không chứa chữ (tránh kéo giãn legend xuống thành phím).
    - `group 1`: mặt lõm trên cùng (top dish + center fan), map UV chuẩn `(0..1, 0..1)` vuông vức theo hướng nhìn thẳng từ trên xuống (`u = 0.5 + x/(hwT*2)`, `v = 0.5 - z/(hdT*2)`) để legend hiển thị sắc nét, đúng chiều 100%, không bao giờ méo hay lộn ngược.
- Thêm `createRoundedCaseBaseGeometry(width: number, depth: number, height: number, radius?: number)` (dùng `ExtrudeGeometry` với `createRoundedRectShape` + bevel mịn) để phần đáy case K-75 và K-65 bo góc mượt khớp hoàn toàn với khung viền trên (thay `boxGeometry` cạnh sắc).

### 3.3. `frontend/src/components/three/K75ProceduralModel.tsx`
- Bỏ `knobMat`, `createKnurledKnobGeometry` và toàn bộ nút xoay.
- Dựng đủ **84 phím** theo đúng bố cục `01-obsidian.webp`:
  - Hàng F (row 0, `z` lệch nhẹ phía trên): `Esc` | gap | `F1 F2 F3 F4` | gap | `F5 F6 F7 F8` | gap | `F9 F10 F11 F12` | gap | `Ins` `Del`
  - Hàng số (row 1): `` ` `` `1..0` `-` `=` `Backspace (2u)` `Home`
  - Hàng Q (row 2): `Tab (1.5u)` `Q..P` `[` `]` `\ (1.5u)` `PgUp`
  - Hàng A (row 3): `Caps (1.75u)` `A..'` `Enter (2.25u)` `PgDn`
  - Hàng Z (row 4): `Shift (2.25u)` `Z../` `Shift (1.75u)` `↑` `End`
  - Hàng đáy (row 5): `Ctrl (1.25u)` `Win (1.25u)` `Alt (1.25u)` `Space (6.25u)` `Alt` `Fn` `Ctrl` `←` `↓` `→`
- Thân máy: Đế CNC bo góc + **dải chỉ mảnh anodized chạy liên tục quanh eo thân máy** + top frame CNC vát chamfer phản sáng sắc nét.
- Màu mặc định & tùy biến:
  - Khi nhận `selected`: `keycapAlpha` điều khiển nhóm ký tự; `keycapMod` điều khiển toàn bộ phím chức năng (`Tab`, `Caps`, `Shift`, `Backspace`, `Enter`, `Space`, `F5–F8`, `Ins`, `Del`, `Home..End`, `←↑↓→`, `F1–F4`, `F9–F12` tùy biến gọn gàng); `keycapAccent` tô **`Esc` + dải chỉ mảnh quanh eo CNC** (khớp `01-obsidian.webp`, nơi `Enter` & `Space` vẫn đen mờ sang trọng, chỉ có `Esc` và đường chỉ viền là đỏ anodized `#C82820`; khi chọn `kc-ac-mono` thì chỉ viền & `Esc` theo màu tối giản).
  - Khi không nhận `selected` (Hero `/`): suy ra bảng màu chuẩn theo `primaryHex` (Obsidian `#2B2B30` -> keycaps charcoal `#23252B` + Esc/chỉ đỏ `#B5231D`; Titanium `#B4B4AE` -> keycaps xám bạc/than chì + Esc/chỉ đồng; E-White `#EAE6DD` -> keycaps trắng sứ `#EAE6DF` đồng bộ + chữ đen sắc + chỉ viền bạc nhạt như `02-ewhite.webp`).
- Giữ nguyên Exploded CAD 8 lớp (đế CNC + tạ đồng đáy, poron foam, PCB hot-swap vàng đồng, gasket silicone, plate, 84 switch, khung CNC trên, 84 keycap).

### 3.4. `frontend/src/components/three/K65ProceduralModel.tsx`
- Xóa hoàn toàn `cableGeo` / dây cáp thò ra sau. Thay bằng cổng USB-C khoét âm tinh tế ở mép sau bên trái.
- Dựng đúng **67 phím 65% nhỏ gọn** như `01-stealth.webp` & `02-frost.webp`:
  - Hàng số: `Esc` `1..0` `-` `=` `Backspace (2u)` `Del`
  - Hàng Q: `Tab (1.5u)` `Q..P` `[` `]` `\ (1.5u)` `PgUp`
  - Hàng A: `Caps (1.75u)` `A..'` `Enter (2.25u)` `PgDn`
  - Hàng Z: `Shift (2.25u)` `Z../` `Shift (1.75u)` `↑` `End`
  - Hàng đáy: `Ctrl (1.25u)` `Win (1.25u)` `Alt (1.25u)` `Space (6.25u)` `Alt` `Fn` *(khoảng hở blocker `0.5u`)* `←` `↓` `→`
- Thân máy: Đế CNC bo góc + khung viền trên vát chamfer + **đường chỉ đồng phay xước mảnh (`#D08D5B`, `metalness: 0.92`, `roughness: 0.24`)** chạy liên tục xung quanh hông + chữ khắc mảnh **`GEARVN`** chính giữa môi trước ngay phía trên đường chỉ đồng (và tùy biến đổi màu theo vật liệu case cho tự nhiên).
- Màu mặc định & tùy biến:
  - Mặc định (`k65-ac-stealth` hoặc khi không chọn accent nổi): `Esc` và mũi tên cùng màu keycap chính (đạt 100% vẻ tối giản đơn sắc của `01-stealth.webp` và `02-frost.webp`).
  - Khi người dùng chọn `k65-ac-vermilion`, `k65-ac-cobalt`, hoặc `k65-ac-gold`: `Esc` + cụm phím mũi tên + dải LED gầm nhẹ chuyển màu tương ứng mượt mà.
- Giữ nguyên Exploded CAD (đế CNC bo tròn + tạ sau, PCB Hall Effect có 67 vòng cảm biến từ đồng vàng, plate nhôm/carbon/FR4, 67 switch từ tính, khung CNC trên, 67 keycap có ký tự đầy đủ).

### 3.5. `frontend/src/components/three/M1MouseProceduralModel.tsx`
- Dựng lại toàn bộ thân chuột tham số `buildMouseUpperShellGeo()` và `buildMouseLowerHullGeo()`:
  - Đường cong `halfWidth(u)` phải khép về `0` trơn tru ở cả gót (`u = 0`) lẫn mũi (`u = 1`), dùng profile siêu elip / hữu tỉ mịn (ví dụ `(4 * u * (1 - u))` kết hợp điều chỉnh eo cầm nhẹ ở `u ~ 0.56` và độ phồng lòng bàn tay ở `u ~ 0.32`), lưới dày (`segU = 56`, `segV = 44`), khâu cạnh kín + `computeVertexNormals()` không nếp gãy ở mũi.
  - Bỏ 2 tấm `lmbGeo`/`rmbGeo` nhô rời; thay bằng:
    - Thân trên nguyên khối lụa mờ (`roughness: 0.56`, `metalness: 0.06`, `clearcoat: 0.04`, `bumpMap: textures.pbtKeycapBump`, `bumpScale: 0.0011`).
    - Rãnh chia LMB/RMB **siêu mảnh tối màu** chạy từ mũi vào giữa khoang hốc con lăn oval (tạo bằng rãnh âm hoặc dải hình học sát mặt trên không gồ ghề) + rãnh hông mảnh tách giữa thân trên và phần váy đáy.
    - Con lăn chuột đặt gọn trong hốc oval tối màu: lõi cao su đen khía rãnh ngang sắc nét kẹp 2 vòng kim loại mảnh (`#C4251E` đỏ anodized mặc định hoặc đồng/cobalt khi đổi).
    - 2 nút hông trái dáng **viên thuốc bo tròn thuôn mượt** đặt ôm sát đường cong eo chuột.
    - Decal chữ **`GEARVN`** mảnh mờ đặt tinh tế ở hông sau phải như `01-carbon.webp` & `02-chalk.webp`.
    - Mặt đáy: **vân carbon dệt 2×2** (`carbonWeave`), hốc mắt đọc oval tối cùng **thấu kính kính PAW3950**, và 2 miếng **feet PTFE trắng sữa hình lưỡi liềm lớn** bo đều ở mũi & đuôi chuột (chuyển kính xanh nếu chọn `ms-f-glass`).
- Giữ nguyên Exploded CAD đầy đủ các tầng linh kiện bên trong (feet, đáy carbon + mắt đọc, PCB xanh + pin LiPo + encoder TTC Gold + switch Omron quang, cụm con lăn, vỏ trên, 2 nút hông) và hiệu ứng xoay bánh xe khi click.

### 3.6. `Studio3DCanvas.tsx`, `HeroShowcase3D.tsx`, `offline-catalog.ts`, `HomeLanding.tsx`, `GearvnDbSeeder.cs`
- **`Studio3DCanvas.tsx` & `HeroShowcase3D.tsx`**:
  - Thêm `<ContactShadows>` từ `@react-three/drei` canh chuẩn cao độ chân từng loại sản phẩm (`KEYBOARD_75`, `KEYBOARD_65`, `MOUSE_PRO`, `HEADPHONE_ARC`).
  - Tinh chỉnh nhẹ góc camera preset `"hero"` để khung hình mặc định cân đối và tôn đường nét nhất (tương đồng góc chụp ảnh đại diện).
- **`offline-catalog.ts` & `GearvnDbSeeder.cs`**:
  - Thêm option `k65-ac-stealth` (`"Đơn Sắc Stealth + Chỉ Đồng CNC"`, `0₫`, stock `35`, swatch `#25272D`, `{"material":"PBT Monochrome","stripeHex":"#D08D5B"}`) đứng đầu nhóm `keycapAccent` của `gearvn-k65-he` (giữ nguyên toàn bộ code `k65-ac-vermilion`, `k65-ac-cobalt`, `k65-ac-gold` để không ảnh hưởng test).
  - Trong `getDefaultSelectedCodes`:
    - `gearvn-k75-pro`: ưu tiên `case-obsidian`, `kc-a-graphite`, `kc-m-obsidian`, `kc-ac-vermilion`.
    - `gearvn-k65-he`: ưu tiên `k65-case-stealth`, `k65-kc-carbon`, `k65-ac-stealth`.
    - `gearvn-m1-pro`: ưu tiên `ms-s-carbon`, `ms-w-vermilion`, `ms-b-dark`, `ms-f-ptfe`.
  - Cập nhật label hiển thị của nhóm 6 `gearvn-k75-pro` thành `"06. Keycap Điểm Nhấn & Chỉ Viền CNC"` và tên `kc-ac-vermilion` thành `"Đỏ Chu Sa GEARVN (Esc & Chỉ Viền CNC)"` (không đổi `Code` hay `PriceDelta` của bất kỳ code cũ nào trong `CustomizerTests.cs`).
- **`HomeLanding.tsx`**:
  - Kiểm tra mảng `FLAGSHIPS` để mặc định Hero của K-75, ARC-01, M1 Pro khớp chính xác bảng màu các ảnh `01-obsidian.webp`, `01-profile.webp`, `01-carbon.webp`.

---

## 4. Cổng Nghiệm Thu Bắt Buộc (Worker Phải Thực Hiện Đầy Đủ)

1. `dotnet test --nologo` tại `d:\Learning\C#\GEARVN\backend`: **PASS 100%** (tất cả >= 48 tests xanh).
2. `npx.cmd tsc --noEmit` & `npm.cmd run build` tại `d:\Learning\C#\GEARVN\frontend`: **Exit 0**, không lỗi TypeScript hay build.
3. **Kiểm chứng trực quan trên Chrome CDP thực tế (chụp & tự đọc ảnh qua `read_file`)**:
   - Khởi động tạm Backend (`:5015`) + Frontend (`:3000`).
   - Lưu ảnh chụp vào `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\` gồm:
     - `task17_k75_product.png`, `task17_k75_studio_default.png`, `task17_k75_studio_ewhite.png`, `task17_k75_studio_exploded.png`
     - `task17_k65_product.png`, `task17_k65_studio_default.png`, `task17_k65_studio_frost.png`, `task17_k65_studio_exploded.png`
     - `task17_m1_product.png`, `task17_m1_studio_default.png`, `task17_m1_studio_chalk.png`, `task17_m1_studio_exploded.png`
     - `task17_arc01_studio.png`, `task17_home_hero.png`
   - Tự mở đọc từng ảnh chụp bằng `read_file`, xác nhận `0` console error, `0` lỗi WebGL, khớp hình dáng & màu sắc với ảnh `.webp`, rồi **dừng sạch server tạm** (cổng `5015`, `7860`, `3000` ở trạng thái FREE).
   - Báo cáo kèm **đường dẫn tuyệt đối** của tất cả ảnh chụp để Orchestrator kiểm tra chéo.
