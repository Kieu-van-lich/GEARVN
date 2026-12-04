# BÁO CÁO NGHIỆM THU TASK #17 — CHUẨN HÓA & NÂNG CẤP STUDIO 3D THEO CHUẨN ARC-01 TITANIUM

- **Ngày nghiệm thu**: `2026-12-04`
- **Tài liệu đặc tả đối chiếu**: [`TASK_17_STUDIO_3D_PHOTOREAL_MATCH_ARC01.md`](file:///d:/Learning/C%23/GEARVN/plan/PHUONG_AN/TASK_17_STUDIO_3D_PHOTOREAL_MATCH_ARC01.md)
- **Kết luận**: **ĐẠT (APPROVED)** — Đủ bộ tiêu chí hình khối, tỷ lệ, ký tự, vật liệu PBR, tùy biến, Exploded CAD và kiểm thử kỹ thuật.

---

## 1. Hạng Mục Đã Hoàn Thành & Nghiệm Thu Trực Quan

| Sản phẩm / Khu vực | Hạng mục đã sửa theo chuẩn ARC-01 & ảnh `.webp` | Minh chứng ảnh chụp Chrome CDP |
| :--- | :--- | :--- |
| **`gearvn-k75-pro`**<br>(`K75ProceduralModel.tsx`) | - Bỏ hoàn toàn núm xoay; dựng đủ **84 phím 75% ANSI** (`Esc \| F1–F4 \| F5–F8 \| F9–F12 \| Ins Del` + `Home`, `PgUp`, `PgDn`, `End`).<br>- In ký tự sắc nét trên toàn bộ 84 phím với tương phản tự động (sáng trên Obsidian, tối trên E-White).<br>- Mặc định load đúng Obsidian than chì tối + duy nhất `Esc` đỏ sẫm + đường chỉ anodized đỏ quanh eo case.<br>- Đổi sang `Alabaster E-White` & tách lớp `Exploded CAD` 8 tầng hoạt động mượt. | - [task17_k75_product.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_k75_product.png)<br>- [task17_k75_studio_default.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_k75_studio_default.png)<br>- [task17_k75_studio_ewhite.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_k75_studio_ewhite.png)<br>- [task17_k75_studio_exploded.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_k75_studio_exploded.png) |
| **`gearvn-k65-he`**<br>(`K65ProceduralModel.tsx`) | - Bỏ dây cáp thò ra sau; dựng cổng USB-C âm gọn ở cạnh sau trái.<br>- Layout **67 phím 65%** có blocker `0.5u` trước cụm mũi tên, đủ ký tự sắc nét trên toàn bộ phím.<br>- Bổ sung **chỉ đồng phay xước `#D08D5B`** chạy quanh thân CNC + chữ khắc mảnh **`GEARVN`** chính giữa môi trước.<br>- Mặc định `k65-ac-stealth` (`0₫`) đơn sắc Stealth Carbon khớp `01-stealth.webp`; đổi sang Frost Titanium sáng & `Exploded CAD` PCB Hall Effect 67 vòng cảm biến đồng mượt mà. | - [task17_k65_product.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_k65_product.png)<br>- [task17_k65_studio_default.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_k65_studio_default.png)<br>- [task17_k65_studio_frost.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_k65_studio_frost.png)<br>- [task17_k65_studio_exploded.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_k65_studio_exploded.png) |
| **`gearvn-m1-pro`**<br>(`M1MouseProceduralModel.tsx`) | - Sửa triệt để lỗi cụt mũi: dựng vỏ tham số teardrop/superellipsoid liền khối (`segU=56, segV=44`, `halfWidth(0)=0`, `halfWidth(1)=0`).<br>- Bề mặt lụa mờ Soft-touch Matte (`roughness 0.56`, `clearcoat 0.04`) với rãnh chia LMB/RMB mảnh, hốc oval chứa con lăn cao su đen kẹp 2 vòng kim loại đỏ anodized, 2 nút hông viên thuốc ôm eo trái, logo `GEARVN` hông sau.<br>- Đổi màu `Trắng Phấn Chống Trơn` & tách lớp `Exploded CAD` để lộ đáy vân carbon 2×2 + PCB + switch Omron quang hoạt động chuẩn. | - [task17_m1_product.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_m1_product.png)<br>- [task17_m1_studio_default.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_m1_studio_default.png)<br>- [task17_m1_studio_chalk.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_m1_studio_chalk.png)<br>- [task17_m1_studio_exploded.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_m1_studio_exploded.png) |
| **Stage & Hero** | - Thêm `<ContactShadows>` chuẩn cao độ tại [`Studio3DCanvas.tsx`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/studio/Studio3DCanvas.tsx) và [`HeroShowcase3D.tsx`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/home/HeroShowcase3D.tsx).<br>- Đồng bộ `offline-catalog.ts`, `HomeLanding.tsx`, `GearvnDbSeeder.cs` (giữ nguyên toàn bộ code/giá cũ, thêm `k65-ac-stealth`). | - [task17_home_hero.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_home_hero.png)<br>- [task17_arc01_studio.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_arc01_studio.png) |

### Ghi Chú Nhỏ Quan Sát Khi Đối Chiếu
1. Trên [task17_k75_studio_ewhite.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_k75_studio_ewhite.png), khi đổi sang case `Alabaster E-White Sứ`, phần keycap vẫn giữ mặc định `kc-a-graphite` / `kc-m-obsidian` (chỉ đổi case trắng + chữ phím sáng) trừ khi người dùng bấm chọn tiếp nhóm Keycap Alpha/Mod sang Trắng Sứ (`kc-a-chalk` + `kc-m-chalk`). Cơ chế hoạt động đúng theo kiến trúc tách riêng từng nhóm linh kiện Customizer của Studio 3D.
2. Trên [task17_k65_studio_default.png](file:///C:/Users/Admin/.gemini/antigravity/brain/cc9804a2-5f96-4a09-8b61-0e9fc0df9a51/scratch/task17_k65_studio_default.png), viền dưới case đen hơi chìm vào nền tối góc 3/4 mặc định nhưng đường chỉ đồng `#D08D5B` và chữ `GEARVN` nổi sắc nét; xoay góc nhìn thấy rõ đáy bo tròn CNC.

---

## 2. Kết Quả Kiểm Chứng Độc Lập Sau Chỉnh Sửa Cuối

- **Backend xUnit Suite** (`dotnet test --nologo d:\Learning\C#\GEARVN\backend\Gearvn.slnx`):
  - **PASS 100%**: `Passed: 48, Failed: 0, Skipped: 0, Total: 48` (31s).
- **Frontend TypeScript & Production Build** (`npx.cmd tsc --noEmit` + `npm.cmd run build`):
  - **Exit code 0**: TypeScript không lỗi, Next.js 16.5.0 (Turbopack) build sạch **13/13 static pages** / 14 App Router routes.
- **Trạng thái cổng & GitHub Gate**:
  - Toàn bộ server kiểm thử tạm đã dừng (`5015`, `7860`, `3000` ở trạng thái FREE).
  - Tuyệt đối chưa `git push` hay deploy theo đúng GitHub Gate.
