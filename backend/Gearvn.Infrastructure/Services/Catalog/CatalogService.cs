using System.Globalization;
using System.Text.Json;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Catalog;

public class CatalogService : ICatalogService
{
    private const string ActiveStatus = "ACTIVE";
    private readonly AppDbContext _db;

    public CatalogService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<List<CategoryDto>> GetCategoriesAsync(CancellationToken ct = default)
    {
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

        return categories.Select(c => new CategoryDto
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
    }

    public async Task<PagedResult<ProductSummaryDto>> GetProductsAsync(ProductListQuery query, CancellationToken ct = default)
    {
        var page = query.Page < 1 ? 1 : query.Page;
        var pageSize = Math.Clamp(query.PageSize, 1, 50);

        var dbQuery = _db.Products
            .AsNoTracking()
            .Where(p => p.Status == ActiveStatus);

        if (!string.IsNullOrWhiteSpace(query.CategorySlug))
        {
            var catSlug = query.CategorySlug.Trim().ToLowerInvariant();
            dbQuery = dbQuery.Where(p => p.Category.Slug.ToLower() == catSlug);
        }

        if (query.MinPrice.HasValue)
        {
            var minPrice = query.MinPrice.Value;
            dbQuery = dbQuery.Where(p => p.BasePrice >= minPrice);
        }

        if (query.MaxPrice.HasValue)
        {
            var maxPrice = query.MaxPrice.Value;
            dbQuery = dbQuery.Where(p => p.BasePrice <= maxPrice);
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

        var rows = await dbQuery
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
                p.CreatedAt,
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

        if (!string.IsNullOrWhiteSpace(query.Brand))
        {
            var brand = query.Brand.Trim();
            rows = rows.Where(p => string.Equals(p.Brand, brand, StringComparison.OrdinalIgnoreCase)).ToList();
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            rows = rows.Where(p =>
                p.Name.Contains(search, StringComparison.OrdinalIgnoreCase) ||
                p.Brand.Contains(search, StringComparison.OrdinalIgnoreCase) ||
                p.Slug.Contains(search, StringComparison.OrdinalIgnoreCase) ||
                (!string.IsNullOrEmpty(p.ShortDesc) && p.ShortDesc.Contains(search, StringComparison.OrdinalIgnoreCase)))
                .ToList();
        }

        if (query.InStockOnly == true)
        {
            rows = rows.Where(p => p.Variants.Sum(v => v.StockQty) > 0).ToList();
        }

        if (query.MaxWeightG.HasValue || query.Specs.Count > 0)
        {
            rows = rows.Where(p => MatchesSpecs(p.SpecsJson, query.MaxWeightG, query.Specs)).ToList();
        }

        var sortKey = query.SortBy?.Trim().ToLowerInvariant() ?? "featured";
        var ordered = sortKey switch
        {
            "price_asc" => rows.OrderBy(p => p.BasePrice).ThenBy(p => p.Name, StringComparer.Ordinal),
            "price_desc" => rows.OrderByDescending(p => p.BasePrice).ThenBy(p => p.Name, StringComparer.Ordinal),
            "newest" => rows.OrderByDescending(p => p.CreatedAt).ThenBy(p => p.Name, StringComparer.Ordinal),
            _ => rows.OrderByDescending(p => p.IsCustomizable3D).ThenBy(p => p.CreatedAt).ThenBy(p => p.Name, StringComparer.Ordinal)
        };

        var totalItems = rows.Count;
        var totalPages = totalItems == 0 ? 0 : (int)Math.Ceiling(totalItems / (double)pageSize);

        var items = ordered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p =>
            {
                var reviewCount = p.ReviewRatings.Count;
                var avgRating = reviewCount > 0 ? Math.Round(p.ReviewRatings.Average(), 2) : 0.0;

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
                    AverageRating = avgRating,
                    ReviewCount = reviewCount,
                    Variants = p.Variants
                };
            })
            .ToList();

        return new PagedResult<ProductSummaryDto>
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalItems = totalItems,
            TotalPages = totalPages
        };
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
