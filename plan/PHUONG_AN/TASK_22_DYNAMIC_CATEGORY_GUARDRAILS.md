# TASK #22 — Chốt 2 Điểm Hở Cho Danh Mục & Sản Phẩm Động (AI Home + Chặn Bật Nhầm Studio 3D)

- **Ngày giao**: `2026-12-06`
- **Người thực thi**: `[Worker]` (`a482f5d3-7649-4051-ab12-9ff8f4bc4aa9`)
- **Cổng an toàn**: Giữ nguyên toàn bộ 13 file danh mục động đang có ở local trên nhánh `staging/task-21`. **KHÔNG `git commit`, KHÔNG `git push`, KHÔNG deploy**.

---

## Phạm vi cần hoàn thiện

### 1. Hộp AI Gợi ý Gear luôn nạp danh mục động (gồm cả khi mở từ Trang chủ `/`)
- File: `frontend/src/components/products/AiGearAdvisorModal.tsx`
- Khi `isOpen === true` và prop `categories` không được truyền (như khi mở từ `HomeLanding.tsx`) hoặc rỗng:
  - Tự gọi `GET /api/categories` (`skipAuth: true, trackColdStart: false`) kèm cleanup/cancellation để nạp danh sách danh mục đang `ACTIVE` (ví dụ `Găng tay`).
  - Nếu có prop `categories` truyền từ cha (như `ProductsCatalogClient.tsx`) thì ưu tiên dùng prop đó.
  - Chỉ rơi về 5 danh mục mặc định khi API lỗi hoặc chưa trả về dữ liệu.

### 2. Chặn bật nhầm Studio 3D cho sản phẩm `Model3DType = NONE` & bổ sung `KEYBOARD_65`
- **Backend** (`backend/Gearvn.Infrastructure/Services/Admin/AdminCatalogService.cs`):
  - Chuẩn hóa tập `AllowedModel3DTypes`: `NONE`, `KEYBOARD_75`, `KEYBOARD_65`, `HEADPHONE_ARC`, `MOUSE_PRO`.
  - Validate `Model3DType` hợp lệ ở cả `CreateProductAsync` và `UpdateProductAsync` (nếu giá trị ngoài danh sách → `400 BadRequest`).
  - Ràng buộc nhất quán `(IsCustomizable3D, Model3DType)` ở cả `CreateProductAsync` và `UpdateProductAsync`: nếu trạng thái kết quả có `IsCustomizable3D == true` trong khi `Model3DType == "NONE"` → trả `400 BadRequest` với thông báo tiếng Việt rõ ràng (`Sản phẩm chỉ có thể bật Studio 3D khi đã chọn mô hình 3D hợp lệ (khác NONE).`).
- **Backend Tests** (`backend/Gearvn.Tests/AdminApiTests.cs`):
  - Bổ sung xUnit test kiểm chứng:
    1. Tạo/cập nhật sản phẩm với `IsCustomizable3D = true` và `Model3DType = "NONE"` → trả `400 BadRequest`.
    2. `Model3DType` không hợp lệ → trả `400 BadRequest`.
    3. `Model3DType = "KEYBOARD_65"` với `IsCustomizable3D = true` → hợp lệ (`201 Created`).
    4. Kịch bản `"Găng tay"` → `"Găng tay Gaming"` (`Model3DType = "NONE"`, `IsCustomizable3D = false`) vẫn pass 100%.
- **Frontend** (`frontend/src/components/admin/AdminProductsClient.tsx`):
  - Bổ sung `<option value="KEYBOARD_65">KEYBOARD_65</option>` vào dropdown `Model3DType` trong modal Tạo/Sửa sản phẩm (và thêm `gearvn-k65-he` vào bộ lọc tab Kho linh kiện 3D nếu đang thiếu).
  - Khi `prodModelType === "NONE"`: tự động tắt (`setProdIsCustom3D(false)`) và vô hiệu hóa (`disabled`) checkbox `Hỗ trợ Studio 3D` kèm chú thích ngắn gọn để Admin không thể tích nhầm cho các sản phẩm như `Găng tay Gaming`.

---

## Tiêu chí nghiệm thu (Local)
1. `dotnet test --nologo d:\Learning\C#\GEARVN\backend\Gearvn.slnx` → 100% PASS (gồm test mới).
2. `ai-service`: `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` → 4/4 PASS.
3. `frontend`: `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd run build` → tất cả Exit 0.
4. Nếu có chạy server local kiểm tra UI thì dừng sạch sau khi xong (`3000`, `5015`, `7860` FREE). **Không commit, không push, không deploy.**
