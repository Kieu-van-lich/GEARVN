namespace Gearvn.Core.DTOs.Ai;

public sealed class AiChatMessageDto
{
    public string Role { get; set; } = "user";
    public string Content { get; set; } = string.Empty;
}

public sealed class AiChatRequest
{
    public string Message { get; set; } = string.Empty;
    public List<AiChatMessageDto> History { get; set; } = [];
    public long? BudgetVnd { get; set; }
    public AiUserProfileDto? UserProfile { get; set; }
}

public sealed class AiChatResponse
{
    public string Source { get; set; } = string.Empty;
    public string? ModelVersion { get; set; }
    public string? CatalogVersion { get; set; }
    public bool IsFallback { get; set; }
    public string? RecommendationId { get; set; }
    public string Intent { get; set; } = "unknown";
    public string? ResultStatus { get; set; }
    public string Reply { get; set; } = string.Empty;
    public string? FollowUpQuestion { get; set; }
    public Dictionary<string, object?>? ExtractedCriteria { get; set; }
    public List<RecommendedProductDto> RecommendedProducts { get; set; } = [];
    public List<RecommendedProductDto> AlternativeProducts { get; set; } = [];
    public SuggestedCustomBuildDto? SuggestedCustomBuild { get; set; }
    public List<AiOptimizedBuildDto> RecommendedBuilds { get; set; } = [];
    public List<string> SuggestedAdjustments { get; set; } = [];
    public AiSetupBundleResponse? BundleResult { get; set; }
}

public sealed class AiSuggest3DBuildRequest
{
    public string ProductSlug { get; set; } = string.Empty;
    public string? CategorySlug { get; set; }
    public string? Prompt { get; set; }
    public List<string> GameGenres { get; set; } = [];
    public string? GripStyle { get; set; }
    public string? SoundPreference { get; set; }
    public long BudgetVnd { get; set; }
    public string? PreferredColor { get; set; }
    public List<string> SelectedComponentCodes { get; set; } = [];
    public List<string> LockedComponentCodes { get; set; } = [];
    public string OptimizationMode { get; set; } = "balanced";
    public bool PreserveSelectedComponents { get; set; }
}

public sealed class AiBuildBomItemDto
{
    public string GroupKey { get; set; } = string.Empty;
    public string GroupLabel { get; set; } = string.Empty;
    public string ComponentCode { get; set; } = string.Empty;
    public string ComponentName { get; set; } = string.Empty;
    public long PriceDelta { get; set; }
    public int StockQty { get; set; }
    public string? SoundProfile { get; set; }
}

public sealed class AiOptimizedBuildDto
{
    public string Tier { get; set; } = "recommended";
    public string Label { get; set; } = string.Empty;
    public string ProductSlug { get; set; } = string.Empty;
    public List<string> ComponentCodes { get; set; } = [];
    public List<string> ChangedComponentCodes { get; set; } = [];
    public long BasePrice { get; set; }
    public long ComponentsTotal { get; set; }
    public long ConfigurationTotal { get; set; }
    public long? PriceDeltaFromCurrent { get; set; }
    public string BudgetStatus { get; set; } = "no_budget";
    public long BudgetDifference { get; set; }
    public bool Compatible { get; set; } = true;
    public bool InStock { get; set; } = true;
    public List<string> Reasons { get; set; } = [];
    public List<string> Tradeoffs { get; set; } = [];
    public List<AiBuildBomItemDto> BomItems { get; set; } = [];
}

public sealed class AiSuggest3DBuildResponse
{
    public string Source { get; set; } = string.Empty;
    public string? ModelVersion { get; set; }
    public string? CatalogVersion { get; set; }
    public bool IsFallback { get; set; }
    public string Status { get; set; } = "ok";
    public string ProductSlug { get; set; } = string.Empty;
    public string? ProductName { get; set; }
    public bool Compatible { get; set; } = true;
    public string SummaryReason { get; set; } = string.Empty;
    public AiOptimizedBuildDto? RecommendedBuild { get; set; }
    public List<AiOptimizedBuildDto> Builds { get; set; } = [];
    public AiOptimizedBuildDto? UpgradeBuild { get; set; }
    public long? MinRequiredBudget { get; set; }
    public List<string> ConflictingComponentCodes { get; set; } = [];
}

public sealed class AiRelatedProductsRequest
{
    public string ProductSlug { get; set; } = string.Empty;
    public string? Category { get; set; }
    public int Limit { get; set; } = 4;
}

public sealed class AiRelatedProductItemDto
{
    public string Id { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string Brand { get; set; } = string.Empty;
    public string CategoryName { get; set; } = string.Empty;
    public string CategorySlug { get; set; } = string.Empty;
    public long ActualPrice { get; set; }
    public string? ShortDesc { get; set; }
    public string? SpecsJson { get; set; }
    public string? ImageUrl { get; set; }
    public double MatchScore { get; set; }
    public string Reason { get; set; } = string.Empty;
    public bool IsCustomizable3D { get; set; }
    public bool IsShowroomAvailable { get; set; }
    public string Model3DType { get; set; } = "NONE";
    public int TotalStockQty { get; set; }
    public string StockStatus { get; set; } = "in_stock";
}

public sealed class AiRelatedProductsResponse
{
    public string Source { get; set; } = string.Empty;
    public string? ModelVersion { get; set; }
    public string? CatalogVersion { get; set; }
    public bool IsFallback { get; set; }
    public string BaseProductSlug { get; set; } = string.Empty;
    public string SectionLabel { get; set; } = string.Empty;
    public List<AiRelatedProductItemDto> Items { get; set; } = [];
}

public sealed class AiSetupBundleRequest
{
    public List<string> RequiredCategories { get; set; } = [];
    public long TotalBudgetVnd { get; set; }
    public List<string> GameGenres { get; set; } = [];
    public string? GripStyle { get; set; }
    public string? SoundPreference { get; set; }
    public List<string> LockedSlugs { get; set; } = [];
    public string QueryText { get; set; } = string.Empty;
}

public sealed class AiBundleAlternativeDto
{
    public string Slug { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public long ActualPrice { get; set; }
    public string? ImageUrl { get; set; }
    public bool InStock { get; set; } = true;
    public string? DefaultVariantId { get; set; }
}

public sealed class AiBundleItemDto
{
    public string CategorySlug { get; set; } = string.Empty;
    public string CategoryName { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public long ActualPrice { get; set; }
    public string? ImageUrl { get; set; }
    public bool IsCustomizable3D { get; set; }
    public bool IsShowroomAvailable { get; set; }
    public bool InStock { get; set; } = true;
    public bool Locked { get; set; }
    public string? DefaultVariantId { get; set; }
    public List<AiBundleAlternativeDto> Alternatives { get; set; } = [];
}

public sealed class AiBundleOptionDto
{
    public string Tier { get; set; } = "balanced";
    public string Label { get; set; } = string.Empty;
    public long TotalPrice { get; set; }
    public string BudgetStatus { get; set; } = "within_budget";
    public long BudgetDifference { get; set; }
    public long? RemainingBudget { get; set; }
    public List<AiBundleItemDto> Items { get; set; } = [];
    public List<string> BookableSlugs { get; set; } = [];
    public string? BookingLimitNote { get; set; }
    public string Explanation { get; set; } = string.Empty;
}

public sealed class AiCategoryMinimumDto
{
    public string CategorySlug { get; set; } = string.Empty;
    public string CategoryName { get; set; } = string.Empty;
    public long MinPrice { get; set; }
    public string CheapestProductName { get; set; } = string.Empty;
}

public sealed class AiSetupBundleResponse
{
    public string Source { get; set; } = string.Empty;
    public string? ModelVersion { get; set; }
    public string? CatalogVersion { get; set; }
    public bool IsFallback { get; set; }
    public string Status { get; set; } = "ok";
    public long TotalBudgetVnd { get; set; }
    public long? MinRequiredBudget { get; set; }
    public long? ShortfallVnd { get; set; }
    public List<string> MissingCategories { get; set; } = [];
    public List<AiCategoryMinimumDto> CategoryMinimums { get; set; } = [];
    public string SummaryReason { get; set; } = string.Empty;
    public List<AiBundleOptionDto> Bundles { get; set; } = [];
    public List<string> SuggestedAdjustments { get; set; } = [];
}

public sealed class AiFeedbackRequest
{
    public string? RecommendationId { get; set; }
    public string? ProductId { get; set; }
    public string? ProductSlug { get; set; }
    public string? ModelVersion { get; set; }
    public string? CatalogVersion { get; set; }
    public int? RankPosition { get; set; }
    public string FeedbackType { get; set; } = string.Empty;
    public string? SignalType { get; set; } // Optional: "impression" | "click" | "add_to_cart" | "compare"
    public string? SessionId { get; set; }
}

public sealed class AiFeedbackResponse
{
    public string Status { get; set; } = "recorded";
    public DateTime RecordedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class AiCatalogSyncResultDto
{
    public bool Succeeded { get; set; }
    public string? CatalogVersion { get; set; }
    public int IndexedItems { get; set; }
    public int IndexedCategories { get; set; }
    public bool ReindexedVectors { get; set; }
    public DateTime AttemptedAtUtc { get; set; } = DateTime.UtcNow;
    public string? Message { get; set; }
}

public sealed class AiInsightsResponse
{
    public bool HasSufficientData { get; set; }
    public string StatusMessage { get; set; } = "Chưa đủ dữ liệu để đánh giá.";
    public string ModelVersion { get; set; } = "gearvn-hybrid-ml-v2.0";
    public string? CatalogVersion { get; set; }
    public string CatalogFreshness { get; set; } = "unknown";
    public DateTime? LastSuccessfulSyncUtc { get; set; }
    public int IndexedProducts { get; set; }
    public int IndexedCategories { get; set; }
    public bool RemoteAiConfigured { get; set; }
    public bool RemoteAiHealthy { get; set; }

    public long TotalConsultations { get; set; }
    public double? AvgLatencyMs { get; set; }
    public double? P50LatencyMs { get; set; }
    public double? P95LatencyMs { get; set; }
    public double? SuccessRate { get; set; }
    public double? ErrorRate { get; set; }
    public double? FallbackRate { get; set; }
    public double? NoMatchRate { get; set; }
    public double? OverBudgetViolationRate { get; set; }
    public double? WrongCategoryViolationRate { get; set; }
    public double? IncompatibleBuildRate { get; set; }
    public double? RecommendationCtr { get; set; }
    public double? AddToCartRate { get; set; }
    public double? HelpfulFeedbackRate { get; set; }

    public long TotalImpressions { get; set; }
    public long TotalClicks { get; set; }
    public long TotalAddToCartFromAi { get; set; }
    public long TotalFeedbackCount { get; set; }
    public Dictionary<string, long> FeedbackBreakdown { get; set; } = [];
    public Dictionary<string, long> EndpointCounts { get; set; } = [];
}
