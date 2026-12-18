using System.Globalization;
using System.Linq.Expressions;
using System.Text.Json;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Core.Validation;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Gearvn.Infrastructure.Services.Catalog;

public class CatalogService : ICatalogService
{
    private const string ActiveStatus = "ACTIVE";
    private readonly AppDbContext _db;
    private readonly IMemoryCache? _cache;
    private readonly ICatalogCacheInvalidator? _cacheInvalidator;

    public CatalogService(
        AppDbContext db,
        IMemoryCache? cache = null,
        ICatalogCacheInvalidator? cacheInvalidator = null)
    {
        _db = db;
        _cache = cache;
        _cacheInvalidator = cacheInvalidator;
    }

    public async Task<List<CategoryDto>> GetCategoriesAsync(CancellationToken ct = default)
    {
        var cacheKey = $"cat:v{_cacheInvalidator?.Version ?? 0}:all";
        if (_cache is not null && _cache.TryGetValue(cacheKey, out List<CategoryDto>? cached) && cached is not null)
        {
            return cached;
        }

        var categories = await _db.Categories
            .AsNoTracking()
            .Where(c => c.IsActive)
            .OrderBy(c => c.SortOrder)
            .ThenBy(c => c.Name)
            .ToListAsync(ct);

        var productCounts = await _db.Products
            .AsNoTracking()
            .Where(p => p.Status == ActiveStatus)
            .GroupBy(p => p.CategoryId)
            .Select(g => new { CategoryId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.CategoryId, x => x.Count, ct);

        var result = categories.Select(c => new CategoryDto
        {
            Id = c.Id,
            Name = c.Name,
            Slug = c.Slug,
            ParentId = c.ParentId,
            Description = c.Description,
            SpecSchemaJson = c.SpecSchemaJson,
            SortOrder = c.SortOrder,
            ProductCount = productCounts.GetValueOrDefault(c.Id, 0)
        }).ToList();

        _cache?.Set(cacheKey, result, TimeSpan.FromMinutes(5));
        return result;
    }

    public async Task<PagedResult<ProductSummaryDto>> GetProductsAsync(ProductListQuery query, CancellationToken ct = default)
    {
        var page = query.Page < 1 ? 1 : query.Page;
        var pageSize = Math.Clamp(query.PageSize, 1, 50);

        var specsKey = query.Specs is { Count: > 0 }
            ? string.Join(";", query.Specs.OrderBy(kv => kv.Key, StringComparer.OrdinalIgnoreCase).Select(kv => $"{kv.Key}={kv.Value}"))
            : "";
        var listCacheKey = $"prod:v{_cacheInvalidator?.Version ?? 0}:{query.CategorySlug}:{query.Brand}:{query.Search}:{query.MinPrice}:{query.MaxPrice}:{query.Customizable3D}:{query.Experienceable}:{query.InStockOnly}:{query.MaxWeightG}:{query.SortBy}:{page}:{pageSize}:{specsKey}";
        if (_cache is not null && _cache.TryGetValue(listCacheKey, out PagedResult<ProductSummaryDto>? cachedPage) && cachedPage is not null)
        {
            return cachedPage;
        }

        // Lazily populate SearchNormalized for any legacy/test-seeded active products missing it
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            await EnsureSearchNormalizedBackfilledAsync(ct);
        }

        var dbQuery = _db.Products
            .AsNoTracking()
            .Where(p => p.Status == ActiveStatus);

        if (!string.IsNullOrWhiteSpace(query.CategorySlug))
        {
            var catSlug = query.CategorySlug.Trim().ToLowerInvariant();
            dbQuery = dbQuery.Where(p => p.Category.Slug.ToLower() == catSlug);
        }

        if (!string.IsNullOrWhiteSpace(query.Brand))
        {
            var brandLower = query.Brand.Trim().ToLowerInvariant();
            dbQuery = dbQuery.Where(p => p.Brand.ToLower() == brandLower);
        }

        // Price filter against effective active variant price (falling back to BasePrice if no active variants)
        if (query.MinPrice.HasValue)
        {
            var minPrice = query.MinPrice.Value;
            dbQuery = dbQuery.Where(p =>
                p.Variants.Any(v => v.IsActive)
                    ? p.Variants.Any(v => v.IsActive && (v.PriceOverride ?? p.BasePrice) >= minPrice)
                    : p.BasePrice >= minPrice);
        }

        if (query.MaxPrice.HasValue)
        {
            var maxPrice = query.MaxPrice.Value;
            dbQuery = dbQuery.Where(p =>
                p.Variants.Any(v => v.IsActive)
                    ? p.Variants.Any(v => v.IsActive && (v.PriceOverride ?? p.BasePrice) <= maxPrice)
                    : p.BasePrice <= maxPrice);
        }

        if (query.Customizable3D.HasValue)
        {
            var custom3d = query.Customizable3D.Value;
            dbQuery = dbQuery.Where(p => p.IsCustomizable3D == custom3d);
        }

        if (query.Experienceable.HasValue)
        {
            var exp = query.Experienceable.Value;
            dbQuery = dbQuery.Where(p => p.IsExperienceable == exp);
        }

        if (query.InStockOnly == true)
        {
            dbQuery = dbQuery.Where(p => p.Variants.Any(v => v.IsActive && v.StockQty > 0));
        }

        var isRelational = _db.Database.IsRelational();
        if (isRelational && query.MaxWeightG.HasValue)
        {
            var maxW = query.MaxWeightG.Value;
            dbQuery = dbQuery.Where(p => p.SpecWeightG != null && p.SpecWeightG <= maxW);
        }

        var normalizedSearch = VietnameseSearchNormalizer.Normalize(query.Search);
        var compactSearch = VietnameseSearchNormalizer.Compact(query.Search);
        var rawSearchLower = query.Search?.Trim().ToLowerInvariant() ?? string.Empty;
        var primaryCategoryIntent = VietnameseSearchNormalizer.ResolvePrimaryCategoryIntent(normalizedSearch);

        if (!string.IsNullOrEmpty(normalizedSearch))
        {
            var expandedTerms = VietnameseSearchNormalizer.ExpandQueryTerms(normalizedSearch);
            dbQuery = dbQuery.Where(BuildSearchPredicate(expandedTerms, compactSearch, rawSearchLower));
        }

        var sortKey = query.SortBy?.Trim().ToLowerInvariant() ?? "featured";
        var requiresInMemorySpecs = query.Specs.Count > 0 || (!isRelational && query.MaxWeightG.HasValue);

        if (!requiresInMemorySpecs)
        {
            var orderedQuery = ApplyStableOrdering(dbQuery, sortKey, normalizedSearch, compactSearch, rawSearchLower, primaryCategoryIntent);

            var totalItems = await orderedQuery.CountAsync(ct);
            var totalPages = totalItems == 0 ? 0 : (int)Math.Ceiling(totalItems / (double)pageSize);

            var projected = await orderedQuery
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(p => new
                {
                    p.Id,
                    p.Name,
                    p.Slug,
                    p.Brand,
                    CategorySlug = p.Category.Slug,
                    CategoryName = p.Category.Name,
                    p.BasePrice,
                    p.ShortDesc,
                    p.SpecsJson,
                    p.IsCustomizable3D,
                    p.IsExperienceable,
                    p.Model3DType,
                    p.Model3DUrl,
                    Variants = p.Variants
                        .Where(v => v.IsActive)
                        .OrderBy(v => v.PriceOverride ?? p.BasePrice)
                        .ThenBy(v => v.Name)
                        .Select(v => new ProductVariantSwatchDto
                        {
                            Id = v.Id,
                            VariantCode = v.VariantCode,
                            Name = v.Name,
                            SwatchPrimary = v.SwatchPrimary,
                            SwatchAccent = v.SwatchAccent,
                            EffectivePrice = v.PriceOverride ?? p.BasePrice,
                            StockQty = v.StockQty
                        })
                        .ToList(),
                    PrimaryImageUrl = p.Images
                        .OrderByDescending(i => i.IsPrimary)
                        .ThenBy(i => i.SortOrder)
                        .Select(i => i.Url)
                        .FirstOrDefault(),
                    TotalStockQty = p.Variants.Where(v => v.IsActive).Sum(v => (int?)v.StockQty) ?? 0,
                    ReviewCount = p.Reviews.Count(),
                    AverageRating = p.Reviews.Any() ? p.Reviews.Average(r => (double)r.Rating) : 0.0
                })
                .ToListAsync(ct);

            var dtoItems = projected.Select(p => new ProductSummaryDto
            {
                Id = p.Id,
                Name = p.Name,
                Slug = p.Slug,
                Brand = p.Brand,
                CategorySlug = p.CategorySlug,
                CategoryName = p.CategoryName,
                BasePrice = p.BasePrice,
                ShortDesc = p.ShortDesc,
                SpecsJson = p.SpecsJson,
                IsCustomizable3D = p.IsCustomizable3D,
                IsExperienceable = p.IsExperienceable,
                Model3DType = p.Model3DType,
                Model3DUrl = p.Model3DUrl,
                PrimaryImageUrl = p.PrimaryImageUrl,
                TotalStockQty = p.TotalStockQty,
                AverageRating = p.ReviewCount > 0 ? Math.Round(p.AverageRating, 2) : 0.0,
                ReviewCount = p.ReviewCount,
                Variants = p.Variants
            }).ToList();

            var pagedResult = new PagedResult<ProductSummaryDto>
            {
                Items = dtoItems,
                Page = page,
                PageSize = pageSize,
                TotalItems = totalItems,
                TotalPages = totalPages
            };
            _cache?.Set(listCacheKey, pagedResult, TimeSpan.FromSeconds(60));
            return pagedResult;
        }

        // Spec JSON path (arbitrary key-value specs filtering)
        var candidateOrdered = ApplyStableOrdering(dbQuery, sortKey, normalizedSearch, compactSearch, rawSearchLower, primaryCategoryIntent);
        var specRows = await candidateOrdered
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Slug,
                p.Brand,
                CategorySlug = p.Category.Slug,
                CategoryName = p.Category.Name,
                p.BasePrice,
                p.ShortDesc,
                p.SpecsJson,
                p.IsCustomizable3D,
                p.IsExperienceable,
                p.Model3DType,
                p.Model3DUrl,
                Variants = p.Variants
                    .Where(v => v.IsActive)
                    .OrderBy(v => v.PriceOverride ?? p.BasePrice)
                    .ThenBy(v => v.Name)
                    .Select(v => new ProductVariantSwatchDto
                    {
                        Id = v.Id,
                        VariantCode = v.VariantCode,
                        Name = v.Name,
                        SwatchPrimary = v.SwatchPrimary,
                        SwatchAccent = v.SwatchAccent,
                        EffectivePrice = v.PriceOverride ?? p.BasePrice,
                        StockQty = v.StockQty
                    })
                    .ToList(),
                PrimaryImageUrl = p.Images
                    .OrderByDescending(i => i.IsPrimary)
                    .ThenBy(i => i.SortOrder)
                    .Select(i => i.Url)
                    .FirstOrDefault(),
                ReviewRatings = p.Reviews.Select(r => r.Rating).ToList()
            })
            .ToListAsync(ct);

        var filtered = specRows
            .Where(p => MatchesSpecs(p.SpecsJson, query.MaxWeightG, query.Specs))
            .ToList();

        var specTotal = filtered.Count;
        var specTotalPages = specTotal == 0 ? 0 : (int)Math.Ceiling(specTotal / (double)pageSize);
        var pageItems = filtered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p =>
            {
                var rCount = p.ReviewRatings.Count;
                return new ProductSummaryDto
                {
                    Id = p.Id,
                    Name = p.Name,
                    Slug = p.Slug,
                    Brand = p.Brand,
                    CategorySlug = p.CategorySlug,
                    CategoryName = p.CategoryName,
                    BasePrice = p.BasePrice,
                    ShortDesc = p.ShortDesc,
                    SpecsJson = p.SpecsJson,
                    IsCustomizable3D = p.IsCustomizable3D,
                    IsExperienceable = p.IsExperienceable,
                    Model3DType = p.Model3DType,
                    Model3DUrl = p.Model3DUrl,
                    PrimaryImageUrl = p.PrimaryImageUrl,
                    TotalStockQty = p.Variants.Sum(v => v.StockQty),
                    AverageRating = rCount > 0 ? Math.Round(p.ReviewRatings.Average(), 2) : 0.0,
                    ReviewCount = rCount,
                    Variants = p.Variants
                };
            })
            .ToList();

        return new PagedResult<ProductSummaryDto>
        {
            Items = pageItems,
            Page = page,
            PageSize = pageSize,
            TotalItems = specTotal,
            TotalPages = specTotalPages
        };
    }

    private static IOrderedQueryable<Product> ApplyStableOrdering(
        IQueryable<Product> query,
        string sortKey,
        string normalizedSearch,
        string compactSearch,
        string rawSearchLower,
        string primaryCategoryIntent)
    {
        if (sortKey == "price_asc")
        {
            return query
                .OrderBy(p => p.Variants.Any(v => v.IsActive && v.PriceOverride == null)
                    ? (p.Variants.Where(v => v.IsActive && v.PriceOverride != null).Min(v => v.PriceOverride) < p.BasePrice
                        ? p.Variants.Where(v => v.IsActive && v.PriceOverride != null).Min(v => v.PriceOverride) ?? p.BasePrice
                        : p.BasePrice)
                    : (p.Variants.Where(v => v.IsActive).Min(v => v.PriceOverride) ?? p.BasePrice))
                .ThenBy(p => p.Name)
                .ThenBy(p => p.Id);
        }

        if (sortKey == "price_desc")
        {
            return query
                .OrderByDescending(p => p.Variants.Any(v => v.IsActive && v.PriceOverride == null)
                    ? (p.Variants.Where(v => v.IsActive && v.PriceOverride != null).Min(v => v.PriceOverride) < p.BasePrice
                        ? p.Variants.Where(v => v.IsActive && v.PriceOverride != null).Min(v => v.PriceOverride) ?? p.BasePrice
                        : p.BasePrice)
                    : (p.Variants.Where(v => v.IsActive).Min(v => v.PriceOverride) ?? p.BasePrice))
                .ThenBy(p => p.Name)
                .ThenBy(p => p.Id);
        }

        if (sortKey == "newest")
        {
            return query
                .OrderByDescending(p => p.CreatedAt)
                .ThenBy(p => p.Name)
                .ThenBy(p => p.Id);
        }

        // Featured / Relevance ordering
        if (!string.IsNullOrEmpty(normalizedSearch))
        {
            return query
                .OrderBy(p =>
                    p.Variants.Any(v => v.IsActive && v.Sku.ToLower() == rawSearchLower) ? 0 :
                    (!string.IsNullOrEmpty(primaryCategoryIntent) && p.Category.Slug.ToLower() == primaryCategoryIntent) ? 1 :
                    (p.SearchNormalized != null && !string.IsNullOrEmpty(compactSearch) && p.SearchNormalized.Contains(compactSearch)) ? 2 :
                    3)
                .ThenByDescending(p => p.IsCustomizable3D)
                .ThenByDescending(p => p.CreatedAt)
                .ThenBy(p => p.Name)
                .ThenBy(p => p.Id);
        }

        return query
            .OrderByDescending(p => p.IsCustomizable3D)
            .ThenByDescending(p => p.CreatedAt)
            .ThenBy(p => p.Name)
            .ThenBy(p => p.Id);
    }

    private static Expression<Func<Product, bool>> BuildSearchPredicate(
        List<string> expandedTerms,
        string compactSearch,
        string rawSearchLower)
    {
        var param = Expression.Parameter(typeof(Product), "p");
        Expression? body = null;

        void OrElse(Expression expr) => body = body is null ? expr : Expression.OrElse(body, expr);

        var containsMethod = typeof(string).GetMethod(nameof(string.Contains), [typeof(string)])!;
        var toLowerMethod = typeof(string).GetMethod(nameof(string.ToLower), Type.EmptyTypes)!;

        var searchNormProp = Expression.Property(param, nameof(Product.SearchNormalized));
        var notNullNorm = Expression.NotEqual(searchNormProp, Expression.Constant(null, typeof(string)));

        foreach (var term in expandedTerms)
        {
            if (string.IsNullOrWhiteSpace(term)) continue;
            var termExpr = Expression.Call(searchNormProp, containsMethod, Expression.Constant(term));
            OrElse(Expression.AndAlso(notNullNorm, termExpr));
        }

        if (!string.IsNullOrWhiteSpace(compactSearch) && compactSearch.Length >= 2)
        {
            var compactExpr = Expression.Call(searchNormProp, containsMethod, Expression.Constant(compactSearch));
            OrElse(Expression.AndAlso(notNullNorm, compactExpr));
        }

        if (!string.IsNullOrWhiteSpace(rawSearchLower))
        {
            var nameLower = Expression.Call(Expression.Property(param, nameof(Product.Name)), toLowerMethod);
            OrElse(Expression.Call(nameLower, containsMethod, Expression.Constant(rawSearchLower)));

            var brandLower = Expression.Call(Expression.Property(param, nameof(Product.Brand)), toLowerMethod);
            OrElse(Expression.Call(brandLower, containsMethod, Expression.Constant(rawSearchLower)));

            var slugLower = Expression.Call(Expression.Property(param, nameof(Product.Slug)), toLowerMethod);
            OrElse(Expression.Call(slugLower, containsMethod, Expression.Constant(rawSearchLower)));

            // Variant SKU match: p.Variants.Any(v => v.IsActive && v.Sku.ToLower().Contains(rawSearchLower))
            var vParam = Expression.Parameter(typeof(ProductVariant), "v");
            var vActive = Expression.Property(vParam, nameof(ProductVariant.IsActive));
            var vSkuLower = Expression.Call(Expression.Property(vParam, nameof(ProductVariant.Sku)), toLowerMethod);
            var vSkuContains = Expression.Call(vSkuLower, containsMethod, Expression.Constant(rawSearchLower));
            var vLambda = Expression.Lambda<Func<ProductVariant, bool>>(Expression.AndAlso(vActive, vSkuContains), vParam);
            var anyMethod = typeof(Enumerable).GetMethods()
                .First(m => m.Name == nameof(Enumerable.Any) && m.GetParameters().Length == 2)
                .MakeGenericMethod(typeof(ProductVariant));
            OrElse(Expression.Call(anyMethod, Expression.Property(param, nameof(Product.Variants)), vLambda));
        }

        return Expression.Lambda<Func<Product, bool>>(body ?? Expression.Constant(true), param);
    }

    private async Task EnsureSearchNormalizedBackfilledAsync(CancellationToken ct)
    {
        var missing = await _db.Products
            .Include(p => p.Category)
            .Include(p => p.Variants)
            .Where(p => p.Status == ActiveStatus && (p.SearchNormalized == null || p.SearchNormalized == ""))
            .Take(200)
            .ToListAsync(ct);

        if (missing.Count == 0) return;

        foreach (var p in missing)
        {
            p.SearchNormalized = VietnameseSearchNormalizer.BuildProductSearchText(
                p.Name,
                p.Slug,
                p.Brand,
                p.Category?.Name,
                p.Category?.Slug,
                p.ShortDesc,
                p.SpecsJson,
                p.Variants.Select(v => v.Sku));
        }

        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch
        {
            // Non-blocking best-effort backfill
        }
    }

    public async Task<ProductDetailDto?> GetProductBySlugAsync(string slug, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(slug))
        {
            return null;
        }

        var normalizedSlug = slug.Trim().ToLowerInvariant();

        var product = await _db.Products
            .AsNoTracking()
            .Where(p => p.Status == ActiveStatus && p.Slug.ToLower() == normalizedSlug)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Slug,
                p.Brand,
                CategorySlug = p.Category.Slug,
                CategoryName = p.Category.Name,
                p.BasePrice,
                p.ShortDesc,
                p.DescriptionMd,
                p.SpecsJson,
                p.IsCustomizable3D,
                p.IsExperienceable,
                p.Model3DType,
                p.Model3DUrl,
                Variants = p.Variants
                    .Where(v => v.IsActive)
                    .OrderBy(v => v.PriceOverride ?? p.BasePrice)
                    .ThenBy(v => v.Name)
                    .Select(v => new ProductVariantDetailDto
                    {
                        Id = v.Id,
                        Sku = v.Sku,
                        VariantCode = v.VariantCode,
                        Name = v.Name,
                        SwatchPrimary = v.SwatchPrimary,
                        SwatchAccent = v.SwatchAccent,
                        PbrConfigJson = v.PbrConfigJson,
                        EffectivePrice = v.PriceOverride ?? p.BasePrice,
                        StockQty = v.StockQty
                    })
                    .ToList(),
                Images = p.Images
                    .OrderByDescending(i => i.IsPrimary)
                    .ThenBy(i => i.SortOrder)
                    .Select(i => new ProductImageDto
                    {
                        Id = i.Id,
                        VariantId = i.VariantId,
                        Url = i.Url,
                        AltText = i.AltText,
                        SortOrder = i.SortOrder,
                        IsPrimary = i.IsPrimary
                    })
                    .ToList(),
                Reviews = p.Reviews
                    .OrderByDescending(r => r.CreatedAt)
                    .Select(r => new ProductReviewDto
                    {
                        Id = r.Id,
                        AuthorName = r.User.FullName,
                        Rating = r.Rating,
                        Comment = r.Comment,
                        IsVerifiedPurchase = r.IsVerifiedPurchase,
                        CreatedAt = r.CreatedAt
                    })
                    .ToList()
            })
            .FirstOrDefaultAsync(ct);

        if (product is null)
        {
            return null;
        }

        var reviewCount = product.Reviews.Count;
        var avgRating = reviewCount > 0 ? Math.Round(product.Reviews.Average(r => r.Rating), 2) : 0.0;

        return new ProductDetailDto
        {
            Id = product.Id,
            Name = product.Name,
            Slug = product.Slug,
            Brand = product.Brand,
            CategorySlug = product.CategorySlug,
            CategoryName = product.CategoryName,
            BasePrice = product.BasePrice,
            ShortDesc = product.ShortDesc,
            DescriptionMd = product.DescriptionMd,
            SpecsJson = product.SpecsJson,
            IsCustomizable3D = product.IsCustomizable3D,
            IsExperienceable = product.IsExperienceable,
            Model3DType = product.Model3DType,
            Model3DUrl = product.Model3DUrl,
            AverageRating = avgRating,
            ReviewCount = reviewCount,
            Variants = product.Variants,
            Images = product.Images,
            Reviews = product.Reviews.Take(50).ToList()
        };
    }

    private static bool MatchesSpecs(string? specsJson, int? maxWeightG, Dictionary<string, string> specsFilter)
    {
        if (string.IsNullOrWhiteSpace(specsJson))
        {
            return false;
        }

        try
        {
            using var doc = JsonDocument.Parse(specsJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                return false;
            }

            if (maxWeightG.HasValue && !MatchesMaxWeight(doc.RootElement, maxWeightG.Value))
            {
                return false;
            }

            foreach (var (rawKey, rawExpected) in specsFilter)
            {
                if (string.IsNullOrWhiteSpace(rawKey) || string.IsNullOrWhiteSpace(rawExpected))
                {
                    continue;
                }

                var key = rawKey.Trim();
                if (key.Equals("maxWeightG", StringComparison.OrdinalIgnoreCase))
                {
                    if (!int.TryParse(rawExpected.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsedMaxWeight) ||
                        !MatchesMaxWeight(doc.RootElement, parsedMaxWeight))
                    {
                        return false;
                    }
                    continue;
                }

                if (!TryGetJsonPropertyIgnoreCase(doc.RootElement, key, out var propValue))
                {
                    return false;
                }

                var actualNormalized = NormalizeSpecValue(ExtractJsonScalarString(propValue));
                var expectedNormalized = NormalizeSpecValue(rawExpected);
                if (!string.Equals(actualNormalized, expectedNormalized, StringComparison.Ordinal))
                {
                    return false;
                }
            }

            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static bool MatchesMaxWeight(JsonElement root, int maxWeightG)
    {
        if (!TryGetJsonPropertyIgnoreCase(root, "weightG", out var weightProp))
        {
            return false;
        }

        if (weightProp.ValueKind == JsonValueKind.Number && weightProp.TryGetDouble(out var numericWeight))
        {
            return numericWeight <= maxWeightG;
        }

        if (weightProp.ValueKind == JsonValueKind.String &&
            double.TryParse(weightProp.GetString(), NumberStyles.Any, CultureInfo.InvariantCulture, out var parsedWeight))
        {
            return parsedWeight <= maxWeightG;
        }

        return false;
    }

    private static bool TryGetJsonPropertyIgnoreCase(JsonElement root, string key, out JsonElement value)
    {
        foreach (var prop in root.EnumerateObject())
        {
            if (string.Equals(prop.Name, key, StringComparison.OrdinalIgnoreCase))
            {
                value = prop.Value;
                return true;
            }
        }

        value = default;
        return false;
    }

    private static string ExtractJsonScalarString(JsonElement element) => element.ValueKind switch
    {
        JsonValueKind.String => element.GetString() ?? string.Empty,
        JsonValueKind.Number => element.GetRawText(),
        JsonValueKind.True => "true",
        JsonValueKind.False => "false",
        _ => element.GetRawText()
    };

    private static string NormalizeSpecValue(string value)
    {
        return value
            .Trim()
            .Replace('–', '-')
            .Replace('—', '-')
            .ToLowerInvariant();
    }
}
