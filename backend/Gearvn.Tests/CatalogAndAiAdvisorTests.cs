using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.DTOs.Ai;
using Gearvn.Core.DTOs.Catalog;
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

public class CatalogAndAiAdvisorTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task GetCategories_ReturnsFiveActiveCategoriesWithSpecSchemaAndProductCounts()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var activeCat = await db.Categories.FirstAsync(c => c.Slug == "ban-phim-co");

            db.Categories.Add(new Category
            {
                Name = "Inactive Cat",
                Slug = "inactive-cat",
                SortOrder = 99,
                IsActive = false
            });
            db.Products.Add(new Product
            {
                CategoryId = activeCat.Id,
                Name = "Draft Keyboard",
                Slug = "draft-kb-hidden",
                Brand = "GEARVN",
                BasePrice = 1_000_000,
                Status = "DRAFT"
            });
            await db.SaveChangesAsync();
        }

        var response = await client.GetAsync("/api/categories");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var categories = await response.Content.ReadFromJsonAsync<List<CategoryDto>>(JsonOptions);
        Assert.NotNull(categories);
        Assert.Equal(5, categories.Count);
        Assert.DoesNotContain(categories, c => c.Slug == "inactive-cat");
        Assert.All(categories, c =>
        {
            Assert.False(string.IsNullOrWhiteSpace(c.SpecSchemaJson));
            Assert.True(c.ProductCount > 0);
        });
        Assert.Equal(
            ["ban-phim-co", "chuot-gaming", "tai-nghe", "lot-chuot", "gia-do-laptop"],
            categories.Select(c => c.Slug).ToArray());
    }

    [Fact]
    public async Task GetProducts_SupportsPaginationSortingBasicFiltersAndHidesDraftProducts()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var cat = await db.Categories.FirstAsync(c => c.Slug == "chuot-gaming");
            db.Products.Add(new Product
            {
                CategoryId = cat.Id,
                Name = "Hidden Draft Mouse",
                Slug = "hidden-draft-mouse",
                Brand = "GEARVN",
                BasePrice = 999_000,
                Status = "DRAFT"
            });
            await db.SaveChangesAsync();
        }

        // Pagination & DRAFT hidden (total 10 active products in seed)
        var page1Resp = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?page=1&pageSize=4", JsonOptions);
        Assert.NotNull(page1Resp);
        Assert.Equal(1, page1Resp.Page);
        Assert.Equal(4, page1Resp.PageSize);
        Assert.Equal(10, page1Resp.TotalItems);
        Assert.Equal(3, page1Resp.TotalPages);
        Assert.Equal(4, page1Resp.Items.Count);
        Assert.DoesNotContain(page1Resp.Items, p => p.Slug == "hidden-draft-mouse");

        // Filter by categorySlug
        var keyboards = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?categorySlug=ban-phim-co", JsonOptions);
        Assert.NotNull(keyboards);
        Assert.Equal(2, keyboards.TotalItems);
        Assert.All(keyboards.Items, p => Assert.Equal("ban-phim-co", p.CategorySlug));

        // Filter by search
        var searchResp = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?search=Titanium", JsonOptions);
        Assert.NotNull(searchResp);
        Assert.Contains(searchResp.Items, p => p.Slug == "gearvn-arc-01");

        // Filter by price range
        var priceRange = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?minPrice=2000000&maxPrice=4000000", JsonOptions);
        Assert.NotNull(priceRange);
        Assert.NotEmpty(priceRange.Items);
        Assert.All(priceRange.Items, p => Assert.InRange(p.BasePrice, 2_000_000, 4_000_000));

        // Filter by customizable3d & experienceable
        var customOnly = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?customizable3d=true", JsonOptions);
        Assert.NotNull(customOnly);
        Assert.Equal(4, customOnly.TotalItems);
        Assert.All(customOnly.Items, p => Assert.True(p.IsCustomizable3D));

        var expOnly = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?experienceable=true", JsonOptions);
        Assert.NotNull(expOnly);
        Assert.Equal(8, expOnly.TotalItems);
        Assert.All(expOnly.Items, p => Assert.True(p.IsExperienceable));

        // Sort price_asc and price_desc
        var ascResp = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?sortBy=price_asc&pageSize=20", JsonOptions);
        Assert.NotNull(ascResp);
        Assert.Equal(
            ascResp.Items.OrderBy(p => p.BasePrice).Select(p => p.BasePrice).ToList(),
            ascResp.Items.Select(p => p.BasePrice).ToList());

        var descResp = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?sortBy=price_desc&pageSize=20", JsonOptions);
        Assert.NotNull(descResp);
        Assert.Equal(
            descResp.Items.OrderByDescending(p => p.BasePrice).Select(p => p.BasePrice).ToList(),
            descResp.Items.Select(p => p.BasePrice).ToList());
    }

    [Fact]
    public async Task GetProducts_DynamicSpecsFilteringAndDashNormalization_WorksCorrectly()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        // Direct query param: layout=75%
        var layout75 = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?layout=75%25", JsonOptions);
        Assert.NotNull(layout75);
        var k75 = Assert.Single(layout75.Items);
        Assert.Equal("gearvn-k75-pro", k75.Slug);

        // specs[key] style: specs[switchType]=Hall Effect
        var hallEffect = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?specs%5BswitchType%5D=Hall%20Effect", JsonOptions);
        Assert.NotNull(hallEffect);
        var k65 = Assert.Single(hallEffect.Items);
        Assert.Equal("gearvn-k65-he", k65.Slug);

        // spec.key style: spec.layout=65%
        var layout65 = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?spec.layout=65%25", JsonOptions);
        Assert.NotNull(layout65);
        Assert.Equal("gearvn-k65-he", Assert.Single(layout65.Items).Slug);

        // Dash normalization: SpecSchemaJson uses Unicode en-dash "50g – 65g", product SpecsJson uses "50g - 65g"
        var weightClassUrl = $"/api/products?weightClass={Uri.EscapeDataString("50g – 65g")}";
        var weightClassResp = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(weightClassUrl, JsonOptions);
        Assert.NotNull(weightClassResp);
        Assert.Equal("gearvn-m2-ergo", Assert.Single(weightClassResp.Items).Slug);

        // Numeric filter: maxWeightG=50 -> M1 Pro (49g)
        var maxWeightResp = await client.GetFromJsonAsync<PagedResult<ProductSummaryDto>>(
            "/api/products?maxWeightG=50", JsonOptions);
        Assert.NotNull(maxWeightResp);
        Assert.Equal("gearvn-m1-pro", Assert.Single(maxWeightResp.Items).Slug);
    }

    [Fact]
    public async Task GetProductBySlug_ActiveReturnsDetailsWithActiveVariants_DraftOrMissingReturns404()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var k75 = await db.Products.FirstAsync(p => p.Slug == "gearvn-k75-pro");
            db.ProductVariants.Add(new ProductVariant
            {
                ProductId = k75.Id,
                Sku = "GVN-K75-INACTIVE",
                VariantCode = "k75-inactive",
                Name = "Discontinued Variant",
                StockQty = 5,
                IsActive = false
            });
            db.Products.Add(new Product
            {
                CategoryId = k75.CategoryId,
                Name = "Draft Detail Test",
                Slug = "gearvn-draft-detail",
                Brand = "GEARVN",
                BasePrice = 1_500_000,
                Status = "DRAFT"
            });
            await db.SaveChangesAsync();
        }

        var k75Resp = await client.GetAsync("/api/products/gearvn-k75-pro");
        Assert.Equal(HttpStatusCode.OK, k75Resp.StatusCode);
        var k75Detail = await k75Resp.Content.ReadFromJsonAsync<ProductDetailDto>(JsonOptions);
        Assert.NotNull(k75Detail);
        Assert.Equal("gearvn-k75-pro", k75Detail.Slug);
        Assert.False(string.IsNullOrWhiteSpace(k75Detail.SpecsJson));
        Assert.Equal(3, k75Detail.Variants.Count);
        Assert.DoesNotContain(k75Detail.Variants, v => v.VariantCode == "k75-inactive");
        Assert.Equal(6, k75Detail.Images.Count);

        var arcResp = await client.GetAsync("/api/products/gearvn-arc-01");
        Assert.Equal(HttpStatusCode.OK, arcResp.StatusCode);
        var arcDetail = await arcResp.Content.ReadFromJsonAsync<ProductDetailDto>(JsonOptions);
        Assert.NotNull(arcDetail);
        Assert.Equal(4, arcDetail.Variants.Count);
        Assert.Equal(5, arcDetail.Images.Count);
        Assert.False(string.IsNullOrWhiteSpace(arcDetail.SpecsJson));

        var notFoundResp = await client.GetAsync("/api/products/slug-does-not-exist");
        Assert.Equal(HttpStatusCode.NotFound, notFoundResp.StatusCode);

        var draftResp = await client.GetAsync("/api/products/gearvn-draft-detail");
        Assert.Equal(HttpStatusCode.NotFound, draftResp.StatusCode);
    }

    [Fact]
    public async Task RecommendGear_ReturnsMockRuleV1WithRealSlugsAndComponentCodes()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        HashSet<string> validProductSlugs;
        HashSet<string> validComponentCodes;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            validProductSlugs = (await db.Products.Where(p => p.Status == "ACTIVE").Select(p => p.Slug).ToListAsync())
                .ToHashSet(StringComparer.OrdinalIgnoreCase);
            validComponentCodes = (await db.CustomComponents.Where(c => c.IsActive).Select(c => c.Code).ToListAsync())
                .ToHashSet(StringComparer.OrdinalIgnoreCase);
        }

        // Scenario 1: FPS + claw + 5,000,000 VND
        var fpsResp = await client.PostAsJsonAsync("/api/ai/recommend-gear", new GearRecommendRequest
        {
            GameGenres = ["FPS", "Valorant"],
            GripStyle = "claw",
            BudgetVnd = 5_000_000
        });
        Assert.Equal(HttpStatusCode.OK, fpsResp.StatusCode);
        var fpsData = await fpsResp.Content.ReadFromJsonAsync<GearRecommendResponse>(JsonOptions);
        AssertValidRecommendation(fpsData, validProductSlugs, validComponentCodes);
        Assert.Equal("gearvn-m1-pro", fpsData!.RecommendedProducts[0].Slug);

        // Scenario 2: ban-phim-co + thock + 6,000,000 VND
        var kbResp = await client.PostAsJsonAsync("/api/ai/recommend-gear", new GearRecommendRequest
        {
            CategorySlug = "ban-phim-co",
            SoundPreference = "thock",
            BudgetVnd = 6_000_000
        });
        Assert.Equal(HttpStatusCode.OK, kbResp.StatusCode);
        var kbData = await kbResp.Content.ReadFromJsonAsync<GearRecommendResponse>(JsonOptions);
        AssertValidRecommendation(kbData, validProductSlugs, validComponentCodes);
        Assert.Equal("gearvn-k75-pro", kbData!.RecommendedProducts[0].Slug);
        Assert.Equal("gearvn-k75-pro", kbData.SuggestedCustomBuild!.ProductSlug);
        Assert.Contains("sw-oilking", kbData.SuggestedCustomBuild.ComponentCodes);

        // Scenario 3: tai-nghe + 25,000,000 VND
        var audioResp = await client.PostAsJsonAsync("/api/ai/recommend-gear", new GearRecommendRequest
        {
            CategorySlug = "tai-nghe",
            BudgetVnd = 25_000_000
        });
        Assert.Equal(HttpStatusCode.OK, audioResp.StatusCode);
        var audioData = await audioResp.Content.ReadFromJsonAsync<GearRecommendResponse>(JsonOptions);
        AssertValidRecommendation(audioData, validProductSlugs, validComponentCodes);
        Assert.Equal("gearvn-arc-01", audioData!.RecommendedProducts[0].Slug);
        Assert.Equal("gearvn-arc-01", audioData.SuggestedCustomBuild!.ProductSlug);
    }

    private static void AssertValidRecommendation(
        GearRecommendResponse? response,
        HashSet<string> validProductSlugs,
        HashSet<string> validComponentCodes)
    {
        Assert.NotNull(response);
        Assert.Equal("mock-rule-v1", response.Source);
        Assert.False(string.IsNullOrWhiteSpace(response.SummaryReason));
        Assert.NotEmpty(response.RecommendedProducts);
        Assert.InRange(response.RecommendedProducts.Count, 1, 3);
        Assert.All(response.RecommendedProducts, item =>
        {
            Assert.Contains(item.Slug, validProductSlugs);
            Assert.InRange(item.MatchScore, 0.01, 1.00);
            Assert.False(string.IsNullOrWhiteSpace(item.Reason));
        });

        Assert.NotNull(response.SuggestedCustomBuild);
        Assert.Contains(response.SuggestedCustomBuild.ProductSlug, validProductSlugs);
        Assert.NotEmpty(response.SuggestedCustomBuild.ComponentCodes);
        Assert.All(response.SuggestedCustomBuild.ComponentCodes, code => Assert.Contains(code, validComponentCodes));
    }

    private static async Task<GearvnCatalogWebApplicationFactory> CreateSeededFactoryAsync()
    {
        var factory = new GearvnCatalogWebApplicationFactory();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
        return factory;
    }

    private sealed class GearvnCatalogWebApplicationFactory : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"gearvn-catalog-test-{Guid.NewGuid():N}";

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:DefaultConnection", string.Empty);
            builder.UseSetting("Jwt:SecretKey", "gearvn-super-secret-test-signing-key-2026-min-32-bytes!");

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
