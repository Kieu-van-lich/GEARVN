namespace Gearvn.Core.DTOs.Ai;

public sealed class GearRecommendRequest
{
    public List<string> GameGenres { get; set; } = [];
    public string? GripStyle { get; set; }
    public string? SoundPreference { get; set; }
    public long BudgetVnd { get; set; }
    public string? CategorySlug { get; set; }
    public string? ProductSlug { get; set; }
    public string? PreferredColor { get; set; }
    public string? FreeText { get; set; }
    public AiUserProfileDto? UserProfile { get; set; }
    public int Limit { get; set; } = 3;
}

public sealed class AiUserProfileDto
{
    public List<string> PreferredCategories { get; set; } = [];
    public List<string> ViewedSlugs { get; set; } = [];
    public AiPriceBandDto? PreferredPriceBand { get; set; }
}

public sealed class AiPriceBandDto
{
    public long Min { get; set; }
    public long Max { get; set; }
}
