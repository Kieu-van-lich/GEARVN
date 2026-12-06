# TASK #24 — Sửa Quản Lý Biến Thể Trong `/admin/products` (Chuyển Đổi Ngưng ↔ Mở Bán Lại & Sửa Đầy Đủ Thông Tin Biến Thể)

- **Ngày giao**: `2026-12-06`
- **Người thực thi**: `[Worker]` (`a482f5d3-7649-4051-ab12-9ff8f4bc4aa9`)
- **Cổng an toàn**: Thực hiện & kiểm thử 100% cục bộ (`localhost:3000`, `:5015`, `:7860`). **KHÔNG `git commit`, KHÔNG `git push`, KHÔNG deploy** cho tới khi chủ dự án duyệt.

---

## Lỗi 1 — Nút chuyển đổi 2 chiều `Ngưng` ↔ `Mở bán lại` cho biến thể (giữ nguyên tồn kho)
- **Nguyên nhân**: Backend `PATCH /api/admin/variants/{variantId}` đã hỗ trợ cập nhật `IsActive` mà không thay đổi `StockQty`, nhưng `AdminProductsClient.tsx` luôn hiển thị nút `Ngưng` gọi `DELETE` kể cả khi biến thể đã ở trạng thái `INACTIVE`.
- **Yêu cầu sửa**:
  - Frontend (`AdminProductsClient.tsx`):
    - Khi `v.isActive === true`: hiển thị nút **`Ngưng`** → gọi `PATCH /api/admin/variants/${v.id}` với `{ isActive: false }` (không chạm `stockQty`).
    - Khi `v.isActive === false`: hiển thị badge tiếng Việt **`Ngưng bán`** (thay vì `INACTIVE`) và nút màu xanh **`Mở bán lại`** → gọi `PATCH /api/admin/variants/${v.id}` với `{ isActive: true }` (giữ nguyên `stockQty` trong DB).
    - Sau khi bật lại, danh sách cập nhật tức thì (badge biến mất, nút đổi lại thành `Ngưng`, tổng tồn kho `TotalStockQty` của sản phẩm tự cộng lại đúng).

## Lỗi 2 — Sửa đầy đủ thông tin biến thể sau khi tạo (`SKU`, `VariantCode`, `Tên biến thể`, `Tồn kho`, `Giá riêng`, `Màu`)
- **Nguyên nhân**: `UpdateAdminVariantRequest` ở Backend thiếu hoàn toàn `Sku` và `VariantCode`, đồng thời chưa hỗ trợ xóa `PriceOverride` về `null`; Frontend cũng chưa có nút/form **Sửa** chi tiết cho từng biến thể.
- **Yêu cầu sửa**:
  - **Backend (`AdminProductDtos.cs` & `AdminCatalogService.cs`)**:
    - Bổ sung vào `UpdateAdminVariantRequest`: `Sku`, `VariantCode`, `ClearPriceOverride` (bool).
    - Trong `UpdateVariantAsync`:
      - `Sku`: nếu được truyền (khác `null`), trim + uppercase, không cho rỗng (`400`), tối đa 64 ký tự (`400`), kiểm tra trùng `SKU` với biến thể khác (`v.Id != variantId`) → `409 Conflict`.
      - `VariantCode`: nếu được truyền (khác `null`), trim, không cho rỗng (`400`), tối đa 64 ký tự (`400`), kiểm tra trùng `VariantCode` trong cùng sản phẩm (`v.ProductId == variant.ProductId && v.Id != variantId`) → `409 Conflict`.
      - `Name`: nếu được truyền (khác `null`), trim, không cho rỗng (`400`), tối đa 150 ký tự (`400`).
      - `PriceOverride` / `ClearPriceOverride`: nếu `ClearPriceOverride == true` → đặt `null`; nếu `PriceOverride.HasValue` → chặn `< 0` (`400`) và cập nhật.
      - `StockQty`: nếu có → chặn `< 0` (`400`) và cập nhật; nếu không truyền → **giữ nguyên** tồn kho hiện tại.
      - `IsActive`: nếu có → cập nhật đúng trạng thái trong database.
  - **Frontend (`types.ts` & `AdminProductsClient.tsx`)**:
    - Cập nhật `UpdateAdminVariantRequest` trong `types.ts` (`sku?`, `variantCode?`, `clearPriceOverride?`, ...).
    - Hiển thị rõ cả `v.name`, `v.sku` và `v.variantCode` trên mỗi dòng biến thể.
    - Thêm nút **`Sửa`** cho từng biến thể → mở modal **Cập nhật Biến thể** cho phép sửa toàn bộ các trường: **SKU**, **VariantCode**, **Tên biến thể**, **Tồn kho**, **Giá riêng** (bỏ trống để quay về giá gốc bằng `clearPriceOverride: true`), **Màu hiển thị (`SwatchPrimary`)**, và checkbox **Đang mở bán (`isActive`)**.
    - Cập nhật luôn `handleQuickSaveVariant` gửi `clearPriceOverride: true` khi admin xóa trắng ô `Giá riêng`.

## Yêu cầu Kiểm thử & Nghiệm thu Bắt buộc
1. **xUnit (`AdminApiTests.cs`)**:
   - Bổ sung test kiểm chứng:
     - Chuyển biến thể `Ngưng` (`isActive: false`) → giữ nguyên `StockQty`, `TotalStockQty` giảm tương ứng → `Mở bán lại` (`isActive: true`) → `IsActive == true`, giữ nguyên `StockQty`, `TotalStockQty` cộng lại đủ.
     - Cập nhật thành công cả `Sku`, `VariantCode`, `Name`, `StockQty`, `PriceOverride`, `SwatchPrimary`, xóa `PriceOverride` về `null`, và kiểm chứng `409 Conflict` khi sửa `Sku` trùng với biến thể khác.
2. **Kiểm thử Live trên Chrome (`http://localhost:3000/admin/products`)**:
   - Test thực tế luồng **Ngưng → Mở bán lại** (xác nhận tồn kho giữ nguyên trước/sau và tổng tồn sản phẩm cập nhật đúng).
   - Test thực tế nút **Sửa biến thể** đổi đủ 4+ trường (`SKU`, `VariantCode`, `Tên biến thể`, `Tồn kho` / `Giá riêng`), bấm Lưu và reload trang xác nhận lưu bền vững trong SQL Server `GearvnGearDb`! (Dọn/khôi phục dữ liệu test sạch sẽ sau khi chụp ảnh!)
   - Chụp ảnh bằng chứng lưu vào `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\task24_variant_*.png` và tự xem bằng `read_file`.
3. **Build / Lint / Test**:
   - `dotnet test --nologo d:\Learning\C#\GEARVN\backend\Gearvn.slnx` (100% PASS).
   - `ai-service` `unittest` (4/4 PASS).
   - `frontend`: `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd run build` (Exit 0).
   - Dừng sạch server tạm (`3000`, `5015`, `7860` FREE). **KHÔNG commit, KHÔNG push, KHÔNG deploy.**
