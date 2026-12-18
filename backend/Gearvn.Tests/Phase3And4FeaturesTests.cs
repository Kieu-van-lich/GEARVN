using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.DTOs.Auth;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Gearvn.Infrastructure.Services.Auth;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gearvn.Tests;

public class Phase3And4FeaturesTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task Task12_OrderTimeline_CustomerCancelSingleRestore_AndReorder()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        Guid padId, k75Id;
        int initialPadStock, initialVoucherUsed;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var pad = await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK");
            var k75 = await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-K75-OBS");
            padId = pad.Id;
            k75Id = k75.Id;
            initialPadStock = pad.StockQty;
            initialVoucherUsed = (await db.Vouchers.FirstAsync(v => v.Code == "GEARVN10")).UsedCount;
        }

        var reg = await (await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "t12@gearvn.vn",
            Password = "Password123!",
            FullName = "Task12 Buyer"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", reg!.AccessToken);

        // Place order with GEARVN10 (use K75 to satisfy MinOrderValue)
        var createResp = await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            PaymentMethod = "COD",
            VoucherCode = "GEARVN10",
            Items = [new CreateOrderItemRequest { VariantId = k75Id, Quantity = 1 }]
        });
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var order = await createResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);

        // Timeline has creation entry
        var fetched = await client.GetFromJsonAsync<OrderDto>($"/api/orders/{order!.OrderCode}", JsonOptions);
        Assert.NotNull(fetched!.StatusHistory);
        Assert.NotEmpty(fetched.StatusHistory);

        // Customer cancels PENDING order -> restores stock & voucher ONCE
        var cancel1 = await client.PostAsJsonAsync($"/api/orders/{order.OrderCode}/cancel", new CancelOrderRequest { Reason = "Đổi ý" });
        Assert.Equal(HttpStatusCode.OK, cancel1.StatusCode);
        var cancelledOrder = await cancel1.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.Equal("CANCELLED", cancelledOrder!.OrderStatus);
        Assert.Contains(cancelledOrder.StatusHistory, h => h.ToStatus == "CANCELLED");

        // Double cancel rejected
        var cancel2 = await client.PostAsJsonAsync($"/api/orders/{order.OrderCode}/cancel", new CancelOrderRequest());
        Assert.Equal(HttpStatusCode.Conflict, cancel2.StatusCode);
        Assert.Contains("ORDER_NOT_CANCELLABLE", await cancel2.Content.ReadAsStringAsync());

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var k75After = await db.ProductVariants.FirstAsync(v => v.Id == k75Id);
            var voucher = await db.Vouchers.FirstAsync(v => v.Code == "GEARVN10");
            Assert.Equal(14, k75After.StockQty);
            Assert.Equal(initialVoucherUsed, voucher.UsedCount);
        }

        // Cannot cancel SHIPPING order
        var shipOrder = await (await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = padId, Quantity = 1 }]
        })).Content.ReadFromJsonAsync<OrderDto>(JsonOptions);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var o = await db.Orders.FirstAsync(x => x.Id == shipOrder!.Id);
            o.OrderStatus = "SHIPPING";
            await db.SaveChangesAsync();
        }
        var cancelShip = await client.PostAsJsonAsync($"/api/orders/{shipOrder!.OrderCode}/cancel", new CancelOrderRequest());
        Assert.Equal(HttpStatusCode.Conflict, cancelShip.StatusCode);

        // Reorder adds valid item back to cart
        var reorderResp = await client.PostAsync($"/api/orders/{order.OrderCode}/reorder", null);
        Assert.Equal(HttpStatusCode.OK, reorderResp.StatusCode);
        var reorder = await reorderResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal(1, reorder.GetProperty("addedCount").GetInt32());
    }

    [Fact]
    public async Task Task13And14_WishlistMerge_CorrelationId_AndCatalogCacheInvalidation()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        // 1. Correlation ID echoed / generated
        using var corrReq = new HttpRequestMessage(HttpMethod.Get, "/api/categories");
        corrReq.Headers.Add("X-Correlation-ID", "test-corr-12345");
        var corrResp = await client.SendAsync(corrReq);
        Assert.Equal(HttpStatusCode.OK, corrResp.StatusCode);
        Assert.Equal("test-corr-12345", corrResp.Headers.GetValues("X-Correlation-ID").First());

        // 2. Wishlist CRUD + guest merge
        var reg = await (await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "wish@gearvn.vn",
            Password = "Password123!",
            FullName = "Wish User"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", reg!.AccessToken);

        var mergeResp = await client.PostAsJsonAsync("/api/wishlist/merge", new { productSlugs = new[] { "gearvn-k75-pro", "gearvn-m1-pro" } });
        Assert.Equal(HttpStatusCode.OK, mergeResp.StatusCode);
        var list = await mergeResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal(2, list.GetArrayLength());

        var firstProductId = list[0].GetProperty("productId").GetGuid();
        var delResp = await client.DeleteAsync($"/api/wishlist/items/{firstProductId}");
        Assert.Equal(HttpStatusCode.OK, delResp.StatusCode);
        var afterDel = await delResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal(1, afterDel.GetArrayLength());

        // 3. Catalog cache invalidation immediately after Admin updates product price
        var before = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>("/api/products?page=1&pageSize=12", JsonOptions);
        var k75 = before!.Items.Single(p => p.Slug == "gearvn-k75-pro");
        var adminToken = await LoginSeededAdminAsync(factory);
        using var adminClient = factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        var newPrice = k75.BasePrice + 50_000L;
        var patchResp = await adminClient.PatchAsJsonAsync($"/api/admin/products/{k75.Id}", new UpdateAdminProductRequest { BasePrice = newPrice });
        Assert.Equal(HttpStatusCode.OK, patchResp.StatusCode);

        var after = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>("/api/products?page=1&pageSize=12", JsonOptions);
        var k75After = after!.Items.Single(p => p.Slug == "gearvn-k75-pro");
        Assert.Equal(newPrice, k75After.BasePrice);
    }

    [Fact]
    public async Task Task15And16_BackInStock_VerifiedReviews_ReturnWarranty_AndAdminMfa()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        Guid padProductId, padVariantId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var pad = await db.ProductVariants.FirstAsync(v => v.Sku == "GVN-PADOBS-BLK");
            pad.StockQty = 0;
            padProductId = pad.ProductId;
            padVariantId = pad.Id;
            await db.SaveChangesAsync();
        }

        // 1. Back-in-Stock subscription triggers ONLY on 0 -> >0
        var sandbox = factory.Services.GetRequiredService<ISandboxEmailStore>();
        sandbox.Clear();
        var subResp = await client.PostAsJsonAsync($"/api/products/variants/{padVariantId}/back-in-stock", new { email = "waitlist@gearvn.vn" });
        Assert.Equal(HttpStatusCode.OK, subResp.StatusCode);

        var adminToken = await LoginSeededAdminAsync(factory);
        using var adminClient = factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        var restock1 = await adminClient.PatchAsJsonAsync($"/api/admin/variants/{padVariantId}", new UpdateAdminVariantRequest { StockQty = 5 });
        Assert.Equal(HttpStatusCode.OK, restock1.StatusCode);
        Assert.Single(sandbox.GetRecent("waitlist@gearvn.vn"));

        var restock2 = await adminClient.PatchAsJsonAsync($"/api/admin/variants/{padVariantId}", new UpdateAdminVariantRequest { StockQty = 10 });
        Assert.Equal(HttpStatusCode.OK, restock2.StatusCode);
        Assert.Single(sandbox.GetRecent("waitlist@gearvn.vn")); // No duplicate alert on 5 -> 10

        // 2. Verified Purchase Reviews (unpurchased -> 403, purchased -> 201, duplicate -> 409, histogram, admin hide)
        var buyerAuth = await (await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "buyer@gearvn.vn",
            Password = "Password123!",
            FullName = "Verified Buyer"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", buyerAuth!.AccessToken);

        var revUnpurchased = await client.PostAsJsonAsync("/api/products/gearvn-pad-obsidian/reviews", new { rating = 5, comment = "Chưa mua" });
        Assert.Equal(HttpStatusCode.Forbidden, revUnpurchased.StatusCode);

        var ord = await (await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = SampleAddress(),
            PaymentMethod = "COD",
            Items = [new CreateOrderItemRequest { VariantId = padVariantId, Quantity = 1 }]
        })).Content.ReadFromJsonAsync<OrderDto>(JsonOptions);

        var revOk = await client.PostAsJsonAsync("/api/products/gearvn-pad-obsidian/reviews", new { rating = 5, comment = "Rất bám bàn" });
        Assert.Equal(HttpStatusCode.Created, revOk.StatusCode);
        var revId = (await revOk.Content.ReadFromJsonAsync<JsonElement>(JsonOptions)).GetProperty("id").GetGuid();

        var revDup = await client.PostAsJsonAsync("/api/products/gearvn-pad-obsidian/reviews", new { rating = 4, comment = "Trùng" });
        Assert.Equal(HttpStatusCode.Conflict, revDup.StatusCode);

        var revSummary = await client.GetFromJsonAsync<JsonElement>("/api/products/gearvn-pad-obsidian/reviews", JsonOptions);
        Assert.Equal(1, revSummary.GetProperty("totalCount").GetInt32());
        Assert.Equal(1, revSummary.GetProperty("histogram").GetProperty("5").GetInt32());

        var hideResp = await adminClient.PatchAsJsonAsync($"/api/admin/reviews/{revId}", new { status = "HIDDEN" });
        Assert.Equal(HttpStatusCode.OK, hideResp.StatusCode);
        var revSummaryAfter = await client.GetFromJsonAsync<JsonElement>("/api/products/gearvn-pad-obsidian/reviews", JsonOptions);
        Assert.Equal(0, revSummaryAfter.GetProperty("totalCount").GetInt32());

        // 3. Return / Warranty (non-delivered -> 400, delivered -> 201, admin resolve)
        var itemId = ord!.Items[0].Id;
        var rwEarly = await client.PostAsJsonAsync($"/api/orders/{ord.OrderCode}/returns", new { orderItemId = itemId, requestType = "RETURN", reason = "Chưa nhận hàng" });
        Assert.Equal(HttpStatusCode.BadRequest, rwEarly.StatusCode);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var o = await db.Orders.FirstAsync(x => x.Id == ord.Id);
            o.OrderStatus = "DELIVERED";
            await db.SaveChangesAsync();
        }
        var rwOk = await client.PostAsJsonAsync($"/api/orders/{ord.OrderCode}/returns", new { orderItemId = itemId, requestType = "RETURN", reason = "Sản phẩm bị cong mép" });
        Assert.Equal(HttpStatusCode.Created, rwOk.StatusCode);
        var rwId = (await rwOk.Content.ReadFromJsonAsync<JsonElement>(JsonOptions)).GetProperty("id").GetGuid();

        var rwResolve = await adminClient.PatchAsJsonAsync($"/api/admin/returns/{rwId}", new { status = "APPROVED", resolutionNote = "Đồng ý đổi mới" });
        Assert.Equal(HttpStatusCode.OK, rwResolve.StatusCode);

        // 4. Opt-in Admin TOTP MFA (disabled by default, setup -> enable -> challenge -> TOTP login -> recovery code -> disable)
        var setup = await (await adminClient.PostAsync("/api/auth/mfa/setup", null)).Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        var secret = setup.GetProperty("secretKey").GetString()!;
        var validCode = TotpHelper.ComputeCurrentCodeForTest(secret);

        var enableResp = await adminClient.PostAsJsonAsync("/api/auth/mfa/enable", new { totpCode = validCode });
        Assert.Equal(HttpStatusCode.OK, enableResp.StatusCode);
        var recoveryCodes = (await enableResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions))
            .GetProperty("recoveryCodes").EnumerateArray().Select(e => e.GetString()!).ToList();
        Assert.NotEmpty(recoveryCodes);

        // Login without TOTP -> 403 MFA_REQUIRED
        using var anonClient = factory.CreateClient();
        var mfaChallenge = await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest { Email = "admin@gearvn.vn", Password = "Admin@123!" });
        Assert.Equal(HttpStatusCode.Forbidden, mfaChallenge.StatusCode);
        Assert.Contains("MFA_REQUIRED", await mfaChallenge.Content.ReadAsStringAsync());

        // Login with valid TOTP -> 200
        var mfaTotpOk = await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = "admin@gearvn.vn",
            Password = "Admin@123!",
            TotpCode = TotpHelper.ComputeCurrentCodeForTest(secret)
        });
        Assert.Equal(HttpStatusCode.OK, mfaTotpOk.StatusCode);

        // Login with single-use recovery code -> 200, second use -> 403
        var mfaRecOk = await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = "admin@gearvn.vn",
            Password = "Admin@123!",
            RecoveryCode = recoveryCodes[0]
        });
        Assert.Equal(HttpStatusCode.OK, mfaRecOk.StatusCode);

        var mfaRecReuse = await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = "admin@gearvn.vn",
            Password = "Admin@123!",
            RecoveryCode = recoveryCodes[0]
        });
        Assert.Equal(HttpStatusCode.Forbidden, mfaRecReuse.StatusCode);

        // Disable MFA cleanly
        var disableResp = await adminClient.PostAsJsonAsync("/api/auth/mfa/disable", new { totpCode = TotpHelper.ComputeCurrentCodeForTest(secret) });
        Assert.Equal(HttpStatusCode.OK, disableResp.StatusCode);
    }

    private static async Task<string> LoginSeededAdminAsync(GearvnPhase34Factory factory)
    {
        using var c = factory.CreateClient();
        var res = await c.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = "admin@gearvn.vn",
            Password = "Admin@123!"
        });
        var auth = await res.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        return auth!.AccessToken;
    }

    private static ShippingAddressDto SampleAddress() => new()
    {
        ReceiverName = "Nguyen Van A",
        Phone = "0901234567",
        ProvinceCity = "TP.HCM",
        District = "Quan 1",
        Ward = "Ben Nghe",
        StreetDetail = "78 Hoang Hoa Tham"
    };

    private static async Task<GearvnPhase34Factory> CreateSeededFactoryAsync()
    {
        var factory = new GearvnPhase34Factory();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
        return factory;
    }

    private sealed class GearvnPhase34Factory : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"gearvn-p34-test-{Guid.NewGuid():N}";

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:DefaultConnection", string.Empty);
            builder.UseSetting("Jwt:SecretKey", "gearvn-super-secret-test-signing-key-2026-min-32-bytes!");
            builder.UseSetting("Jwt:Issuer", "Gearvn.Api");
            builder.UseSetting("Jwt:Audience", "Gearvn.Web");
            builder.UseSetting("ReturnWarrantyPolicy:ReturnWindowDays", "7");
            builder.UseSetting("ReturnWarrantyPolicy:WarrantyWindowDays", "365");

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
