using Gearvn.Core.DTOs.Ai;

namespace Gearvn.Infrastructure.Services.Ai;

/// <summary>
/// Thread-safe in-memory observability store tracking real observed AI metrics
/// (latency P50/P95, fallback rate, no-match rate, compliance counters, feedback, CTR).
/// Never fabricates metrics; reports "Chưa đủ dữ liệu để đánh giá." until real consultations occur.
/// </summary>
public sealed class AiObservabilityStore
{
    private const int MaxLatencySamples = 500;
    private readonly object _lock = new();
    private readonly Queue<double> _latenciesMs = new();

    private long _totalConsultations;
    private long _successCount;
    private long _errorCount;
    private long _fallbackCount;
    private long _noMatchCount;
    private long _overBudgetViolationCount;
    private long _wrongCategoryViolationCount;
    private long _incompatibleBuildCount;

    private long _totalImpressions;
    private long _totalClicks;
    private long _totalAddToCart;
    private long _totalFeedbackCount;

    private readonly Dictionary<string, long> _feedbackBreakdown = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, long> _endpointCounts = new(StringComparer.OrdinalIgnoreCase);

    private string _modelVersion = "gearvn-hybrid-ml-v2.0";
    private string? _catalogVersion;
    private DateTime? _lastSuccessfulSyncUtc;
    private int _indexedProducts;
    private int _indexedCategories;
    private bool _remoteAiHealthy;

    public void RecordConsultation(
        string endpoint,
        double latencyMs,
        bool succeeded,
        bool usedFallback,
        bool isNoMatch,
        bool hadOverBudgetViolation = false,
        bool hadWrongCategoryViolation = false,
        bool hadIncompatibleBuild = false,
        string? modelVersion = null,
        string? catalogVersion = null,
        int impressionCount = 0)
    {
        lock (_lock)
        {
            _totalConsultations++;
            if (succeeded) _successCount++; else _errorCount++;
            if (usedFallback) _fallbackCount++;
            if (isNoMatch) _noMatchCount++;
            if (hadOverBudgetViolation) _overBudgetViolationCount++;
            if (hadWrongCategoryViolation) _wrongCategoryViolationCount++;
            if (hadIncompatibleBuild) _incompatibleBuildCount++;
            if (impressionCount > 0) _totalImpressions += impressionCount;

            if (!string.IsNullOrWhiteSpace(modelVersion)) _modelVersion = modelVersion;
            if (!string.IsNullOrWhiteSpace(catalogVersion)) _catalogVersion = catalogVersion;

            _endpointCounts[endpoint] = _endpointCounts.GetValueOrDefault(endpoint) + 1;

            _latenciesMs.Enqueue(Math.Round(latencyMs, 2));
            while (_latenciesMs.Count > MaxLatencySamples)
            {
                _latenciesMs.Dequeue();
            }
        }
    }

    public void RecordFeedbackOrSignal(string? feedbackType, string? signalType)
    {
        lock (_lock)
        {
            if (!string.IsNullOrWhiteSpace(feedbackType))
            {
                var key = feedbackType.Trim().ToLowerInvariant();
                _totalFeedbackCount++;
                _feedbackBreakdown[key] = _feedbackBreakdown.GetValueOrDefault(key) + 1;
            }

            if (!string.IsNullOrWhiteSpace(signalType))
            {
                switch (signalType.Trim().ToLowerInvariant())
                {
                    case "impression":
                        _totalImpressions++;
                        break;
                    case "click":
                        _totalClicks++;
                        break;
                    case "add_to_cart":
                        _totalAddToCart++;
                        break;
                }
            }
        }
    }

    public void RecordCatalogSync(AiCatalogSyncResultDto syncResult)
    {
        lock (_lock)
        {
            if (syncResult.Succeeded)
            {
                _remoteAiHealthy = true;
                _lastSuccessfulSyncUtc = syncResult.AttemptedAtUtc;
                _catalogVersion = syncResult.CatalogVersion ?? _catalogVersion;
                _indexedProducts = syncResult.IndexedItems;
                _indexedCategories = syncResult.IndexedCategories;
            }
            else
            {
                _remoteAiHealthy = false;
            }
        }
    }

    public AiInsightsResponse BuildSnapshot(
        int dbActiveProducts,
        int dbActiveCategories,
        bool remoteConfigured,
        bool? remoteHealthOverride = null,
        string? remoteCatalogVersion = null,
        string? remoteFreshness = null)
    {
        lock (_lock)
        {
            var hasData = _totalConsultations > 0;
            var samples = _latenciesMs.OrderBy(x => x).ToArray();
            double? avgLat = samples.Length > 0 ? Math.Round(samples.Average(), 1) : null;
            double? p50 = samples.Length > 0 ? samples[samples.Length / 2] : null;
            double? p95 = samples.Length > 0 ? samples[Math.Min(samples.Length - 1, (int)(samples.Length * 0.95))] : null;

            var helpfulCount = _feedbackBreakdown.GetValueOrDefault("helpful")
                + _feedbackBreakdown.GetValueOrDefault("huu_ich");

            var freshness = remoteFreshness;
            if (string.IsNullOrWhiteSpace(freshness))
            {
                if (!remoteConfigured)
                {
                    freshness = "db-live";
                }
                else if (_lastSuccessfulSyncUtc is null)
                {
                    freshness = "not-synced";
                }
                else
                {
                    var ageSec = (DateTime.UtcNow - _lastSuccessfulSyncUtc.Value).TotalSeconds;
                    freshness = ageSec <= 900 ? "fresh" : ageSec <= 3600 ? "aging" : "stale";
                }
            }

            return new AiInsightsResponse
            {
                HasSufficientData = hasData,
                StatusMessage = hasData
                    ? $"Đã ghi nhận {_totalConsultations} lượt tư vấn AI trong phiên vận hành hiện tại."
                    : "Chưa đủ dữ liệu để đánh giá.",
                ModelVersion = _modelVersion,
                CatalogVersion = remoteCatalogVersion ?? _catalogVersion ?? $"db-live-{dbActiveProducts}",
                CatalogFreshness = freshness,
                LastSuccessfulSyncUtc = _lastSuccessfulSyncUtc,
                IndexedProducts = _indexedProducts > 0 ? _indexedProducts : dbActiveProducts,
                IndexedCategories = _indexedCategories > 0 ? _indexedCategories : dbActiveCategories,
                RemoteAiConfigured = remoteConfigured,
                RemoteAiHealthy = remoteHealthOverride ?? _remoteAiHealthy,
                TotalConsultations = _totalConsultations,
                AvgLatencyMs = avgLat,
                P50LatencyMs = p50,
                P95LatencyMs = p95,
                SuccessRate = hasData ? Math.Round((double)_successCount / _totalConsultations, 4) : null,
                ErrorRate = hasData ? Math.Round((double)_errorCount / _totalConsultations, 4) : null,
                FallbackRate = hasData ? Math.Round((double)_fallbackCount / _totalConsultations, 4) : null,
                NoMatchRate = hasData ? Math.Round((double)_noMatchCount / _totalConsultations, 4) : null,
                OverBudgetViolationRate = hasData ? Math.Round((double)_overBudgetViolationCount / _totalConsultations, 4) : null,
                WrongCategoryViolationRate = hasData ? Math.Round((double)_wrongCategoryViolationCount / _totalConsultations, 4) : null,
                IncompatibleBuildRate = hasData ? Math.Round((double)_incompatibleBuildCount / _totalConsultations, 4) : null,
                RecommendationCtr = _totalImpressions > 0 ? Math.Round((double)_totalClicks / _totalImpressions, 4) : null,
                AddToCartRate = _totalImpressions > 0 ? Math.Round((double)_totalAddToCart / _totalImpressions, 4) : null,
                HelpfulFeedbackRate = _totalFeedbackCount > 0 ? Math.Round((double)helpfulCount / _totalFeedbackCount, 4) : null,
                TotalImpressions = _totalImpressions,
                TotalClicks = _totalClicks,
                TotalAddToCartFromAi = _totalAddToCart,
                TotalFeedbackCount = _totalFeedbackCount,
                FeedbackBreakdown = new Dictionary<string, long>(_feedbackBreakdown),
                EndpointCounts = new Dictionary<string, long>(_endpointCounts)
            };
        }
    }
}
