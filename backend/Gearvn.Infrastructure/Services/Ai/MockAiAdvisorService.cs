using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using Gearvn.Core.DTOs.Ai;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Ai;

/// <summary>
/// Level-3 Database-backed Rule-based Advisor & Fallback.
/// Guarantees strict compliance with ALL hard constraints (active status, category,
/// budget including 3D component deltas, productSlug, bidirectional compatibility rules,
/// and no unrelated 3D build fallback) even when Python AI Service is unavailable.
/// </summary>
public class MockAiAdvisorService : IAiAdvisorClient
{
    private const string ActiveStatus = "ACTIVE";
    private const string AdvisorSource = "mock-rule-v1";
    private const string FallbackModelVersion = "db-rule-fallback-v2.0";

    private static readonly Dictionary<string, (string CategorySlug, string Reason)[]> ComplementaryRules = new(StringComparer.OrdinalIgnoreCase)
    {
        ["chuot-gaming"] = [
            ("lot-chuot", "Tối ưu độ mượt tracking và điểm dừng khi di chuột."),
            ("ban-phim-co", "Hoàn thiện bộ đôi thao tác đồng bộ trên bàn làm việc.")
        ],
        ["ban-phim-co"] = [
            ("chuot-gaming", "Kết hợp đồng bộ cho góc chơi game và làm việc."),
            ("lot-chuot", "Giữ không gian kê cổ tay và di chuột gọn gàng, êm ái."),
            ("gia-do-laptop", "Nâng tầm màn hình chuẩn công thái học khi dùng bàn phím rời.")
        ],
        ["tai-nghe"] = [
            ("ban-phim-co", "Hoàn thiện góc giải trí và làm việc tập trung."),
            ("chuot-gaming", "Đồng bộ trải nghiệm thi đấu FPS cùng âm thanh định vị.")
        ],
        ["lot-chuot"] = [
            ("chuot-gaming", "Phát huy tối đa cảm biến và độ lướt trên bề mặt lót chuột."),
            ("ban-phim-co", "Hoàn thiện góc setup đồng bộ cùng lót chuột.")
        ],
        ["gia-do-laptop"] = [
            ("ban-phim-co", "Cần thiết để gõ thoải mái khi nâng cao màn hình laptop."),
            ("chuot-gaming", "Thao tác linh hoạt hơn so với trackpad khi làm việc dài giờ.")
        ]
    };

    private readonly AppDbContext _db;
    private readonly AiObservabilityStore? _observability;

    public MockAiAdvisorService(AppDbContext db, AiObservabilityStore? observability = null)
    {
        _db = db;
        _observability = observability;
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
        var isRelational = _db.Database.IsRelational();
        var categoryProducts = isRelational
            ? await _db.Products
                .AsNoTracking()
                .Where(p => p.Status == ActiveStatus && p.Category.Slug == catSlug)
                .Include(p => p.Variants)
                .ToListAsync(ct)
            : (await _db.Products
                .AsNoTracking()
                .Include(p => p.Category)
                .Include(p => p.Variants)
                .Where(p => p.Status == ActiveStatus)
                .ToListAsync(ct))
                .Where(p => string.Equals(p.Category.Slug, catSlug, StringComparison.OrdinalIgnoreCase))
                .ToList();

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

        return request.BudgetVnd <= 0 || categoryProducts.Any(p => GetEffectiveSellingPrice(p) <= request.BudgetVnd);
    }

    /// <summary>
    /// Filters out inactive/deleted slugs from remote recommendations and returns false if no active
    /// recommendations remain (or if a dynamic DB category isn't covered), signaling fallback to MockAiAdvisorService.
    /// </summary>
    public async Task<bool> ValidateActiveRemoteSlugsAsync(
        GearRecommendRequest request,
        GearRecommendResponse remote,
        CancellationToken ct = default)
    {
        var returnedSlugs = remote.RecommendedProducts
            .Select(p => p.Slug)
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (returnedSlugs.Count == 0)
        {
            return false;
        }

        var isRelational = _db.Database.IsRelational();
        var returnedSet = new HashSet<string>(returnedSlugs, StringComparer.OrdinalIgnoreCase);
        var activeSlugs = isRelational
            ? await _db.Products
                .AsNoTracking()
                .Where(p => p.Status == ActiveStatus && returnedSlugs.Contains(p.Slug))
                .Select(p => p.Slug)
                .ToListAsync(ct)
            : (await _db.Products
                .AsNoTracking()
                .Where(p => p.Status == ActiveStatus)
                .Select(p => p.Slug)
                .ToListAsync(ct))
                .Where(s => returnedSet.Contains(s))
                .ToList();

        var activeSet = new HashSet<string>(activeSlugs, StringComparer.OrdinalIgnoreCase);
        remote.RecommendedProducts.RemoveAll(p => !activeSet.Contains(p.Slug));
        if (remote.RecommendedProducts.Count == 0)
        {
            return false;
        }

        var remainingSlugs = remote.RecommendedProducts.Select(p => p.Slug).ToList();
        return !await HasUncoveredCategoryProductsAsync(request, remainingSlugs, ct);
    }

    public async Task<GearRecommendResponse> RecommendAsync(GearRecommendRequest request, CancellationToken ct = default)
    {
        var sw = Stopwatch.StartNew();
        var activeProducts = await LoadActiveProductsWithGraphAsync(ct);
        var recId = $"rec-db-{Guid.NewGuid().ToString("N")[..8]}";
        var catalogVer = $"db-live-{activeProducts.Count}";

        if (activeProducts.Count == 0)
        {
            var emptyResp = new GearRecommendResponse
            {
                RecommendationId = recId,
                Source = AdvisorSource,
                ModelVersion = FallbackModelVersion,
                CatalogVersion = catalogVer,
                IsFallback = true,
                ResultStatus = "no_match",
                SummaryReason = "Hiện chưa có sản phẩm đang mở bán phù hợp trong hệ thống."
            };
            _observability?.RecordConsultation("recommend-gear", sw.Elapsed.TotalMilliseconds, true, true, true, modelVersion: FallbackModelVersion, catalogVersion: catalogVer);
            return emptyResp;
        }

        var normCat = string.IsNullOrWhiteSpace(request.CategorySlug) ? null : request.CategorySlug.Trim().ToLowerInvariant();
        var normProd = string.IsNullOrWhiteSpace(request.ProductSlug) ? null : request.ProductSlug.Trim().ToLowerInvariant();

        // Hard constraint 1: ProductSlug / CategorySlug — NEVER expand across categories!
        List<Product> scopedPool;
        if (normProd is not null)
        {
            scopedPool = activeProducts.Where(p => string.Equals(p.Slug, normProd, StringComparison.OrdinalIgnoreCase)).ToList();
        }
        else if (normCat is not null)
        {
            scopedPool = activeProducts.Where(p => string.Equals(p.Category.Slug, normCat, StringComparison.OrdinalIgnoreCase)).ToList();
        }
        else
        {
            scopedPool = activeProducts;
        }

        if (scopedPool.Count == 0)
        {
            var noCat = new GearRecommendResponse
            {
                RecommendationId = recId,
                Source = AdvisorSource,
                ModelVersion = FallbackModelVersion,
                CatalogVersion = catalogVer,
                IsFallback = true,
                ResultStatus = "no_match",
                SummaryReason = "Hiện chưa có sản phẩm đang mở bán thuộc danh mục bạn đã chọn.",
                SuggestedAdjustments = ["Chọn danh mục khác hoặc xem toàn bộ sản phẩm đang mở bán."]
            };
            _observability?.RecordConsultation("recommend-gear", sw.Elapsed.TotalMilliseconds, true, true, true, modelVersion: FallbackModelVersion, catalogVersion: catalogVer);
            return noCat;
        }

        var minCatPrice = scopedPool.Min(GetEffectiveSellingPrice);

        // Hard constraint 2: BudgetVnd (strictly <= budget for primary results)
        List<Product> inBudgetPool;
        List<Product> overBudgetPool;
        if (request.BudgetVnd > 0)
        {
            inBudgetPool = scopedPool.Where(p => GetEffectiveSellingPrice(p) <= request.BudgetVnd).ToList();
            overBudgetPool = scopedPool.Where(p => GetEffectiveSellingPrice(p) > request.BudgetVnd).ToList();
        }
        else
        {
            inBudgetPool = scopedPool;
            overBudgetPool = [];
        }

        var normalizedGenres = (request.GameGenres ?? [])
            .Where(g => !string.IsNullOrWhiteSpace(g))
            .Select(g => g.Trim().ToLowerInvariant())
            .ToList();

        var isFps = normalizedGenres.Any(g => g is "fps" or "valorant" or "cs2" or "apex" or "shooter" or "esports");
        var isMobaOrWork = normalizedGenres.Any(g => g is "moba" or "rpg" or "work" or "code" or "office" or "programming" or "study");
        var isAudioFocus = normalizedGenres.Any(g => g is "audio" or "music" or "mastering" or "studio");

        // Ignore irrelevant criteria for category (BUG 06)
        var effectiveGrip = (normCat is null || normCat == "chuot-gaming") ? request.GripStyle : null;
        var effectiveSound = (normCat is null || normCat == "ban-phim-co") ? request.SoundPreference : null;

        var limit = Math.Clamp(request.Limit <= 0 ? 3 : request.Limit, 1, 10);

        if (inBudgetPool.Count == 0)
        {
            var catName = scopedPool[0].Category.Name;
            var alts = overBudgetPool
                .OrderBy(GetEffectiveSellingPrice)
                .Take(limit)
                .Select(p => MapToRecommendedDto(
                    ScoreProduct(p, request, effectiveGrip, effectiveSound, isFps, isMobaOrWork, isAudioFocus),
                    request.BudgetVnd,
                    isUpgrade: true))
                .ToList();

            var budgetResp = new GearRecommendResponse
            {
                RecommendationId = recId,
                Source = AdvisorSource,
                ModelVersion = FallbackModelVersion,
                CatalogVersion = catalogVer,
                IsFallback = true,
                ResultStatus = "budget_exceeded",
                SummaryReason = $"Chưa có mẫu {catName} nào trong mức {request.BudgetVnd:N0} ₫. Mức giá thấp nhất hiện có cho {catName} là {minCatPrice:N0} ₫.",
                RecommendedProducts = [],
                AlternativeProducts = alts,
                SuggestedCustomBuild = null,
                MinCategoryPrice = minCatPrice,
                SuggestedAdjustments = [
                    $"Tăng ngân sách lên từ {minCatPrice:N0} ₫ để xem các mẫu {catName} phù hợp.",
                    "Hoặc chọn 'Không giới hạn ngân sách' để xem toàn bộ danh mục."
                ]
            };
            _observability?.RecordConsultation("recommend-gear", sw.Elapsed.TotalMilliseconds, true, true, true, modelVersion: FallbackModelVersion, catalogVersion: catalogVer);
            return budgetResp;
        }

        var scored = inBudgetPool
            .Select(p => ScoreProduct(p, request, effectiveGrip, effectiveSound, isFps, isMobaOrWork, isAudioFocus))
            .OrderByDescending(x => x.DisplayScore)
            .ThenByDescending(x => GetTotalStock(x.Product) > 0)
            .ThenBy(x => GetEffectiveSellingPrice(x.Product))
            .ThenBy(x => x.Product.Slug, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var topScored = scored.Take(limit).ToList();
        var topRecommendations = topScored
            .Select(x => MapToRecommendedDto(x, request.BudgetVnd, isUpgrade: false))
            .ToList();

        var altProducts = overBudgetPool
            .Select(p => ScoreProduct(p, request, effectiveGrip, effectiveSound, isFps, isMobaOrWork, isAudioFocus))
            .OrderByDescending(x => x.DisplayScore)
            .Take(2)
            .Select(x => MapToRecommendedDto(x, request.BudgetVnd, isUpgrade: true))
            .ToList();

        // BUG 04 & BUG 02: ONLY suggest a 3D build for the TOP directly relevant product if it actually
        // supports 3D customization AND has a compatible build <= BudgetVnd!
        SuggestedCustomBuildDto? suggestedBuild = null;
        var recommendedBuilds = new List<AiOptimizedBuildDto>();
        if (topScored.Count > 0 && HasActiveCustomizerComponents(topScored[0].Product))
        {
            var topProd = topScored[0].Product;
            var buildRes = BuildOptimizedBuildsForProduct(topProd, new AiSuggest3DBuildRequest
            {
                ProductSlug = topProd.Slug,
                GameGenres = request.GameGenres ?? [],
                GripStyle = effectiveGrip,
                SoundPreference = effectiveSound,
                BudgetVnd = request.BudgetVnd,
                PreferredColor = request.PreferredColor,
                OptimizationMode = "balanced"
            });

            if (buildRes.RecommendedBuild is not null)
            {
                var rb = buildRes.RecommendedBuild;
                suggestedBuild = new SuggestedCustomBuildDto
                {
                    ProductSlug = rb.ProductSlug,
                    ComponentCodes = rb.ComponentCodes,
                    ConfigurationTotal = rb.ConfigurationTotal,
                    BudgetStatus = rb.BudgetStatus,
                    BudgetDifference = rb.BudgetDifference,
                    Compatible = rb.Compatible,
                    Reasons = rb.Reasons,
                    Tradeoffs = rb.Tradeoffs
                };
                recommendedBuilds = buildRes.Builds;
            }
            else if (buildRes.UpgradeBuild is not null && request.BudgetVnd > 0)
            {
                topRecommendations[0].Tradeoffs.Add(
                    $"Nếu tùy chỉnh đủ bộ linh kiện 3D, tổng giá tối thiểu khoảng {buildRes.UpgradeBuild.ConfigurationTotal:N0} ₫ (vượt ngân sách {buildRes.UpgradeBuild.BudgetDifference:N0} ₫).");
            }
        }

        var response = new GearRecommendResponse
        {
            RecommendationId = recId,
            Source = AdvisorSource,
            ModelVersion = FallbackModelVersion,
            CatalogVersion = catalogVer,
            IsFallback = true,
            ResultStatus = "ok",
            SummaryReason = BuildSummaryReason(normCat is not null ? topScored[0].Product.Category.Name : null, request, effectiveGrip, effectiveSound, topRecommendations.Count),
            RecommendedProducts = topRecommendations,
            AlternativeProducts = altProducts,
            SuggestedCustomBuild = suggestedBuild,
            RecommendedBuilds = recommendedBuilds,
            MinCategoryPrice = minCatPrice
        };

        _observability?.RecordConsultation(
            "recommend-gear",
            sw.Elapsed.TotalMilliseconds,
            succeeded: true,
            usedFallback: true,
            isNoMatch: false,
            modelVersion: FallbackModelVersion,
            catalogVersion: catalogVer,
            impressionCount: topRecommendations.Count);

        return response;
    }

    public async Task<AiChatResponse> ChatAsync(AiChatRequest request, CancellationToken ct = default)
    {
        var sw = Stopwatch.StartNew();
        var msg = request.Message?.Trim() ?? string.Empty;
        var combinedText = string.Join(" ", request.History
            .Where(h => string.Equals(h.Role, "user", StringComparison.OrdinalIgnoreCase))
            .TakeLast(8)
            .Select(h => h.Content)
            .Append(msg));
        var low = combinedText.ToLowerInvariant();

        string? cat = null;
        if (low.Contains("lót chuột") || low.Contains("lot chuot") || low.Contains("mousepad")) cat = "lot-chuot";
        else if (low.Contains("bàn phím") || low.Contains("ban phim") || low.Contains("keyboard")) cat = "ban-phim-co";
        else if (low.Contains("chuột") || low.Contains("chuot") || low.Contains("mouse")) cat = "chuot-gaming";
        else if (low.Contains("tai nghe") || low.Contains("headphone") || low.Contains("kiểm âm")) cat = "tai-nghe";
        else if (low.Contains("giá đỡ") || low.Contains("gia do") || low.Contains("laptop stand")) cat = "gia-do-laptop";

        var genres = new List<string>();
        if (low.Contains("fps") || low.Contains("valorant") || low.Contains("cs2")) genres.Add("FPS");
        if (low.Contains("văn phòng") || low.Contains("van phong") || low.Contains("làm việc") || low.Contains("code")) genres.Add("Work");
        if (low.Contains("kiểm âm") || low.Contains("studio") || low.Contains("nhạc")) genres.Add("Audio");

        string? grip = null;
        if (low.Contains("palm") || low.Contains("ôm tay") || low.Contains("om tay")) grip = "palm";
        else if (low.Contains("claw")) grip = "claw";
        else if (low.Contains("fingertip")) grip = "fingertip";

        string? sound = null;
        if (low.Contains("silent") || low.Contains("gõ êm") || low.Contains("go em")) sound = "silent";
        else if (low.Contains("creamy") || low.Contains("gõ mượt")) sound = "creamy";
        else if (low.Contains("clack") || low.Contains("gõ đanh")) sound = "clack";
        else if (low.Contains("thock") || low.Contains("âm trầm")) sound = "thock";

        var rec = await RecommendAsync(new GearRecommendRequest
        {
            CategorySlug = cat,
            GameGenres = genres,
            GripStyle = grip,
            SoundPreference = sound,
            BudgetVnd = request.BudgetVnd ?? 0,
            FreeText = combinedText,
            UserProfile = request.UserProfile
        }, ct);

        _observability?.RecordConsultation("chat", sw.Elapsed.TotalMilliseconds, true, true, rec.RecommendedProducts.Count == 0, modelVersion: FallbackModelVersion);

        return new AiChatResponse
        {
            Source = AdvisorSource,
            ModelVersion = FallbackModelVersion,
            CatalogVersion = rec.CatalogVersion,
            IsFallback = true,
            RecommendationId = rec.RecommendationId,
            Intent = "recommend_product",
            ResultStatus = rec.ResultStatus,
            Reply = rec.SummaryReason,
            RecommendedProducts = rec.RecommendedProducts,
            AlternativeProducts = rec.AlternativeProducts,
            SuggestedCustomBuild = rec.SuggestedCustomBuild,
            RecommendedBuilds = rec.RecommendedBuilds,
            SuggestedAdjustments = rec.SuggestedAdjustments
        };
    }

    public async Task<AiSuggest3DBuildResponse> Suggest3DBuildAsync(AiSuggest3DBuildRequest request, CancellationToken ct = default)
    {
        var sw = Stopwatch.StartNew();
        var slug = request.ProductSlug?.Trim().ToLowerInvariant() ?? string.Empty;
        var isRelational = _db.Database.IsRelational();

        var baseQuery = _db.Products
            .AsNoTracking()
            .Where(p => p.Status == ActiveStatus)
            .Include(p => p.Category)
            .Include(p => p.CustomComponentGroups)
                .ThenInclude(g => g.Components.Where(c => c.IsActive));

        var product = isRelational
            ? await baseQuery.AsSplitQuery().FirstOrDefaultAsync(p => p.Slug == slug, ct)
            : (await baseQuery.ToListAsync(ct)).FirstOrDefault(p => string.Equals(p.Slug, slug, StringComparison.OrdinalIgnoreCase));

        if (product is null || !HasActiveCustomizerComponents(product))
        {
            return new AiSuggest3DBuildResponse
            {
                Source = AdvisorSource,
                ModelVersion = FallbackModelVersion,
                IsFallback = true,
                Status = "unsupported",
                ProductSlug = slug,
                ProductName = product?.Name,
                Compatible = false,
                SummaryReason = product is null
                    ? $"Không tìm thấy sản phẩm '{slug}' đang mở bán."
                    : $"{product.Name} hiện không hỗ trợ tùy chỉnh linh kiện trong Studio 3D."
            };
        }

        var result = BuildOptimizedBuildsForProduct(product, request);
        result.IsFallback = true;
        _observability?.RecordConsultation("suggest-3d-build", sw.Elapsed.TotalMilliseconds, true, true, result.RecommendedBuild is null, modelVersion: FallbackModelVersion);
        return result;
    }

    public async Task<AiRelatedProductsResponse> RecommendSimilarAsync(AiRelatedProductsRequest request, CancellationToken ct = default)
    {
        var slug = request.ProductSlug?.Trim().ToLowerInvariant() ?? string.Empty;
        var limit = Math.Clamp(request.Limit <= 0 ? 4 : request.Limit, 1, 12);
        var active = await LoadActiveProductsWithGraphAsync(ct);
        var src = active.FirstOrDefault(p => string.Equals(p.Slug, slug, StringComparison.OrdinalIgnoreCase));
        var targetCat = !string.IsNullOrWhiteSpace(request.Category)
            ? request.Category.Trim().ToLowerInvariant()
            : src?.Category.Slug.ToLowerInvariant();

        if (targetCat is null)
        {
            return new AiRelatedProductsResponse
            {
                Source = AdvisorSource,
                ModelVersion = FallbackModelVersion,
                IsFallback = true,
                BaseProductSlug = slug,
                SectionLabel = "Sản phẩm tương tự"
            };
        }

        var srcPrice = src is not null ? GetEffectiveSellingPrice(src) : 0;
        var items = active
            .Where(p => !string.Equals(p.Slug, slug, StringComparison.OrdinalIgnoreCase) &&
                        string.Equals(p.Category.Slug, targetCat, StringComparison.OrdinalIgnoreCase))
            .OrderBy(p => srcPrice > 0 ? Math.Abs(GetEffectiveSellingPrice(p) - srcPrice) : GetEffectiveSellingPrice(p))
            .Take(limit)
            .Select(p => MapRelatedItem(p, 0.78, $"Lựa chọn khác cùng nhóm {p.Category.Name} để so sánh."))
            .ToList();

        return new AiRelatedProductsResponse
        {
            Source = AdvisorSource,
            ModelVersion = FallbackModelVersion,
            CatalogVersion = $"db-live-{active.Count}",
            IsFallback = true,
            BaseProductSlug = slug,
            SectionLabel = "Sản phẩm tương tự",
            Items = items
        };
    }

    public async Task<AiRelatedProductsResponse> RecommendComplementaryAsync(AiRelatedProductsRequest request, CancellationToken ct = default)
    {
        var slug = request.ProductSlug?.Trim().ToLowerInvariant() ?? string.Empty;
        var limit = Math.Clamp(request.Limit <= 0 ? 4 : request.Limit, 1, 12);
        var active = await LoadActiveProductsWithGraphAsync(ct);
        var src = active.FirstOrDefault(p => string.Equals(p.Slug, slug, StringComparison.OrdinalIgnoreCase));

        if (src is null)
        {
            return new AiRelatedProductsResponse
            {
                Source = AdvisorSource,
                ModelVersion = FallbackModelVersion,
                IsFallback = true,
                BaseProductSlug = slug,
                SectionLabel = "Có thể dùng cùng"
            };
        }

        var rules = ComplementaryRules.GetValueOrDefault(
            src.Category.Slug,
            [("lot-chuot", "Phụ kiện dễ kết hợp cho góc bàn làm việc.")]);

        var results = new List<AiRelatedProductItemDto>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { src.Slug };

        foreach (var (compCat, reason) in rules)
        {
            if (results.Count >= limit) break;
            var picks = active
                .Where(p => string.Equals(p.Category.Slug, compCat, StringComparison.OrdinalIgnoreCase) && !seen.Contains(p.Slug) && GetTotalStock(p) > 0)
                .OrderBy(GetEffectiveSellingPrice)
                .Take(2);

            foreach (var pick in picks)
            {
                if (results.Count >= limit) break;
                seen.Add(pick.Slug);
                results.Add(MapRelatedItem(pick, 0.80, reason));
            }
        }

        return new AiRelatedProductsResponse
        {
            Source = AdvisorSource,
            ModelVersion = FallbackModelVersion,
            CatalogVersion = $"db-live-{active.Count}",
            IsFallback = true,
            BaseProductSlug = slug,
            SectionLabel = "Có thể dùng cùng",
            Items = results
        };
    }

    public async Task<AiSetupBundleResponse> RecommendBundleAsync(AiSetupBundleRequest request, CancellationToken ct = default)
    {
        var sw = Stopwatch.StartNew();
        var active = await LoadActiveProductsWithGraphAsync(ct);
        var cats = request.RequiredCategories.Count > 0
            ? request.RequiredCategories.Where(c => !string.IsNullOrWhiteSpace(c)).Select(c => c.Trim().ToLowerInvariant()).Distinct().ToList()
            : ["ban-phim-co", "chuot-gaming", "tai-nghe", "lot-chuot"];

        var lockedSet = request.LockedSlugs
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .Select(s => s.Trim().ToLowerInvariant())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var pools = new List<(string Cat, List<Product> Products)>();
        var missing = new List<string>();
        long minRequired = 0;

        foreach (var cat in cats)
        {
            var catProducts = active
                .Where(p => string.Equals(p.Category.Slug, cat, StringComparison.OrdinalIgnoreCase))
                .ToList();
            var inStockProducts = catProducts.Where(p => GetTotalStock(p) > 0).ToList();
            var availableProducts = (inStockProducts.Count > 0 ? inStockProducts : catProducts)
                .OrderBy(GetEffectiveSellingPrice)
                .ToList();

            if (availableProducts.Count == 0)
            {
                missing.Add(cat);
                continue;
            }

            var lockedHere = availableProducts.Where(p => lockedSet.Contains(p.Slug)).ToList();
            var pool = lockedHere.Count > 0 ? lockedHere : availableProducts;
            pools.Add((cat, pool));
            minRequired += GetEffectiveSellingPrice(pool[0]);
        }

        if (missing.Count > 0)
        {
            return new AiSetupBundleResponse
            {
                Source = AdvisorSource,
                ModelVersion = FallbackModelVersion,
                IsFallback = true,
                Status = "missing_category",
                TotalBudgetVnd = request.TotalBudgetVnd,
                MinRequiredBudget = pools.Count > 0 ? minRequired : null,
                MissingCategories = missing,
                SummaryReason = $"Hiện chưa có sản phẩm đang mở bán cho danh mục: {string.Join(", ", missing)}."
            };
        }

        if (request.TotalBudgetVnd > 0 && minRequired > request.TotalBudgetVnd)
        {
            var shortfall = minRequired - request.TotalBudgetVnd;
            return new AiSetupBundleResponse
            {
                Source = AdvisorSource,
                ModelVersion = FallbackModelVersion,
                IsFallback = true,
                Status = "insufficient_budget",
                TotalBudgetVnd = request.TotalBudgetVnd,
                MinRequiredBudget = minRequired,
                ShortfallVnd = shortfall,
                CategoryMinimums = pools.Select(x => new AiCategoryMinimumDto
                {
                    CategorySlug = x.Cat,
                    CategoryName = x.Products[0].Category.Name,
                    MinPrice = GetEffectiveSellingPrice(x.Products[0]),
                    CheapestProductName = x.Products[0].Name
                }).ToList(),
                SummaryReason = $"Ngân sách {request.TotalBudgetVnd:N0} ₫ chưa đủ cho đủ {pools.Count} danh mục bắt buộc. Ngân sách tối thiểu cần khoảng {minRequired:N0} ₫ (thiếu {shortfall:N0} ₫).",
                SuggestedAdjustments = [
                    $"Tăng ngân sách lên tối thiểu {minRequired:N0} ₫.",
                    "Hoặc bỏ bớt 1–2 danh mục không bắt buộc."
                ]
            };
        }

        var bundles = new List<AiBundleOptionDto>();
        var strategies = new (string Tier, string Label, bool PreferExpensive)[]
        {
            ("budget", "Bộ setup tiết kiệm", false),
            ("balanced", "Bộ setup cân bằng", true)
        };

        var seenSigs = new HashSet<string>();
        foreach (var (tier, label, preferUpgrade) in strategies)
        {
            var chosen = new List<Product>(pools.Select(p => p.Products[0]));
            var running = chosen.Sum(GetEffectiveSellingPrice);

            if (preferUpgrade)
            {
                for (var i = 0; i < pools.Count; i++)
                {
                    var curPrice = GetEffectiveSellingPrice(chosen[i]);
                    var better = pools[i].Products
                        .Where(p => request.TotalBudgetVnd <= 0 || (running - curPrice + GetEffectiveSellingPrice(p)) <= request.TotalBudgetVnd)
                        .LastOrDefault();
                    if (better is not null && better.Slug != chosen[i].Slug)
                    {
                        running = running - curPrice + GetEffectiveSellingPrice(better);
                        chosen[i] = better;
                    }
                }
            }

            var sig = string.Join("|", chosen.Select(c => c.Slug));
            if (!seenSigs.Add(sig)) continue;

            var items = chosen.Select((prod, idx) =>
            {
                var defaultVar = prod.Variants.FirstOrDefault(v => v.IsActive && v.StockQty > 0) ?? prod.Variants.FirstOrDefault(v => v.IsActive);
                return new AiBundleItemDto
                {
                    CategorySlug = prod.Category.Slug,
                    CategoryName = prod.Category.Name,
                    Slug = prod.Slug,
                    ProductName = prod.Name,
                    ActualPrice = GetEffectiveSellingPrice(prod),
                    ImageUrl = GetPrimaryImageUrl(prod),
                    IsCustomizable3D = prod.IsCustomizable3D,
                    IsShowroomAvailable = prod.IsExperienceable,
                    InStock = GetTotalStock(prod) > 0,
                    Locked = lockedSet.Contains(prod.Slug),
                    DefaultVariantId = defaultVar?.Id.ToString(),
                    Alternatives = pools[idx].Products
                        .Where(alt => alt.Slug != prod.Slug)
                        .Take(3)
                        .Select(alt =>
                        {
                            var av = alt.Variants.FirstOrDefault(v => v.IsActive && v.StockQty > 0) ?? alt.Variants.FirstOrDefault(v => v.IsActive);
                            return new AiBundleAlternativeDto
                            {
                                Slug = alt.Slug,
                                ProductName = alt.Name,
                                ActualPrice = GetEffectiveSellingPrice(alt),
                                ImageUrl = GetPrimaryImageUrl(alt),
                                InStock = GetTotalStock(alt) > 0,
                                DefaultVariantId = av?.Id.ToString()
                            };
                        }).ToList()
                };
            }).ToList();

            var bookable = items.Where(i => i.IsShowroomAvailable).Select(i => i.Slug).Take(3).ToList();
            bundles.Add(new AiBundleOptionDto
            {
                Tier = tier,
                Label = label,
                TotalPrice = running,
                BudgetStatus = request.TotalBudgetVnd <= 0 || running <= request.TotalBudgetVnd ? "within_budget" : "exceeded",
                BudgetDifference = request.TotalBudgetVnd > 0 ? running - request.TotalBudgetVnd : 0,
                RemainingBudget = request.TotalBudgetVnd > 0 ? request.TotalBudgetVnd - running : null,
                Items = items,
                BookableSlugs = bookable,
                BookingLimitNote = items.Count(i => i.IsShowroomAvailable) > 3
                    ? "Đặt lịch showroom hỗ trợ tối đa 3 thiết bị trải nghiệm mỗi lượt."
                    : null,
                Explanation = $"{label} gồm {items.Count} sản phẩm đang có sẵn, tổng {running:N0} ₫."
            });
        }

        _observability?.RecordConsultation("recommend-bundle", sw.Elapsed.TotalMilliseconds, true, true, bundles.Count == 0, modelVersion: FallbackModelVersion);

        return new AiSetupBundleResponse
        {
            Source = AdvisorSource,
            ModelVersion = FallbackModelVersion,
            CatalogVersion = $"db-live-{active.Count}",
            IsFallback = true,
            Status = bundles.Count > 0 ? "ok" : "no_match",
            TotalBudgetVnd = request.TotalBudgetVnd,
            MinRequiredBudget = minRequired,
            SummaryReason = $"Đã tối ưu {bundles.Count} phương án bộ setup gồm {pools.Count} danh mục trong ngân sách.",
            Bundles = bundles
        };
    }

    public Task<AiFeedbackResponse> RecordFeedbackAsync(AiFeedbackRequest request, Guid? userId, CancellationToken ct = default)
    {
        _observability?.RecordFeedbackOrSignal(request.FeedbackType, request.SignalType);
        return Task.FromResult(new AiFeedbackResponse { Status = "recorded", RecordedAtUtc = DateTime.UtcNow });
    }

    public async Task<AiInsightsResponse> GetInsightsAsync(CancellationToken ct = default)
    {
        var activeProducts = await _db.Products.AsNoTracking().CountAsync(p => p.Status == ActiveStatus, ct);
        var activeCategories = await _db.Categories.AsNoTracking().CountAsync(c => c.IsActive, ct);
        if (_observability is null)
        {
            return new AiInsightsResponse
            {
                HasSufficientData = false,
                StatusMessage = "Chưa đủ dữ liệu để đánh giá.",
                ModelVersion = FallbackModelVersion,
                CatalogVersion = $"db-live-{activeProducts}",
                CatalogFreshness = "db-live",
                IndexedProducts = activeProducts,
                IndexedCategories = activeCategories,
                RemoteAiConfigured = false,
                RemoteAiHealthy = false
            };
        }

        return _observability.BuildSnapshot(activeProducts, activeCategories, remoteConfigured: false);
    }

    // -------------------------------------------------------------------------
    // Helpers: Pricing, Compatibility, Scoring, 3D Build Optimization
    // -------------------------------------------------------------------------

    private Task<List<Product>> LoadActiveProductsWithGraphAsync(CancellationToken ct)
    {
        var query = _db.Products
            .AsNoTracking()
            .Where(p => p.Status == ActiveStatus && p.Category.IsActive)
            .Include(p => p.Category)
            .Include(p => p.Variants.Where(v => v.IsActive))
            .Include(p => p.Images)
            .Include(p => p.CustomComponentGroups)
                .ThenInclude(g => g.Components.Where(c => c.IsActive));

        return _db.Database.IsRelational()
            ? query.AsSplitQuery().ToListAsync(ct)
            : query.ToListAsync(ct);
    }

    internal static long GetEffectiveSellingPrice(Product product)
    {
        var activeVariants = product.Variants?.Where(v => v.IsActive).ToList();
        if (activeVariants is { Count: > 0 })
        {
            return activeVariants.Min(v => v.PriceOverride ?? product.BasePrice);
        }
        return product.BasePrice;
    }

    internal static int GetTotalStock(Product product)
    {
        var activeVariants = product.Variants?.Where(v => v.IsActive).ToList();
        if (activeVariants is { Count: > 0 })
        {
            return activeVariants.Sum(v => v.StockQty);
        }
        return 10; // Products without variant rows default to available unless archived
    }

    internal static string? GetPrimaryImageUrl(Product product) =>
        product.Images?
            .OrderByDescending(i => i.IsPrimary)
            .ThenBy(i => i.SortOrder)
            .Select(i => i.Url)
            .FirstOrDefault();

    private static (Product Product, double DisplayScore, List<string> Reasons, List<string> Tradeoffs, List<string> Highlights) ScoreProduct(
        Product product,
        GearRecommendRequest request,
        string? effectiveGrip,
        string? effectiveSound,
        bool isFps,
        bool isMobaOrWork,
        bool isAudioFocus)
    {
        var specs = ParseSpecs(product.SpecsJson);
        var weights = new List<(double Score, double Weight)>();
        var reasons = new List<string>();
        var tradeoffs = new List<string>();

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

        // Usage score
        if (isFps || isMobaOrWork || isAudioFocus)
        {
            var uHits = new List<double>();
            if (isFps)
            {
                if (switchType.Contains("Hall Effect", StringComparison.OrdinalIgnoreCase) ||
                    connection.Contains("8000", StringComparison.OrdinalIgnoreCase))
                {
                    uHits.Add(0.95);
                    reasons.Add("Tối ưu FPS cạnh tranh nhờ switch Hall Effect và polling rate 8.000 Hz.");
                }
                else if (string.Equals(product.Category.Slug, "chuot-gaming", StringComparison.OrdinalIgnoreCase) &&
                         ((weightG.HasValue && weightG.Value < 50) || pollingRate.Contains("8000", StringComparison.OrdinalIgnoreCase)))
                {
                    uHits.Add(0.96);
                    reasons.Add("Chuột siêu nhẹ dưới 50g và polling rate 8.000 Hz cho FPS tốc độ cao.");
                }
                else if (surface.Contains("Speed", StringComparison.OrdinalIgnoreCase) || surface.Contains("Poron", StringComparison.OrdinalIgnoreCase))
                {
                    uHits.Add(0.88);
                    reasons.Add($"Bề mặt {surface} giúp kiểm soát vẩy tâm ổn định.");
                }
                else
                {
                    uHits.Add(0.55);
                }
            }

            if (isMobaOrWork)
            {
                if (string.Equals(layout, "75%", StringComparison.OrdinalIgnoreCase) || mount.Contains("Gasket", StringComparison.OrdinalIgnoreCase))
                {
                    uHits.Add(0.94);
                    reasons.Add("Layout 75% Gasket Mount gõ êm tay cho làm việc và đa tác vụ.");
                }
                else if (gripShape.Contains("Công thái học", StringComparison.OrdinalIgnoreCase))
                {
                    uHits.Add(0.95);
                    reasons.Add("Form công thái học thoải mái khi sử dụng dài giờ.");
                }
                else if (string.Equals(product.Category.Slug, "gia-do-laptop", StringComparison.OrdinalIgnoreCase))
                {
                    uHits.Add(0.90);
                    reasons.Add("Nâng góc nhìn và tản nhiệt tốt cho bàn làm việc.");
                }
                else
                {
                    uHits.Add(0.55);
                }
            }

            if (isAudioFocus)
            {
                if (acousticType.Contains("Open-back", StringComparison.OrdinalIgnoreCase))
                {
                    uHits.Add(0.96);
                    reasons.Add($"Cấu trúc Open-back cùng driver {driverType} cho âm trường rộng và chi tiết kiểm âm.");
                }
                else if (driverType.Contains("Planar", StringComparison.OrdinalIgnoreCase))
                {
                    uHits.Add(0.82);
                    reasons.Add($"Driver {driverType} tái tạo dải âm cân bằng, cách âm tốt trong phòng kín.");
                }
                else
                {
                    uHits.Add(0.50);
                }
            }

            if (uHits.Count > 0) weights.Add((uHits.Average(), 0.38));
        }

        // Spec match (grip & sound ONLY when applicable)
        var sHits = new List<double>();
        if (!string.IsNullOrWhiteSpace(effectiveGrip) && string.Equals(product.Category.Slug, "chuot-gaming", StringComparison.OrdinalIgnoreCase))
        {
            var grip = effectiveGrip.Trim().ToLowerInvariant();
            if (grip == "palm")
            {
                if (gripShape.Contains("Công thái học", StringComparison.OrdinalIgnoreCase))
                {
                    sHits.Add(0.96);
                    reasons.Add("Dáng công thái học ôm trọn lòng bàn tay chuẩn Palm Grip.");
                }
                else
                {
                    sHits.Add(0.25);
                    tradeoffs.Add("Dáng đối xứng thiên về Claw/Fingertip hơn là ôm lòng bàn tay.");
                }
            }
            else if (grip is "claw" or "fingertip")
            {
                if (gripShape.Contains("Đối xứng", StringComparison.OrdinalIgnoreCase))
                {
                    sHits.Add(0.96);
                    reasons.Add($"Form đối xứng ôm gọn cho kiểu cầm {effectiveGrip}.");
                }
                else
                {
                    sHits.Add(0.35);
                }
            }
        }

        if (!string.IsNullOrWhiteSpace(effectiveSound) && string.Equals(product.Category.Slug, "ban-phim-co", StringComparison.OrdinalIgnoreCase))
        {
            var soundPref = effectiveSound.Trim().ToLowerInvariant();
            var matchingSoundCount = product.CustomComponentGroups
                .SelectMany(g => g.Components)
                .Count(c => c.IsActive && string.Equals(c.SoundProfile, soundPref, StringComparison.OrdinalIgnoreCase));

            if (matchingSoundCount > 0)
            {
                var acousticFit = 0.84 + Math.Min(matchingSoundCount, 2) * 0.04;
                if (mount.Contains("Gasket", StringComparison.OrdinalIgnoreCase) &&
                    soundPref is "thock" or "creamy" or "silent")
                {
                    acousticFit += 0.06;
                }
                sHits.Add(Math.Min(0.98, acousticFit));
                reasons.Add($"Hỗ trợ trực tiếp cấu hình chất âm '{soundPref}' trong Studio 3D.");
            }
            else
            {
                sHits.Add(0.30);
                tradeoffs.Add($"Không có switch chuyên biệt cho chất âm '{soundPref}' trên mẫu này.");
            }
        }

        if (sHits.Count > 0) weights.Add((sHits.Average(), 0.38));

        // Budget fit
        var price = GetEffectiveSellingPrice(product);
        if (request.BudgetVnd > 0 && price <= request.BudgetVnd)
        {
            var ratio = (double)price / Math.Max(1, request.BudgetVnd);
            var fit = Math.Clamp(0.74 + 0.20 * (1.0 - Math.Abs(ratio - 0.72)), 0.70, 0.94);
            weights.Add((fit, 0.24));
            reasons.Add("Nằm trong ngân sách bạn đã chọn.");
        }

        var rawScore = weights.Count > 0
            ? weights.Sum(w => w.Score * w.Weight) / weights.Sum(w => w.Weight)
            : 0.64;

        var displayScore = Math.Round(Math.Clamp(rawScore * 0.94, 0.05, 0.93), 2);
        var highlights = specs.Take(4).Select(kv => $"{kv.Key}: {kv.Value}").ToList();

        if (reasons.Count == 0)
        {
            reasons.Add($"Lựa chọn cân bằng từ dòng {product.Category.Name} của {product.Brand}.");
        }

        return (product, displayScore, reasons.Distinct().Take(4).ToList(), tradeoffs.Distinct().Take(2).ToList(), highlights);
    }

    private static RecommendedProductDto MapToRecommendedDto(
        (Product Product, double DisplayScore, List<string> Reasons, List<string> Tradeoffs, List<string> Highlights) scored,
        long budgetVnd,
        bool isUpgrade)
    {
        var price = GetEffectiveSellingPrice(scored.Product);
        var diff = budgetVnd > 0 ? price - budgetVnd : 0;
        var stock = GetTotalStock(scored.Product);
        var firstVar = scored.Product.Variants?.FirstOrDefault(v => v.IsActive);
        var tradeoffs = new List<string>(scored.Tradeoffs);
        if (isUpgrade && diff > 0)
        {
            tradeoffs.Insert(0, $"Phương án nâng cấp (vượt ngân sách {diff:N0} ₫).");
        }

        return new RecommendedProductDto
        {
            Slug = scored.Product.Slug,
            ProductName = scored.Product.Name,
            CategoryName = scored.Product.Category.Name,
            CategorySlug = scored.Product.Category.Slug,
            ImageUrl = GetPrimaryImageUrl(scored.Product),
            ActualPrice = price,
            VariantCode = firstVar?.VariantCode,
            StockStatus = stock > 0 ? "in_stock" : "out_of_stock",
            MatchScore = scored.DisplayScore,
            MatchLevel = scored.DisplayScore >= 0.76 ? "Rất phù hợp" : scored.DisplayScore >= 0.56 ? "Phù hợp" : "Cân nhắc",
            Reason = $"{scored.Product.Name}: {string.Join(" ", scored.Reasons.Take(2))}",
            MatchReasons = scored.Reasons,
            Tradeoffs = tradeoffs.Take(2).ToList(),
            Highlights = scored.Highlights,
            BudgetStatus = budgetVnd <= 0 ? "no_budget" : (diff <= 0 ? "within_budget" : "exceeded"),
            BudgetDifference = diff,
            IsCustomizable3D = scored.Product.IsCustomizable3D,
            IsShowroomAvailable = scored.Product.IsExperienceable
        };
    }

    private static AiRelatedProductItemDto MapRelatedItem(Product p, double score, string reason)
    {
        var stock = GetTotalStock(p);
        return new AiRelatedProductItemDto
        {
            Id = p.Id.ToString(),
            Slug = p.Slug,
            ProductName = p.Name,
            Brand = p.Brand,
            CategoryName = p.Category.Name,
            CategorySlug = p.Category.Slug,
            ActualPrice = GetEffectiveSellingPrice(p),
            ShortDesc = p.ShortDesc,
            SpecsJson = p.SpecsJson,
            ImageUrl = GetPrimaryImageUrl(p),
            MatchScore = score,
            Reason = reason,
            IsCustomizable3D = p.IsCustomizable3D,
            IsShowroomAvailable = p.IsExperienceable,
            Model3DType = p.Model3DType,
            TotalStockQty = stock,
            StockStatus = stock > 0 ? "in_stock" : "out_of_stock"
        };
    }

    internal static bool HasActiveCustomizerComponents(Product product) =>
        product.IsCustomizable3D &&
        product.CustomComponentGroups.Any(g => g.Components.Any(c => c.IsActive && c.StockQty > 0));

    private static AiSuggest3DBuildResponse BuildOptimizedBuildsForProduct(Product product, AiSuggest3DBuildRequest request)
    {
        var requiredGroups = product.CustomComponentGroups
            .Where(g => g.IsRequired)
            .OrderBy(g => g.SortOrder)
            .ToList();

        // Bidirectional incompatibility map
        var incompat = BuildBidirectionalIncompatMap(product);
        var codeMap = product.CustomComponentGroups
            .SelectMany(g => g.Components.Where(c => c.IsActive).Select(c => (Group: g, Comp: c)))
            .ToDictionary(x => x.Comp.Code, x => x, StringComparer.OrdinalIgnoreCase);

        var lockedByGroup = new Dictionary<string, CustomComponent>(StringComparer.OrdinalIgnoreCase);
        var lockedCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var raw in request.LockedComponentCodes.Where(s => !string.IsNullOrWhiteSpace(s)))
        {
            if (!codeMap.TryGetValue(raw.Trim(), out var pair))
            {
                return new AiSuggest3DBuildResponse
                {
                    Source = AdvisorSource,
                    ModelVersion = FallbackModelVersion,
                    Status = "invalid_component",
                    ProductSlug = product.Slug,
                    ProductName = product.Name,
                    Compatible = false,
                    SummaryReason = $"Linh kiện đã khóa '{raw}' không thuộc sản phẩm {product.Name}."
                };
            }
            if (lockedByGroup.TryGetValue(pair.Group.GroupKey, out var existingLocked) &&
                !string.Equals(existingLocked.Code, pair.Comp.Code, StringComparison.OrdinalIgnoreCase))
            {
                return new AiSuggest3DBuildResponse
                {
                    Source = AdvisorSource,
                    ModelVersion = FallbackModelVersion,
                    IsFallback = true,
                    Status = "incompatible_locks",
                    ProductSlug = product.Slug,
                    ProductName = product.Name,
                    Compatible = false,
                    ConflictingComponentCodes = [existingLocked.Code, pair.Comp.Code],
                    SummaryReason = $"Bạn đang khóa 2 linh kiện trong cùng nhóm '{pair.Group.Label}': '{existingLocked.Name}' và '{pair.Comp.Name}'."
                };
            }
            if (IsIncompatibleBidirectional(pair.Comp.Code, lockedCodes, incompat))
            {
                var conflictCodes = incompat.TryGetValue(pair.Comp.Code, out var set)
                    ? set.Where(lockedCodes.Contains).Append(pair.Comp.Code).ToList()
                    : [pair.Comp.Code];
                return new AiSuggest3DBuildResponse
                {
                    Source = AdvisorSource,
                    ModelVersion = FallbackModelVersion,
                    IsFallback = true,
                    Status = "incompatible_locks",
                    ProductSlug = product.Slug,
                    ProductName = product.Name,
                    Compatible = false,
                    ConflictingComponentCodes = conflictCodes,
                    SummaryReason = $"Linh kiện khóa '{pair.Comp.Name}' xung đột với một linh kiện khóa khác."
                };
            }
            lockedByGroup[pair.Group.GroupKey] = pair.Comp;
            lockedCodes.Add(pair.Comp.Code);
        }

        // Compute minimum valid compatible build
        var minBuild = SolveBuild(product, requiredGroups, incompat, lockedByGroup, request, preferBudget: true, enforceBudget: false);
        if (minBuild is null)
        {
            return new AiSuggest3DBuildResponse
            {
                Source = AdvisorSource,
                ModelVersion = FallbackModelVersion,
                Status = "no_valid_build",
                ProductSlug = product.Slug,
                ProductName = product.Name,
                Compatible = false,
                SummaryReason = $"Không tìm thấy tổ hợp linh kiện tương thích cho {product.Name}."
            };
        }

        if (request.BudgetVnd > 0 && minBuild.ConfigurationTotal > request.BudgetVnd)
        {
            minBuild.Tier = "upgrade";
            minBuild.Label = "Phương án tối thiểu hợp lệ (vượt ngân sách)";
            minBuild.BudgetStatus = "exceeded";
            minBuild.BudgetDifference = minBuild.ConfigurationTotal - request.BudgetVnd;
            return new AiSuggest3DBuildResponse
            {
                Source = AdvisorSource,
                ModelVersion = FallbackModelVersion,
                Status = "budget_exceeded",
                ProductSlug = product.Slug,
                ProductName = product.Name,
                Compatible = true,
                MinRequiredBudget = minBuild.ConfigurationTotal,
                UpgradeBuild = minBuild,
                SummaryReason = $"Ngân sách {request.BudgetVnd:N0} ₫ chưa đủ cho cấu hình hoàn chỉnh của {product.Name} (tối thiểu {minBuild.ConfigurationTotal:N0} ₫)."
            };
        }

        var primary = SolveBuild(product, requiredGroups, incompat, lockedByGroup, request, preferBudget: string.Equals(request.OptimizationMode, "budget", StringComparison.OrdinalIgnoreCase), enforceBudget: true)
            ?? minBuild;
        primary.Tier = "recommended";
        primary.Label = "Phương án phù hợp nhất";

        var builds = new List<AiOptimizedBuildDto> { primary };
        if (string.Join(",", minBuild.ComponentCodes) != string.Join(",", primary.ComponentCodes))
        {
            minBuild.Tier = "budget";
            minBuild.Label = "Phương án tiết kiệm";
            builds.Add(minBuild);
        }

        return new AiSuggest3DBuildResponse
        {
            Source = AdvisorSource,
            ModelVersion = FallbackModelVersion,
            Status = "ok",
            ProductSlug = product.Slug,
            ProductName = product.Name,
            Compatible = true,
            MinRequiredBudget = minBuild.ConfigurationTotal,
            RecommendedBuild = primary,
            Builds = builds,
            SummaryReason = $"Đã tối ưu cấu hình {product.Name} ({primary.ConfigurationTotal:N0} ₫, tương thích 100%)."
        };
    }

    private static AiOptimizedBuildDto? SolveBuild(
        Product product,
        List<CustomComponentGroup> requiredGroups,
        Dictionary<string, HashSet<string>> incompat,
        Dictionary<string, CustomComponent> lockedByGroup,
        AiSuggest3DBuildRequest request,
        bool preferBudget,
        bool enforceBudget)
    {
        var groupPools = new List<(CustomComponentGroup Group, List<CustomComponent> Options)>();
        foreach (var grp in requiredGroups)
        {
            if (lockedByGroup.TryGetValue(grp.GroupKey, out var locked))
            {
                groupPools.Add((grp, [locked]));
                continue;
            }
            var pool = grp.Components.Where(c => c.IsActive && c.StockQty > 0).ToList();
            if (pool.Count == 0) pool = grp.Components.Where(c => c.IsActive).ToList();
            if (pool.Count == 0) return null;
            groupPools.Add((grp, pool));
        }

        var minSuffix = new long[groupPools.Count + 1];
        for (var i = groupPools.Count - 1; i >= 0; i--)
        {
            minSuffix[i] = minSuffix[i + 1] + groupPools[i].Options.Min(o => o.PriceDelta);
        }

        var beam = new List<(double Score, long Total, List<(CustomComponentGroup Group, CustomComponent Comp)> Pairs)>
        {
            (0.0, product.BasePrice, [])
        };

        var isKeyboard = string.Equals(product.Category?.Slug, "ban-phim-co", StringComparison.OrdinalIgnoreCase)
            || product.Model3DType.Contains("KEYBOARD", StringComparison.OrdinalIgnoreCase);
        var isFps = (request.GameGenres ?? []).Any(g => g.Equals("fps", StringComparison.OrdinalIgnoreCase) || g.Equals("valorant", StringComparison.OrdinalIgnoreCase));
        var soundPref = isKeyboard ? request.SoundPreference?.Trim() : null;
        var currentSet = new HashSet<string>(request.SelectedComponentCodes ?? [], StringComparer.OrdinalIgnoreCase);

        for (var idx = 0; idx < groupPools.Count; idx++)
        {
            var (grp, opts) = groupPools[idx];
            var nextBeam = new List<(double Score, long Total, List<(CustomComponentGroup Group, CustomComponent Comp)> Pairs)>();
            var minD = opts.Min(o => o.PriceDelta);
            var maxD = opts.Max(o => o.PriceDelta);
            var span = Math.Max(1L, maxD - minD);

            foreach (var state in beam)
            {
                var chosenSet = new HashSet<string>(state.Pairs.Select(p => p.Comp.Code), StringComparer.OrdinalIgnoreCase);
                foreach (var opt in opts)
                {
                    if (IsIncompatibleBidirectional(opt.Code, chosenSet, incompat)) continue;
                    var nextTotal = state.Total + opt.PriceDelta;
                    if (enforceBudget && request.BudgetVnd > 0 && (nextTotal + minSuffix[idx + 1]) > request.BudgetVnd) continue;

                    double sc = 0;
                    if (!string.IsNullOrWhiteSpace(soundPref) && string.Equals(opt.SoundProfile, soundPref, StringComparison.OrdinalIgnoreCase))
                        sc += 3.5;
                    if (isFps && opt.PbrMaterialJson?.Contains("8000", StringComparison.OrdinalIgnoreCase) == true)
                        sc += 2.0;
                    if (request.PreserveSelectedComponents && currentSet.Contains(opt.Code))
                        sc += 2.5;
                    var normCost = (double)(opt.PriceDelta - minD) / span;
                    sc += preferBudget ? (1.0 - normCost) * 3.0 : (1.0 - normCost) * 0.5;

                    var nextPairs = new List<(CustomComponentGroup Group, CustomComponent Comp)>(state.Pairs) { (grp, opt) };
                    nextBeam.Add((state.Score + sc, nextTotal, nextPairs));
                }
            }

            if (nextBeam.Count == 0) return null;
            beam = nextBeam
                .OrderByDescending(x => Math.Round(x.Score, 6))
                .ThenBy(x => x.Total)
                .Take(128)
                .ToList();
        }

        var best = beam[0];
        var codes = best.Pairs.Select(p => p.Comp.Code).ToList();
        var changed = currentSet.Count > 0 ? codes.Where(c => !currentSet.Contains(c)).ToList() : [];
        var compTotal = best.Pairs.Sum(p => p.Comp.PriceDelta);
        var diff = request.BudgetVnd > 0 ? best.Total - request.BudgetVnd : 0;

        return new AiOptimizedBuildDto
        {
            ProductSlug = product.Slug,
            ComponentCodes = codes,
            ChangedComponentCodes = changed,
            BasePrice = product.BasePrice,
            ComponentsTotal = compTotal,
            ConfigurationTotal = best.Total,
            BudgetStatus = request.BudgetVnd <= 0 ? "no_budget" : (diff <= 0 ? "within_budget" : "exceeded"),
            BudgetDifference = diff,
            Compatible = true,
            InStock = best.Pairs.All(p => p.Comp.StockQty > 0),
            Reasons = [$"Tổ hợp linh kiện tương thích đầy đủ cho {product.Name}, tổng {best.Total:N0} ₫."],
            BomItems = best.Pairs.Select(p => new AiBuildBomItemDto
            {
                GroupKey = p.Group.GroupKey,
                GroupLabel = p.Group.Label,
                ComponentCode = p.Comp.Code,
                ComponentName = p.Comp.Name,
                PriceDelta = p.Comp.PriceDelta,
                StockQty = p.Comp.StockQty,
                SoundProfile = p.Comp.SoundProfile
            }).ToList()
        };
    }

    internal static Dictionary<string, HashSet<string>> BuildBidirectionalIncompatMap(Product product)
    {
        var map = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
        foreach (var comp in product.CustomComponentGroups.SelectMany(g => g.Components))
        {
            if (string.IsNullOrWhiteSpace(comp.CompatibilityRulesJson)) continue;
            try
            {
                using var doc = JsonDocument.Parse(comp.CompatibilityRulesJson);
                if (doc.RootElement.ValueKind != JsonValueKind.Object) continue;
                if (doc.RootElement.TryGetProperty("incompatibleWith", out var arr) && arr.ValueKind == JsonValueKind.Array)
                {
                    foreach (var el in arr.EnumerateArray())
                    {
                        var target = el.GetString()?.Trim();
                        if (string.IsNullOrWhiteSpace(target)) continue;
                        if (!map.TryGetValue(comp.Code, out var s1)) map[comp.Code] = s1 = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                        if (!map.TryGetValue(target, out var s2)) map[target] = s2 = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                        s1.Add(target);
                        s2.Add(comp.Code);
                    }
                }
            }
            catch (JsonException) { }
        }
        return map;
    }

    internal static bool IsIncompatibleBidirectional(string code, HashSet<string> selectedCodes, Dictionary<string, HashSet<string>> map) =>
        map.TryGetValue(code, out var conflicts) && conflicts.Overlaps(selectedCodes);

    private static readonly Dictionary<string, string> GenreViLabels = new(StringComparer.OrdinalIgnoreCase)
    {
        ["fps"] = "chơi game FPS",
        ["valorant"] = "Valorant / FPS",
        ["cs2"] = "CS2 / FPS",
        ["apex"] = "Apex / FPS",
        ["esports"] = "thi đấu Esports",
        ["moba"] = "chơi game MOBA",
        ["rpg"] = "game RPG",
        ["work"] = "làm việc & lập trình",
        ["office"] = "văn phòng",
        ["code"] = "lập trình",
        ["programming"] = "lập trình",
        ["study"] = "học online & họp",
        ["audio"] = "kiểm âm / thu âm",
        ["studio"] = "phòng thu / Studio",
        ["music"] = "nghe nhạc Hi-Fi",
        ["hifi"] = "nghe nhạc Hi-Fi",
        ["livestream"] = "livestream",
        ["creative"] = "sáng tạo nội dung"
    };

    private static readonly Dictionary<string, string> GripViLabels = new(StringComparer.OrdinalIgnoreCase)
    {
        ["palm"] = "ôm trọn lòng bàn tay (Palm)",
        ["claw"] = "co ngón linh hoạt (Claw)",
        ["fingertip"] = "chạm đầu ngón (Fingertip)"
    };

    private static readonly Dictionary<string, string> SoundViLabels = new(StringComparer.OrdinalIgnoreCase)
    {
        ["thock"] = "âm trầm ấm (Thock)",
        ["clack"] = "âm đanh rõ (Clack)",
        ["creamy"] = "âm mượt tròn (Creamy)",
        ["silent"] = "gõ êm yên tĩnh (Silent)"
    };

    private static string BuildSummaryReason(string? categoryName, GearRecommendRequest request, string? effectiveGrip, string? effectiveSound, int resultCount)
    {
        var criteria = new List<string>();
        if (!string.IsNullOrWhiteSpace(categoryName)) criteria.Add($"danh mục {categoryName}");
        if ((request.GameGenres?.Count ?? 0) > 0)
        {
            var viGenres = request.GameGenres!
                .Where(g => !string.IsNullOrWhiteSpace(g))
                .Select(g => GenreViLabels.TryGetValue(g.Trim(), out var lbl) ? lbl : g.Trim())
                .Distinct();
            criteria.Add($"nhu cầu {string.Join(", ", viGenres)}");
        }
        if (!string.IsNullOrWhiteSpace(effectiveGrip))
        {
            var gLbl = GripViLabels.TryGetValue(effectiveGrip.Trim(), out var lbl) ? lbl : effectiveGrip.Trim();
            criteria.Add($"kiểu cầm {gLbl}");
        }
        if (!string.IsNullOrWhiteSpace(effectiveSound))
        {
            var sLbl = SoundViLabels.TryGetValue(effectiveSound.Trim(), out var lbl) ? lbl : effectiveSound.Trim();
            criteria.Add($"chất âm {sLbl}");
        }
        if (request.BudgetVnd > 0) criteria.Add($"ngân sách tối đa {request.BudgetVnd:N0} ₫");

        return criteria.Count > 0
            ? $"Đã chọn {resultCount} gợi ý phù hợp nhất theo {string.Join(", ", criteria)}."
            : $"Đề xuất {resultCount} thiết bị GEARVN nổi bật đang sẵn hàng.";
    }

    private static Dictionary<string, string> ParseSpecs(string? specsJson)
    {
        var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrWhiteSpace(specsJson)) return dict;
        try
        {
            using var doc = JsonDocument.Parse(specsJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object) return dict;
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
        catch (JsonException) { }
        return dict;
    }

    private static double? TryParseDouble(string? raw) =>
        !string.IsNullOrWhiteSpace(raw) && double.TryParse(raw, NumberStyles.Any, CultureInfo.InvariantCulture, out var val) ? val : null;
}
