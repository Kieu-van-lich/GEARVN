using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.DTOs.Ai;
using Gearvn.Core.Interfaces;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Gearvn.Infrastructure.Services.Ai;

public class HttpAiAdvisorService : IAiAdvisorClient
{
    private const string HttpClientName = "AiService";
    private const string RecommendEndpoint = "internal/recommend-gear";

    private static readonly JsonSerializerOptions CamelCaseJson = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly MockAiAdvisorService _fallback;
    private readonly ILogger<HttpAiAdvisorService> _logger;
    private readonly TimeSpan _requestTimeout;

    [ActivatorUtilitiesConstructor]
    public HttpAiAdvisorService(
        IHttpClientFactory httpClientFactory,
        MockAiAdvisorService fallback,
        ILogger<HttpAiAdvisorService> logger)
        : this(httpClientFactory, fallback, logger, TimeSpan.FromSeconds(20))
    {
    }

    public HttpAiAdvisorService(
        IHttpClientFactory httpClientFactory,
        MockAiAdvisorService fallback,
        ILogger<HttpAiAdvisorService> logger,
        TimeSpan requestTimeout)
    {
        _httpClientFactory = httpClientFactory;
        _fallback = fallback;
        _logger = logger;
        _requestTimeout = requestTimeout;
    }

    public async Task<GearRecommendResponse> RecommendAsync(
        GearRecommendRequest request,
        CancellationToken ct = default)
    {
        var client = _httpClientFactory.CreateClient(HttpClientName);
        if (client.BaseAddress is null)
        {
            _logger.LogWarning("AiService BaseAddress is not configured; falling back to MockAiAdvisorService.");
            return await _fallback.RecommendAsync(request, ct);
        }

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(_requestTimeout);

        try
        {
            using var response = await client.PostAsJsonAsync(
                RecommendEndpoint,
                request,
                CamelCaseJson,
                timeoutCts.Token);

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning(
                    "AiService returned HTTP {StatusCode}; falling back to MockAiAdvisorService.",
                    (int)response.StatusCode);
                return await _fallback.RecommendAsync(request, ct);
            }

            var remoteResult = await response.Content.ReadFromJsonAsync<GearRecommendResponse>(
                CamelCaseJson,
                timeoutCts.Token);

            if (remoteResult is null || remoteResult.RecommendedProducts.Count == 0)
            {
                _logger.LogWarning("AiService returned empty recommendations; falling back to MockAiAdvisorService.");
                return await _fallback.RecommendAsync(request, ct);
            }

            var returnedSlugs = remoteResult.RecommendedProducts
                .Select(p => p.Slug)
                .Where(s => !string.IsNullOrWhiteSpace(s))
                .ToList();

            if (await _fallback.HasUncoveredCategoryProductsAsync(request, returnedSlugs, ct))
            {
                _logger.LogInformation(
                    "AiService does not cover dynamic category '{CategorySlug}'; using DB-backed MockAiAdvisorService.",
                    request.CategorySlug);
                return await _fallback.RecommendAsync(request, ct);
            }

            return remoteResult;
        }
        catch (OperationCanceledException ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(
                ex,
                "AiService timed out after {TimeoutSeconds}s; falling back to MockAiAdvisorService.",
                _requestTimeout.TotalSeconds);
            return await _fallback.RecommendAsync(request, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or NotSupportedException)
        {
            _logger.LogWarning(ex, "AiService request failed; falling back to MockAiAdvisorService.");
            return await _fallback.RecommendAsync(request, ct);
        }
    }
}
