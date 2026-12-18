using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Gearvn.Core.Validation;

public static partial class VietnameseSearchNormalizer
{
    private static readonly (string[] Phrases, string Canonical)[] SynonymGroups =
    [
        (["ban phim co", "mechanical keyboard", "mech keyboard"], "ban phim co"),
        (["ban phim", "keyboard", "keyb", "kb"], "ban phim"),
        (["lot chuot", "mousepad", "mouse pad", "deskmat", "pad chuot"], "lot chuot"),
        (["chuot", "mouse"], "chuot"),
        (["tai nghe", "headphone", "headphones", "headset"], "tai nghe"),
        (["gia do laptop", "laptop stand", "ke laptop"], "gia do laptop"),
        (["gang tay", "gaming sleeve", "sleeve"], "gang tay"),
        (["khong day", "wireless", "tri mode", "2.4ghz"], "khong day"),
    ];

    [GeneratedRegex(@"[^a-z0-9]+")]
    private static partial Regex NonAlphaNumRegex();

    [GeneratedRegex(@"\s+")]
    private static partial Regex MultiSpaceRegex();

    public static string Normalize(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return string.Empty;
        var clean = input.Trim().Replace('đ', 'd').Replace('Đ', 'D');
        var decomposed = clean.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        foreach (var ch in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
            {
                sb.Append(ch);
            }
        }
        var lower = sb.ToString().Normalize(NormalizationForm.FormC).ToLowerInvariant();
        var spaced = NonAlphaNumRegex().Replace(lower, " ");
        return MultiSpaceRegex().Replace(spaced, " ").Trim();
    }

    public static string Compact(string? input)
    {
        var norm = Normalize(input);
        return string.IsNullOrEmpty(norm) ? string.Empty : norm.Replace(" ", "");
    }

    public static string ResolvePrimaryCategoryIntent(string normalizedQuery)
    {
        if (string.IsNullOrEmpty(normalizedQuery)) return string.Empty;

        if (normalizedQuery.Contains("lot chuot") || normalizedQuery.Contains("mousepad") || normalizedQuery.Contains("deskmat") || normalizedQuery.Contains("pad chuot"))
            return "lot-chuot";
        if (normalizedQuery.Contains("ban phim") || normalizedQuery.Contains("keyboard"))
            return "ban-phim-co";
        if (normalizedQuery.Contains("chuot") || normalizedQuery.Contains("mouse"))
            return "chuot-gaming";
        if (normalizedQuery.Contains("tai nghe") || normalizedQuery.Contains("headphone") || normalizedQuery.Contains("headset"))
            return "tai-nghe";
        if (normalizedQuery.Contains("gia do") || normalizedQuery.Contains("laptop stand"))
            return "gia-do-laptop";
        if (normalizedQuery.Contains("gang tay") || normalizedQuery.Contains("sleeve"))
            return "gang-tay-gaming";

        return string.Empty;
    }

    public static List<string> ExpandQueryTerms(string normalizedQuery)
    {
        if (string.IsNullOrWhiteSpace(normalizedQuery)) return [];

        var expanded = new List<string> { normalizedQuery };
        foreach (var (phrases, _) in SynonymGroups)
        {
            var matched = phrases.FirstOrDefault(p =>
                normalizedQuery == p ||
                normalizedQuery.Contains(p, StringComparison.Ordinal));
            if (matched is not null)
            {
                foreach (var alt in phrases)
                {
                    if (alt != matched)
                    {
                        var candidate = normalizedQuery.Replace(matched, alt, StringComparison.Ordinal).Trim();
                        if (!expanded.Contains(candidate, StringComparer.Ordinal))
                        {
                            expanded.Add(candidate);
                        }
                    }
                }
            }
        }
        return expanded;
    }

    public static string BuildProductSearchText(
        string name,
        string slug,
        string brand,
        string? categoryName,
        string? categorySlug,
        string? shortDesc,
        string? specsJson,
        IEnumerable<string>? variantSkus = null)
    {
        var skuPart = variantSkus is null ? string.Empty : string.Join(" ", variantSkus);
        var parts = string.Join(" ", new[]
        {
            name,
            slug,
            brand,
            categoryName ?? string.Empty,
            categorySlug ?? string.Empty,
            shortDesc ?? string.Empty,
            specsJson ?? string.Empty,
            skuPart
        });

        var norm = Normalize(parts);
        var compactTokens = string.Join(" ", new[]
        {
            Compact(name),
            Compact(slug),
            Compact(skuPart)
        }.Where(s => !string.IsNullOrEmpty(s)));

        var combined = string.IsNullOrEmpty(compactTokens) ? norm : $"{norm} | {compactTokens}";
        return combined.Length > 1000 ? combined[..1000] : combined;
    }
}
