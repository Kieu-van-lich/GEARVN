# Task #4: Phase 3A — Backend 3D Customizer API & Dynamic Pricing Engine

- **Trạng thái**: `IN_PROGRESS` (Đang giao cho Worker — Cuộc trò chuyện 1)
- **Phạm vi**: Chỉ thao tác trong thư mục `backend/` (`Gearvn.Core`, `Gearvn.Infrastructure`, `Gearvn.Api`, `Gearvn.Tests`). Không chỉnh sửa `frontend/`, `demo/`, `ai-service/` hay `Headphone/`.

---

## 1. Mục Tiêu

Xây dựng trọn vẹn Backend API cho **Xưởng Tùy Chỉnh 3D (`/studio-3d/[slug]`)**:
1. Cung cấp cấu trúc nhóm linh kiện, màu sắc & vật liệu PBR theo từng sản phẩm hỗ trợ 3D (`gearvn-k75-pro`, `gearvn-arc-01`, `gearvn-m1-pro`, v.v.).
2. **Dynamic Pricing Engine**: Tính giá BOM VNĐ chính xác trên server, kiểm tra luật tương thích linh kiện (`CompatibilityRulesJson`) và kiểm tra tồn kho từng linh kiện.
3. Lưu cấu hình bản build (`SavedConfigurations`), sinh mã chia sẻ ngắn (`ShareCode`), khôi phục lại từ `ShareCode`, và **tương thích 100% với `CartService` / `OrderService`** của Task #3 để khách mua trực tiếp bản build 3D và trừ kho linh kiện nguyên tử.

---

## 2. Phạm Vi File Dự Kiến Tạo / Sửa

- **`Gearvn.Core/DTOs/Customizer/`** (tạo mới):
  - `CustomizerCatalogDto.cs`: Chứa `ProductId`, `ProductSlug`, `ProductName`, `BasePrice`, `Model3DType`, `Model3DUrl`, `Groups` (`CustomComponentGroupDto` gồm `Id`, `GroupKey`, `Label`, `SelectionType`, `IsRequired`, `SortOrder`, `Options` -> `CustomComponentOptionDto` với `Id`, `Code`, `Name`, `PriceDelta`, `StockQty`, `SwatchHex`, `PbrMaterialJson`, `SoundProfile`, `CompatibilityRulesJson`).
  - `CalculatePriceRequest.cs`: `ProductSlug`, `SelectedComponentCodes` (`List<string>`), `EngravingText` (`string?`).
  - `BomLineDto.cs`: `GroupKey`, `GroupLabel`, `ComponentCode`, `ComponentName`, `PriceDelta`, `StockQty`, `SoundProfile`.
  - `CalculatePriceResponse.cs`: `ProductSlug`, `BasePrice`, `ComponentsTotal`, `TotalPrice`, `IsValid`, `IsInStock`, `MaxBuildableQty`, `SoundProfileSummary`, `BomItems`, `CompatibilityErrors`, `OutOfStockCodes`, `Warnings`.
  - `SaveConfigurationRequest.cs`: `ProductSlug`, `SelectedComponentCodes`, `EngravingText`, `PreviewImageUrl`.
  - `SavedConfigurationDto.cs`: `Id`, `ShareCode`, `ProductId`, `ProductSlug`, `ProductName`, `Model3DType`, `SelectedComponentCodes`, `SelectedComponentsJson`, `EngravingText`, `ComputedPrice`, `PreviewImageUrl`, `CreatedAt`, `Pricing` (`CalculatePriceResponse`).
- **`Gearvn.Core/Interfaces/`** (tạo mới):
  - `ICustomizerService.cs` (`GetCatalogByProductSlugAsync`, `CalculatePriceAsync`, `SaveConfigurationAsync`, `GetConfigurationByShareCodeAsync`, `GetMyConfigurationsAsync`). Có thể tái sử dụng `CommerceResult<T>` hoặc tạo wrapper kết quả tương đương.
- **`Gearvn.Infrastructure/Services/Customizer/`** (tạo mới):
  - `CustomizerService.cs`
- **`Gearvn.Api/Controllers/`** (tạo mới):
  - `CustomizerController.cs` (`[Route("api/customizer")]`)
- **`Gearvn.Api/Program.cs`**: Đăng ký DI `AddScoped<ICustomizerService, CustomizerService>()`.
- **`Gearvn.Tests/CustomizerTests.cs`**: Bộ xUnit integration tests đầy đủ (bao gồm cả luồng nối tiếp Task #4 $\rightarrow$ Task #3).

---

## 3. Hợp Đồng Endpoints & Logic Nghiệp Vụ

| Method & Route | Auth | Chức năng |
| :--- | :--- | :--- |
| `GET /api/customizer/{productSlug}` | Public | Trả `CustomizerCatalogDto` cho sản phẩm có `Status == "ACTIVE"` và `IsCustomizable3D == true` và có `CustomComponentGroups`. Không tồn tại / không hỗ trợ 3D $\rightarrow$ `404`. Chỉ trả `CustomComponents` có `IsActive == true`. |
| `POST /api/customizer/calculate-price` | Public | Tính lại giá BOM trên server, kiểm tra ownership linh kiện, ràng buộc nhóm (`IsRequired`, `SINGLE`/`MULTI`/`TEXT_INPUT`), luật tương thích `incompatibleWith`, và tồn kho từng linh kiện. Trả `200 OK` kèm `CalculatePriceResponse` (`404` nếu `productSlug` không hợp lệ). |
| `POST /api/customizer/configurations` | Public / JWT optional | Kiểm tra hợp lệ (`!IsValid` $\rightarrow$ `400`, `!IsInStock` $\rightarrow$ `409`), kiểm tra `PreviewImageUrl` không phải `data:` base64 (`400`), lưu `SavedConfiguration` (gắn `UserId` nếu đã login), sinh `ShareCode` duy nhất và trả `201 Created` kèm `SavedConfigurationDto`. |
| `GET /api/customizer/configurations/{shareCode}` | Public | Khôi phục bản build 3D từ `ShareCode` (không phân biệt hoa/thường), tính lại `Pricing` hiện hành để Frontend biết còn đủ hàng không. Không tìm thấy $\rightarrow$ `404`. |
| `GET /api/customizer/configurations/my` | `[Authorize]` | Trả danh sách `SavedConfigurationDto` của user hiện tại, sắp xếp `CreatedAt` giảm dần. |

---

## 4. Ràng Buộc Kỹ Thuật & Quy Tắc Kiểm Tra Bắt Buộc

1. **Ownership & Group Constraints**:
   - Mọi `code` trong `SelectedComponentCodes` phải tồn tại, `IsActive == true`, và **thuộc đúng sản phẩm `productSlug`** (không được chấp nhận mã linh kiện của sản phẩm khác; nếu có mã lạ/không thuộc sản phẩm $\rightarrow$ `IsValid = false`, ghi vào `CompatibilityErrors`).
   - Chuẩn hóa loại bỏ trùng lặp mã linh kiện trong request (case-insensitive).
   - Nhóm có `IsRequired == true`: phải có ít nhất 1 linh kiện thuộc nhóm đó được chọn.
   - Nhóm có `SelectionType == "SINGLE"`: chỉ được chọn tối đa 1 linh kiện thuộc nhóm đó.
   - `EngravingText`: nếu truyền khác rỗng thì trim và kiểm tra độ dài `<= 100` ký tự (nếu `> 100` $\rightarrow$ `IsValid = false` / `400`).
2. **Kiểm tra Luật Tương Thích (`CompatibilityRulesJson`)**:
   - Parse `CompatibilityRulesJson` của từng linh kiện đã chọn:
     - `incompatibleWith`: kiểm tra theo **cả 2 chiều** (nếu A khai báo `incompatibleWith: ["B"]` hoặc B khai báo `incompatibleWith: ["A"]` thì chọn cả A & B là không hợp lệ $\rightarrow$ `IsValid = false` và thêm thông báo lỗi rõ ràng vào `CompatibilityErrors`). Ví dụ seed: `case-pc` + `plate-brass` phải báo lỗi không tương thích.
     - `recommendedPlates` (nếu có và người dùng chọn plate không nằm trong danh sách gợi ý): thêm gợi ý vào `Warnings` (không làm `IsValid = false`).
3. **Dynamic Pricing & Stock Check**:
   - Công thức: `ComponentsTotal = sum(selected.PriceDelta)`, `TotalPrice = Product.BasePrice + ComponentsTotal`.
   - `OutOfStockCodes`: danh sách mã đã chọn có `StockQty <= 0`. `IsInStock = OutOfStockCodes.Count == 0`. `MaxBuildableQty = selected.Count > 0 ? selected.Min(c => c.StockQty) : 0`.
   - `SoundProfileSummary`: tổng hợp chuỗi mô tả profile âm thanh nếu có linh kiện mang `SoundProfile` (ví dụ lấy từ switch/plate/earpad đã chọn).
4. **Bảo vệ giới hạn 30MB SQL Server Somee (`PreviewImageUrl`)**:
   - Nếu `PreviewImageUrl` bắt đầu bằng `data:` (base64 inline) hoặc độ dài `> 500` ký tự hoặc không phải URL `http://` / `https://` / đường dẫn tương đối `/` $\rightarrow$ trả `400 Bad Request`.
5. **Tương thích `CartService` / `OrderService` (Task #3)**:
   - `SelectedComponentsJson` lưu JSON object chuẩn chứa `componentCodes` (`string[]`), `byGroup` (`Dictionary<string, object>`), và `engravingText` (`string?`) để `CartService.ExtractComponentCodes` lấy được đầy đủ toàn bộ mã linh kiện (mà không nhầm `engravingText` thành mã linh kiện).
   - `ShareCode` sinh ngắn gọn, duy nhất, tối đa 16 ký tự (ví dụ `K75-XXXXXX`, `ARC-XXXXXX`, `M1P-XXXXXX`, `BLD-XXXXXX`).
6. **Không tạo Migration mới**.

---

## 5. Tiêu Chí Nghiệm Thu (`CustomizerTests.cs`)

- [ ] `GET /api/customizer/gearvn-k75-pro`, `gearvn-arc-01`, `gearvn-m1-pro` trả đúng danh sách nhóm & linh kiện active; sản phẩm không hỗ trợ 3D (`gearvn-pad-obsidian`) hoặc không tồn tại trả `404`.
- [ ] `POST /api/customizer/calculate-price`:
  - Build K-75 hợp lệ trả `IsValid == true`, `TotalPrice == BasePrice + sum(PriceDelta)` chính xác từng VNĐ và đủ `BomItems`.
  - Build xung đột `case-pc` + `plate-brass` trả `IsValid == false` và có thông báo trong `CompatibilityErrors`.
  - Thiếu nhóm bắt buộc, chọn 2 option trong nhóm `SINGLE`, hoặc gửi mã linh kiện của `gearvn-m1-pro` cho `gearvn-k75-pro` $\rightarrow$ `IsValid == false`.
  - Linh kiện có `StockQty == 0` xuất hiện trong `OutOfStockCodes` (`IsInStock == false`).
- [ ] `POST /api/customizer/configurations` & `GET /api/customizer/configurations/{shareCode}` & `/my`:
  - Lưu build hợp lệ trả `201 Created` kèm `ShareCode`, `GET` khôi phục nguyên trạng cấu hình + giá.
  - Từ chối `PreviewImageUrl` dạng `data:image/png;base64,...` (`400 Bad Request`).
  - Từ chối build xung đột `case-pc` + `plate-brass` (`400 Bad Request`), từ chối linh kiện hết hàng (`409 Conflict`).
  - `GET /api/customizer/configurations/my` yêu cầu JWT và chỉ trả build của user đang đăng nhập.
- [ ] **End-to-End Task #4 $\rightarrow$ Task #3**: Lưu build K-75 $\rightarrow$ `POST /api/cart/items` bằng `shareCode` $\rightarrow$ `POST /api/orders` thành công và kiểm tra `StockQty` của các `CustomComponents` đã chọn giảm đúng `1`.
- [ ] `dotnet test d:\Learning\C#\GEARVN\backend\Gearvn.slnx` PASS **100%**, `0 Error(s)`.
