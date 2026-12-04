namespace Gearvn.Core.DTOs.Ai;

public sealed class GearRecommendRequest
{
    public List<string> GameGenres { get; set; } = [];
    public string? GripStyle { get; set; }
    public string? SoundPreference { get; set; }
    public long BudgetVnd { get; set; }
    public string? CategorySlug { get; set; }
}
