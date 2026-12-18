using System.Diagnostics;
using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.DTOs.Ai;
using Gearvn.Core.DTOs.Customizer;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Gearvn.Infrastructure.Services.Ai;

/// <summary>
/// Primary HTTP Gateway to Python FastAPI AI Service with:
/// - Commercial truth re-verification against live SQL DB (active status, price, stock, images)
///   and Customizer pricing/compatibility engine before returning to frontend.
/// - Clean distinction between valid no-match / budget_exceeded responses vs remote errors.
/// - Graceful degradation to DB-backed MockAiAdvisorService on timeout, HTTP 5xx, bad JSON, or uncovered dynamic categories.
/// - Real observability telemetry recording.
/// </summary>
public class HttpAiAdvisorService : IAiAdvisorClient
{
    private const string HttpClientName = "AiService";

    private static readonly JsonSerializerOptions CamelCaseJson = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly MockAiAdvisorService _fallback;
    private readonly ILogger<HttpAiAdvisorService> _logger;
    private readonly TimeSpan _requestTimeout;
    private readonly AppDbContext? _db;
    private readonly ICustomizerService? _customizer;
    private readonly AiObservabilityStore? _observability;

    [ActivatorUtilitiesConstructor]
    public HttpAiAdvisorService(
        IHttpClientFactory httpClientFactory,
        MockAiAdvisorService fallback,
        ILogger<HttpAiAdvisorService> logger,
        AppDbContext? db = null,
        ICustomizerService? customizer = null,
        AiObservabilityStore? observability = null)
        : this(httpClientFactory, fallback, logger, TimeSpan.FromSeconds(20), db, customizer, observability)
    {
    }

    public HttpAiAdvisorService(
        IHttpClientFactory httpClientFactory,
        MockAiAdvisorService fallback,
        ILogger<HttpAiAdvisorService> logger,
        TimeSpan requestTimeout,
        AppDbContext? db = null,
        ICustomizerService? customizer = null,
        AiObservabilityStore? observability = null)
    {
        _httpClientFactory = httpClientFactory;
        _fallback = fallback;
        _logger = logger;
        _requestTimeout = requestTimeout;
        _db = db;
        _customizer = customizer;
        _observability = observability;
    }

    public async Task<GearRecommendResponse> RecommendAsync(GearRecommendRequest request, CancellationToken ct = default)
    {
        var sw = Stopwatch.StartNew();
        var client = _httpClientFactory.CreateClient(HttpClientName);
        if (client.BaseAddress is null)
        {
            _logger.LogWarning("AiService BaseAddress is not configured; falling back to DB advisor.");
            return await _fallback.RecommendAsync(request, ct);
        }

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(_requestTimeout);

        try
        {
            using var response = await client.PostAsJsonAsync("internal/recommend-gear", request, CamelCaseJson, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("AiService returned HTTP {StatusCode}; falling back to DB advisor.", (int)response.StatusCode);
                return await _fallback.RecommendAsync(request, ct);
            }

            var remoteResult = await response.Content.ReadFromJsonAsync<GearRecommendResponse>(CamelCaseJson, timeoutCts.Token);
            if (remoteResult is null)
            {
                return await _fallback.RecommendAsync(request, ct);
            }

            // BUG 01 FIX: Distinguish valid no_match / budget_exceeded from broken/empty remote responses
            var isValidNoMatch = remoteResult.RecommendedProducts.Count == 0 &&
                (string.Equals(remoteResult.ResultStatus, "no_match", StringComparison.OrdinalIgnoreCase) ||
                 string.Equals(remoteResult.ResultStatus, "budget_exceeded", StringComparison.OrdinalIgnoreCase));

            if (remoteResult.RecommendedProducts.Count == 0 && !isValidNoMatch)
            {
                _logger.LogWarning("AiService returned empty recommendations without valid no-match status; falling back to DB advisor.");
                return await _fallback.RecommendAsync(request, ct);
            }

            var returnedSlugs = remoteResult.RecommendedProducts
                .Select(p => p.Slug)
                .Where(s => !string.IsNullOrWhiteSpace(s))
                .ToList();

            if (!isValidNoMatch && await _fallback.HasUncoveredCategoryProductsAsync(request, returnedSlugs, ct))
            {
                _logger.LogInformation("AiService does not cover dynamic category '{CategorySlug}'; using DB advisor.", request.CategorySlug);
                return await _fallback.RecommendAsync(request, ct);
            }

            // Re-verify commercial truth (active status, live price, stock, 3D build total & compatibility) against SQL DB
            var (hadBudgetViolation, hadCategoryViolation, hadIncompatBuild) =
                await ReconcileRecommendationWithDbAsync(remoteResult, request, ct);

            _observability?.RecordConsultation(
                "recommend-gear",
                sw.Elapsed.TotalMilliseconds,
                succeeded: true,
                usedFallback: false,
                isNoMatch: remoteResult.RecommendedProducts.Count == 0,
                hadOverBudgetViolation: hadBudgetViolation,
                hadWrongCategoryViolation: hadCategoryViolation,
                hadIncompatibleBuild: hadIncompatBuild,
                modelVersion: remoteResult.ModelVersion,
                catalogVersion: remoteResult.CatalogVersion,
                impressionCount: remoteResult.RecommendedProducts.Count);

            return remoteResult;
        }
        catch (OperationCanceledException ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "AiService timed out after {TimeoutSeconds}s; falling back to DB advisor.", _requestTimeout.TotalSeconds);
            return await _fallback.RecommendAsync(request, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or NotSupportedException)
        {
            _logger.LogWarning(ex, "AiService request failed; falling back to DB advisor.");
            return await _fallback.RecommendAsync(request, ct);
        }
    }

    public async Task<AiChatResponse> ChatAsync(AiChatRequest request, CancellationToken ct = default)
    {
        var sw = Stopwatch.StartNew();
        var client = _httpClientFactory.CreateClient(HttpClientName);
        if (client.BaseAddress is null)
        {
            return await _fallback.ChatAsync(request, ct);
        }

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(_requestTimeout);

        try
        {
            using var response = await client.PostAsJsonAsync("internal/chat", request, CamelCaseJson, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                return await _fallback.ChatAsync(request, ct);
            }

            var remote = await response.Content.ReadFromJsonAsync<AiChatResponse>(CamelCaseJson, timeoutCts.Token);
            if (remote is null || string.IsNullOrWhiteSpace(remote.Reply))
            {
                return await _fallback.ChatAsync(request, ct);
            }

            remote.Source = string.IsNullOrWhiteSpace(remote.Source) ? "gearvn-ai-tfidf-v1" : remote.Source;
            await EnrichRecommendedProductListAsync(remote.RecommendedProducts, ct);
            await EnrichRecommendedProductListAsync(remote.AlternativeProducts, ct);
            if (remote.BundleResult is not null)
            {
                await EnrichBundleWithDbAsync(remote.BundleResult, ct);
            }

            _observability?.RecordConsultation("chat", sw.Elapsed.TotalMilliseconds, true, false, remote.RecommendedProducts.Count == 0, modelVersion: remote.ModelVersion, catalogVersion: remote.CatalogVersion, impressionCount: remote.RecommendedProducts.Count);
            return remote;
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "AiService /internal/chat failed; falling back to DB chat advisor.");
            return await _fallback.ChatAsync(request, ct);
        }
    }

    public async Task<AiSuggest3DBuildResponse> Suggest3DBuildAsync(AiSuggest3DBuildRequest request, CancellationToken ct = default)
    {
        var sw = Stopwatch.StartNew();
        var client = _httpClientFactory.CreateClient(HttpClientName);
        if (client.BaseAddress is null)
        {
            return await _fallback.Suggest3DBuildAsync(request, ct);
        }

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(_requestTimeout);

        try
        {
            using var response = await client.PostAsJsonAsync("internal/suggest-3d-build", request, CamelCaseJson, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                return await _fallback.Suggest3DBuildAsync(request, ct);
            }

            var remote = await response.Content.ReadFromJsonAsync<AiSuggest3DBuildResponse>(CamelCaseJson, timeoutCts.Token);
            if (remote is null)
            {
                return await _fallback.Suggest3DBuildAsync(request, ct);
            }

            remote.Source = string.IsNullOrWhiteSpace(remote.Source) ? "gearvn-ai-tfidf-v1" : remote.Source;

            // Strictly re-verify productSlug, compatibility & exact price via .NET CustomizerService
            var hadIncompat = false;
            if (_customizer is not null && remote.Builds.Count > 0)
            {
                var verifiedBuilds = new List<AiOptimizedBuildDto>();
                foreach (var b in remote.Builds)
                {
                    if (!string.Equals(b.ProductSlug, request.ProductSlug, StringComparison.OrdinalIgnoreCase))
                    {
                        hadIncompat = true;
                        continue;
                    }
                    var calc = await _customizer.CalculatePriceAsync(new CalculatePriceRequest
                    {
                        ProductSlug = b.ProductSlug,
                        SelectedComponentCodes = b.ComponentCodes
                    }, ct);

                    if (!calc.Succeeded || calc.Data is null || !calc.Data.IsValid)
                    {
                        hadIncompat = true;
                        continue;
                    }

                    b.BasePrice = calc.Data.BasePrice;
                    b.ComponentsTotal = calc.Data.ComponentsTotal;
                    b.ConfigurationTotal = calc.Data.TotalPrice;
                    b.Compatible = calc.Data.IsValid;
                    b.InStock = calc.Data.IsInStock;
                    if (request.BudgetVnd > 0)
                    {
                        b.BudgetDifference = b.ConfigurationTotal - request.BudgetVnd;
                        b.BudgetStatus = b.BudgetDifference <= 0 ? "within_budget" : "exceeded";
                    }
                    verifiedBuilds.Add(b);
                }

                remote.Builds = verifiedBuilds;
                remote.RecommendedBuild = verifiedBuilds.FirstOrDefault(b => request.BudgetVnd <= 0 || b.ConfigurationTotal <= request.BudgetVnd);
                if (remote.RecommendedBuild is null && request.BudgetVnd > 0 && verifiedBuilds.Count > 0)
                {
                    remote.UpgradeBuild ??= verifiedBuilds[0];
                    remote.Status = "budget_exceeded";
                }
            }

            _observability?.RecordConsultation("suggest-3d-build", sw.Elapsed.TotalMilliseconds, true, false, remote.RecommendedBuild is null, hadIncompatibleBuild: hadIncompat, modelVersion: remote.ModelVersion, catalogVersion: remote.CatalogVersion);
            return remote;
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "AiService /internal/suggest-3d-build failed; falling back to DB build optimizer.");
            return await _fallback.Suggest3DBuildAsync(request, ct);
        }
    }

    public async Task<AiRelatedProductsResponse> RecommendSimilarAsync(AiRelatedProductsRequest request, CancellationToken ct = default)
    {
        var client = _httpClientFactory.CreateClient(HttpClientName);
        if (client.BaseAddress is null)
        {
            return await _fallback.RecommendSimilarAsync(request, ct);
        }

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(10));

        try
        {
            using var response = await client.PostAsJsonAsync("internal/recommend-similar", request, CamelCaseJson, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                return await _fallback.RecommendSimilarAsync(request, ct);
            }

            var remote = await response.Content.ReadFromJsonAsync<AiRelatedProductsResponse>(CamelCaseJson, timeoutCts.Token);
            if (remote is null)
            {
                return await _fallback.RecommendSimilarAsync(request, ct);
            }

            remote.Source = "gearvn-ai-tfidf-v1";
            remote.SectionLabel = "Sản phẩm tương tự";
            await EnrichRelatedItemsWithDbAsync(remote.Items, ct);
            return remote;
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "AiService /internal/recommend-similar failed; falling back to DB.");
            return await _fallback.RecommendSimilarAsync(request, ct);
        }
    }

    public async Task<AiRelatedProductsResponse> RecommendComplementaryAsync(AiRelatedProductsRequest request, CancellationToken ct = default)
    {
        var client = _httpClientFactory.CreateClient(HttpClientName);
        if (client.BaseAddress is null)
        {
            return await _fallback.RecommendComplementaryAsync(request, ct);
        }

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(10));

        try
        {
            using var response = await client.PostAsJsonAsync("internal/recommend-complementary", request, CamelCaseJson, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                return await _fallback.RecommendComplementaryAsync(request, ct);
            }

            var remote = await response.Content.ReadFromJsonAsync<AiRelatedProductsResponse>(CamelCaseJson, timeoutCts.Token);
            if (remote is null)
            {
                return await _fallback.RecommendComplementaryAsync(request, ct);
            }

            remote.Source = "gearvn-ai-tfidf-v1";
            remote.SectionLabel = "Có thể dùng cùng";
            await EnrichRelatedItemsWithDbAsync(remote.Items, ct);
            return remote;
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "AiService /internal/recommend-complementary failed; falling back to DB.");
            return await _fallback.RecommendComplementaryAsync(request, ct);
        }
    }

    public async Task<AiSetupBundleResponse> RecommendBundleAsync(AiSetupBundleRequest request, CancellationToken ct = default)
    {
        var sw = Stopwatch.StartNew();
        var client = _httpClientFactory.CreateClient(HttpClientName);
        if (client.BaseAddress is null)
        {
            return await _fallback.RecommendBundleAsync(request, ct);
        }

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(_requestTimeout);

        try
        {
            using var response = await client.PostAsJsonAsync("internal/recommend-bundle", request, CamelCaseJson, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                return await _fallback.RecommendBundleAsync(request, ct);
            }

            var remote = await response.Content.ReadFromJsonAsync<AiSetupBundleResponse>(CamelCaseJson, timeoutCts.Token);
            if (remote is null)
            {
                return await _fallback.RecommendBundleAsync(request, ct);
            }

            remote.Source = "gearvn-ai-tfidf-v1";
            await EnrichBundleWithDbAsync(remote, ct);
            _observability?.RecordConsultation("recommend-bundle", sw.Elapsed.TotalMilliseconds, true, false, remote.Bundles.Count == 0, modelVersion: remote.ModelVersion, catalogVersion: remote.CatalogVersion);
            return remote;
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "AiService /internal/recommend-bundle failed; falling back to DB.");
            return await _fallback.RecommendBundleAsync(request, ct);
        }
    }

    public async Task<AiFeedbackResponse> RecordFeedbackAsync(AiFeedbackRequest request, Guid? userId, CancellationToken ct = default)
    {
        _observability?.RecordFeedbackOrSignal(request.FeedbackType, request.SignalType);

        // Best-effort forward non-PII feedback count to Python AI Service without blocking UX
        var client = _httpClientFactory.CreateClient(HttpClientName);
        if (client.BaseAddress is not null && !string.IsNullOrWhiteSpace(request.FeedbackType))
        {
            try
            {
                using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                cts.CancelAfter(TimeSpan.FromSeconds(3));
                await client.PostAsJsonAsync("internal/feedback", new
                {
                    recommendationId = request.RecommendationId,
                    productSlug = request.ProductSlug,
                    feedbackType = request.FeedbackType,
                    rankPosition = request.RankPosition
                }, CamelCaseJson, cts.Token);
            }
            catch
            {
                // Non-blocking telemetry
            }
        }

        return new AiFeedbackResponse { Status = "recorded", RecordedAtUtc = DateTime.UtcNow };
    }

    public async Task<AiInsightsResponse> GetInsightsAsync(CancellationToken ct = default)
    {
        var activeProducts = _db is not null ? await _db.Products.AsNoTracking().CountAsync(p => p.Status == "ACTIVE", ct) : 0;
        var activeCategories = _db is not null ? await _db.Categories.AsNoTracking().CountAsync(c => c.IsActive, ct) : 0;

        bool remoteHealthy = false;
        string? remoteCatVer = null;
        string? remoteFreshness = null;
        var client = _httpClientFactory.CreateClient(HttpClientName);
        var configured = client.BaseAddress is not null;

        if (configured)
        {
            try
            {
                using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                cts.CancelAfter(TimeSpan.FromSeconds(4));
                using var healthResp = await client.GetAsync("health", cts.Token);
                if (healthResp.IsSuccessStatusCode)
                {
                    remoteHealthy = true;
                    using var doc = await JsonDocument.ParseAsync(await healthResp.Content.ReadAsStreamAsync(cts.Token), cancellationToken: cts.Token);
                    if (doc.RootElement.TryGetProperty("catalogVersion", out var cv)) remoteCatVer = cv.GetString();
                    if (doc.RootElement.TryGetProperty("catalogFreshness", out var cf)) remoteFreshness = cf.GetString();
                }
            }
            catch
            {
                remoteHealthy = false;
            }
        }

        if (_observability is null)
        {
            return new AiInsightsResponse
            {
                HasSufficientData = false,
                StatusMessage = "Chưa đủ dữ liệu để đánh giá.",
                CatalogVersion = remoteCatVer ?? $"db-live-{activeProducts}",
                CatalogFreshness = remoteFreshness ?? (remoteHealthy ? "fresh" : "unavailable"),
                IndexedProducts = activeProducts,
                IndexedCategories = activeCategories,
                RemoteAiConfigured = configured,
                RemoteAiHealthy = remoteHealthy
            };
        }

        return _observability.BuildSnapshot(
            activeProducts,
            activeCategories,
            remoteConfigured: configured,
            remoteHealthOverride: remoteHealthy,
            remoteCatalogVersion: remoteCatVer,
            remoteFreshness: remoteFreshness);
    }

    // -------------------------------------------------------------------------
    // Commercial Truth Re-Verification against SQL DB & Customizer Engine
    // -------------------------------------------------------------------------

    private async Task<(bool BudgetViolation, bool CategoryViolation, bool IncompatBuild)> ReconcileRecommendationWithDbAsync(
        GearRecommendResponse remote,
        GearRecommendRequest request,
        CancellationToken ct)
    {
        if (_db is null) return (false, false, false);

        var budgetViolation = false;
        var categoryViolation = false;
        var incompatBuild = false;

        var slugs = remote.RecommendedProducts.Select(p => p.Slug)
            .Concat(remote.AlternativeProducts.Select(p => p.Slug))
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var dbProducts = slugs.Count > 0
            ? await _db.Products
                .AsNoTracking()
                .Where(p => p.Status == "ACTIVE" && slugs.Contains(p.Slug))
                .Include(p => p.Category)
                .Include(p => p.Variants)
                .Include(p => p.Images)
                .ToDictionaryAsync(p => p.Slug, StringComparer.OrdinalIgnoreCase, ct)
            : new Dictionary<string, Core.Entities.Product>(StringComparer.OrdinalIgnoreCase);

        var verifiedPrimary = new List<RecommendedProductDto>();
        foreach (var item in remote.RecommendedProducts)
        {
            if (!dbProducts.TryGetValue(item.Slug, out var p)) continue;
            if (!string.IsNullOrWhiteSpace(request.CategorySlug) &&
                !string.Equals(p.Category.Slug, request.CategorySlug.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                categoryViolation = true;
                continue;
            }

            ApplyLiveCommercialFields(item, p, request.BudgetVnd);
            if (request.BudgetVnd > 0 && item.ActualPrice > request.BudgetVnd)
            {
                budgetViolation = true;
                remote.AlternativeProducts.Add(item);
                continue;
            }
            verifiedPrimary.Add(item);
        }
        remote.RecommendedProducts = verifiedPrimary;

        foreach (var alt in remote.AlternativeProducts)
        {
            if (dbProducts.TryGetValue(alt.Slug, out var p))
            {
                ApplyLiveCommercialFields(alt, p, request.BudgetVnd);
            }
        }

        // Re-verify suggestedCustomBuild against real CustomizerService (exact pricing + compatibility)
        if (remote.SuggestedCustomBuild is not null && _customizer is not null)
        {
            var calc = await _customizer.CalculatePriceAsync(new CalculatePriceRequest
            {
                ProductSlug = remote.SuggestedCustomBuild.ProductSlug,
                SelectedComponentCodes = remote.SuggestedCustomBuild.ComponentCodes
            }, ct);

            if (!calc.Succeeded || calc.Data is null || !calc.Data.IsValid)
            {
                incompatBuild = true;
                remote.SuggestedCustomBuild = null;
            }
            else if (request.BudgetVnd > 0 && calc.Data.TotalPrice > request.BudgetVnd)
            {
                budgetViolation = true;
                remote.SuggestedCustomBuild = null;
            }
            else
            {
                remote.SuggestedCustomBuild.ConfigurationTotal = calc.Data.TotalPrice;
                remote.SuggestedCustomBuild.Compatible = true;
                if (request.BudgetVnd > 0)
                {
                    remote.SuggestedCustomBuild.BudgetDifference = calc.Data.TotalPrice - request.BudgetVnd;
                    remote.SuggestedCustomBuild.BudgetStatus = "within_budget";
                }
            }
        }

        return (budgetViolation, categoryViolation, incompatBuild);
    }

    private async Task EnrichRecommendedProductListAsync(List<RecommendedProductDto> list, CancellationToken ct)
    {
        if (_db is null || list.Count == 0) return;
        var slugs = list.Select(x => x.Slug).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        var map = await _db.Products
            .AsNoTracking()
            .Where(p => p.Status == "ACTIVE" && slugs.Contains(p.Slug))
            .Include(p => p.Category)
            .Include(p => p.Variants)
            .Include(p => p.Images)
            .ToDictionaryAsync(p => p.Slug, StringComparer.OrdinalIgnoreCase, ct);

        list.RemoveAll(item => !map.ContainsKey(item.Slug));
        foreach (var item in list)
        {
            ApplyLiveCommercialFields(item, map[item.Slug], budgetVnd: 0);
        }
    }

    private async Task EnrichRelatedItemsWithDbAsync(List<AiRelatedProductItemDto> items, CancellationToken ct)
    {
        if (_db is null || items.Count == 0) return;
        var slugs = items.Select(x => x.Slug).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        var map = await _db.Products
            .AsNoTracking()
            .Where(p => p.Status == "ACTIVE" && slugs.Contains(p.Slug))
            .Include(p => p.Category)
            .Include(p => p.Variants)
            .Include(p => p.Images)
            .ToDictionaryAsync(p => p.Slug, StringComparer.OrdinalIgnoreCase, ct);

        items.RemoveAll(item => !map.ContainsKey(item.Slug));
        foreach (var item in items)
        {
            var p = map[item.Slug];
            item.Id = p.Id.ToString();
            item.ProductName = p.Name;
            item.Brand = p.Brand;
            item.CategoryName = p.Category.Name;
            item.CategorySlug = p.Category.Slug;
            item.ActualPrice = MockAiAdvisorService.GetEffectiveSellingPrice(p);
            item.ShortDesc = p.ShortDesc;
            item.SpecsJson = p.SpecsJson;
            item.ImageUrl = MockAiAdvisorService.GetPrimaryImageUrl(p) ?? item.ImageUrl;
            item.IsCustomizable3D = p.IsCustomizable3D;
            item.IsShowroomAvailable = p.IsExperienceable;
            item.Model3DType = p.Model3DType;
            item.TotalStockQty = MockAiAdvisorService.GetTotalStock(p);
            item.StockStatus = item.TotalStockQty > 0 ? "in_stock" : "out_of_stock";
        }
    }

    private async Task EnrichBundleWithDbAsync(AiSetupBundleResponse bundleRes, CancellationToken ct)
    {
        if (_db is null || bundleRes.Bundles.Count == 0) return;
        var slugs = bundleRes.Bundles
            .SelectMany(b => b.Items.Select(i => i.Slug).Concat(b.Items.SelectMany(i => i.Alternatives.Select(a => a.Slug))))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var map = await _db.Products
            .AsNoTracking()
            .Where(p => p.Status == "ACTIVE" && slugs.Contains(p.Slug))
            .Include(p => p.Variants)
            .Include(p => p.Images)
            .ToDictionaryAsync(p => p.Slug, StringComparer.OrdinalIgnoreCase, ct);

        foreach (var bundle in bundleRes.Bundles)
        {
            long recomputedTotal = 0;
            foreach (var it in bundle.Items)
            {
                if (!map.TryGetValue(it.Slug, out var p)) continue;
                var defVar = p.Variants.FirstOrDefault(v => v.IsActive && v.StockQty > 0) ?? p.Variants.FirstOrDefault(v => v.IsActive);
                it.ProductName = p.Name;
                it.ActualPrice = MockAiAdvisorService.GetEffectiveSellingPrice(p);
                it.ImageUrl = MockAiAdvisorService.GetPrimaryImageUrl(p) ?? it.ImageUrl;
                it.InStock = MockAiAdvisorService.GetTotalStock(p) > 0;
                it.DefaultVariantId = defVar?.Id.ToString();
                recomputedTotal += it.ActualPrice;

                foreach (var alt in it.Alternatives)
                {
                    if (!map.TryGetValue(alt.Slug, out var ap)) continue;
                    var av = ap.Variants.FirstOrDefault(v => v.IsActive && v.StockQty > 0) ?? ap.Variants.FirstOrDefault(v => v.IsActive);
                    alt.ProductName = ap.Name;
                    alt.ActualPrice = MockAiAdvisorService.GetEffectiveSellingPrice(ap);
                    alt.ImageUrl = MockAiAdvisorService.GetPrimaryImageUrl(ap) ?? alt.ImageUrl;
                    alt.InStock = MockAiAdvisorService.GetTotalStock(ap) > 0;
                    alt.DefaultVariantId = av?.Id.ToString();
                }
            }
            bundle.TotalPrice = recomputedTotal;
            if (bundleRes.TotalBudgetVnd > 0)
            {
                bundle.BudgetDifference = recomputedTotal - bundleRes.TotalBudgetVnd;
                bundle.RemainingBudget = bundleRes.TotalBudgetVnd - recomputedTotal;
                bundle.BudgetStatus = recomputedTotal <= bundleRes.TotalBudgetVnd ? "within_budget" : "exceeded";
            }
        }
    }

    private static void ApplyLiveCommercialFields(RecommendedProductDto item, Core.Entities.Product p, long budgetVnd)
    {
        var price = MockAiAdvisorService.GetEffectiveSellingPrice(p);
        var stock = MockAiAdvisorService.GetTotalStock(p);
        var firstVar = p.Variants.FirstOrDefault(v => v.IsActive);

        item.ProductName = p.Name;
        item.CategoryName = p.Category.Name;
        item.CategorySlug = p.Category.Slug;
        item.ActualPrice = price;
        item.ImageUrl = MockAiAdvisorService.GetPrimaryImageUrl(p) ?? item.ImageUrl;
        item.VariantCode = firstVar?.VariantCode ?? item.VariantCode;
        item.StockStatus = stock > 0 ? "in_stock" : "out_of_stock";
        item.IsCustomizable3D = p.IsCustomizable3D;
        item.IsShowroomAvailable = p.IsExperienceable;
        if (budgetVnd > 0)
        {
            item.BudgetDifference = price - budgetVnd;
            item.BudgetStatus = price <= budgetVnd ? "within_budget" : "exceeded";
        }
    }
}
