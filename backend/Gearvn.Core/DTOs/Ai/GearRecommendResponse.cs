namespace Gearvn.Core.DTOs.Ai;

public sealed class GearRecommendResponse
{
    public string Source { get; set; } = string.Empty;
    public string SummaryReason { get; set; } = string.Empty;
    public List<RecommendedProductDto> RecommendedProducts { get; set; } = [];
    public SuggestedCustomBuildDto? SuggestedCustomBuild { get; set; }

    // Extended v2 optional fields (backward-compatible)
    public string? RecommendationId { get; set; }
    public string? ModelVersion { get; set; }
    public string? CatalogVersion { get; set; }
    public bool IsFallback { get; set; }
    public string? ResultStatus { get; set; }
    public List<RecommendedProductDto> AlternativeProducts { get; set; } = [];
    public List<AiOptimizedBuildDto> RecommendedBuilds { get; set; } = [];
    public Dictionary<string, object?>? AppliedCriteria { get; set; }
    public List<string> SuggestedAdjustments { get; set; } = [];
    public long? MinCategoryPrice { get; set; }
}

public sealed class RecommendedProductDto
{
    public string Slug { get; set; } = string.Empty;
    public double MatchScore { get; set; }
    public string Reason { get; set; } = string.Empty;

    // Extended commercial & explainability fields (verified by .NET DB)
    public string? ProductName { get; set; }
    public string? CategoryName { get; set; }
    public string? CategorySlug { get; set; }
    public string? ImageUrl { get; set; }
    public long? ActualPrice { get; set; }
    public string? VariantCode { get; set; }
    public string? StockStatus { get; set; }
    public string? MatchLevel { get; set; }
    public List<string> MatchReasons { get; set; } = [];
    public List<string> Tradeoffs { get; set; } = [];
    public List<string> Highlights { get; set; } = [];
    public string? BudgetStatus { get; set; }
    public long? BudgetDifference { get; set; }
    public bool IsCustomizable3D { get; set; }
    public bool IsShowroomAvailable { get; set; }
}

public sealed class SuggestedCustomBuildDto
{
    public string ProductSlug { get; set; } = string.Empty;
    public List<string> ComponentCodes { get; set; } = [];
    public long? ConfigurationTotal { get; set; }
    public string? BudgetStatus { get; set; }
    public long? BudgetDifference { get; set; }
    public bool Compatible { get; set; } = true;
    public List<string> Reasons { get; set; } = [];
    public List<string> Tradeoffs { get; set; } = [];
}
