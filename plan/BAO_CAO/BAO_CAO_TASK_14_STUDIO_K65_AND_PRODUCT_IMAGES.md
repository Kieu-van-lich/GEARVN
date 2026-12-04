# BÁO CÁO NGHIỆM THU TASK #14 — HOTFIX STUDIO 3D (`K-65 HE` / `M2 ERGO`) & ẢNH SẢN PHẨM ĐÚNG CHỦNG LOẠI

- **Trạng thái**: **ĐẠT (DONE / APPROVED)**
- **Người thực hiện**: Worker Agent (`a482f5d3-7649-4051-ab12-9ff8f4bc4aa9` - Gemini 4 Hydrogen High)
- **Người nghiệm thu**: Orchestrator / Tech Lead (`cc9804a2-5f96-4a09-8b61-0e9fc0df9a51` - Gemini 4 Neon High)

---

## 1. Các hạng mục đã hoàn thành & đối chiếu

1. **Khắc phục triệt để Studio 3D (`gearvn-k65-he` & `gearvn-m2-ergo`)**:
   - `backend/Gearvn.Infrastructure/Data/GearvnDbSeeder.cs`:
     - Đặt `gearvn-k65-he` -> `IsCustomizable3D = true`, `Model3DType = "KEYBOARD_65"` và seed đầy đủ 6 nhóm linh kiện riêng `k65-*` (`caseFinish`, `plate`, `switchType`, `keycapAlpha`, `keycapAccent`, `services`).
     - Đặt `gearvn-m2-ergo` -> `IsCustomizable3D = false`, `Model3DType = "NONE"` để ẩn CTA 3D trên trang chi tiết.
     - Tự đồng bộ cả bản ghi sản phẩm & ảnh cũ đã tồn tại trong SQL Server `GearvnGearDb` mỗi lần seed chạy.
   - `backend/Gearvn.Infrastructure/Services/Customizer/CustomizerService.cs`: Bổ sung prefix `"K65"` cho `gearvn-k65-he`.
   - `ai-service/app/recommender.py`: Đặt `has_seeded_customizer=True` cho `gearvn-k65-he` kèm preset mã `k65-*` hợp lệ.
   - `frontend/src/components/studio/Studio3DCanvas.tsx`: Thêm mô hình 3D riêng `Keyboard65StudioModel` cho `KEYBOARD_65` (layout 65% 5 hàng gọn, không hàng F1–F12, không núm xoay, switch từ tính & dải LED hắt sáng).
   - `frontend/src/components/studio/offline-catalog.ts` & `Studio3DClient.tsx`: Bổ sung `gearvn-k65-he` vào tabs & offline catalog; loại bỏ fallback ngầm sang `gearvn-k75-pro` khi slug lạ / không hỗ trợ 3D (hiển thị trạng thái không hỗ trợ 3D rõ ràng).

2. **Thay toàn bộ 13 ảnh sản phẩm đúng loại thiết bị (`frontend/public/images/products/*.jpg`)**:
   - **3 ảnh Studio Photography từ `image-generator`**: `k75-pro-ewhite.jpg`, `k75-pro-titanium.jpg`, `k65-he-frost.jpg`.
   - **10 ảnh Three.js PBR WebGL Studio (`1200x900`)**: `k75-pro-obsidian.jpg`, `k65-he-stealth.jpg`, `m1-pro-carbon.jpg`, `m1-pro-chalk.jpg`, `m2-ergo-slate.jpg`, `arc-studio-closed.jpg`, `pad-obsidian.jpg`, `pad-glass-speed.jpg`, `stand-monolith-cnc.jpg`, `stand-slim-fold.jpg` (cùng giữ nguyên bộ ảnh `/assets/images/gallery-*.jpg` cho `gearvn-arc-01`).
   - Lưu ý nhỏ: Ảnh render `m2-ergo-slate.jpg` có góc nghiêng phía sau chuột khá mượt — có thể thay bằng file `.jpg` khác bất kỳ lúc nào nếu muốn chụp góc chính diện trước mũi chuột.
   - Cập nhật đồng bộ `frontend/src/lib/format.ts` (`getFallbackProductImage` nhận `/images/`), `HomeLanding.tsx`, `ProductDetailClient.tsx`, và `offline-showrooms.ts`.

---

## 2. Kết quả kiểm chứng

- **Orchestrator kiểm chứng độc lập sau chỉnh sửa cuối**:
  - **Backend (`dotnet test --nologo`)**: **PASS 48/48 tests** (`Failed: 0, Passed: 48, Skipped: 0, Duration: 8s`).
  - **AI Service (`.venv\Scripts\python.exe -m unittest discover -s tests -v`)**: **PASS 4/4 tests (`0.127s`)**.
  - **Frontend (`npx.cmd tsc --noEmit` & `npm.cmd run build`)**: **PASS (exit code `0`)**, sinh đủ `13/13` static worker pages (14 route trong bảng App Router).
  - **Kiểm tra trực quan ảnh**: Đã mở xem trực tiếp đủ 13 file ảnh trong `frontend/public/images/products/` — toàn bộ rõ nét đúng vật thể, không còn ảnh tai nghe lẫn sang bàn phím/chuột/lót chuột/giá đỡ.
- **Worker kiểm chứng Live Chrome CDP (`http://localhost:3000` <-> `:5015` <-> `:7860` <-> SQL Server)**:
  - Pass `24/24` checks trên `/products`, `/products/gearvn-k65-he`, `/studio-3d/gearvn-k65-he` (`3.490.000 ₫`, `k65-*`, không fallback K-75 Pro), `/studio-3d/gearvn-k75-pro`, `/products/gearvn-m2-ergo`, và `/studio-3d/gearvn-m2-ergo` (chặn unsupported state).
  - Toàn bộ tiến trình tạm đã tắt sạch (`ALL_PORTS_FREE: 5015, 7860, 3000`) và giữ nguyên GitHub Gate.
