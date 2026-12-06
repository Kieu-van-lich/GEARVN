using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.DTOs.Ai;
using Gearvn.Infrastructure.Data;
using Gearvn.Infrastructure.Services.Ai;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gearvn.Tests;

public class AiAdvisorFallbackTests
{
    private static readonly JsonSerializerOptions CamelCaseJson = new(JsonSerializerDefaults.Web);

    private static async Task<AppDbContext> CreateSeededDbAsync()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase($"gearvn-ai-fallback-{Guid.NewGuid()}")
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
    public async Task RecommendAsync_ReturnsRemoteResponse_WhenAiServiceReturns200Ok()
    {
        await using var db = await CreateSeededDbAsync();
        var fallback = new MockAiAdvisorService(db);

        var remotePayload = new GearRecommendResponse
        {
            Source = "gearvn-ai-tfidf-v1",
            SummaryReason = "Mô hình TF-IDF gợi ý bàn phím thock tối ưu.",
            RecommendedProducts =
            [
                new RecommendedProductDto
                {
                    Slug = "gearvn-k75-pro",
                    MatchScore = 0.96,
                    Reason = "TF-IDF khớp cao với nhu cầu thock."
                }
            ],
            SuggestedCustomBuild = new SuggestedCustomBuildDto
            {
                ProductSlug = "gearvn-k75-pro",
                ComponentCodes = ["case-obsidian", "plate-pc", "sw-oilking"]
            }
        };

        var handler = new StubHttpMessageHandler((_, _) =>
        {
            var resp = new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(remotePayload, options: CamelCaseJson)
            };
            return Task.FromResult(resp);
        });

        using var httpClient = new HttpClient(handler)
        {
            BaseAddress = new Uri("http://127.0.0.1:7860/")
        };

        var service = new HttpAiAdvisorService(
            new StubHttpClientFactory(httpClient),
            fallback,
            NullLogger<HttpAiAdvisorService>.Instance);

        var result = await service.RecommendAsync(new GearRecommendRequest
        {
            GameGenres = ["MOBA"],
            SoundPreference = "thock",
            BudgetVnd = 7_000_000,
            CategorySlug = "ban-phim-co"
        });

        Assert.Equal("gearvn-ai-tfidf-v1", result.Source);
        Assert.Single(result.RecommendedProducts);
        Assert.Equal("gearvn-k75-pro", result.RecommendedProducts[0].Slug);
        Assert.NotNull(result.SuggestedCustomBuild);
        Assert.Contains("sw-oilking", result.SuggestedCustomBuild.ComponentCodes);
    }

    [Fact]
    public async Task RecommendAsync_FallsBackToMock_WhenRemoteReturns500()
    {
        await using var db = await CreateSeededDbAsync();
        var fallback = new MockAiAdvisorService(db);

        var handler = new StubHttpMessageHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.InternalServerError)));

        using var httpClient = new HttpClient(handler)
        {
            BaseAddress = new Uri("http://127.0.0.1:7860/")
        };

        var service = new HttpAiAdvisorService(
            new StubHttpClientFactory(httpClient),
            fallback,
            NullLogger<HttpAiAdvisorService>.Instance);

        var result = await service.RecommendAsync(new GearRecommendRequest
        {
            GameGenres = ["FPS"],
            GripStyle = "Claw",
            BudgetVnd = 4_000_000,
            CategorySlug = "chuot-gaming"
        });

        Assert.Equal("mock-rule-v1", result.Source);
        Assert.NotEmpty(result.RecommendedProducts);
    }

    [Fact]
    public async Task RecommendAsync_FallsBackToMock_WhenRemoteTimesOutOrThrows()
    {
        await using var db = await CreateSeededDbAsync();
        var fallback = new MockAiAdvisorService(db);

        var slowHandler = new StubHttpMessageHandler(async (_, ct) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(5), ct);
            return new HttpResponseMessage(HttpStatusCode.OK);
        });

        using var slowClient = new HttpClient(slowHandler)
        {
            BaseAddress = new Uri("http://127.0.0.1:7860/")
        };

        var timeoutService = new HttpAiAdvisorService(
            new StubHttpClientFactory(slowClient),
            fallback,
            NullLogger<HttpAiAdvisorService>.Instance,
            TimeSpan.FromMilliseconds(80));

        var timeoutResult = await timeoutService.RecommendAsync(new GearRecommendRequest
        {
            GameGenres = ["Work"],
            SoundPreference = "silent",
            BudgetVnd = 6_000_000
        });

        Assert.Equal("mock-rule-v1", timeoutResult.Source);
        Assert.NotEmpty(timeoutResult.RecommendedProducts);

        var networkErrorHandler = new StubHttpMessageHandler((_, _) =>
            throw new HttpRequestException("Simulated connection failure"));

        using var errorClient = new HttpClient(networkErrorHandler)
        {
            BaseAddress = new Uri("http://127.0.0.1:7860/")
        };

        var errorService = new HttpAiAdvisorService(
            new StubHttpClientFactory(errorClient),
            fallback,
            NullLogger<HttpAiAdvisorService>.Instance);

        var errorResult = await errorService.RecommendAsync(new GearRecommendRequest
        {
            GameGenres = ["Audio"],
            BudgetVnd = 25_000_000
        });

        Assert.Equal("mock-rule-v1", errorResult.Source);
        Assert.NotEmpty(errorResult.RecommendedProducts);
    }

    [Fact]
    public async Task RecommendAsync_FallsBackToMock_WhenBaseAddressIsNullOrEmptyRecommendations()
    {
        await using var db = await CreateSeededDbAsync();
        var fallback = new MockAiAdvisorService(db);

        using var noBaseClient = new HttpClient();
        var noBaseService = new HttpAiAdvisorService(
            new StubHttpClientFactory(noBaseClient),
            fallback,
            NullLogger<HttpAiAdvisorService>.Instance);

        var noBaseResult = await noBaseService.RecommendAsync(new GearRecommendRequest
        {
            GameGenres = ["FPS"],
            BudgetVnd = 5_000_000
        });
        Assert.Equal("mock-rule-v1", noBaseResult.Source);

        var emptyHandler = new StubHttpMessageHandler((_, _) =>
        {
            var resp = new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(new GearRecommendResponse
                {
                    Source = "remote-empty",
                    SummaryReason = "empty",
                    RecommendedProducts = []
                }, options: CamelCaseJson)
            };
            return Task.FromResult(resp);
        });

        using var emptyClient = new HttpClient(emptyHandler)
        {
            BaseAddress = new Uri("http://127.0.0.1:7860/")
        };

        var emptyService = new HttpAiAdvisorService(
            new StubHttpClientFactory(emptyClient),
            fallback,
            NullLogger<HttpAiAdvisorService>.Instance);

        var emptyResult = await emptyService.RecommendAsync(new GearRecommendRequest
        {
            GameGenres = ["FPS"],
            BudgetVnd = 5_000_000
        });
        Assert.Equal("mock-rule-v1", emptyResult.Source);
        Assert.NotEmpty(emptyResult.RecommendedProducts);
    }

    [Fact]
    public async Task RecommendAsync_FallsBackToDbAdvisor_WhenRemoteDoesNotCoverNewDynamicCategory()
    {
        await using var db = await CreateSeededDbAsync();

        var glovesCategory = new Gearvn.Core.Entities.Category
        {
            Name = "Găng tay",
            Slug = "gang-tay",
            SortOrder = 6,
            IsActive = true
        };
        db.Categories.Add(glovesCategory);
        db.Products.Add(new Gearvn.Core.Entities.Product
        {
            Category = glovesCategory,
            Name = "Găng tay Gaming",
            Slug = "gang-tay-gaming",
            Brand = "GEARVN Esports",
            BasePrice = 249_000,
            Status = "ACTIVE",
            Model3DType = "NONE"
        });
        await db.SaveChangesAsync();

        var fallback = new MockAiAdvisorService(db);

        // Remote Python AI only knows the 10 seeded items, so it returns gearvn-k75-pro even for "gang-tay"
        var remotePayload = new GearRecommendResponse
        {
            Source = "gearvn-ai-tfidf-v1",
            SummaryReason = "Remote fallback without dynamic category.",
            RecommendedProducts =
            [
                new RecommendedProductDto
                {
                    Slug = "gearvn-k75-pro",
                    MatchScore = 0.72,
                    Reason = "Seeded keyboard."
                }
            ]
        };

        var handler = new StubHttpMessageHandler((_, _) =>
        {
            var resp = new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(remotePayload, options: CamelCaseJson)
            };
            return Task.FromResult(resp);
        });

        using var httpClient = new HttpClient(handler)
        {
            BaseAddress = new Uri("http://127.0.0.1:7860/")
        };

        var service = new HttpAiAdvisorService(
            new StubHttpClientFactory(httpClient),
            fallback,
            NullLogger<HttpAiAdvisorService>.Instance);

        var result = await service.RecommendAsync(new GearRecommendRequest
        {
            CategorySlug = "gang-tay",
            GameGenres = ["FPS"],
            BudgetVnd = 500_000
        });

        Assert.Equal("mock-rule-v1", result.Source);
        Assert.Contains(result.RecommendedProducts, p => p.Slug == "gang-tay-gaming");
    }
}
