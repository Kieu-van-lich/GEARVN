# TASK #20 — Điều Chỉnh Lại Bảng Giá Niêm Yết Thực Tế Cho 10 Sản Phẩm (Không Dùng Badge Khuyến Mãi)

- **Ngày giao**: `2026-12-04`
- **Người thực thi**: `[Worker]` (`a482f5d3-7649-4051-ab12-9ff8f4bc4aa9`)
- **Mục tiêu**: Điều chỉnh lại **giá niêm yết gốc (`BasePrice` & `ProductVariant.PriceOverride`)** của 9 sản phẩm xuống mức hợp lý theo đúng tỷ lệ chủ dự án yêu cầu (giữ nguyên `Lót chuột Kính GEARVN Glass Speed`), **KHÔNG tạo giá gạch ngang hay gắn nhãn giảm giá/khuyến mãi**, đồng bộ đồng thời giữa mã nguồn Backend, Frontend, Python AI Service, Unit Tests, SQL Server local và **Somee SQL Server Production** + push GitHub auto-deploy.

---

## 1. Bảng Giá Niêm Yết Mới Chính Xác (10 Sản Phẩm & 22 Biến Thể)

### Nhóm A — Giảm còn 1/4 (chia 4)
| Sản phẩm (Slug) | BasePrice cũ | **BasePrice mới** | Biến thể (`SKU` $\rightarrow$ `PriceOverride` mới) |
| :--- | ---: | ---: | :--- |
| **GEARVN K-75 CNC Custom** (`gearvn-k75-pro`) | `4.290.000` | **`1.072.500`** | `GVN-K75-OBS`: **`1.072.500`** · `GVN-K75-TIT`: **`1.147.500`** · `GVN-K75-EWH`: **`1.122.500`** |
| **GEARVN K-65 Hall Effect** (`gearvn-k65-he`) | `3.490.000` | **`872.500`** | `GVN-K65-STL`: **`872.500`** · `GVN-K65-FRS`: **`922.500`** |
| **GEARVN M1 Pro 8K** (`gearvn-m1-pro`) | `2.690.000` | **`672.500`** | `GVN-M1P-CAR`: **`672.500`** · `GVN-M1P-CHK`: **`697.500`** · `GVN-M1P-COB`: **`672.500`** |
| **GEARVN M2 Ergo Pro** (`gearvn-m2-ergo`) | `2.390.000` | **`597.500`** | `GVN-M2E-SLT`: **`597.500`** · `GVN-M2E-SAG`: **`622.500`** |

### Nhóm B — Giảm 10 lần (chia 10)
| Sản phẩm (Slug) | BasePrice cũ | **BasePrice mới** | Biến thể (`SKU` $\rightarrow$ `PriceOverride` mới) |
| :--- | ---: | ---: | :--- |
| **GEARVN ARC-01 Titanium** (`gearvn-arc-01`) | `21.900.000` | **`2.190.000`** | `GVN-ARC01-OBS`: **`2.190.000`** · `GVN-ARC01-RAW`: **`2.240.000`** · `GVN-ARC01-COB`: **`2.190.000`** · `GVN-ARC01-SAG`: **`2.290.000`** |
| **GEARVN Studio Planar Closed** (`gearvn-arc-studio`) | `6.490.000` | **`649.000`** | `GVN-ARCST-GRF`: **`649.000`** |
| **Lót chuột GEARVN Obsidian Control XL** (`gearvn-pad-obsidian`) | `690.000` | **`69.000`** | `GVN-PADOBS-BLK`: **`69.000`** · `GVN-PADOBS-RED`: **`74.000`** |
| **Giá đỡ Laptop GEARVN Monolith CNC** (`gearvn-stand-cnc`) | `1.290.000` | **`129.000`** | `GVN-STDCNC-OBS`: **`129.000`** · `GVN-STDCNC-SLV`: **`129.000`** |
| **Giá đỡ Laptop GEARVN Slim Fold** (`gearvn-stand-fold`) | `590.000` | **`59.000`** | `GVN-STDFLD-GRF`: **`59.000`** |

### Nhóm C — Giữ nguyên giá
| Sản phẩm (Slug) | BasePrice | Biến thể (`SKU` $\rightarrow$ `PriceOverride`) |
| :--- | ---: | :--- |
| **Lót chuột Kính GEARVN Glass Speed** (`gearvn-pad-speed`) | **`1.890.000`** | `GVN-PADGLS-OBS`: **`1.890.000`** · `GVN-PADGLS-ALB`: **`1.990.000`** |

---

## 2. Danh Sách Tệp Cần Cập Nhật Đồng Bộ

1. **Backend Seeder ([`GearvnDbSeeder.cs`](file:///d:/Learning/C%23/GEARVN/backend/Gearvn.Infrastructure/Data/GearvnDbSeeder.cs))**:
   - Cập nhật toàn bộ `BasePrice` (9 sản phẩm đổi, giữ `gearvn-pad-speed`) và `PriceOverride` (20 biến thể đổi, giữ 2 biến thể `gearvn-pad-speed`).
   - **Quan trọng (Idempotent update)**: Trong `SeedProductsAsync`, bổ sung cập nhật `existingProduct.BasePrice = item.BasePrice` khi khác; trong `SeedVariantsAndImagesAsync`, chuyển từ `existingSkus` sang `Dictionary<string, ProductVariant>` để cập nhật `existingVariant.PriceOverride = v.PriceOverride` khi khác (**giữ nguyên `StockQty` hiện có**!).
2. **Backend Unit Tests (`backend/Gearvn.Tests/`)**:
   - Cập nhật các assertion số học ăn theo giá seed mới trong `DatabaseModelAndSeederTests.cs`, `CommerceAndSepayTests.cs`, `CustomizerTests.cs`, `CatalogAndAiAdvisorTests.cs` (lưu ý kiểm tra cả phí ship `FreeShippingThresholdVnd = 1_000_000` khi test đơn hàng `gearvn-pad-obsidian` `69.000` hay `gearvn-k75-pro` `1.072.500`!).
3. **Python AI Service ([`ai-service/app/recommender.py`](file:///d:/Learning/C%23/GEARVN/ai-service/app/recommender.py))**:
   - Cập nhật `base_price` của 9 sản phẩm trong `CATALOG_DOCS` cho khớp 100% bảng trên (giữ `gearvn-pad-speed = 1_890_000`), kiểm tra lại `ai-service/tests/test_ai_service.py`.
4. **Frontend Fallback & Studio Offline Catalog**:
   - [`frontend/src/components/home/HomeLanding.tsx`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/home/HomeLanding.tsx) (`defaultPrice` cho K-75, ARC-01, M1 Pro).
   - [`frontend/src/components/products/ProductsCatalogClient.tsx`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/products/ProductsCatalogClient.tsx) (`basePrice` fallback).
   - [`frontend/src/components/products/ProductDetailClient.tsx`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/products/ProductDetailClient.tsx) (`basePrice` & `effectivePrice` fallback).
   - [`frontend/src/components/studio/offline-catalog.ts`](file:///d:/Learning/C%23/GEARVN/frontend/src/components/studio/offline-catalog.ts) (`basePrice` của `gearvn-k75-pro`, `gearvn-arc-01`, `gearvn-m1-pro`, `gearvn-k65-he`).
   - **KHÔNG** thêm bất kỳ nhãn "Sale / Giảm giá / Giá gốc gạch ngang" nào — đây là điều chỉnh giá niêm yết thuần túy.

---

## 3. Kiểm Thử, Đồng Bộ Database Local + Somee & Auto-Deploy

1. **Test cục bộ**:
   - `dotnet test --nologo d:\Learning\C#\GEARVN\backend\Gearvn.slnx` $\rightarrow$ **48/48 PASS**.
   - `ai-service`: `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` $\rightarrow$ **4/4 PASS**.
   - `frontend`: `npx.cmd tsc --noEmit` & `npm.cmd run build` $\rightarrow$ **Exit 0**.
2. **Đồng bộ dữ liệu vào cả 2 SQL Server**:
   - Chạy `dotnet run --project d:\Learning\C#\GEARVN\backend\Gearvn.Api -- --seed` cho **local SQL Server** (`GearvnGearDb`).
   - Lấy Connection String Somee (`GearvnAtelierDb`) từ tab Somee đang mở (hoặc Render `gearvn-api` Environment) và chạy `dotnet run --project d:\Learning\C#\GEARVN\backend\Gearvn.Api -- --seed` cho **Somee Production DB** (KHÔNG ghi connection string vào git).
3. **Commit & Push GitHub (`origin main`)**:
   - Commit message: `chore(pricing): rebalance product and variant base prices across catalog`
   - `git push origin main` $\rightarrow$ chờ **Vercel**, **Render `gearvn-api`** và **Render `gearvn-ai-service`** hoàn tất auto-deploy.
4. **Kiểm chứng Live trên Production**:
   - Gọi `GET https://gearvn-api.onrender.com/api/products?pageSize=20` xác nhận đủ 10/10 sản phẩm trả đúng giá niêm yết mới.
   - Mở `https://gearvn-iota.vercel.app/products` trên Chrome xác nhận hiển thị đúng bảng giá mới, không lỗi console/CORS, chụp ảnh `C:\Users\Admin\.gemini\antigravity\brain\cc9804a2-5f96-4a09-8b61-0e9fc0df9a51\scratch\task20_live_prices.png` và tự xem qua `read_file` trước khi báo cáo Orchestrator.
