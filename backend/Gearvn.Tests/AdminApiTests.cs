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

        // Soft-archive product -> hidden from public GET /api/products
        var archiveResp = await adminClient.DeleteAsync($"/api/admin/products/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, archiveResp.StatusCode);

        var publicSearch = await adminClient.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?search=gearvn-pro-studio-pad", JsonOptions);
        Assert.Empty(publicSearch!.Items);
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
        Assert.Equal(6_900_000L, overview.TodayRevenueVnd);
        Assert.Equal(6_900_000L, overview.MonthRevenueVnd);
        Assert.Equal(2, overview.TotalOrders);
        Assert.Equal(1, overview.StandardOrdersCount);
        Assert.Equal(1, overview.Custom3dOrdersCount);
        Assert.Equal(30, overview.DailyRevenue30Days.Count);
        Assert.Contains(overview.LowStockAlerts, a => a.Type == "VARIANT" && a.Code == "GVN-K75-EWH" && a.StockQty == 2);
        Assert.Contains(overview.LowStockAlerts, a => a.Type == "COMPONENT" && a.Code == "hp-m-sage" && a.StockQty == 3);
        Assert.Contains(overview.TopCustomComponents, c => c.Code == "sw-oilking" && c.TimesUsed >= 1);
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
