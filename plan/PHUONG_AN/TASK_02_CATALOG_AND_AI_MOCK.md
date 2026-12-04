# Task #2: Phase 2A — Backend Catalog API & Contract-First Mock AI Gear Advisor

- **Trạng thái**: `IN_PROGRESS` (Đang giao cho Worker — Cuộc trò chuyện 1)
- **Phạm vi**: Chỉ thao tác trong thư mục `backend/` (`Gearvn.Core`, `Gearvn.Infrastructure`, `Gearvn.Api`, `Gearvn.Tests`). Không chỉnh sửa `frontend/`, `demo/`, `ai-service/` hay `Headphone/`.

---

## 1. Mục Tiêu

1. Cung cấp đầy đủ các Public Catalog REST APIs để phục vụ trang danh mục, lọc thông số Gaming Gear đa chiều (Faceted Search) và trang chi tiết sản phẩm.
2. Triển khai `MockAiAdvisorService` kế thừa interface `IAiAdvisorClient` đã có sẵn và mở endpoint `POST /api/ai/recommend-gear` đúng hợp đồng DTO (`GearRecommendRequest` / `GearRecommendResponse`) để Frontend tích hợp ngay từ Giai đoạn 2–3, sẵn sàng hoán đổi sang Python FastAPI ở Giai đoạn 5.

---

## 2. Phạm Vi File Dự Kiến Tạo / Sửa

- **`Gearvn.Core/DTOs/Catalog/`** (tạo mới):
  - `CategoryDto.cs`: `Id`, `Name`, `Slug`, `ParentId`, `Description`, `SpecSchemaJson`, `SortOrder`, `ProductCount`.
  - `ProductListQuery.cs`: `Search`, `CategorySlug`, `Brand`, `MinPrice`, `MaxPrice`, `Customizable3D`, `Experienceable`, `InStockOnly`, `Specs` (`Dictionary<string, string>`), `SortBy` (`featured` | `price_asc` | `price_desc` | `newest`), `Page` (mặc định `1`), `PageSize` (mặc định `12`, tối đa `50`).
  - `PagedResult.cs`: `Items`, `Page`, `PageSize`, `TotalItems`, `TotalPages`.
  - `ProductSummaryDto.cs`: `Id`, `Name`, `Slug`, `Brand`, `CategorySlug`, `CategoryName`, `BasePrice`, `ShortDesc`, `SpecsJson`, `IsCustomizable3D`, `IsExperienceable`, `Model3DType`, `Model3DUrl`, `PrimaryImageUrl`, `TotalStockQty`, `AverageRating`, `ReviewCount`, `Variants` (tóm tắt swatch: `Id`, `VariantCode`, `Name`, `SwatchPrimary`, `SwatchAccent`, `EffectivePrice`, `StockQty`).
  - `ProductDetailDto.cs`: Đầy đủ `DescriptionMd`, danh sách `Variants` active (`Id`, `Sku`, `VariantCode`, `Name`, `SwatchPrimary`, `SwatchAccent`, `PbrConfigJson`, `EffectivePrice`, `StockQty`), `Images` (`Id`, `VariantId`, `Url`, `AltText`, `SortOrder`, `IsPrimary`), `Reviews` mới nhất (`Id`, `AuthorName`, `Rating`, `Comment`, `IsVerifiedPurchase`, `CreatedAt`), `AverageRating`, `ReviewCount`.
- **`Gearvn.Core/Interfaces/`** (tạo mới):
  - `ICatalogService.cs`: `GetCategoriesAsync`, `GetProductsAsync`, `GetProductBySlugAsync`.
- **`Gearvn.Infrastructure/Services/Catalog/`** (tạo mới):
  - `CatalogService.cs`
- **`Gearvn.Infrastructure/Services/Ai/`** (tạo mới):
  - `MockAiAdvisorService.cs` (triển khai `IAiAdvisorClient`).
- **`Gearvn.Api/Controllers/`** (tạo mới):
  - `CategoriesController.cs` (`[Route("api/categories")]`, `GET /api/categories`).
  - `ProductsController.cs` (`[Route("api/products")]`, `GET /api/products`, `GET /api/products/{slug}`).
  - `AiAdvisorController.cs` (`[Route("api/ai")]`, `POST /api/ai/recommend-gear`).
- **`Gearvn.Api/Program.cs`** (chỉnh sửa tối thiểu):
  - Đăng ký DI `AddScoped<ICatalogService, CatalogService>()` và `AddScoped<IAiAdvisorClient, MockAiAdvisorService>()` (chuẩn bị sẵn nhánh kiểm tra `AiService:UseRemote` cho Phase 5 nhưng mặc định dùng `MockAiAdvisorService` khi `false`).
- **`Gearvn.Tests/`** (tạo mới):
  - `CatalogAndAiAdvisorTests.cs`

---

## 3. Yêu Cầu Kỹ Thuật & Lưu Ý Quan Trọng (Pitfalls)

### 3.1. Catalog API & Lọc Thông Số Động (`SpecsJson`)
1. **Chỉ trả dữ liệu đang hoạt động**:
   - `GET /api/categories`: Chỉ lấy danh mục `IsActive == true`, sắp xếp theo `SortOrder` tăng dần, tính `ProductCount` từ sản phẩm `Status == "ACTIVE"`.
   - `GET /api/products`: Chỉ lấy sản phẩm `Status == "ACTIVE"`.
   - `GET /api/products/{slug}`: Trả `404 Not Found` nếu slug không tồn tại hoặc sản phẩm không ở trạng thái `"ACTIVE"`. Chỉ trả các `Variants` có `IsActive == true`.
2. **Tránh lỗi Computed Column trong EF Core InMemory**:
   - Các cột `SpecLayout`, `SpecSwitchType`, `SpecWeightG` là computed column ở SQL Server nên **KHÔNG tự tính trong EF Core InMemory**.
   - Giải pháp bắt buộc: Query DB (`AsNoTracking()`) để lọc các cột chuẩn (`Status == "ACTIVE"`, `Category.Slug`, `Brand`, `MinPrice`/`MaxPrice` theo `BasePrice`, `IsCustomizable3D`, `IsExperienceable`, `Search` không phân biệt hoa/thường trên `Name`/`Brand`/`ShortDesc`/`Slug`, `InStockOnly`), sau đó parse `SpecsJson` bằng `System.Text.Json.JsonDocument` để lọc theo `Specs` và `maxWeightG`.
3. **Chuẩn hóa dấu gạch ngang khi so khớp Spec**:
   - Trong `GearvnDbSeeder`, `SpecSchemaJson` của chuột ghi `"50g – 65g"` (en-dash `–`), còn `SpecsJson` của sản phẩm ghi `"50g - 65g"` (ASCII hyphen `-`).
   - Khi so khớp giá trị spec chuỗi, phải chuẩn hóa không phân biệt hoa/thường và quy đổi `–` / `—` về `-` (kèm trim khoảng trắng) để filter khớp 100%.
4. **Bind Query String linh hoạt trên `GET /api/products`**:
   - Hỗ trợ đọc các tham số lọc spec từ query string theo nhiều cách tiện cho Frontend:
     - `specs[layout]=75%` hoặc `spec.layout=75%`
     - Các tham số trực tiếp phổ biến như `layout=...`, `switchType=...`, `mount=...`, `connection=...`, `pollingRate=...`, `gripShape=...`, `acousticType=...`, `driverType=...`, `weightClass=...`, `maxWeightG=...`, `surface=...`, `material=...`, `size=...`, `angle=...`.
5. **Phân trang & Sắp xếp**:
   - `Page < 1` ép về `1`; `PageSize` kẹp trong `[1, 50]`.
   - `SortBy`: `price_asc`, `price_desc`, `newest` (`CreatedAt` desc), mặc định `featured` (ưu tiên `IsCustomizable3D` desc rồi `CreatedAt` asc/desc ổn định).

### 3.2. `MockAiAdvisorService` & `POST /api/ai/recommend-gear`
1. **Contract chuẩn**:
   - Endpoint `POST /api/ai/recommend-gear` (`[AllowAnonymous]`) nhận `GearRecommendRequest` và trả `200 OK` với `GearRecommendResponse`.
   - Trường `Source` cố định `"mock-rule-v1"`.
2. **Logic chấm điểm & gợi ý thông minh từ dữ liệu thật trong DB**:
   - Truy vấn các sản phẩm `Status == "ACTIVE"` (kèm `Category`, `CustomComponentGroups` + `CustomComponents`) từ `AppDbContext` (`AsNoTracking()`).
   - Chấm điểm `MatchScore` (nằm trong `(0, 1]`, làm tròn 2 chữ số) dựa trên:
     - `CategorySlug`: Nếu truyền và khớp danh mục sản phẩm $\rightarrow$ ưu tiên cao (+điểm lớn; nếu lọc theo category mà không có kết quả phù hợp ngân sách mới mở rộng).
     - `BudgetVnd`: Nếu `> 0`, sản phẩm có `BasePrice <= BudgetVnd` được cộng điểm; vượt ngân sách bị trừ điểm.
     - `GameGenres`: Ví dụ `FPS` / `Valorant` / `CS2` ưu tiên bàn phím `Hall Effect` (`8000Hz`) và chuột `< 50g` (`8000Hz`); `MOBA` / `RPG` / `Work` / `Code` ưu tiên bàn phím `75%` `Gasket Mount` hoặc chuột công thái học; `Audio` / `Music` / `Mastering` ưu tiên `Open-back` / `Planar`.
     - `GripStyle`: `"palm"` ưu tiên `gripShape` = `"Công thái học"` (`gearvn-m2-ergo`); `"claw"` hoặc `"fingertip"` ưu tiên `"Đối xứng"` (`gearvn-m1-pro`).
     - `SoundPreference`: `"thock"` / `"clack"` / `"creamy"` / `"silent"` cộng điểm cho bàn phím custom hỗ trợ profile âm đó.
   - Trả về tối đa 3 `RecommendedProducts` sắp xếp theo `MatchScore` giảm dần, kèm `Reason` tiếng Việt giải thích sát cấu hình sản phẩm.
3. **Sinh `SuggestedCustomBuild` với mã linh kiện thật**:
   - Tìm sản phẩm phù hợp nhất có `IsCustomizable3D == true` và có `CustomComponentGroups` trong DB.
   - Với mỗi `CustomComponentGroup`, chọn 1 `CustomComponent` (ưu tiên `IsActive && StockQty > 0`), đặc biệt ưu tiên linh kiện có `SoundProfile` khớp `request.SoundPreference` (nếu có).
   - Đảm bảo `SuggestedCustomBuild.ProductSlug` và toàn bộ `ComponentCodes` đều tồn tại thật trong DB đã seed.

---

## 4. Ràng Buộc Kỹ Thuật

- **Không tạo Migration mới**.
- **Không lưu/cache nặng trên RAM** (Render giới hạn 512MB RAM; mọi truy vấn chỉ đọc dùng `AsNoTracking()`).
- Giữ nguyên toàn bộ 20 test hiện có (6 Baseline + 14 Auth/RBAC).

---

## 5. Tiêu Chí Nghiệm Thu (`CatalogAndAiAdvisorTests.cs`)

- [ ] `GET /api/categories`: Trả đủ 5 danh mục seed, có `SpecSchemaJson` và `ProductCount > 0`.
- [ ] `GET /api/products`:
  - Trả đúng phân trang (`page`, `pageSize`, `totalItems`, `totalPages`).
  - Lọc theo `categorySlug`, `search`, `minPrice`/`maxPrice`, `customizable3d=true`, `experienceable=true`, ẩn sản phẩm `DRAFT`.
  - Lọc thông số động: `layout=75%`, `switchType=Hall Effect`, `weightClass=50g – 65g` (khớp dữ liệu `"50g - 65g"`), `maxWeightG=50`.
  - Sắp xếp `price_asc` và `price_desc` chính xác.
- [ ] `GET /api/products/{slug}`:
  - `gearvn-k75-pro` và `gearvn-arc-01` trả đủ `Variants` (chỉ active), `Images`, `SpecsJson`.
  - Slug không tồn tại hoặc `DRAFT` trả `404`.
- [ ] `POST /api/ai/recommend-gear`:
  - Kịch bản FPS + `claw` + `budgetVnd: 5_000_000`, kịch bản `ban-phim-co` + `thock` + `budgetVnd: 6_000_000`, kịch bản `tai-nghe` + `budgetVnd: 25_000_000`:
  - Đều trả `200 OK`, `source == "mock-rule-v1"`, `recommendedProducts` không rỗng với slug thật, `suggestedCustomBuild.componentCodes` toàn bộ khớp với `CustomComponents.Code` trong DB.
- [ ] `dotnet test d:\Learning\C#\GEARVN\backend\Gearvn.slnx` PASS **100%**, `0 Error(s)`.
