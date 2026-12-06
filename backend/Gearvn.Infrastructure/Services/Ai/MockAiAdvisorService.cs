using System.Globalization;
using System.Text.Json;
using Gearvn.Core.DTOs.Ai;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Ai;

public class MockAiAdvisorService : IAiAdvisorClient
{
    private const string ActiveStatus = "ACTIVE";
    private const string AdvisorSource = "mock-rule-v1";
    private readonly AppDbContext _db;

    public MockAiAdvisorService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<bool> HasUncoveredCategoryProductsAsync(
        GearRecommendRequest request,
        IReadOnlyCollection<string> returnedSlugs,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.CategorySlug))
        {
            return false;
        }

        var catSlug = request.CategorySlug.Trim().ToLowerInvariant();
        var categoryProducts = await _db.Products
            .AsNoTracking()
            .Where(p => p.Status == ActiveStatus && p.Category.Slug.ToLower() == catSlug)
            .Select(p => new { p.Slug, p.BasePrice })
            .ToListAsync(ct);

        if (categoryProducts.Count == 0)
        {
            return false;
        }

        var returnedSet = new HashSet<string>(returnedSlugs, StringComparer.OrdinalIgnoreCase);
        var remoteMatchedCategory = categoryProducts.Any(p => returnedSet.Contains(p.Slug));
        if (remoteMatchedCategory)
        {
            return false;
        }

        return request.BudgetVnd <= 0 || categoryProducts.Any(p => p.BasePrice <= request.BudgetVnd);
    }

    public async Task<GearRecommendResponse> RecommendAsync(GearRecommendRequest request, CancellationToken ct = default)
    {
        var activeProducts = await _db.Products
            .AsNoTracking()
            .Where(p => p.Status == ActiveStatus)
            .Include(p => p.Category)
            .Include(p => p.CustomComponentGroups)
                .ThenInclude(g => g.Components)
            .ToListAsync(ct);

        if (activeProducts.Count == 0)
        {
            return new GearRecommendResponse
            {
                Source = AdvisorSource,
                SummaryReason = "Hiện chưa có sản phẩm đang mở bán phù hợp trong hệ thống."
            };
        }

        var normalizedGenres = request.GameGenres
            .Where(g => !string.IsNullOrWhiteSpace(g))
            .Select(g => g.Trim().ToLowerInvariant())
            .ToList();

        var isFps = normalizedGenres.Any(g => g is "fps" or "valorant" or "cs2" or "apex" or "shooter");
        var isMobaOrWork = normalizedGenres.Any(g => g is "moba" or "rpg" or "work" or "code" or "office" or "programming");
        var isAudioFocus = normalizedGenres.Any(g => g is "audio" or "music" or "mastering" or "studio");

        var candidatePool = activeProducts;
        var expandedFromCategory = false;

        if (!string.IsNullOrWhiteSpace(request.CategorySlug))
        {
            var catSlug = request.CategorySlug.Trim();
            var categoryProducts = activeProducts
                .Where(p => string.Equals(p.Category.Slug, catSlug, StringComparison.OrdinalIgnoreCase))
                .ToList();

            if (categoryProducts.Count > 0)
            {
                if (request.BudgetVnd > 0 && !categoryProducts.Any(p => p.BasePrice <= request.BudgetVnd))
                {
                    expandedFromCategory = true;
                }
                else
                {
                    candidatePool = categoryProducts;
                }
            }
        }

        var scored = candidatePool
            .Select(p => ScoreProduct(p, request, isFps, isMobaOrWork, isAudioFocus))
            .OrderByDescending(x => x.RawScore)
            .ThenByDescending(x => x.Product.IsCustomizable3D)
            .ThenBy(x => x.Product.BasePrice)
            .ToList();

        var topRecommendations = scored
            .Take(3)
            .Select(x => new RecommendedProductDto
            {
                Slug = x.Product.Slug,
                MatchScore = x.DisplayScore,
                Reason = x.Reason
            })
            .ToList();

        var customBuildCandidate = scored
            .Select(x => x.Product)
            .FirstOrDefault(HasActiveCustomizerComponents);

        if (customBuildCandidate is null)
        {
            customBuildCandidate = activeProducts
                .Select(p => ScoreProduct(p, request, isFps, isMobaOrWork, isAudioFocus))
                .OrderByDescending(x => x.RawScore)
                .Select(x => x.Product)
                .FirstOrDefault(HasActiveCustomizerComponents);
        }

        var suggestedBuild = customBuildCandidate is not null
            ? BuildSuggestedCustomBuild(customBuildCandidate, request, isFps)
            : null;

        var summaryReason = BuildSummaryReason(request, expandedFromCategory, topRecommendations.Count);

        return new GearRecommendResponse
        {
            Source = AdvisorSource,
            SummaryReason = summaryReason,
            RecommendedProducts = topRecommendations,
            SuggestedCustomBuild = suggestedBuild
        };
    }

    private static (Product Product, double RawScore, double DisplayScore, string Reason) ScoreProduct(
        Product product,
        GearRecommendRequest request,
        bool isFps,
        bool isMobaOrWork,
        bool isAudioFocus)
    {
        var specs = ParseSpecs(product.SpecsJson);
        var score = 0.35;
        var reasons = new List<string>();

        if (!string.IsNullOrWhiteSpace(request.CategorySlug))
        {
            if (string.Equals(product.Category.Slug, request.CategorySlug.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                score += 0.30;
                reasons.Add($"đúng danh mục {product.Category.Name}");
            }
            else
            {
                score -= 0.18;
            }
        }

        if (request.BudgetVnd > 0)
        {
            if (product.BasePrice <= request.BudgetVnd)
            {
                score += 0.16;
                if (product.BasePrice >= request.BudgetVnd * 0.40)
                {
                    score += 0.05;
                }
                reasons.Add($"nằm gọn trong ngân sách {request.BudgetVnd:N0}₫");
            }
            else if (product.BasePrice <= request.BudgetVnd * 1.30)
            {
                score -= 0.10;
            }
            else
            {
                score -= 0.25;
            }
        }

        var switchType = specs.GetValueOrDefault("switchType", string.Empty);
        var mount = specs.GetValueOrDefault("mount", string.Empty);
        var layout = specs.GetValueOrDefault("layout", string.Empty);
        var pollingRate = specs.GetValueOrDefault("pollingRate", string.Empty);
        var connection = specs.GetValueOrDefault("connection", string.Empty);
        var gripShape = specs.GetValueOrDefault("gripShape", string.Empty);
        var acousticType = specs.GetValueOrDefault("acousticType", string.Empty);
        var driverType = specs.GetValueOrDefault("driverType", string.Empty);
        var surface = specs.GetValueOrDefault("surface", string.Empty);
        var weightG = TryParseDouble(specs.GetValueOrDefault("weightG"));

        if (isFps)
        {
            if (switchType.Contains("Hall Effect", StringComparison.OrdinalIgnoreCase) ||
                connection.Contains("8000", StringComparison.OrdinalIgnoreCase))
            {
                score += 0.22;
                reasons.Add("tối ưu FPS với switch Hall Effect / 8000Hz");
            }
            else if (string.Equals(product.Category.Slug, "chuot-gaming", StringComparison.OrdinalIgnoreCase) &&
                     ((weightG.HasValue && weightG.Value < 50) || pollingRate.Contains("8000", StringComparison.OrdinalIgnoreCase)))
            {
                score += 0.22;
                reasons.Add("chuột siêu nhẹ dưới 50g và polling rate 8000Hz cho FPS");
            }
            else if (surface.Contains("Speed", StringComparison.OrdinalIgnoreCase) ||
                     surface.Contains("Poron", StringComparison.OrdinalIgnoreCase))
            {
                score += 0.08;
                reasons.Add($"bề mặt {surface} kiểm soát vẩy tâm ổn định");
            }
        }

        if (isMobaOrWork)
        {
            if (string.Equals(layout, "75%", StringComparison.OrdinalIgnoreCase) ||
                mount.Contains("Gasket", StringComparison.OrdinalIgnoreCase))
            {
                score += 0.18;
                reasons.Add("layout 75% Gasket Mount êm tay cho làm việc và chiến thuật");
            }
            else if (gripShape.Contains("Công thái học", StringComparison.OrdinalIgnoreCase))
            {
                score += 0.16;
                reasons.Add("dáng công thái học thoải mái khi sử dụng thời gian dài");
            }
            else if (string.Equals(product.Category.Slug, "gia-do-laptop", StringComparison.OrdinalIgnoreCase))
            {
                score += 0.10;
                reasons.Add("hỗ trợ góc nhìn và tản nhiệt cho setup làm việc");
            }
        }

        if (isAudioFocus || string.Equals(product.Category.Slug, "tai-nghe", StringComparison.OrdinalIgnoreCase))
        {
            if (acousticType.Contains("Open-back", StringComparison.OrdinalIgnoreCase) ||
                driverType.Contains("Planar", StringComparison.OrdinalIgnoreCase) ||
                driverType.Contains("Beryllium", StringComparison.OrdinalIgnoreCase))
            {
                score += isAudioFocus ? 0.22 : 0.12;
                reasons.Add($"cấu trúc âm học {acousticType} cùng driver {driverType}");
            }
        }

        if (!string.IsNullOrWhiteSpace(request.GripStyle))
        {
            var grip = request.GripStyle.Trim().ToLowerInvariant();
            if (grip == "palm" && gripShape.Contains("Công thái học", StringComparison.OrdinalIgnoreCase))
            {
                score += 0.24;
                reasons.Add("form công thái học chuẩn Palm Grip");
            }
            else if (grip is "claw" or "fingertip" && gripShape.Contains("Đối xứng", StringComparison.OrdinalIgnoreCase))
            {
                score += 0.24;
                reasons.Add($"form đối xứng ôm gọn kiểu cầm {request.GripStyle}");
            }
        }

        if (!string.IsNullOrWhiteSpace(request.SoundPreference))
        {
            var soundPref = request.SoundPreference.Trim();
            var matchingSoundCount = product.CustomComponentGroups
                .SelectMany(g => g.Components)
                .Count(c => c.IsActive && string.Equals(c.SoundProfile, soundPref, StringComparison.OrdinalIgnoreCase));

            if (matchingSoundCount > 0)
            {
                score += 0.22 + Math.Min(matchingSoundCount, 2) * 0.02;
                if (mount.Contains("Gasket", StringComparison.OrdinalIgnoreCase) &&
                    soundPref is "thock" or "creamy" or "silent")
                {
                    score += 0.04;
                }
                reasons.Add($"hỗ trợ build profile âm '{soundPref}' trong Customizer 3D");
            }
        }

        if (product.IsCustomizable3D)
        {
            score += 0.04;
        }

        var displayScore = Math.Round(Math.Clamp(score, 0.10, 0.99), 2);
        var reasonText = reasons.Count > 0
            ? $"{product.Name}: {string.Join(", ", reasons.Distinct())}."
            : $"{product.Name}: lựa chọn cân bằng từ dòng {product.Category.Name} của {product.Brand}.";

        return (product, score, displayScore, reasonText);
    }

    private static bool HasActiveCustomizerComponents(Product product) =>
        product.IsCustomizable3D &&
        product.CustomComponentGroups.Any(g => g.Components.Any(c => c.IsActive && c.StockQty > 0));

    private static SuggestedCustomBuildDto? BuildSuggestedCustomBuild(
        Product product,
        GearRecommendRequest request,
        bool isFps)
    {
        var selectedCodes = new List<string>();
        var selectedCodeSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        var orderedGroups = product.CustomComponentGroups
            .Where(g => g.IsRequired)
            .OrderBy(g => g.SortOrder)
            .ToList();

        foreach (var group in orderedGroups)
        {
            var activePool = group.Components
                .Where(c => c.IsActive && c.StockQty > 0)
                .ToList();

            if (activePool.Count == 0)
            {
                activePool = group.Components.Where(c => c.IsActive).ToList();
            }

            if (activePool.Count == 0)
            {
                continue;
            }

            var compatible = activePool
                .Where(c => !IsIncompatibleWithSelected(c.CompatibilityRulesJson, selectedCodeSet))
                .ToList();

            if (compatible.Count == 0)
            {
                compatible = activePool;
            }

            var chosen = ChooseBestComponent(compatible, request, isFps);
            if (chosen is not null)
            {
                selectedCodes.Add(chosen.Code);
                selectedCodeSet.Add(chosen.Code);
            }
        }

        if (selectedCodes.Count == 0)
        {
            return null;
        }

        return new SuggestedCustomBuildDto
        {
            ProductSlug = product.Slug,
            ComponentCodes = selectedCodes
        };
    }

    private static CustomComponent? ChooseBestComponent(
        List<CustomComponent> candidates,
        GearRecommendRequest request,
        bool isFps)
    {
        if (!string.IsNullOrWhiteSpace(request.SoundPreference))
        {
            var soundMatch = candidates.FirstOrDefault(c =>
                string.Equals(c.SoundProfile, request.SoundPreference.Trim(), StringComparison.OrdinalIgnoreCase));
            if (soundMatch is not null)
            {
                return soundMatch;
            }
        }

        if (isFps)
        {
            var highPollingMatch = candidates.FirstOrDefault(c =>
                !string.IsNullOrWhiteSpace(c.PbrMaterialJson) &&
                c.PbrMaterialJson.Contains("8000", StringComparison.OrdinalIgnoreCase));
            if (highPollingMatch is not null)
            {
                return highPollingMatch;
            }
        }

        return candidates
            .OrderBy(c => c.PriceDelta == 0 ? 0 : 1)
            .ThenBy(c => c.PriceDelta)
            .FirstOrDefault();
    }

    private static bool IsIncompatibleWithSelected(string? rulesJson, HashSet<string> selectedCodes)
    {
        if (string.IsNullOrWhiteSpace(rulesJson) || selectedCodes.Count == 0)
        {
            return false;
        }

        try
        {
            using var doc = JsonDocument.Parse(rulesJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                return false;
            }

            if (doc.RootElement.TryGetProperty("incompatibleWith", out var incompatibleArray) &&
                incompatibleArray.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in incompatibleArray.EnumerateArray())
                {
                    var code = item.GetString();
                    if (!string.IsNullOrWhiteSpace(code) && selectedCodes.Contains(code))
                    {
                        return true;
                    }
                }
            }
        }
        catch (JsonException)
        {
            return false;
        }

        return false;
    }

    private static string BuildSummaryReason(GearRecommendRequest request, bool expandedFromCategory, int resultCount)
    {
        var criteria = new List<string>();
        if (!string.IsNullOrWhiteSpace(request.CategorySlug))
        {
            criteria.Add($"danh mục {request.CategorySlug}");
        }
        if (request.GameGenres.Count > 0)
        {
            criteria.Add($"nhu cầu {string.Join(", ", request.GameGenres)}");
        }
        if (!string.IsNullOrWhiteSpace(request.GripStyle))
        {
            criteria.Add($"kiểu cầm {request.GripStyle}");
        }
        if (!string.IsNullOrWhiteSpace(request.SoundPreference))
        {
            criteria.Add($"chất âm {request.SoundPreference}");
        }
        if (request.BudgetVnd > 0)
        {
            criteria.Add($"ngân sách {request.BudgetVnd:N0}₫");
        }

        var prefix = expandedFromCategory
            ? $"Không có mẫu phù hợp ngân sách trong danh mục {request.CategorySlug}, đã mở rộng gợi ý {resultCount} sản phẩm theo "
            : $"Đề xuất {resultCount} thiết bị GEARVN phù hợp nhất theo ";

        return criteria.Count > 0
            ? prefix + string.Join("; ", criteria) + "."
            : $"Đề xuất {resultCount} thiết bị GEARVN nổi bật nhất hiện có.";
    }

    private static Dictionary<string, string> ParseSpecs(string? specsJson)
    {
        var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrWhiteSpace(specsJson))
        {
            return dict;
        }

        try
        {
            using var doc = JsonDocument.Parse(specsJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                return dict;
            }

            foreach (var prop in doc.RootElement.EnumerateObject())
            {
                dict[prop.Name] = prop.Value.ValueKind switch
                {
                    JsonValueKind.String => prop.Value.GetString() ?? string.Empty,
                    JsonValueKind.Number => prop.Value.GetRawText(),
                    JsonValueKind.True => "true",
                    JsonValueKind.False => "false",
                    _ => prop.Value.GetRawText()
                };
            }
        }
        catch (JsonException)
        {
            // Ignore malformed JSON in individual rows
        }

        return dict;
    }

    private static double? TryParseDouble(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        return double.TryParse(raw, NumberStyles.Any, CultureInfo.InvariantCulture, out var val)
            ? val
            : null;
    }
}
