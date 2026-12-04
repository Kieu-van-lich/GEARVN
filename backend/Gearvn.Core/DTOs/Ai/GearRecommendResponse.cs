namespace Gearvn.Core.DTOs.Ai;

public sealed class GearRecommendResponse
{
    public string Source { get; set; } = string.Empty;
    public string SummaryReason { get; set; } = string.Empty;
    public List<RecommendedProductDto> RecommendedProducts { get; set; } = [];
    public SuggestedCustomBuildDto? SuggestedCustomBuild { get; set; }
}

public sealed class RecommendedProductDto
{
    public string Slug { get; set; } = string.Empty;
    public double MatchScore { get; set; }
    public string Reason { get; set; } = string.Empty;
}

public sealed class SuggestedCustomBuildDto
{
    public string ProductSlug { get; set; } = string.Empty;
    public List<string> ComponentCodes { get; set; } = [];
}
