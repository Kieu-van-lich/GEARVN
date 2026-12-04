using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Admin;

public class AdminCatalogService : IAdminCatalogService
{
    private static readonly HashSet<string> AllowedProductStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "DRAFT",
        "ACTIVE",
        "ARCHIVED"
    };

    private readonly AppDbContext _db;

    public AdminCatalogService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<PagedResult<AdminProductSummaryDto>> GetProductsAsync(
        AdminProductListQuery query,
        CancellationToken ct = default)
    {
        var page = query.Page < 1 ? 1 : query.Page;
        var pageSize = Math.Clamp(query.PageSize, 1, 50);

        var dbQuery = _db.Products
            .AsNoTracking()
            .Include(p => p.Category)
            .Include(p => p.Variants)
            .Include(p => p.Images)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(query.Status) &&
            !string.Equals(query.Status.Trim(), "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var status = query.Status.Trim().ToUpperInvariant();
            dbQuery = dbQuery.Where(p => p.Status.ToUpper() == status);
        }

        if (!string.IsNullOrWhiteSpace(query.CategorySlug))
        {
            var catSlug = query.CategorySlug.Trim().ToLowerInvariant();
            dbQuery = dbQuery.Where(p => p.Category.Slug.ToLower() == catSlug);
        }

        var products = await dbQuery
            .OrderByDescending(p => p.CreatedAt)
            .ThenBy(p => p.Name)
            .ToListAsync(ct);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            products = products.Where(p =>
                p.Name.Contains(search, StringComparison.OrdinalIgnoreCase) ||
                p.Slug.Contains(search, StringComparison.OrdinalIgnoreCase) ||
                p.Brand.Contains(search, StringComparison.OrdinalIgnoreCase))
                .ToList();
        }

        var totalItems = products.Count;
        var totalPages = totalItems == 0 ? 0 : (int)Math.Ceiling(totalItems / (double)pageSize);

        var items = products
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(MapToAdminProductDto)
            .ToList();

        return new PagedResult<AdminProductSummaryDto>
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalItems = totalItems,
            TotalPages = totalPages
        };
    }

    public async Task<CommerceResult<AdminProductSummaryDto>> CreateProductAsync(
        CreateAdminProductRequest request,
        CancellationToken ct = default)
    {
        var status = string.IsNullOrWhiteSpace(request.Status)
            ? "ACTIVE"
            : request.Status.Trim().ToUpperInvariant();
        if (!AllowedProductStatuses.Contains(status))
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, "Trạng thái sản phẩm chỉ hỗ trợ DRAFT, ACTIVE hoặc ARCHIVED.");
        }

        var urlError = ValidateUrl(request.Model3DUrl, "Model3DUrl") ?? ValidateImageUrls(request.ImageUrls);
        if (urlError is not null)
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, urlError);
        }

        Category? category = null;
        if (request.CategoryId.HasValue)
        {
            category = await _db.Categories.FirstOrDefaultAsync(c => c.Id == request.CategoryId.Value, ct);
        }
        else if (!string.IsNullOrWhiteSpace(request.CategorySlug))
        {
            var catSlug = request.CategorySlug.Trim().ToLowerInvariant();
            category = await _db.Categories.FirstOrDefaultAsync(c => c.Slug.ToLower() == catSlug, ct);
        }

        if (category is null)
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, "Không tìm thấy danh mục sản phẩm hợp lệ.");
        }

        var normalizedSlug = request.Slug.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(normalizedSlug))
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, "Slug sản phẩm không được để trống.");
        }

        var slugExists = await _db.Products.AsNoTracking().AnyAsync(p => p.Slug.ToLower() == normalizedSlug, ct);
        if (slugExists)
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(409, $"Slug '{normalizedSlug}' đã tồn tại.");
        }

        var product = new Product
        {
            CategoryId = category.Id,
            Name = request.Name.Trim(),
            Slug = normalizedSlug,
            Brand = request.Brand.Trim(),
            BasePrice = request.BasePrice,
            ShortDesc = request.ShortDesc?.Trim(),
            DescriptionMd = request.DescriptionMd,
            SpecsJson = request.SpecsJson,
            IsCustomizable3D = request.IsCustomizable3D,
            IsExperienceable = request.IsExperienceable,
            Model3DType = string.IsNullOrWhiteSpace(request.Model3DType) ? "NONE" : request.Model3DType.Trim(),
            Model3DUrl = string.IsNullOrWhiteSpace(request.Model3DUrl) ? null : request.Model3DUrl.Trim(),
            Status = status,
            CreatedAt = DateTime.UtcNow
        };

        if (request.ImageUrls is { Count: > 0 })
        {
            var order = 1;
            foreach (var rawUrl in request.ImageUrls.Where(u => !string.IsNullOrWhiteSpace(u)))
            {
                product.Images.Add(new ProductImage
                {
                    Product = product,
                    Url = rawUrl.Trim(),
                    AltText = product.Name,
                    SortOrder = order,
                    IsPrimary = order == 1
                });
                order++;
            }
        }

        _db.Products.Add(product);
        await _db.SaveChangesAsync(ct);

        var created = await LoadAdminProductByIdAsync(product.Id, ct);
        return CommerceResult<AdminProductSummaryDto>.Success(201, created!);
    }

    public async Task<CommerceResult<AdminProductSummaryDto>> UpdateProductAsync(
        Guid productId,
        UpdateAdminProductRequest request,
        CancellationToken ct = default)
    {
        var urlError = ValidateUrl(request.Model3DUrl, "Model3DUrl") ?? ValidateImageUrls(request.ImageUrls);
        if (urlError is not null)
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, urlError);
        }

        var product = await _db.Products
            .Include(p => p.Images)
            .FirstOrDefaultAsync(p => p.Id == productId, ct);

        if (product is null)
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(404, "Không tìm thấy sản phẩm.");
        }

        if (request.CategoryId.HasValue)
        {
            var catExists = await _db.Categories.AsNoTracking().AnyAsync(c => c.Id == request.CategoryId.Value, ct);
            if (!catExists)
            {
                return CommerceResult<AdminProductSummaryDto>.Failure(400, "Danh mục không tồn tại.");
            }
            product.CategoryId = request.CategoryId.Value;
        }

        if (request.Status is not null)
        {
            var status = request.Status.Trim().ToUpperInvariant();
            if (!AllowedProductStatuses.Contains(status))
            {
                return CommerceResult<AdminProductSummaryDto>.Failure(400, "Trạng thái sản phẩm chỉ hỗ trợ DRAFT, ACTIVE hoặc ARCHIVED.");
            }
            product.Status = status;
        }

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            product.Name = request.Name.Trim();
        }
        if (!string.IsNullOrWhiteSpace(request.Brand))
        {
            product.Brand = request.Brand.Trim();
        }
        if (request.BasePrice.HasValue)
        {
            if (request.BasePrice.Value < 0)
            {
                return CommerceResult<AdminProductSummaryDto>.Failure(400, "Giá sản phẩm không hợp lệ.");
            }
            product.BasePrice = request.BasePrice.Value;
        }
        if (request.ShortDesc is not null)
        {
            product.ShortDesc = request.ShortDesc.Trim();
        }
        if (request.DescriptionMd is not null)
        {
            product.DescriptionMd = request.DescriptionMd;
        }
        if (request.SpecsJson is not null)
        {
            product.SpecsJson = request.SpecsJson;
        }
        if (request.IsCustomizable3D.HasValue)
        {
            product.IsCustomizable3D = request.IsCustomizable3D.Value;
        }
        if (request.IsExperienceable.HasValue)
        {
            product.IsExperienceable = request.IsExperienceable.Value;
        }
        if (!string.IsNullOrWhiteSpace(request.Model3DType))
        {
            product.Model3DType = request.Model3DType.Trim();
        }
        if (request.Model3DUrl is not null)
        {
            product.Model3DUrl = string.IsNullOrWhiteSpace(request.Model3DUrl) ? null : request.Model3DUrl.Trim();
        }

        if (request.ImageUrls is not null)
        {
            _db.ProductImages.RemoveRange(product.Images.ToList());
            var order = 1;
            foreach (var rawUrl in request.ImageUrls.Where(u => !string.IsNullOrWhiteSpace(u)))
            {
                _db.ProductImages.Add(new ProductImage
                {
                    ProductId = product.Id,
                    Url = rawUrl.Trim(),
                    AltText = product.Name,
                    SortOrder = order,
                    IsPrimary = order == 1
                });
                order++;
            }
        }

        await _db.SaveChangesAsync(ct);

        var updated = await LoadAdminProductByIdAsync(product.Id, ct);
        return CommerceResult<AdminProductSummaryDto>.Success(200, updated!);
    }

    public async Task<CommerceResult<bool>> ArchiveProductAsync(Guid productId, CancellationToken ct = default)
    {
        var product = await _db.Products.FirstOrDefaultAsync(p => p.Id == productId, ct);
        if (product is null)
        {
            return CommerceResult<bool>.Failure(404, "Không tìm thấy sản phẩm.");
        }

        product.Status = "ARCHIVED";
        await _db.SaveChangesAsync(ct);
        return CommerceResult<bool>.Success(204, true);
    }

    public async Task<CommerceResult<AdminVariantDto>> CreateVariantAsync(
        Guid productId,
        CreateAdminVariantRequest request,
        CancellationToken ct = default)
    {
        var product = await _db.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Id == productId, ct);
        if (product is null)
        {
            return CommerceResult<AdminVariantDto>.Failure(404, "Không tìm thấy sản phẩm.");
        }

        var normalizedSku = request.Sku.Trim().ToUpperInvariant();
        var skuExists = await _db.ProductVariants.AsNoTracking().AnyAsync(v => v.Sku.ToUpper() == normalizedSku, ct);
        if (skuExists)
        {
            return CommerceResult<AdminVariantDto>.Failure(409, $"SKU '{normalizedSku}' đã tồn tại.");
        }

        var variant = new ProductVariant
        {
            ProductId = productId,
            Sku = normalizedSku,
            VariantCode = request.VariantCode.Trim(),
            Name = request.Name.Trim(),
            SwatchPrimary = request.SwatchPrimary?.Trim(),
            SwatchAccent = request.SwatchAccent?.Trim(),
            PbrConfigJson = request.PbrConfigJson,
            PriceOverride = request.PriceOverride,
            StockQty = request.StockQty,
            IsActive = request.IsActive
        };

        _db.ProductVariants.Add(variant);
        await _db.SaveChangesAsync(ct);

        return CommerceResult<AdminVariantDto>.Success(201, MapToAdminVariantDto(variant, product.BasePrice));
    }

    public async Task<CommerceResult<AdminVariantDto>> UpdateVariantAsync(
        Guid variantId,
        UpdateAdminVariantRequest request,
        CancellationToken ct = default)
    {
        var variant = await _db.ProductVariants
            .Include(v => v.Product)
            .FirstOrDefaultAsync(v => v.Id == variantId, ct);

        if (variant is null)
        {
            return CommerceResult<AdminVariantDto>.Failure(404, "Không tìm thấy biến thể sản phẩm.");
        }

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            variant.Name = request.Name.Trim();
        }
        if (request.SwatchPrimary is not null)
        {
            variant.SwatchPrimary = request.SwatchPrimary.Trim();
        }
        if (request.SwatchAccent is not null)
        {
            variant.SwatchAccent = request.SwatchAccent.Trim();
        }
        if (request.PbrConfigJson is not null)
        {
            variant.PbrConfigJson = request.PbrConfigJson;
        }
        if (request.PriceOverride.HasValue)
        {
            variant.PriceOverride = request.PriceOverride.Value;
        }
        if (request.StockQty.HasValue)
        {
            if (request.StockQty.Value < 0)
            {
                return CommerceResult<AdminVariantDto>.Failure(400, "Tồn kho biến thể không hợp lệ.");
            }
            variant.StockQty = request.StockQty.Value;
        }
        if (request.IsActive.HasValue)
        {
            variant.IsActive = request.IsActive.Value;
        }

        await _db.SaveChangesAsync(ct);
        return CommerceResult<AdminVariantDto>.Success(200, MapToAdminVariantDto(variant, variant.Product.BasePrice));
    }

    public async Task<CommerceResult<bool>> DeactivateVariantAsync(Guid variantId, CancellationToken ct = default)
    {
        var variant = await _db.ProductVariants.FirstOrDefaultAsync(v => v.Id == variantId, ct);
        if (variant is null)
        {
            return CommerceResult<bool>.Failure(404, "Không tìm thấy biến thể sản phẩm.");
        }

        variant.IsActive = false;
        await _db.SaveChangesAsync(ct);
        return CommerceResult<bool>.Success(204, true);
    }

    public async Task<List<AdminCustomComponentDto>> GetCustomComponentsAsync(
        string? productSlug = null,
        CancellationToken ct = default)
    {
        var query = _db.CustomComponents
            .AsNoTracking()
            .Include(c => c.Group)
                .ThenInclude(g => g.Product)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(productSlug))
        {
            var slug = productSlug.Trim().ToLowerInvariant();
            query = query.Where(c => c.Group.Product.Slug.ToLower() == slug);
        }

        var components = await query
            .OrderBy(c => c.Group.Product.Name)
            .ThenBy(c => c.Group.SortOrder)
            .ThenBy(c => c.Code)
            .ToListAsync(ct);

        return components.Select(MapToAdminComponentDto).ToList();
    }

    public async Task<CommerceResult<AdminCustomComponentDto>> CreateCustomComponentAsync(
        CreateAdminCustomComponentRequest request,
        CancellationToken ct = default)
    {
        var group = await _db.CustomComponentGroups
            .AsNoTracking()
            .Include(g => g.Product)
            .FirstOrDefaultAsync(g => g.Id == request.GroupId, ct);

        if (group is null)
        {
            return CommerceResult<AdminCustomComponentDto>.Failure(404, "Không tìm thấy nhóm linh kiện 3D.");
        }

        var code = request.Code.Trim().ToLowerInvariant();
        var codeExists = await _db.CustomComponents.AsNoTracking().AnyAsync(c => c.Code.ToLower() == code, ct);
        if (codeExists)
        {
            return CommerceResult<AdminCustomComponentDto>.Failure(409, $"Mã linh kiện '{code}' đã tồn tại.");
        }

        var entity = new CustomComponent
        {
            GroupId = group.Id,
            Code = code,
            Name = request.Name.Trim(),
            PriceDelta = request.PriceDelta,
            StockQty = request.StockQty,
            SwatchHex = request.SwatchHex?.Trim(),
            PbrMaterialJson = request.PbrMaterialJson,
            SoundProfile = string.IsNullOrWhiteSpace(request.SoundProfile) ? null : request.SoundProfile.Trim(),
            CompatibilityRulesJson = request.CompatibilityRulesJson,
            IsActive = request.IsActive
        };

        _db.CustomComponents.Add(entity);
        await _db.SaveChangesAsync(ct);

        var created = await _db.CustomComponents
            .AsNoTracking()
            .Include(c => c.Group)
                .ThenInclude(g => g.Product)
            .FirstAsync(c => c.Id == entity.Id, ct);

        return CommerceResult<AdminCustomComponentDto>.Success(201, MapToAdminComponentDto(created));
    }

    public async Task<CommerceResult<AdminCustomComponentDto>> UpdateCustomComponentAsync(
        Guid componentId,
        UpdateAdminCustomComponentRequest request,
        CancellationToken ct = default)
    {
        var component = await _db.CustomComponents
            .Include(c => c.Group)
                .ThenInclude(g => g.Product)
            .FirstOrDefaultAsync(c => c.Id == componentId, ct);

        if (component is null)
        {
            return CommerceResult<AdminCustomComponentDto>.Failure(404, "Không tìm thấy linh kiện 3D.");
        }

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            component.Name = request.Name.Trim();
        }
        if (request.PriceDelta.HasValue)
        {
            component.PriceDelta = request.PriceDelta.Value;
        }
        if (request.StockQty.HasValue)
        {
            if (request.StockQty.Value < 0)
            {
                return CommerceResult<AdminCustomComponentDto>.Failure(400, "Tồn kho linh kiện không hợp lệ.");
            }
            component.StockQty = request.StockQty.Value;
        }
        if (request.SwatchHex is not null)
        {
            component.SwatchHex = request.SwatchHex.Trim();
        }
        if (request.PbrMaterialJson is not null)
        {
            component.PbrMaterialJson = request.PbrMaterialJson;
        }
        if (request.SoundProfile is not null)
        {
            component.SoundProfile = string.IsNullOrWhiteSpace(request.SoundProfile) ? null : request.SoundProfile.Trim();
        }
        if (request.CompatibilityRulesJson is not null)
        {
            component.CompatibilityRulesJson = request.CompatibilityRulesJson;
        }
        if (request.IsActive.HasValue)
        {
            component.IsActive = request.IsActive.Value;
        }

        await _db.SaveChangesAsync(ct);
        return CommerceResult<AdminCustomComponentDto>.Success(200, MapToAdminComponentDto(component));
    }

    public async Task<CommerceResult<bool>> DeactivateCustomComponentAsync(Guid componentId, CancellationToken ct = default)
    {
        var component = await _db.CustomComponents.FirstOrDefaultAsync(c => c.Id == componentId, ct);
        if (component is null)
        {
            return CommerceResult<bool>.Failure(404, "Không tìm thấy linh kiện 3D.");
        }

        component.IsActive = false;
        await _db.SaveChangesAsync(ct);
        return CommerceResult<bool>.Success(204, true);
    }

    private async Task<AdminProductSummaryDto?> LoadAdminProductByIdAsync(Guid productId, CancellationToken ct)
    {
        var product = await _db.Products
            .AsNoTracking()
            .Include(p => p.Category)
            .Include(p => p.Variants)
            .Include(p => p.Images)
            .FirstOrDefaultAsync(p => p.Id == productId, ct);

        return product is null ? null : MapToAdminProductDto(product);
    }

    private static string? ValidateImageUrls(List<string>? urls)
    {
        if (urls is null)
        {
            return null;
        }

        foreach (var url in urls)
        {
            var err = ValidateUrl(url, "ImageUrl");
            if (err is not null)
            {
                return err;
            }
        }

        return null;
    }

    private static string? ValidateUrl(string? rawUrl, string fieldName)
    {
        if (string.IsNullOrWhiteSpace(rawUrl))
        {
            return null;
        }

        var trimmed = rawUrl.Trim();
        if (trimmed.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            return $"{fieldName} không được phép chứa dữ liệu base64 inline (data:).";
        }

        if (trimmed.Length > 500)
        {
            return $"{fieldName} không được vượt quá 500 ký tự.";
        }

        var validScheme = trimmed.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
            || trimmed.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
            || trimmed.StartsWith("/", StringComparison.Ordinal);

        return validScheme
            ? null
            : $"{fieldName} phải là URL http://, https:// hoặc đường dẫn bắt đầu bằng '/'.";
    }

    private static AdminProductSummaryDto MapToAdminProductDto(Product p) => new()
    {
        Id = p.Id,
        Name = p.Name,
        Slug = p.Slug,
        Brand = p.Brand,
        CategoryId = p.CategoryId,
        CategorySlug = p.Category.Slug,
        CategoryName = p.Category.Name,
        BasePrice = p.BasePrice,
        ShortDesc = p.ShortDesc,
        DescriptionMd = p.DescriptionMd,
        SpecsJson = p.SpecsJson,
        IsCustomizable3D = p.IsCustomizable3D,
        IsExperienceable = p.IsExperienceable,
        Model3DType = p.Model3DType,
        Model3DUrl = p.Model3DUrl,
        Status = p.Status,
        PrimaryImageUrl = p.Images
            .OrderByDescending(i => i.IsPrimary)
            .ThenBy(i => i.SortOrder)
            .Select(i => i.Url)
            .FirstOrDefault(),
        TotalStockQty = p.Variants.Where(v => v.IsActive).Sum(v => v.StockQty),
        CreatedAt = p.CreatedAt,
        Variants = p.Variants
            .OrderBy(v => v.Sku)
            .Select(v => MapToAdminVariantDto(v, p.BasePrice))
            .ToList()
    };

    private static AdminVariantDto MapToAdminVariantDto(ProductVariant v, long basePrice) => new()
    {
        Id = v.Id,
        ProductId = v.ProductId,
        Sku = v.Sku,
        VariantCode = v.VariantCode,
        Name = v.Name,
        SwatchPrimary = v.SwatchPrimary,
        SwatchAccent = v.SwatchAccent,
        PbrConfigJson = v.PbrConfigJson,
        PriceOverride = v.PriceOverride,
        EffectivePrice = v.PriceOverride ?? basePrice,
        StockQty = v.StockQty,
        IsActive = v.IsActive
    };

    private static AdminCustomComponentDto MapToAdminComponentDto(CustomComponent c) => new()
    {
        Id = c.Id,
        GroupId = c.GroupId,
        GroupKey = c.Group.GroupKey,
        GroupLabel = c.Group.Label,
        ProductId = c.Group.ProductId,
        ProductSlug = c.Group.Product.Slug,
        ProductName = c.Group.Product.Name,
        Code = c.Code,
        Name = c.Name,
        PriceDelta = c.PriceDelta,
        StockQty = c.StockQty,
        SwatchHex = c.SwatchHex,
        PbrMaterialJson = c.PbrMaterialJson,
        SoundProfile = c.SoundProfile,
        CompatibilityRulesJson = c.CompatibilityRulesJson,
        IsActive = c.IsActive
    };
}
