using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Ai;

public sealed class GearRecommendRequest
{
    [MaxLength(20, ErrorMessage = "Tối đa 20 thể loại game/nhu cầu mỗi lần gợi ý.")]
    public List<string> GameGenres { get; set; } = [];

    [MaxLength(50)]
    public string? GripStyle { get; set; }

    [MaxLength(50)]
    public string? SoundPreference { get; set; }

    [Range(0, 500_000_000, ErrorMessage = "Ngân sách phải nằm trong khoảng từ 0 đến 500.000.000₫.")]
    public long BudgetVnd { get; set; }

    [MaxLength(120)]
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
