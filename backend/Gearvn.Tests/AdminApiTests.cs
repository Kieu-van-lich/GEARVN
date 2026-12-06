using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.DTOs.Auth;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.DTOs.Customizer;
using Gearvn.Core.DTOs.Showroom;
using Gearvn.Core.Entities;
using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gearvn.Tests;

public class AdminApiTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task AdminRbac_EnforcesCustomer403StaffReadWriteSplitAndAdminFullAccess()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var customerClient = await CreateAuthenticatedClientAsync(factory, "customer@gearvn.vn", "Customer@123!");
        using var staffClient = await CreateAuthenticatedClientAsync(factory, "staff@gearvn.vn", "Staff@123!");
        using var adminClient = await CreateAuthenticatedClientAsync(factory, "admin@gearvn.vn", "Admin@123!");

        // CUSTOMER -> 403 on all /api/admin/* endpoints
        Assert.Equal(HttpStatusCode.Forbidden, (await customerClient.GetAsync("/api/admin/analytics/overview")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await customerClient.GetAsync("/api/admin/products")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await customerClient.GetAsync("/api/admin/orders")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await customerClient.GetAsync("/api/admin/bookings")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await customerClient.GetAsync("/api/admin/custom-components")).StatusCode);

        // STAFF -> 200 on read/ops routes, 403 on catalog/3D mutations
        Assert.Equal(HttpStatusCode.OK, (await staffClient.GetAsync("/api/admin/analytics/overview")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await staffClient.GetAsync("/api/admin/products")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await staffClient.GetAsync("/api/admin/orders")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await staffClient.GetAsync("/api/admin/bookings")).StatusCode);

        var components = await staffClient.GetFromJsonAsync<List<AdminCustomComponentDto>>(
            "/api/admin/custom-components", JsonOptions);
        Assert.NotEmpty(components!);

        var staffCreateProd = await staffClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
        {
            CategorySlug = "lot-chuot",
            Name = "Unauthorized Staff Product",
            Slug = "staff-forbidden-prod",
            Brand = "GEARVN",
            BasePrice = 500_000
        });
        Assert.Equal(HttpStatusCode.Forbidden, staffCreateProd.StatusCode);

        var staffPatchComp = await staffClient.PatchAsJsonAsync(
            $"/api/admin/custom-components/{components![0].Id}",
            new UpdateAdminCustomComponentRequest { PriceDelta = 999_000 });
        Assert.Equal(HttpStatusCode.Forbidden, staffPatchComp.StatusCode);

        // ADMIN -> 200 on read routes and can mutate
        Assert.Equal(HttpStatusCode.OK, (await adminClient.GetAsync("/api/admin/analytics/overview")).StatusCode);
        var adminPatchComp = await adminClient.PatchAsJsonAsync(
            $"/api/admin/custom-components/{components[0].Id}",
            new UpdateAdminCustomComponentRequest { PriceDelta = components[0].PriceDelta });
        Assert.Equal(HttpStatusCode.OK, adminPatchComp.StatusCode);
    }

    [Fact]
    public async Task AdminCatalogCrud_CreatesUpdatesArchivesAndBlocksBase64Images()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var adminClient = await CreateAuthenticatedClientAsync(factory, "admin@gearvn.vn", "Admin@123!");

        // Reject data: base64 image -> 400 BadRequest
        var badImageResp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
        {
            CategorySlug = "lot-chuot",
            Name = "Bad Base64 Pad",
            Slug = "bad-base64-pad",
            Brand = "GEARVN",
            BasePrice = 890_000,
            ImageUrls = ["data:image/png;base64,AAAABBBB"]
        });
        Assert.Equal(HttpStatusCode.BadRequest, badImageResp.StatusCode);

        // Create product -> 201 Created
        var createResp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
        {
            CategorySlug = "lot-chuot",
            Name = "GEARVN Pro Studio Pad",
            Slug = "gearvn-pro-studio-pad",
            Brand = "GEARVN Surface",
            BasePrice = 890_000,
            IsExperienceable = true,
            Status = "ACTIVE",
            ImageUrls = ["/images/products/pro-studio-pad.webp"]
        });
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var created = await createResp.Content.ReadFromJsonAsync<AdminProductSummaryDto>(JsonOptions);
        Assert.NotNull(created);
        Assert.Equal("gearvn-pro-studio-pad", created.Slug);

        // Add variant -> 201 Created
        var variantResp = await adminClient.PostAsJsonAsync($"/api/admin/products/{created.Id}/variants", new CreateAdminVariantRequest
        {
            Sku = "GVN-PROPAD-BLK",
            VariantCode = "propad-black",
            Name = "Stealth Black XL",
            SwatchPrimary = "#141518",
            StockQty = 15
        });
        Assert.Equal(HttpStatusCode.Created, variantResp.StatusCode);
        var variant = await variantResp.Content.ReadFromJsonAsync<AdminVariantDto>(JsonOptions);
        Assert.Equal("GVN-PROPAD-BLK", variant!.Sku);

        // Update CustomComponent PriceDelta & StockQty
        var k75Components = await adminClient.GetFromJsonAsync<List<AdminCustomComponentDto>>(
            "/api/admin/custom-components?productSlug=gearvn-k75-pro", JsonOptions);
        var oilKing = k75Components!.First(c => c.Code == "sw-oilking");

        var patchCompResp = await adminClient.PatchAsJsonAsync($"/api/admin/custom-components/{oilKing.Id}", new UpdateAdminCustomComponentRequest
        {
            PriceDelta = 680_000,
            StockQty = 42
        });
        Assert.Equal(HttpStatusCode.OK, patchCompResp.StatusCode);
        var updatedComp = await patchCompResp.Content.ReadFromJsonAsync<AdminCustomComponentDto>(JsonOptions);
        Assert.Equal(680_000, updatedComp!.PriceDelta);
        Assert.Equal(42, updatedComp.StockQty);

        // Soft-archive product via PATCH -> hidden from public GET /api/products
        var archiveResp = await adminClient.PatchAsJsonAsync(
            $"/api/admin/products/{created.Id}",
            new UpdateAdminProductRequest { Status = "ARCHIVED" });
        Assert.Equal(HttpStatusCode.OK, archiveResp.StatusCode);

        var publicSearch = await adminClient.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?search=gearvn-pro-studio-pad", JsonOptions);
        Assert.Empty(publicSearch!.Items);

        // Reactivate via PATCH -> visible again
        var restoreResp = await adminClient.PatchAsJsonAsync(
            $"/api/admin/products/{created.Id}",
            new UpdateAdminProductRequest { Status = "ACTIVE" });
        Assert.Equal(HttpStatusCode.OK, restoreResp.StatusCode);
        var publicAfterRestore = await adminClient.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?search=gearvn-pro-studio-pad", JsonOptions);
        Assert.Single(publicAfterRestore!.Items);
    }

    [Fact]
    public async Task AdminOrders_EnforcesStateMachineAndAtomicallyRestoresStockOnCancelOrReturn()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var adminClient = await CreateAuthenticatedClientAsync(factory, "admin@gearvn.vn", "Admin@123!");

        Guid k75VariantId;
        int initialVariantStock;
        int initialVoucherUsed;
        string[] customCodes = ["case-obsidian", "plate-pc", "sw-oilking", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion"];
        Dictionary<string, int> initialComponentStock;

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var variant = await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-K75-OBS");
            k75VariantId = variant.Id;
            initialVariantStock = variant.StockQty;

            var voucher = await db.Vouchers.FirstAsync(v => v.Code == "GEARVN10");
            initialVoucherUsed = voucher.UsedCount;

            initialComponentStock = await db.CustomComponents
                .Where(c => customCodes.Contains(c.Code))
                .ToDictionaryAsync(c => c.Code, c => c.StockQty);
        }

        // 1. Place STANDARD order with GEARVN10 voucher
        var stdOrderResp = await adminClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "std.restore@gearvn.vn",
            PaymentMethod = "COD",
            VoucherCode = "GEARVN10",
            Items = [new CreateOrderItemRequest { VariantId = k75VariantId, Quantity = 1 }]
        });
        Assert.Equal(HttpStatusCode.Created, stdOrderResp.StatusCode);
        var stdOrder = await stdOrderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);

        // 2. Save & place CUSTOM_3D order
        var saveBuildResp = await adminClient.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = [.. customCodes]
        });
        var savedBuild = await saveBuildResp.Content.ReadFromJsonAsync<SavedConfigurationDto>(JsonOptions);

        var customOrderResp = await adminClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "custom.restore@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { ShareCode = savedBuild!.ShareCode, Quantity = 1 }]
        });
        Assert.Equal(HttpStatusCode.Created, customOrderResp.StatusCode);
        var customOrder = await customOrderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);

        // Verify stocks decremented after orders
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.Equal(initialVariantStock - 1, (await db.ProductVariants.FirstAsync(v => v.Id == k75VariantId)).StockQty);
            Assert.Equal(initialVoucherUsed + 1, (await db.Vouchers.FirstAsync(v => v.Code == "GEARVN10")).UsedCount);
            var afterPlace = await db.CustomComponents.Where(c => customCodes.Contains(c.Code)).ToDictionaryAsync(c => c.Code, c => c.StockQty);
            foreach (var code in customCodes)
            {
                Assert.Equal(initialComponentStock[code] - 1, afterPlace[code]);
            }
        }

        // 3. Admin transitions STANDARD order PENDING -> CONFIRMED -> CANCELLED
        var confirmStd = await adminClient.PatchAsJsonAsync($"/api/admin/orders/{stdOrder!.Id}/status",
            new UpdateOrderStatusRequest { ToStatus = "CONFIRMED", Note = "Đã gọi xác nhận" });
        Assert.Equal(HttpStatusCode.OK, confirmStd.StatusCode);

        var cancelStd = await adminClient.PatchAsJsonAsync($"/api/admin/orders/{stdOrder.Id}/status",
            new UpdateOrderStatusRequest { ToStatus = "CANCELLED", Note = "Khách đổi ý" });
        Assert.Equal(HttpStatusCode.OK, cancelStd.StatusCode);
        var cancelledDetail = await cancelStd.Content.ReadFromJsonAsync<AdminOrderDetailDto>(JsonOptions);
        Assert.Equal("CANCELLED", cancelledDetail!.OrderStatus);
        Assert.Equal(3, cancelledDetail.StatusHistories.Count);

        // Invalid transition out of CANCELLED -> 400 BadRequest
        var invalidTrans = await adminClient.PatchAsJsonAsync($"/api/admin/orders/{stdOrder.Id}/status",
            new UpdateOrderStatusRequest { ToStatus = "SHIPPING" });
        Assert.Equal(HttpStatusCode.BadRequest, invalidTrans.StatusCode);

        // 4. Admin transitions CUSTOM_3D order CONFIRMED -> BUILDING_CUSTOM -> SHIPPING -> RETURNED
        Assert.Equal(HttpStatusCode.OK, (await adminClient.PatchAsJsonAsync($"/api/admin/orders/{customOrder!.Id}/status",
            new UpdateOrderStatusRequest { ToStatus = "CONFIRMED" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await adminClient.PatchAsJsonAsync($"/api/admin/orders/{customOrder.Id}/status",
            new UpdateOrderStatusRequest { ToStatus = "BUILDING_CUSTOM" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await adminClient.PatchAsJsonAsync($"/api/admin/orders/{customOrder.Id}/status",
            new UpdateOrderStatusRequest { ToStatus = "SHIPPING" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await adminClient.PatchAsJsonAsync($"/api/admin/orders/{customOrder.Id}/status",
            new UpdateOrderStatusRequest { ToStatus = "RETURNED", Note = "Hoàn hàng nguyên seal" })).StatusCode);

        // Verify atomic restoration of SKU, custom components, AND voucher count
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.Equal(initialVariantStock, (await db.ProductVariants.FirstAsync(v => v.Id == k75VariantId)).StockQty);
            Assert.Equal(initialVoucherUsed, (await db.Vouchers.FirstAsync(v => v.Code == "GEARVN10")).UsedCount);

            var afterRestore = await db.CustomComponents.Where(c => customCodes.Contains(c.Code)).ToDictionaryAsync(c => c.Code, c => c.StockQty);
            foreach (var code in customCodes)
            {
                Assert.Equal(initialComponentStock[code], afterRestore[code]);
            }
        }
    }

    [Fact]
    public async Task AdminBookings_QrCheckInPrepChecklistAndBlockSlot_WorksEndToEnd()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var staffClient = await CreateAuthenticatedClientAsync(factory, "staff@gearvn.vn", "Staff@123!");
        var targetDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(3);

        var showrooms = await staffClient.GetFromJsonAsync<List<ShowroomDto>>("/api/showrooms", JsonOptions);
        var hcm = showrooms!.First(s => s.Slug == "gearvn-atelier-hcm-q1");
        var kbLab = hcm.Stations.First(st => st.Name == "Keyboard & Switch Lab");

        // Create a booking to test QR check-in + item prep checklist
        var bookingResp = await staffClient.PostAsJsonAsync("/api/bookings", new CreateBookingRequest
        {
            ShowroomId = hcm.Id,
            StationId = kbLab.Id,
            BookingDate = targetDate,
            TimeSlot = "14:00",
            GuestName = "Checkin Guest",
            GuestPhone = "0909888777",
            Items = [new CreateBookingItemRequest { ProductSlug = "gearvn-k75-pro" }]
        });
        var booking = await bookingResp.Content.ReadFromJsonAsync<BookingDto>(JsonOptions);

        // Check in via QR token
        var checkInResp = await staffClient.PostAsJsonAsync("/api/admin/bookings/check-in-qr", new CheckInQrRequest
        {
            QrToken = booking!.QrToken
        });
        Assert.Equal(HttpStatusCode.OK, checkInResp.StatusCode);
        var checkedIn = await checkInResp.Content.ReadFromJsonAsync<BookingDto>(JsonOptions);
        Assert.Equal("CHECKED_IN", checkedIn!.Status);

        // Mark item prepared
        var prepResp = await staffClient.PatchAsJsonAsync(
            $"/api/admin/bookings/{booking.Id}/items/{booking.Items[0].Id}/prepared",
            new UpdateBookingItemPreparedRequest { PreparedChecked = true });
        Assert.Equal(HttpStatusCode.OK, prepResp.StatusCode);
        var preppedItem = await prepResp.Content.ReadFromJsonAsync<BookingItemDto>(JsonOptions);
        Assert.True(preppedItem!.PreparedChecked);

        // Block slot 11:00 -> duplicate returns 409; availability reports BLOCKED; delete re-opens AVAILABLE
        var blockResp = await staffClient.PostAsJsonAsync($"/api/admin/stations/{kbLab.Id}/block-slot", new CreateBlockedSlotRequest
        {
            BlockedDate = targetDate,
            TimeSlot = "11:00",
            Reason = "Bảo trì quầy"
        });
        Assert.Equal(HttpStatusCode.Created, blockResp.StatusCode);
        var blocked = await blockResp.Content.ReadFromJsonAsync<BlockedSlotDto>(JsonOptions);

        var dupBlockResp = await staffClient.PostAsJsonAsync($"/api/admin/stations/{kbLab.Id}/block-slot", new CreateBlockedSlotRequest
        {
            BlockedDate = targetDate,
            TimeSlot = "11:00"
        });
        Assert.Equal(HttpStatusCode.Conflict, dupBlockResp.StatusCode);

        var availBlocked = await staffClient.GetFromJsonAsync<StationAvailabilityResponse>(
            $"/api/bookings/availability?stationId={kbLab.Id}&date={targetDate:yyyy-MM-dd}", JsonOptions);
        Assert.Equal("BLOCKED", availBlocked!.Slots.Single(s => s.TimeSlot == "11:00").Status);

        var unblockResp = await staffClient.DeleteAsync($"/api/admin/stations/blocked-slots/{blocked!.Id}");
        Assert.Equal(HttpStatusCode.NoContent, unblockResp.StatusCode);

        var availReopened = await staffClient.GetFromJsonAsync<StationAvailabilityResponse>(
            $"/api/bookings/availability?stationId={kbLab.Id}&date={targetDate:yyyy-MM-dd}", JsonOptions);
        Assert.Equal("AVAILABLE", availReopened!.Slots.Single(s => s.TimeSlot == "11:00").Status);
    }

    [Fact]
    public async Task AdminAnalytics_ReturnsRevenueStandardVsCustomSplitAndLowStockAlerts()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var adminClient = await CreateAuthenticatedClientAsync(factory, "admin@gearvn.vn", "Admin@123!");

        Guid padVariantId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var lowVariant = await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-K75-EWH");
            lowVariant.StockQty = 2; // <= 5 threshold
            var lowComp = await db.CustomComponents.FirstAsync(c => c.Code == "hp-m-sage");
            lowComp.StockQty = 3; // <= 5 threshold
            padVariantId = (await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK")).Id;
            await db.SaveChangesAsync();
        }

        // 1 STANDARD order (690k + 30k ship = 720k)
        await adminClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "ana1@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = padVariantId, Quantity = 1 }]
        });

        // 1 CUSTOM_3D order (6,180,000)
        var saved = await (await adminClient.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = ["case-obsidian", "plate-pc", "sw-oilking", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion", "k75-srv-lube"]
        })).Content.ReadFromJsonAsync<SavedConfigurationDto>(JsonOptions);

        await adminClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "ana2@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { ShareCode = saved!.ShareCode, Quantity = 1 }]
        });

        // 1 CANCELLED order -> must NOT count toward revenue
        var cancelOrder = await (await adminClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "ana3@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = padVariantId, Quantity = 1 }]
        })).Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        await adminClient.PatchAsJsonAsync($"/api/admin/orders/{cancelOrder!.Id}/status",
            new UpdateOrderStatusRequest { ToStatus = "CANCELLED" });

        var overview = await adminClient.GetFromJsonAsync<AdminAnalyticsOverviewDto>(
            "/api/admin/analytics/overview?lowStockThreshold=5", JsonOptions);

        Assert.NotNull(overview);
        Assert.Equal(3_061_500L, overview.TodayRevenueVnd);
        Assert.Equal(3_061_500L, overview.MonthRevenueVnd);
        Assert.Equal(2, overview.TotalOrders);
        Assert.Equal(1, overview.StandardOrdersCount);
        Assert.Equal(1, overview.Custom3dOrdersCount);
        Assert.Equal(30, overview.DailyRevenue30Days.Count);
        Assert.Contains(overview.LowStockAlerts, a => a.Type == "VARIANT" && a.Code == "GVN-K75-EWH" && a.StockQty == 2);
        Assert.Contains(overview.LowStockAlerts, a => a.Type == "COMPONENT" && a.Code == "hp-m-sage" && a.StockQty == 3);
        Assert.Contains(overview.TopCustomComponents, c => c.Code == "sw-oilking" && c.TimesUsed >= 1);
    }

    [Fact]
    public async Task AdminDynamicCategoryAndProduct_GlovesScenario_WorksEndToEndWithoutSchemaChanges()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var customerClient = await CreateAuthenticatedClientAsync(factory, "customer@gearvn.vn", "Customer@123!");
        using var staffClient = await CreateAuthenticatedClientAsync(factory, "staff@gearvn.vn", "Staff@123!");
        using var adminClient = await CreateAuthenticatedClientAsync(factory, "admin@gearvn.vn", "Admin@123!");

        // RBAC checks on /api/admin/categories
        Assert.Equal(HttpStatusCode.Forbidden, (await customerClient.GetAsync("/api/admin/categories")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await staffClient.GetAsync("/api/admin/categories")).StatusCode);
        var staffCreateCat = await staffClient.PostAsJsonAsync("/api/admin/categories", new CreateAdminCategoryRequest
        {
            Name = "Găng tay"
        });
        Assert.Equal(HttpStatusCode.Forbidden, staffCreateCat.StatusCode);

        // 1. Admin creates a brand new category outside the 5 seeded ones (auto Vietnamese slug)
        var createCatResp = await adminClient.PostAsJsonAsync("/api/admin/categories", new CreateAdminCategoryRequest
        {
            Name = "Găng tay",
            Description = "Găng tay trượt chuột esports giảm ma sát cổ tay"
        });
        Assert.Equal(HttpStatusCode.Created, createCatResp.StatusCode);
        var createdCat = await createCatResp.Content.ReadFromJsonAsync<AdminCategoryDto>(JsonOptions);
        Assert.NotNull(createdCat);
        Assert.Equal("gang-tay", createdCat.Slug);
        Assert.Equal("Găng tay", createdCat.Name);
        Assert.True(createdCat.IsActive);
        Assert.True(createdCat.SortOrder >= 6);

        // Duplicate category slug -> 409 Conflict
        var dupCatResp = await adminClient.PostAsJsonAsync("/api/admin/categories", new CreateAdminCategoryRequest
        {
            Name = "Găng tay"
        });
        Assert.Equal(HttpStatusCode.Conflict, dupCatResp.StatusCode);

        // Invalid SpecsJson -> 400 BadRequest (protects SQL Server JSON_VALUE computed columns)
        var badSpecsResp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
        {
            CategorySlug = "gang-tay",
            Name = "Găng tay lỗi JSON",
            Slug = "gang-tay-loi-json",
            Brand = "GEARVN",
            BasePrice = 199_000,
            SpecsJson = "{invalid-json"
        });
        Assert.Equal(HttpStatusCode.BadRequest, badSpecsResp.StatusCode);

        // 2. Admin creates "Găng tay Gaming" under "gang-tay" with image URL + initial default stock
        var createProdResp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
        {
            CategorySlug = "gang-tay",
            Name = "Găng tay Gaming",
            Slug = "gang-tay-gaming",
            Brand = "GEARVN Esports",
            BasePrice = 249_000,
            ShortDesc = "Vải sợi carbon siêu trượt, thoáng khí cho tuyển thủ FPS.",
            SpecsJson = "{\"material\":\"Vải sợi carbon\",\"size\":\"M / L\"}",
            IsCustomizable3D = false,
            IsExperienceable = true,
            Model3DType = "NONE",
            Status = "ACTIVE",
            ImageUrls = ["https://cdn.example.com/gearvn-gaming-gloves.webp"],
            InitialStockQty = 12,
            InitialVariantName = "Size M - Đen"
        });
        Assert.Equal(HttpStatusCode.Created, createProdResp.StatusCode);
        var createdProd = await createProdResp.Content.ReadFromJsonAsync<AdminProductSummaryDto>(JsonOptions);
        Assert.NotNull(createdProd);
        Assert.Equal("gang-tay", createdProd.CategorySlug);
        Assert.Equal("Găng tay", createdProd.CategoryName);
        Assert.Equal(12, createdProd.TotalStockQty);
        Assert.Single(createdProd.Variants);
        Assert.Equal("Size M - Đen", createdProd.Variants[0].Name);
        Assert.Equal("https://cdn.example.com/gearvn-gaming-gloves.webp", createdProd.PrimaryImageUrl);
        Assert.Single(createdProd.ImageUrls);

        // 3. Public catalog endpoints immediately reflect the new category and product
        var publicCategories = await customerClient.GetFromJsonAsync<List<CategoryDto>>("/api/categories", JsonOptions);
        var glovesCat = publicCategories!.Single(c => c.Slug == "gang-tay");
        Assert.Equal(1, glovesCat.ProductCount);

        var filteredProducts = await customerClient.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?categorySlug=gang-tay", JsonOptions);
        Assert.Single(filteredProducts!.Items);
        Assert.Equal("gang-tay-gaming", filteredProducts.Items[0].Slug);
        Assert.Equal("https://cdn.example.com/gearvn-gaming-gloves.webp", filteredProducts.Items[0].PrimaryImageUrl);
        Assert.Equal(12, filteredProducts.Items[0].TotalStockQty);

        var detail = await customerClient.GetFromJsonAsync<ProductDetailDto>(
            "/api/products/gang-tay-gaming", JsonOptions);
        Assert.NotNull(detail);
        Assert.Single(detail.Variants);
        Assert.Single(detail.Images);

        // 4. Customer can purchase the auto-created default variant end-to-end
        var orderResp = await customerClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "gloves.buyer@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = detail.Variants[0].Id, Quantity = 1 }]
        });
        Assert.Equal(HttpStatusCode.Created, orderResp.StatusCode);

        var detailAfterOrder = await customerClient.GetFromJsonAsync<ProductDetailDto>(
            "/api/products/gang-tay-gaming", JsonOptions);
        Assert.Equal(11, detailAfterOrder!.Variants[0].StockQty);

        // 5. Soft-deactivate & reactivate category cleanly without affecting orders/products
        var hideResp = await adminClient.DeleteAsync($"/api/admin/categories/{createdCat.Id}");
        Assert.Equal(HttpStatusCode.NoContent, hideResp.StatusCode);
        var publicAfterHide = await customerClient.GetFromJsonAsync<List<CategoryDto>>("/api/categories", JsonOptions);
        Assert.DoesNotContain(publicAfterHide!, c => c.Slug == "gang-tay");

        var reactivateResp = await adminClient.PatchAsJsonAsync(
            $"/api/admin/categories/{createdCat.Id}",
            new UpdateAdminCategoryRequest { IsActive = true, Name = "Găng tay Esports" });
        Assert.Equal(HttpStatusCode.OK, reactivateResp.StatusCode);
        var reactivated = await reactivateResp.Content.ReadFromJsonAsync<AdminCategoryDto>(JsonOptions);
        Assert.True(reactivated!.IsActive);
        Assert.Equal("Găng tay Esports", reactivated.Name);
    }

    [Fact]
    public async Task AdminCatalog_BlocksStudio3DWhenModelIsNoneAndAllowsKeyboard65()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var adminClient = await CreateAuthenticatedClientAsync(factory, "admin@gearvn.vn", "Admin@123!");

        // 1. Create product with IsCustomizable3D = true & Model3DType = "NONE" -> 400 BadRequest
        var noneWith3dResp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
        {
            CategorySlug = "lot-chuot",
            Name = "Lót chuột bật nhầm 3D",
            Slug = "lot-chuot-bat-nham-3d",
            Brand = "GEARVN",
            BasePrice = 350_000,
            IsCustomizable3D = true,
            Model3DType = "NONE",
            Status = "ACTIVE"
        });
        Assert.Equal(HttpStatusCode.BadRequest, noneWith3dResp.StatusCode);
        var noneWith3dBody = await noneWith3dResp.Content.ReadAsStringAsync();
        Assert.Contains("Sản phẩm chỉ có thể bật Studio 3D khi đã chọn mô hình 3D hợp lệ (khác NONE).", noneWith3dBody);

        // 2. Create product with invalid Model3DType -> 400 BadRequest
        var invalidModelResp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
        {
            CategorySlug = "ban-phim-co",
            Name = "Bàn phím model lạ",
            Slug = "ban-phim-model-la",
            Brand = "GEARVN",
            BasePrice = 1_200_000,
            IsCustomizable3D = true,
            Model3DType = "UNKNOWN_MODEL",
            Status = "ACTIVE"
        });
        Assert.Equal(HttpStatusCode.BadRequest, invalidModelResp.StatusCode);

        // 3. Create product with Model3DType = "KEYBOARD_65" & IsCustomizable3D = true -> 201 Created
        var k65Resp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
        {
            CategorySlug = "ban-phim-co",
            Name = "GEARVN K-65 Custom Test",
            Slug = "gearvn-k65-custom-test",
            Brand = "GEARVN Esports",
            BasePrice = 1_850_000,
            IsCustomizable3D = true,
            IsExperienceable = true,
            Model3DType = "KEYBOARD_65",
            Status = "ACTIVE"
        });
        Assert.Equal(HttpStatusCode.Created, k65Resp.StatusCode);
        var createdK65 = await k65Resp.Content.ReadFromJsonAsync<AdminProductSummaryDto>(JsonOptions);
        Assert.NotNull(createdK65);
        Assert.Equal("KEYBOARD_65", createdK65.Model3DType);
        Assert.True(createdK65.IsCustomizable3D);

        // 4. Update product to Model3DType = "NONE" while still IsCustomizable3D = true -> 400 BadRequest
        var patchNoneWhile3d = await adminClient.PatchAsJsonAsync(
            $"/api/admin/products/{createdK65.Id}",
            new UpdateAdminProductRequest { Model3DType = "NONE" });
        Assert.Equal(HttpStatusCode.BadRequest, patchNoneWhile3d.StatusCode);
        var patchNoneBody = await patchNoneWhile3d.Content.ReadAsStringAsync();
        Assert.Contains("Sản phẩm chỉ có thể bật Studio 3D khi đã chọn mô hình 3D hợp lệ (khác NONE).", patchNoneBody);

        // 5. Update product with invalid Model3DType -> 400 BadRequest
        var patchInvalidModel = await adminClient.PatchAsJsonAsync(
            $"/api/admin/products/{createdK65.Id}",
            new UpdateAdminProductRequest { Model3DType = "KEYBOARD_99" });
        Assert.Equal(HttpStatusCode.BadRequest, patchInvalidModel.StatusCode);

        // 6. Update product to Model3DType = "NONE" AND IsCustomizable3D = false -> 200 OK
        var patchDisableBoth = await adminClient.PatchAsJsonAsync(
            $"/api/admin/products/{createdK65.Id}",
            new UpdateAdminProductRequest { Model3DType = "NONE", IsCustomizable3D = false });
        Assert.Equal(HttpStatusCode.OK, patchDisableBoth.StatusCode);
        var updatedNone = await patchDisableBoth.Content.ReadFromJsonAsync<AdminProductSummaryDto>(JsonOptions);
        Assert.NotNull(updatedNone);
        Assert.Equal("NONE", updatedNone.Model3DType);
        Assert.False(updatedNone.IsCustomizable3D);

        // 7. Re-enabling IsCustomizable3D = true while Model3DType = "NONE" -> 400 BadRequest
        var patchEnableWhileNone = await adminClient.PatchAsJsonAsync(
            $"/api/admin/products/{createdK65.Id}",
            new UpdateAdminProductRequest { IsCustomizable3D = true });
        Assert.Equal(HttpStatusCode.BadRequest, patchEnableWhileNone.StatusCode);
    }

    [Fact]
    public async Task AdminHardDeleteProduct_DeletesAllChildRowsAndLocalImagesSafely()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var adminClient = await CreateAuthenticatedClientAsync(factory, "admin@gearvn.vn", "Admin@123!");

        var productsImagesRoot = LocateFrontendProductsImagesRoot();
        var tempFolderName = $"_xunit-hard-delete-test-{Guid.NewGuid():N}";
        var tempDir = Path.Combine(productsImagesRoot, tempFolderName);
        Directory.CreateDirectory(tempDir);

        var exclusiveFile = Path.Combine(tempDir, "exclusive.webp");
        var savedPreviewFile = Path.Combine(tempDir, "saved-preview.webp");
        var sharedFile = Path.Combine(tempDir, "shared.webp");
        var placeholderFile = Path.Combine(productsImagesRoot, "placeholder-gear.svg");

        try
        {
            await File.WriteAllBytesAsync(exclusiveFile, [0x52, 0x49, 0x46, 0x46]);
            await File.WriteAllBytesAsync(savedPreviewFile, [0x52, 0x49, 0x46, 0x46]);
            await File.WriteAllBytesAsync(sharedFile, [0x52, 0x49, 0x46, 0x46]);
            Assert.True(File.Exists(exclusiveFile));
            Assert.True(File.Exists(savedPreviewFile));
            Assert.True(File.Exists(sharedFile));
            Assert.True(File.Exists(placeholderFile));

            var exclusiveUrl = $"/images/products/{tempFolderName}/exclusive.webp";
            var savedPreviewUrl = $"/images/products/{tempFolderName}/saved-preview.webp";
            var sharedUrl = $"/images/products/{tempFolderName}/shared.webp";

            // Product 1: has exclusive image, shared image, and protected placeholder image
            var p1Resp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
            {
                CategorySlug = "lot-chuot",
                Name = "XUnit Hard Delete Target 1",
                Slug = "xunit-hard-delete-target-1",
                Brand = "GEARVN",
                BasePrice = 320_000,
                IsCustomizable3D = false,
                IsExperienceable = true,
                Model3DType = "NONE",
                Status = "ACTIVE",
                ImageUrls = [exclusiveUrl, sharedUrl, "/images/products/placeholder-gear.svg"],
                InitialStockQty = 8,
                InitialVariantName = "Default"
            });
            Assert.Equal(HttpStatusCode.Created, p1Resp.StatusCode);
            var prod1 = await p1Resp.Content.ReadFromJsonAsync<AdminProductSummaryDto>(JsonOptions);
            Assert.NotNull(prod1);

            // Product 2: shares shared.webp with Product 1
            var p2Resp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
            {
                CategorySlug = "lot-chuot",
                Name = "XUnit Hard Delete Shared Holder",
                Slug = "xunit-hard-delete-shared-holder",
                Brand = "GEARVN",
                BasePrice = 340_000,
                IsCustomizable3D = false,
                IsExperienceable = false,
                Model3DType = "NONE",
                Status = "ACTIVE",
                ImageUrls = [sharedUrl],
                InitialStockQty = 5
            });
            Assert.Equal(HttpStatusCode.Created, p2Resp.StatusCode);
            var prod2 = await p2Resp.Content.ReadFromJsonAsync<AdminProductSummaryDto>(JsonOptions);
            Assert.NotNull(prod2);

            // Attach child rows across ALL related tables (CartItems, BookingItems, SavedConfigurations, Reviews, CustomComponentGroups/Components)
            Guid prod1VariantId = prod1.Variants[0].Id;
            using (var scope = factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var customer = await db.Users.FirstAsync(u => u.Email == "customer@gearvn.vn");
                var showroom = await db.Showrooms.Include(s => s.Stations).FirstAsync();
                var station = showroom.Stations.First();

                var savedConfig = new SavedConfiguration
                {
                    ProductId = prod1.Id,
                    UserId = customer.Id,
                    ShareCode = "XUNITHD01",
                    SelectedComponentsJson = """{"test":"x"}""",
                    ComputedPrice = 320_000,
                    PreviewImageUrl = savedPreviewUrl
                };
                db.SavedConfigurations.Add(savedConfig);

                var cart = new Cart { SessionToken = "xunit-hd-cart-session" };
                db.Carts.Add(cart);
                await db.SaveChangesAsync();

                db.CartItems.Add(new CartItem
                {
                    CartId = cart.Id,
                    ProductId = prod1.Id,
                    VariantId = prod1VariantId,
                    Quantity = 1
                });
                db.CartItems.Add(new CartItem
                {
                    CartId = cart.Id,
                    ProductId = prod1.Id,
                    SavedConfigId = savedConfig.Id,
                    Quantity = 1
                });

                var booking = new ExperienceBooking
                {
                    BookingCode = "GVNBK-XUNITHD",
                    ShowroomId = showroom.Id,
                    StationId = station.Id,
                    BookingDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(2)),
                    TimeSlot = "10:00",
                    GuestName = "HD Guest",
                    GuestPhone = "0901112223",
                    Status = "CONFIRMED",
                    QrToken = $"QR-XUNIT-{Guid.NewGuid():N}"
                };
                db.ExperienceBookings.Add(booking);
                await db.SaveChangesAsync();

                db.BookingItems.Add(new BookingItem
                {
                    BookingId = booking.Id,
                    ProductId = prod1.Id,
                    VariantId = prod1VariantId,
                    SavedConfigId = savedConfig.Id
                });

                db.Reviews.Add(new Review
                {
                    ProductId = prod1.Id,
                    UserId = customer.Id,
                    Rating = 5,
                    Comment = "Review to be hard-deleted"
                });

                var group = new CustomComponentGroup
                {
                    ProductId = prod1.Id,
                    GroupKey = "hd-group",
                    Label = "HD Test Group",
                    SelectionType = "SINGLE",
                    SortOrder = 1
                };
                db.CustomComponentGroups.Add(group);
                await db.SaveChangesAsync();

                db.CustomComponents.Add(new CustomComponent
                {
                    GroupId = group.Id,
                    Code = "hd-comp-01",
                    Name = "HD Component",
                    PriceDelta = 0,
                    StockQty = 5
                });

                await db.SaveChangesAsync();
            }

            // Execute Hard Delete on Product 1 -> 204 NoContent
            var deleteP1Resp = await adminClient.DeleteAsync($"/api/admin/products/{prod1.Id}");
            Assert.Equal(HttpStatusCode.NoContent, deleteP1Resp.StatusCode);

            // Verify 0 rows remain across every table for Product 1
            using (var scope = factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                Assert.False(await db.Products.AnyAsync(p => p.Id == prod1.Id));
                Assert.False(await db.ProductVariants.AnyAsync(v => v.ProductId == prod1.Id));
                Assert.False(await db.ProductImages.AnyAsync(i => i.ProductId == prod1.Id));
                Assert.False(await db.CartItems.AnyAsync(ci => ci.ProductId == prod1.Id));
                Assert.False(await db.BookingItems.AnyAsync(bi => bi.ProductId == prod1.Id));
                Assert.False(await db.SavedConfigurations.AnyAsync(s => s.ProductId == prod1.Id));
                Assert.False(await db.Reviews.AnyAsync(r => r.ProductId == prod1.Id));
                Assert.False(await db.CustomComponentGroups.AnyAsync(g => g.ProductId == prod1.Id));
                Assert.False(await db.CustomComponents.AnyAsync(c => c.Code == "hd-comp-01"));
            }

            // Verify disk cleanup rules
            Assert.False(File.Exists(exclusiveFile));
            Assert.False(File.Exists(savedPreviewFile));
            Assert.True(File.Exists(sharedFile));       // Still used by Product 2!
            Assert.True(File.Exists(placeholderFile));  // Protected placeholder!

            // Deleting Product 2 removes the last reference to shared.webp and cleans empty temp folder
            var deleteP2Resp = await adminClient.DeleteAsync($"/api/admin/products/{prod2.Id}");
            Assert.Equal(HttpStatusCode.NoContent, deleteP2Resp.StatusCode);
            Assert.False(File.Exists(sharedFile));
            Assert.False(Directory.Exists(tempDir));
            Assert.True(File.Exists(placeholderFile));
        }
        finally
        {
            if (Directory.Exists(tempDir))
            {
                Directory.Delete(tempDir, recursive: true);
            }
        }
    }

    [Fact]
    public async Task AdminHardDeleteProduct_WhenReferencedByOrderItems_Returns409AndPreservesProduct()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var adminClient = await CreateAuthenticatedClientAsync(factory, "admin@gearvn.vn", "Admin@123!");

        var createResp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
        {
            CategorySlug = "lot-chuot",
            Name = "Sản phẩm đã có đơn hàng",
            Slug = "san-pham-da-co-don-hang",
            Brand = "GEARVN",
            BasePrice = 250_000,
            IsCustomizable3D = false,
            IsExperienceable = false,
            Model3DType = "NONE",
            Status = "ACTIVE",
            InitialStockQty = 5
        });
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var created = await createResp.Content.ReadFromJsonAsync<AdminProductSummaryDto>(JsonOptions);
        Assert.NotNull(created);

        // Place an order referencing this product
        var orderResp = await adminClient.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            GuestEmail = "order.blocker@gearvn.vn",
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = created.Variants[0].Id, Quantity = 1 }]
        });
        Assert.Equal(HttpStatusCode.Created, orderResp.StatusCode);

        // Attempt hard delete -> MUST return 409 Conflict and keep product intact
        var deleteResp = await adminClient.DeleteAsync($"/api/admin/products/{created.Id}");
        Assert.Equal(HttpStatusCode.Conflict, deleteResp.StatusCode);
        var body = await deleteResp.Content.ReadAsStringAsync();
        Assert.Contains("ORDER_ITEMS", body);
        Assert.Contains("Lưu trữ", body);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.True(await db.Products.AnyAsync(p => p.Id == created.Id));
        Assert.True(await db.ProductVariants.AnyAsync(v => v.ProductId == created.Id));
    }

    [Fact]
    public async Task AdminVariant_ToggleActivePreservesStockAndFullEditValidatesDuplicates()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var adminClient = await CreateAuthenticatedClientAsync(factory, "admin@gearvn.vn", "Admin@123!");

        var prodResp = await adminClient.PostAsJsonAsync("/api/admin/products", new CreateAdminProductRequest
        {
            CategorySlug = "lot-chuot",
            Name = "Variant Test Pad",
            Slug = "variant-test-pad",
            Brand = "GEARVN",
            BasePrice = 500_000,
            IsCustomizable3D = false,
            IsExperienceable = false,
            Model3DType = "NONE",
            Status = "ACTIVE"
        });
        Assert.Equal(HttpStatusCode.Created, prodResp.StatusCode);
        var prod = await prodResp.Content.ReadFromJsonAsync<AdminProductSummaryDto>(JsonOptions);
        Assert.NotNull(prod);

        var v1 = await (await adminClient.PostAsJsonAsync($"/api/admin/products/{prod.Id}/variants", new CreateAdminVariantRequest
        {
            Sku = "GVN-VTEST-01",
            VariantCode = "vtest-black",
            Name = "Black Edition",
            SwatchPrimary = "#141518",
            StockQty = 12,
            IsActive = true
        })).Content.ReadFromJsonAsync<AdminVariantDto>(JsonOptions);

        var v2 = await (await adminClient.PostAsJsonAsync($"/api/admin/products/{prod.Id}/variants", new CreateAdminVariantRequest
        {
            Sku = "GVN-VTEST-02",
            VariantCode = "vtest-white",
            Name = "White Edition",
            SwatchPrimary = "#F4F1EB",
            StockQty = 8,
            IsActive = true
        })).Content.ReadFromJsonAsync<AdminVariantDto>(JsonOptions);
        Assert.NotNull(v1);
        Assert.NotNull(v2);

        // 1. Deactivate v1 via PATCH -> IsActive = false, StockQty preserved (12), product TotalStockQty drops 20 -> 8
        var offResp = await adminClient.PatchAsJsonAsync($"/api/admin/variants/{v1.Id}", new UpdateAdminVariantRequest
        {
            IsActive = false
        });
        Assert.Equal(HttpStatusCode.OK, offResp.StatusCode);
        var v1Off = await offResp.Content.ReadFromJsonAsync<AdminVariantDto>(JsonOptions);
        Assert.False(v1Off!.IsActive);
        Assert.Equal(12, v1Off.StockQty);

        var prodWhileOff = (await adminClient.GetFromJsonAsync<PagedResult<AdminProductSummaryDto>>(
            "/api/admin/products?search=variant-test-pad", JsonOptions))!.Items.Single();
        Assert.Equal(8, prodWhileOff.TotalStockQty);

        // 2. Reactivate v1 via PATCH -> IsActive = true, StockQty preserved (12), product TotalStockQty returns to 20
        var onResp = await adminClient.PatchAsJsonAsync($"/api/admin/variants/{v1.Id}", new UpdateAdminVariantRequest
        {
            IsActive = true
        });
        Assert.Equal(HttpStatusCode.OK, onResp.StatusCode);
        var v1On = await onResp.Content.ReadFromJsonAsync<AdminVariantDto>(JsonOptions);
        Assert.True(v1On!.IsActive);
        Assert.Equal(12, v1On.StockQty);

        var prodAfterOn = (await adminClient.GetFromJsonAsync<PagedResult<AdminProductSummaryDto>>(
            "/api/admin/products?search=variant-test-pad", JsonOptions))!.Items.Single();
        Assert.Equal(20, prodAfterOn.TotalStockQty);

        // 3. Full edit: Sku (trimmed & uppercased), VariantCode, Name, StockQty, PriceOverride, SwatchPrimary
        var fullEditResp = await adminClient.PatchAsJsonAsync($"/api/admin/variants/{v1.Id}", new UpdateAdminVariantRequest
        {
            Sku = "  gvn-vtest-renamed  ",
            VariantCode = "vtest-stealth-v2",
            Name = "Stealth V2 Edition",
            StockQty = 19,
            PriceOverride = 550_000,
            SwatchPrimary = "#D84A2E",
            IsActive = true
        });
        Assert.Equal(HttpStatusCode.OK, fullEditResp.StatusCode);
        var v1Edited = await fullEditResp.Content.ReadFromJsonAsync<AdminVariantDto>(JsonOptions);
        Assert.Equal("GVN-VTEST-RENAMED", v1Edited!.Sku);
        Assert.Equal("vtest-stealth-v2", v1Edited.VariantCode);
        Assert.Equal("Stealth V2 Edition", v1Edited.Name);
        Assert.Equal(19, v1Edited.StockQty);
        Assert.Equal(550_000L, v1Edited.PriceOverride);
        Assert.Equal(550_000L, v1Edited.EffectivePrice);
        Assert.Equal("#D84A2E", v1Edited.SwatchPrimary);

        // 4. Clear PriceOverride -> null & falls back to BasePrice (500,000), keeping StockQty = 19
        var clearPriceResp = await adminClient.PatchAsJsonAsync($"/api/admin/variants/{v1.Id}", new UpdateAdminVariantRequest
        {
            ClearPriceOverride = true
        });
        Assert.Equal(HttpStatusCode.OK, clearPriceResp.StatusCode);
        var v1Cleared = await clearPriceResp.Content.ReadFromJsonAsync<AdminVariantDto>(JsonOptions);
        Assert.Null(v1Cleared!.PriceOverride);
        Assert.Equal(500_000L, v1Cleared.EffectivePrice);
        Assert.Equal(19, v1Cleared.StockQty);

        // 5. Duplicate SKU across variants -> 409 Conflict
        var dupSkuResp = await adminClient.PatchAsJsonAsync($"/api/admin/variants/{v1.Id}", new UpdateAdminVariantRequest
        {
            Sku = v2.Sku
        });
        Assert.Equal(HttpStatusCode.Conflict, dupSkuResp.StatusCode);

        // 6. Duplicate VariantCode within same product -> 409 Conflict
        var dupCodeResp = await adminClient.PatchAsJsonAsync($"/api/admin/variants/{v1.Id}", new UpdateAdminVariantRequest
        {
            VariantCode = v2.VariantCode
        });
        Assert.Equal(HttpStatusCode.Conflict, dupCodeResp.StatusCode);

        // 7. Validation errors -> 400 BadRequest (blank SKU, negative price)
        var blankSkuResp = await adminClient.PatchAsJsonAsync($"/api/admin/variants/{v1.Id}", new UpdateAdminVariantRequest
        {
            Sku = "   "
        });
        Assert.Equal(HttpStatusCode.BadRequest, blankSkuResp.StatusCode);

        var negPriceResp = await adminClient.PatchAsJsonAsync($"/api/admin/variants/{v1.Id}", new UpdateAdminVariantRequest
        {
            PriceOverride = -1000
        });
        Assert.Equal(HttpStatusCode.BadRequest, negPriceResp.StatusCode);
    }

    private static string LocateFrontendProductsImagesRoot()
    {
        var current = new DirectoryInfo(AppContext.BaseDirectory);
        while (current is not null)
        {
            var candidate = Path.Combine(current.FullName, "frontend", "public", "images", "products");
            if (Directory.Exists(candidate))
            {
                return candidate;
            }
            current = current.Parent;
        }

        throw new DirectoryNotFoundException("Không tìm thấy thư mục frontend/public/images/products.");
    }

    private static ShippingAddressDto SampleAddress() => new()
    {
        ReceiverName = "Admin Test Receiver",
        Phone = "0901234567",
        ProvinceCity = "TP.HCM",
        District = "Quan 1",
        Ward = "Ben Nghe",
        StreetDetail = "142 Nguyen Thi Minh Khai"
    };

    private static async Task<HttpClient> CreateAuthenticatedClientAsync(
        GearvnAdminWebApplicationFactory factory,
        string email,
        string password)
    {
        var client = factory.CreateClient();
        var loginResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = email,
            Password = password
        });
        loginResp.EnsureSuccessStatusCode();
        var auth = await loginResp.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);
        return client;
    }

    private static async Task<GearvnAdminWebApplicationFactory> CreateSeededFactoryAsync()
    {
        var factory = new GearvnAdminWebApplicationFactory();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
        return factory;
    }

    private sealed class GearvnAdminWebApplicationFactory : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"gearvn-admin-test-{Guid.NewGuid():N}";

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:DefaultConnection", string.Empty);
            builder.UseSetting("Jwt:SecretKey", "gearvn-super-secret-test-signing-key-2026-min-32-bytes!");
            builder.UseSetting("Jwt:Issuer", "Gearvn.Api");
            builder.UseSetting("Jwt:Audience", "Gearvn.Web");

            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<AppDbContext>>();
                services.RemoveAll<IDbContextOptionsConfiguration<AppDbContext>>();
                services.RemoveAll<AppDbContext>();
                services.AddDbContext<AppDbContext>(opt => opt.UseInMemoryDatabase(_dbName));
            });
        }
    }
}
