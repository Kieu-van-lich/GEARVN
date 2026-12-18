using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.DTOs.Auth;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.DTOs.Customizer;
using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gearvn.Tests;

public class CustomizerTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private static readonly string[] ValidK75BuildCodes =
    [
        "case-obsidian",
        "plate-pc",
        "sw-oilking",
        "kc-a-chalk",
        "kc-m-obsidian",
        "kc-ac-vermilion",
        "k75-srv-lube"
    ];

    [Fact]
    public async Task GetCatalog_ReturnsActiveGroupsFor3DProducts_And404ForUnsupportedOrMissing()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        // K-75, K-65 HE, ARC-01, M1 Pro must return 200 with active groups & options
        foreach (var slug in new[] { "gearvn-k75-pro", "gearvn-k65-he", "gearvn-arc-01", "gearvn-m1-pro" })
        {
            var resp = await client.GetAsync($"/api/customizer/{slug}");
            Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

            var catalog = await resp.Content.ReadFromJsonAsync<CustomizerCatalogDto>(JsonOptions);
            Assert.NotNull(catalog);
            Assert.Equal(slug, catalog.ProductSlug);
            Assert.NotEmpty(catalog.Groups);
            Assert.All(catalog.Groups, g => Assert.NotEmpty(g.Options));

            if (slug == "gearvn-k65-he")
            {
                Assert.Equal("KEYBOARD_65", catalog.Model3DType);
                Assert.All(catalog.Groups.SelectMany(g => g.Options), o => Assert.StartsWith("k65-", o.Code));
            }
        }

        // Unsupported 3D products (gearvn-m2-ergo, gearvn-pad-obsidian) & unknown slug -> 404
        var m2Resp = await client.GetAsync("/api/customizer/gearvn-m2-ergo");
        Assert.Equal(HttpStatusCode.NotFound, m2Resp.StatusCode);

        var unsupportedResp = await client.GetAsync("/api/customizer/gearvn-pad-obsidian");
        Assert.Equal(HttpStatusCode.NotFound, unsupportedResp.StatusCode);

        var missingResp = await client.GetAsync("/api/customizer/non-existent-product");
        Assert.Equal(HttpStatusCode.NotFound, missingResp.StatusCode);
    }

    [Fact]
    public async Task CalculatePrice_ComputesExactBomAndRejectsIncompatibleInvalidOrOutOfStockBuilds()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        // 1. Valid K-75 build -> exact BOM & total price
        var validResp = await client.PostAsJsonAsync("/api/customizer/calculate-price", new CalculatePriceRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = [.. ValidK75BuildCodes],
            EngravingText = "TRIS ATELIER"
        });
        Assert.Equal(HttpStatusCode.OK, validResp.StatusCode);
        var validPrice = await validResp.Content.ReadFromJsonAsync<CalculatePriceResponse>(JsonOptions);
        Assert.NotNull(validPrice);
        Assert.True(validPrice.IsValid);
        Assert.True(validPrice.IsInStock);
        Assert.Equal(1_072_500L, validPrice.BasePrice);
        Assert.Equal(1_890_000L, validPrice.ComponentsTotal);
        Assert.Equal(2_962_500L, validPrice.TotalPrice);
        Assert.Equal(7, validPrice.BomItems.Count);
        Assert.Contains("thock", validPrice.SoundProfileSummary, StringComparison.OrdinalIgnoreCase);

        // 2. Incompatible pair: case-pc + plate-brass -> IsValid = false
        var incompatResp = await client.PostAsJsonAsync("/api/customizer/calculate-price", new CalculatePriceRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = ["case-pc", "plate-brass", "sw-oilking", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion"]
        });
        var incompatPrice = await incompatResp.Content.ReadFromJsonAsync<CalculatePriceResponse>(JsonOptions);
        Assert.False(incompatPrice!.IsValid);
        Assert.NotEmpty(incompatPrice.CompatibilityErrors);

        // 3. Missing required group (omit keycapAccent) -> IsValid = false
        var missingGroupResp = await client.PostAsJsonAsync("/api/customizer/calculate-price", new CalculatePriceRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = ["case-obsidian", "plate-pc", "sw-oilking", "kc-a-chalk", "kc-m-obsidian"]
        });
        var missingGroupPrice = await missingGroupResp.Content.ReadFromJsonAsync<CalculatePriceResponse>(JsonOptions);
        Assert.False(missingGroupPrice!.IsValid);

        // 4. Two options in SINGLE group (plate-fr4 + plate-pc) -> IsValid = false
        var multiSingleResp = await client.PostAsJsonAsync("/api/customizer/calculate-price", new CalculatePriceRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = ["case-obsidian", "plate-fr4", "plate-pc", "sw-oilking", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion"]
        });
        var multiSinglePrice = await multiSingleResp.Content.ReadFromJsonAsync<CalculatePriceResponse>(JsonOptions);
        Assert.False(multiSinglePrice!.IsValid);

        // 5. Foreign component code (M1 Pro shell on K-75) -> IsValid = false
        var foreignResp = await client.PostAsJsonAsync("/api/customizer/calculate-price", new CalculatePriceRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = ["case-obsidian", "plate-pc", "sw-oilking", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion", "ms-s-carbon"]
        });
        var foreignPrice = await foreignResp.Content.ReadFromJsonAsync<CalculatePriceResponse>(JsonOptions);
        Assert.False(foreignPrice!.IsValid);

        // 6. Out-of-stock component -> OutOfStockCodes & IsInStock = false
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var swCream = await db.CustomComponents.FirstAsync(c => c.Code == "sw-cream");
            swCream.StockQty = 0;
            await db.SaveChangesAsync();
        }

        var oosResp = await client.PostAsJsonAsync("/api/customizer/calculate-price", new CalculatePriceRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = ["case-obsidian", "plate-pc", "sw-cream", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion"]
        });
        var oosPrice = await oosResp.Content.ReadFromJsonAsync<CalculatePriceResponse>(JsonOptions);
        Assert.True(oosPrice!.IsValid);
        Assert.False(oosPrice.IsInStock);
        Assert.Contains("sw-cream", oosPrice.OutOfStockCodes);
    }

    [Fact]
    public async Task Configurations_SaveRestoreMyAndValidationGuards_WorkCorrectly()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var userClient = factory.CreateClient();
        using var otherClient = factory.CreateClient();

        var regUser = await (await userClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "builder1@gearvn.vn",
            Password = "Password123!",
            FullName = "Builder One"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        var regOther = await (await otherClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "builder2@gearvn.vn",
            Password = "Password123!",
            FullName = "Builder Two"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);

        // /my requires JWT -> 401 when anonymous
        var anonMyResp = await userClient.GetAsync("/api/customizer/configurations/my");
        Assert.Equal(HttpStatusCode.Unauthorized, anonMyResp.StatusCode);

        userClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", regUser!.AccessToken);
        otherClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", regOther!.AccessToken);

        // Reject data: base64 PreviewImageUrl -> 400
        var base64Resp = await userClient.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = [.. ValidK75BuildCodes],
            PreviewImageUrl = "data:image/png;base64,iVBORw0KGgo="
        });
        Assert.Equal(HttpStatusCode.BadRequest, base64Resp.StatusCode);

        // Reject protocol-relative PreviewImageUrl (//evil.com/...) -> 400
        var protoRelativeResp = await userClient.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = [.. ValidK75BuildCodes],
            PreviewImageUrl = "//evil.example/preview.png"
        });
        Assert.Equal(HttpStatusCode.BadRequest, protoRelativeResp.StatusCode);

        // Reject malformed absolute URL without host -> 400
        var badSchemeResp = await userClient.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = [.. ValidK75BuildCodes],
            PreviewImageUrl = "https://"
        });
        Assert.Equal(HttpStatusCode.BadRequest, badSchemeResp.StatusCode);

        // Reject control characters in EngravingText -> 400
        var ctrlEngravingResp = await userClient.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = [.. ValidK75BuildCodes],
            EngravingText = "LINE1\nLINE2"
        });
        Assert.Equal(HttpStatusCode.BadRequest, ctrlEngravingResp.StatusCode);

        // Reject incompatible build (case-pc + plate-brass) -> 400
        var incompatibleSaveResp = await userClient.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = ["case-pc", "plate-brass", "sw-oilking", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion"]
        });
        Assert.Equal(HttpStatusCode.BadRequest, incompatibleSaveResp.StatusCode);

        // Reject out-of-stock component -> 409 Conflict
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var swSilent = await db.CustomComponents.FirstAsync(c => c.Code == "sw-silent");
            swSilent.StockQty = 0;
            await db.SaveChangesAsync();
        }

        var oosSaveResp = await userClient.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = ["case-obsidian", "plate-pc", "sw-silent", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion"]
        });
        Assert.Equal(HttpStatusCode.Conflict, oosSaveResp.StatusCode);

        // Valid save -> 201 Created + ShareCode
        var saveResp = await userClient.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = [.. ValidK75BuildCodes],
            EngravingText = "SONNY",
            PreviewImageUrl = "/images/custom/k75-sonny.webp"
        });
        Assert.Equal(HttpStatusCode.Created, saveResp.StatusCode);
        var saved = await saveResp.Content.ReadFromJsonAsync<SavedConfigurationDto>(JsonOptions);
        Assert.NotNull(saved);
        Assert.StartsWith("K75-", saved.ShareCode);
        Assert.Equal(2_962_500L, saved.ComputedPrice);
        Assert.Equal("SONNY", saved.EngravingText);

        // Restore case-insensitively via GET /api/customizer/configurations/{shareCode}
        var restoreResp = await otherClient.GetAsync($"/api/customizer/configurations/{saved.ShareCode.ToLowerInvariant()}");
        Assert.Equal(HttpStatusCode.OK, restoreResp.StatusCode);
        var restored = await restoreResp.Content.ReadFromJsonAsync<SavedConfigurationDto>(JsonOptions);
        Assert.NotNull(restored);
        Assert.Equal(saved.Id, restored.Id);
        Assert.Equal(2_962_500L, restored.Pricing.TotalPrice);
        Assert.True(restored.Pricing.IsValid);

        // /my returns only owner's saved configurations
        var myConfigs = await userClient.GetFromJsonAsync<List<SavedConfigurationDto>>(
            "/api/customizer/configurations/my", JsonOptions);
        Assert.Single(myConfigs!, c => c.ShareCode == saved.ShareCode);

        var otherConfigs = await otherClient.GetFromJsonAsync<List<SavedConfigurationDto>>(
            "/api/customizer/configurations/my", JsonOptions);
        Assert.Empty(otherConfigs!);
    }

    [Fact]
    public async Task EndToEnd_SaveK75CustomBuild_AddToCartByShareCode_CheckoutDecrementsComponentStock()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Cart-Session", "customizer-e2e-session");

        Dictionary<string, int> stockBefore;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            stockBefore = await db.CustomComponents
                .Where(c => ValidK75BuildCodes.Contains(c.Code))
                .ToDictionaryAsync(c => c.Code, c => c.StockQty);
        }

        // 1. Save custom K-75 build (Task #4)
        var saveResp = await client.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = [.. ValidK75BuildCodes],
            EngravingText = "E2E TEST",
            PreviewImageUrl = "https://cdn.gearvn.vn/renders/k75-e2e.webp"
        });
        Assert.Equal(HttpStatusCode.Created, saveResp.StatusCode);
        var saved = await saveResp.Content.ReadFromJsonAsync<SavedConfigurationDto>(JsonOptions);
        Assert.NotNull(saved);

        // 2. Add to cart by ShareCode (Task #3)
        var addCartResp = await client.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest
        {
            ShareCode = saved.ShareCode,
            Quantity = 1
        });
        Assert.Equal(HttpStatusCode.OK, addCartResp.StatusCode);
        var cart = await addCartResp.Content.ReadFromJsonAsync<CartDto>(JsonOptions);
        var cartItem = Assert.Single(cart!.Items);
        Assert.Equal("CUSTOM_3D", cartItem.ItemType);
        Assert.Equal(2_962_500L, cartItem.UnitPrice);

        // 3. Place order (Task #3) -> must deduct every selected CustomComponent's StockQty by 1
        var orderResp = await client.PostAsJsonAsync("/api/orders", new CreateOrderRequest
        {
            ShippingAddress = new ShippingAddressDto
            {
                ReceiverName = "Custom Builder",
                Phone = "0905556667",
                ProvinceCity = "TP.HCM",
                District = "Tan Binh",
                Ward = "Phuong 2",
                StreetDetail = "78 Hoang Hoa Tham"
            },
            GuestEmail = "custom3d@gearvn.vn",
            PaymentMethod = "COD"
        });
        Assert.Equal(HttpStatusCode.Created, orderResp.StatusCode);
        var order = await orderResp.Content.ReadFromJsonAsync<OrderDto>(JsonOptions);
        Assert.NotNull(order);
        Assert.Equal(2_962_500L, order.TotalAmount);
        var orderItem = Assert.Single(order.Items);
        Assert.Equal("CUSTOM_3D", orderItem.ItemType);
        Assert.Equal(saved.ShareCode, orderItem.SkuOrBuildCode);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var stockAfter = await db.CustomComponents
                .Where(c => ValidK75BuildCodes.Contains(c.Code))
                .ToDictionaryAsync(c => c.Code, c => c.StockQty);

            foreach (var code in ValidK75BuildCodes)
            {
                Assert.Equal(stockBefore[code] - 1, stockAfter[code]);
            }
        }
    }

    private static async Task<GearvnCustomizerWebApplicationFactory> CreateSeededFactoryAsync()
    {
        var factory = new GearvnCustomizerWebApplicationFactory();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
        return factory;
    }

    private sealed class GearvnCustomizerWebApplicationFactory : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"gearvn-customizer-test-{Guid.NewGuid():N}";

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
