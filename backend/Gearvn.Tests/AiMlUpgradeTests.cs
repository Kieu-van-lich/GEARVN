using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.DTOs.Ai;
using Gearvn.Core.Entities;
using Gearvn.Infrastructure.Data;
using Gearvn.Infrastructure.Services.Ai;
using Gearvn.Infrastructure.Services.Customizer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gearvn.Tests;

public class AiMlUpgradeTests
{
    private static readonly JsonSerializerOptions CamelCaseJson = new(JsonSerializerDefaults.Web);

    private static async Task<AppDbContext> CreateSeededDbAsync()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase($"gearvn-ai-upgrade-{Guid.NewGuid()}")
            .Options;

        var db = new AppDbContext(options);
        await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
        return db;
    }

    private sealed class StubHttpMessageHandler(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> handler) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken) => handler(request, cancellationToken);
    }

    private sealed class StubHttpClientFactory(HttpClient client) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => client;
    }

    [Fact]
    public async Task HttpAiAdvisor_PreservesValidBudgetExceededNoMatch_WithoutFallingBack()
    {
        await using var db = await CreateSeededDbAsync();
        var obs = new AiObservabilityStore();
        var fallback = new MockAiAdvisorService(db, obs);

        var remotePayload = new GearRecommendResponse
        {
            Source = "gearvn-ai-tfidf-v1",
            ModelVersion = "gearvn-hybrid-ml-v2.0",
            ResultStatus = "budget_exceeded",
            SummaryReason = "Chưa có mẫu Bàn phím cơ nào trong mức 100.000 ₫.",
            RecommendedProducts = [],
            MinCategoryPrice = 872_500
        };

        var handler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(remotePayload, options: CamelCaseJson)
            }));

        using var httpClient = new HttpClient(handler) { BaseAddress = new Uri("http://127.0.0.1:7860/") };
        var service = new HttpAiAdvisorService(
            new StubHttpClientFactory(httpClient),
            fallback,
            NullLogger<HttpAiAdvisorService>.Instance,
            db,
            new CustomizerService(db),
            obs);

        var result = await service.RecommendAsync(new GearRecommendRequest
        {
            CategorySlug = "ban-phim-co",
            BudgetVnd = 100_000
        });

        Assert.Equal("gearvn-ai-tfidf-v1", result.Source);
        Assert.Equal("budget_exceeded", result.ResultStatus);
        Assert.Empty(result.RecommendedProducts);
        Assert.Null(result.SuggestedCustomBuild);
    }

    [Fact]
    public async Task HttpAiAdvisor_ReverifiesLiveDbPriceAndCustomizerBudget_BeforeReturningToFrontend()
    {
        await using var db = await CreateSeededDbAsync();
        var obs = new AiObservabilityStore();
        var fallback = new MockAiAdvisorService(db, obs);
        var customizer = new CustomizerService(db);

        // Remote AI returns stale price & an over-budget K-75 Clack build (3.742.500 VND > 3.000.000 VND)
        var remotePayload = new GearRecommendResponse
        {
            Source = "gearvn-ai-tfidf-v1",
            ResultStatus = "ok",
            SummaryReason = "Đề xuất K-75.",
            RecommendedProducts =
            [
                new RecommendedProductDto
                {
                    Slug = "gearvn-k75-pro",
                    ActualPrice = 999_999, // Stale price
                    MatchScore = 0.88,
                    Reason = "K-75"
                }
            ],
            SuggestedCustomBuild = new SuggestedCustomBuildDto
            {
                ProductSlug = "gearvn-k75-pro",
                ComponentCodes = ["case-titanium", "plate-brass", "sw-panda", "kc-a-dolch", "kc-m-slate", "kc-ac-brass"]
            }
        };

        var handler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(remotePayload, options: CamelCaseJson)
            }));

        using var httpClient = new HttpClient(handler) { BaseAddress = new Uri("http://127.0.0.1:7860/") };
        var service = new HttpAiAdvisorService(
            new StubHttpClientFactory(httpClient),
            fallback,
            NullLogger<HttpAiAdvisorService>.Instance,
            db,
            customizer,
            obs);

        var result = await service.RecommendAsync(new GearRecommendRequest
        {
            CategorySlug = "ban-phim-co",
            SoundPreference = "clack",
            BudgetVnd = 3_000_000
        });

        Assert.Single(result.RecommendedProducts);
        // Live DB price overwrote stale 999,999
        Assert.Equal(1_072_500L, result.RecommendedProducts[0].ActualPrice);
        // Over-budget custom build (3,742,500 > 3,000,000) was stripped by .NET verifier!
        Assert.Null(result.SuggestedCustomBuild);
    }

    [Fact]
    public async Task DbFallback_EnforcesStrictCategoryBudgetAndNoUnrelated3DBuild()
    {
        await using var db = await CreateSeededDbAsync();
        var obs = new AiObservabilityStore();
        var advisor = new MockAiAdvisorService(db, obs);

        // BUG 01 / TEST 14: 100k keyboard -> empty primary list, NOT mouse/stand
        var kb100k = await advisor.RecommendAsync(new GearRecommendRequest
        {
            CategorySlug = "ban-phim-co",
            BudgetVnd = 100_000
        });
        Assert.Equal("budget_exceeded", kb100k.ResultStatus);
        Assert.Empty(kb100k.RecommendedProducts);
        Assert.Null(kb100k.SuggestedCustomBuild);

        // BUG 04 / TEST 12: Laptop stand -> NO K-75 3D build
        var standRes = await advisor.RecommendAsync(new GearRecommendRequest
        {
            CategorySlug = "gia-do-laptop",
            BudgetVnd = 500_000
        });
        Assert.NotEmpty(standRes.RecommendedProducts);
        Assert.All(standRes.RecommendedProducts, p => Assert.Equal("gia-do-laptop", p.CategorySlug));
        Assert.Null(standRes.SuggestedCustomBuild);

        // BUG 03 / TEST 08: K-65 3D build respects locked component & returns ONLY K-65 codes
        var k65Build = await advisor.Suggest3DBuildAsync(new AiSuggest3DBuildRequest
        {
            ProductSlug = "gearvn-k65-he",
            SoundPreference = "thock",
            LockedComponentCodes = ["k65-case-frost"],
            BudgetVnd = 3_000_000
        });
        Assert.Equal("ok", k65Build.Status);
        Assert.NotNull(k65Build.RecommendedBuild);
        Assert.Contains("k65-case-frost", k65Build.RecommendedBuild.ComponentCodes);
        Assert.All(k65Build.RecommendedBuild.ComponentCodes, c => Assert.StartsWith("k65-", c));
        Assert.True(k65Build.RecommendedBuild.ConfigurationTotal <= 3_000_000);

        // Bidirectional compatibility: locking case-pc on K-75 NEVER picks plate-brass
        var k75Lock = await advisor.Suggest3DBuildAsync(new AiSuggest3DBuildRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SoundPreference = "clack",
            LockedComponentCodes = ["case-pc"],
            BudgetVnd = 5_000_000
        });
        Assert.NotNull(k75Lock.RecommendedBuild);
        Assert.Contains("case-pc", k75Lock.RecommendedBuild.ComponentCodes);
        Assert.DoesNotContain("plate-brass", k75Lock.RecommendedBuild.ComponentCodes);
    }

    [Fact]
    public async Task SimilarComplementaryBundleAndObservability_WorkEndToEnd()
    {
        await using var db = await CreateSeededDbAsync();
        var obs = new AiObservabilityStore();
        var advisor = new MockAiAdvisorService(db, obs);

        // Initial insights before consultations -> honest insufficient data state
        var initInsights = await advisor.GetInsightsAsync();
        Assert.False(initInsights.HasSufficientData);
        Assert.Equal("Chưa đủ dữ liệu để đánh giá.", initInsights.StatusMessage);

        // Similar products strictly same category, never includes source
        var sim = await advisor.RecommendSimilarAsync(new AiRelatedProductsRequest { ProductSlug = "gearvn-k75-pro", Limit = 4 });
        Assert.Single(sim.Items);
        Assert.Equal("gearvn-k65-he", sim.Items[0].Slug);

        // Complementary products labeled "Có thể dùng cùng" (Mouse -> Mousepad)
        var comp = await advisor.RecommendComplementaryAsync(new AiRelatedProductsRequest { ProductSlug = "gearvn-m1-pro", Limit = 4 });
        Assert.Equal("Có thể dùng cùng", comp.SectionLabel);
        Assert.Contains(comp.Items, i => i.CategorySlug == "lot-chuot");

        // Bundle within 5M respects 3-item booking cap
        var bundleOk = await advisor.RecommendBundleAsync(new AiSetupBundleRequest
        {
            RequiredCategories = ["ban-phim-co", "chuot-gaming", "tai-nghe", "lot-chuot"],
            TotalBudgetVnd = 5_000_000,
            GameGenres = ["FPS"]
        });
        Assert.Equal("ok", bundleOk.Status);
        Assert.NotEmpty(bundleOk.Bundles);
        Assert.All(bundleOk.Bundles, b =>
        {
            Assert.True(b.TotalPrice <= 5_000_000);
            Assert.Equal(4, b.Items.Count);
            Assert.True(b.BookableSlugs.Count <= 3);
        });

        // Bundle insufficient budget reports honest shortfall
        var bundleLow = await advisor.RecommendBundleAsync(new AiSetupBundleRequest
        {
            RequiredCategories = ["ban-phim-co", "chuot-gaming", "tai-nghe"],
            TotalBudgetVnd = 500_000
        });
        Assert.Equal("insufficient_budget", bundleLow.Status);
        Assert.Empty(bundleLow.Bundles);
        Assert.True(bundleLow.MinRequiredBudget > 500_000);

        // Feedback & insights record real counters
        await advisor.RecordFeedbackAsync(new AiFeedbackRequest { FeedbackType = "helpful", SignalType = "click" }, null);
        var afterInsights = await advisor.GetInsightsAsync();
        Assert.True(afterInsights.HasSufficientData);
        Assert.Equal(1, afterInsights.TotalFeedbackCount);
        Assert.Equal(1, afterInsights.TotalClicks);
    }

    [Fact]
    public async Task CatalogSyncService_ExportsOnlyActiveCommercialDataWithoutPii()
    {
        var dbName = $"gearvn-sync-{Guid.NewGuid()}";
        var services = new ServiceCollection();
        services.AddDbContext<AppDbContext>(opt => opt.UseInMemoryDatabase(dbName));
        var sp = services.BuildServiceProvider();

        using (var scope = sp.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
            var cat = await db.Categories.FirstAsync();
            db.Products.Add(new Product
            {
                CategoryId = cat.Id,
                Name = "Draft Should Not Sync",
                Slug = "draft-never-sync",
                Brand = "GEARVN",
                BasePrice = 100_000,
                Status = "DRAFT"
            });
            await db.SaveChangesAsync();
        }

        string? capturedBody = null;
        var handler = new StubHttpMessageHandler(async (req, ct) =>
        {
            capturedBody = await req.Content!.ReadAsStringAsync(ct);
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(new
                {
                    status = "synced",
                    catalogVersion = "cat-test-v1",
                    indexedItems = 10,
                    indexedCategories = 5,
                    reindexedVectors = true
                })
            };
        });

        using var httpClient = new HttpClient(handler) { BaseAddress = new Uri("http://127.0.0.1:7860/") };
        var cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AiService:UseRemote"] = "true"
        }).Build();

        var obs = new AiObservabilityStore();
        var syncService = new AiCatalogSyncService(
            sp.GetRequiredService<IServiceScopeFactory>(),
            new StubHttpClientFactory(httpClient),
            obs,
            cfg,
            NullLogger<AiCatalogSyncService>.Instance);

        var res = await syncService.SyncCatalogAsync("unit-test");
        Assert.True(res.Succeeded);
        Assert.Equal("cat-test-v1", res.CatalogVersion);
        Assert.NotNull(capturedBody);
        Assert.Contains("gearvn-k75-pro", capturedBody);
        Assert.DoesNotContain("draft-never-sync", capturedBody);
        Assert.DoesNotContain("PasswordHash", capturedBody);
    }

    [Fact]
    public async Task HealthController_ExposesVersionAndAiContractMetadata()
    {
        await using var db = await CreateSeededDbAsync();
        var env = new StubWebHostEnvironment();
        var controller = new Gearvn.Api.Controllers.HealthController(
            db,
            env,
            NullLogger<Gearvn.Api.Controllers.HealthController>.Instance);

        var actionResult = await controller.GetHealth(CancellationToken.None);
        var ok = Assert.IsType<Microsoft.AspNetCore.Mvc.OkObjectResult>(actionResult);
        var payload = Assert.IsType<Gearvn.Api.Controllers.HealthStatusResponse>(ok.Value);
        Assert.Equal("gearvn-hybrid-ml-v2.0", payload.AiContractVersion);
        Assert.False(string.IsNullOrWhiteSpace(payload.ApplicationVersion));
        Assert.False(string.IsNullOrWhiteSpace(payload.BuildTimestamp));
    }

    [Fact]
    public async Task HttpAiAdvisor_Suggest3DBuild_RejectsRemoteBuildDroppingLockedComponent_AndFallsBackSafely()
    {
        await using var db = await CreateSeededDbAsync();
        var obs = new AiObservabilityStore();
        var fallback = new MockAiAdvisorService(db, obs);

        // Remote violates lock contract by returning a build without "k65-case-frost"
        var badBuild = new AiOptimizedBuildDto
        {
            Label = "Tampered Build",
            ProductSlug = "gearvn-k65-he",
            ConfigurationTotal = 2_400_000L,
            BudgetStatus = "within_budget",
            Compatible = true,
            InStock = true,
            ComponentCodes = ["k65-case-stealth", "k65-sw-magnetic-amber"]
        };
        var badRemoteResponse = new AiSuggest3DBuildResponse
        {
            ProductSlug = "gearvn-k65-he",
            ProductName = "GEARVN K-65 HE Magnetic",
            Status = "ok",
            MinRequiredBudget = 2_400_000L,
            Source = "remote-python-v2",
            SummaryReason = "Remote violating lock",
            RecommendedBuild = badBuild,
            Builds = [badBuild]
        };

        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = JsonContent.Create(badRemoteResponse, options: CamelCaseJson)
        }));
        using var httpClient = new HttpClient(handler) { BaseAddress = new Uri("http://127.0.0.1:7860/") };

        var service = new HttpAiAdvisorService(
            new StubHttpClientFactory(httpClient),
            fallback,
            NullLogger<HttpAiAdvisorService>.Instance,
            TimeSpan.FromSeconds(3),
            new AiServiceCircuitBreaker(),
            db,
            new CustomizerService(db),
            obs);

        var result = await service.Suggest3DBuildAsync(new AiSuggest3DBuildRequest
        {
            ProductSlug = "gearvn-k65-he",
            BudgetVnd = 4_000_000L,
            OptimizationMode = "balanced",
            SoundPreference = "Creamy",
            LockedComponentCodes = ["k65-case-frost"]
        });

        Assert.Equal("ok", result.Status);
        Assert.True(result.IsFallback);
        Assert.NotEmpty(result.Builds);
        Assert.All(result.Builds, b =>
            Assert.Contains("k65-case-frost", b.ComponentCodes, StringComparer.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task MockAiAdvisor_ReturnsIncompatibleLocks_AndNaturalVietnameseSummary_AndIsFallbackTrue()
    {
        await using var db = await CreateSeededDbAsync();
        var obs = new AiObservabilityStore();
        var mock = new MockAiAdvisorService(db, obs);

        var conflict = await mock.Suggest3DBuildAsync(new AiSuggest3DBuildRequest
        {
            ProductSlug = "gearvn-k75-pro",
            BudgetVnd = 6_000_000L,
            LockedComponentCodes = ["case-pc", "plate-brass"]
        });
        Assert.Equal("incompatible_locks", conflict.Status);
        Assert.True(conflict.IsFallback);
        Assert.Contains("case-pc", conflict.ConflictingComponentCodes, StringComparer.OrdinalIgnoreCase);
        Assert.Contains("plate-brass", conflict.ConflictingComponentCodes, StringComparer.OrdinalIgnoreCase);

        var rec = await mock.RecommendAsync(new GearRecommendRequest
        {
            CategorySlug = "tai-nghe",
            GameGenres = ["Study"],
            FreeText = "Closed-back",
            BudgetVnd = 700_000L
        });
        Assert.True(rec.IsFallback);
        Assert.DoesNotContain("Study", rec.SummaryReason, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Audio", rec.SummaryReason, StringComparison.OrdinalIgnoreCase);

        var arc01Build = await mock.Suggest3DBuildAsync(new AiSuggest3DBuildRequest
        {
            ProductSlug = "gearvn-arc-01",
            BudgetVnd = 6_000_000L,
            SoundPreference = "Clack"
        });
        Assert.Equal("ok", arc01Build.Status);
        Assert.NotEmpty(arc01Build.Builds);
    }

    [Fact]
    public void AdminAiEndpoints_RequireAuthorizeAttribute()
    {
        var controllerType = typeof(Gearvn.Api.Controllers.AiAdvisorController);
        var insights = controllerType.GetMethod(nameof(Gearvn.Api.Controllers.AiAdvisorController.GetInsights));
        var sync = controllerType.GetMethod(nameof(Gearvn.Api.Controllers.AiAdvisorController.TriggerCatalogSync));
        Assert.NotNull(insights);
        Assert.NotNull(sync);
        Assert.Contains(insights!.GetCustomAttributes(typeof(Microsoft.AspNetCore.Authorization.AuthorizeAttribute), inherit: true), _ => true);
        Assert.Contains(sync!.GetCustomAttributes(typeof(Microsoft.AspNetCore.Authorization.AuthorizeAttribute), inherit: true), _ => true);
    }

    private sealed class StubWebHostEnvironment : Microsoft.AspNetCore.Hosting.IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "Gearvn.Api";
        public Microsoft.Extensions.FileProviders.IFileProvider WebRootFileProvider { get; set; } = null!;
        public string WebRootPath { get; set; } = string.Empty;
        public string EnvironmentName { get; set; } = "Development";
        public string ContentRootPath { get; set; } = string.Empty;
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } = null!;
    }
}
