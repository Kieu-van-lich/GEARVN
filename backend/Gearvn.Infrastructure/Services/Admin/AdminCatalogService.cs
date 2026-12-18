using System.Globalization;
using System.Text;
using System.Text.Json;
using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Core.Validation;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Gearvn.Infrastructure.Services.Admin;

public class AdminCatalogService : IAdminCatalogService
{
    private static readonly HashSet<string> AllowedProductStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "DRAFT",
        "ACTIVE",
        "ARCHIVED"
    };

    private static readonly HashSet<string> AllowedModel3DTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "NONE",
        "KEYBOARD_75",
        "KEYBOARD_65",
        "HEADPHONE_ARC",
        "MOUSE_PRO"
    };

    private const string InvalidModel3DTypeMessage =
        "Model3DType không hợp lệ. Chỉ hỗ trợ: NONE, KEYBOARD_75, KEYBOARD_65, HEADPHONE_ARC, MOUSE_PRO.";

    private const string Studio3DRequiresModelMessage =
        "Sản phẩm chỉ có thể bật Studio 3D khi đã chọn mô hình 3D hợp lệ (khác NONE).";

    private const string HardDeleteBlockedByOrdersMessage =
        "Sản phẩm đã xuất hiện trong đơn hàng (ORDER_ITEMS) nên không thể xóa vĩnh viễn. Vui lòng dùng nút Lưu trữ để ẩn sản phẩm.";

    private const string LocalProductImagesPrefix = "/images/products/";
    private const string ProtectedPlaceholderFileName = "placeholder-gear.svg";

    private readonly AppDbContext _db;
    private readonly IConfiguration? _configuration;
    private readonly ILogger<AdminCatalogService>? _logger;
    private readonly IAiCatalogSyncService? _aiCatalogSync;
    private readonly ICatalogCacheInvalidator? _cacheInvalidator;
    private readonly IEmailSender? _emailSender;

    public AdminCatalogService(
        AppDbContext db,
        IConfiguration? configuration = null,
        ILogger<AdminCatalogService>? logger = null,
        IAiCatalogSyncService? aiCatalogSync = null,
        ICatalogCacheInvalidator? cacheInvalidator = null,
        IEmailSender? emailSender = null)
    {
        _db = db;
        _configuration = configuration;
        _logger = logger;
        _aiCatalogSync = aiCatalogSync;
        _cacheInvalidator = cacheInvalidator;
        _emailSender = emailSender;
    }

    public async Task<List<AdminCategoryDto>> GetCategoriesAsync(CancellationToken ct = default)
    {
        var categories = await _db.Categories
            .AsNoTracking()
            .OrderBy(c => c.SortOrder)
            .ThenBy(c => c.Name)
            .ToListAsync(ct);

        var productCounts = await _db.Products
            .AsNoTracking()
            .Where(p => p.Status == "ACTIVE")
            .GroupBy(p => p.CategoryId)
            .Select(g => new { CategoryId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.CategoryId, x => x.Count, ct);

        return categories.Select(c => new AdminCategoryDto
        {
            Id = c.Id,
            Name = c.Name,
            Slug = c.Slug,
            ParentId = c.ParentId,
            Description = c.Description,
            SpecSchemaJson = c.SpecSchemaJson,
            SortOrder = c.SortOrder,
            IsActive = c.IsActive,
            ProductCount = productCounts.GetValueOrDefault(c.Id, 0)
        }).ToList();
    }

    public async Task<CommerceResult<AdminCategoryDto>> CreateCategoryAsync(
        CreateAdminCategoryRequest request,
        CancellationToken ct = default)
    {
        var name = request.Name?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(name))
        {
            return CommerceResult<AdminCategoryDto>.Failure(400, "Tên danh mục không được để trống.");
        }

        if (name.Length > 120)
        {
            return CommerceResult<AdminCategoryDto>.Failure(400, "Tên danh mục không được vượt quá 120 ký tự.");
        }

        var slugSource = string.IsNullOrWhiteSpace(request.Slug) ? name : request.Slug;
        var normalizedSlug = NormalizeSlug(slugSource, 120);
        if (string.IsNullOrWhiteSpace(normalizedSlug))
        {
            return CommerceResult<AdminCategoryDto>.Failure(400, "Slug danh mục không hợp lệ.");
        }

        var slugExists = await _db.Categories
            .AsNoTracking()
            .AnyAsync(c => c.Slug.ToLower() == normalizedSlug, ct);
        if (slugExists)
        {
            return CommerceResult<AdminCategoryDto>.Failure(409, $"Danh mục với slug '{normalizedSlug}' đã tồn tại.");
        }

        if (request.ParentId.HasValue)
        {
            var parentExists = await _db.Categories
                .AsNoTracking()
                .AnyAsync(c => c.Id == request.ParentId.Value, ct);
            if (!parentExists)
            {
                return CommerceResult<AdminCategoryDto>.Failure(400, "Danh mục cha không tồn tại.");
            }
        }

        var schemaError = ValidateJsonObject(request.SpecSchemaJson, "SpecSchemaJson");
        if (schemaError is not null)
        {
            return CommerceResult<AdminCategoryDto>.Failure(400, schemaError);
        }

        int sortOrder;
        if (request.SortOrder.HasValue)
        {
            sortOrder = request.SortOrder.Value;
        }
        else
        {
            var existingOrders = await _db.Categories
                .AsNoTracking()
                .Select(c => c.SortOrder)
                .ToListAsync(ct);
            sortOrder = existingOrders.Count > 0 ? existingOrders.Max() + 1 : 1;
        }

        var category = new Category
        {
            Name = name,
            Slug = normalizedSlug,
            ParentId = request.ParentId,
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            SpecSchemaJson = string.IsNullOrWhiteSpace(request.SpecSchemaJson) ? null : request.SpecSchemaJson.Trim(),
            SortOrder = sortOrder,
            IsActive = request.IsActive
        };

        _db.Categories.Add(category);
        await _db.SaveChangesAsync(ct);
        _cacheInvalidator?.Invalidate();
        _aiCatalogSync?.TriggerBackgroundSync("admin-category-create");

        return CommerceResult<AdminCategoryDto>.Success(201, new AdminCategoryDto
        {
            Id = category.Id,
            Name = category.Name,
            Slug = category.Slug,
            ParentId = category.ParentId,
            Description = category.Description,
            SpecSchemaJson = category.SpecSchemaJson,
            SortOrder = category.SortOrder,
            IsActive = category.IsActive,
            ProductCount = 0
        });
    }

    public async Task<CommerceResult<AdminCategoryDto>> UpdateCategoryAsync(
        Guid categoryId,
        UpdateAdminCategoryRequest request,
        CancellationToken ct = default)
    {
        var category = await _db.Categories.FirstOrDefaultAsync(c => c.Id == categoryId, ct);
        if (category is null)
        {
            return CommerceResult<AdminCategoryDto>.Failure(404, "Không tìm thấy danh mục.");
        }

        if (request.SpecSchemaJson is not null)
        {
            var schemaError = ValidateJsonObject(request.SpecSchemaJson, "SpecSchemaJson");
            if (schemaError is not null)
            {
                return CommerceResult<AdminCategoryDto>.Failure(400, schemaError);
            }
            category.SpecSchemaJson = string.IsNullOrWhiteSpace(request.SpecSchemaJson)
                ? null
                : request.SpecSchemaJson.Trim();
        }

        if (!string.IsNullOrWhiteSpace(request.Name))
        {
            var trimmedName = request.Name.Trim();
            if (trimmedName.Length > 120)
            {
                return CommerceResult<AdminCategoryDto>.Failure(400, "Tên danh mục không được vượt quá 120 ký tự.");
            }
            category.Name = trimmedName;
        }

        if (request.Description is not null)
        {
            category.Description = string.IsNullOrWhiteSpace(request.Description)
                ? null
                : request.Description.Trim();
        }

        if (request.SortOrder.HasValue)
        {
            category.SortOrder = request.SortOrder.Value;
        }

        if (request.IsActive.HasValue)
        {
            category.IsActive = request.IsActive.Value;
        }

        await _db.SaveChangesAsync(ct);
        _cacheInvalidator?.Invalidate();

        var activeProductCount = await _db.Products
            .AsNoTracking()
            .CountAsync(p => p.CategoryId == category.Id && p.Status == "ACTIVE", ct);

        return CommerceResult<AdminCategoryDto>.Success(200, new AdminCategoryDto
        {
            Id = category.Id,
            Name = category.Name,
            Slug = category.Slug,
            ParentId = category.ParentId,
            Description = category.Description,
            SpecSchemaJson = category.SpecSchemaJson,
            SortOrder = category.SortOrder,
            IsActive = category.IsActive,
            ProductCount = activeProductCount
        });
    }

    public async Task<CommerceResult<bool>> DeactivateCategoryAsync(Guid categoryId, CancellationToken ct = default)
    {
        var category = await _db.Categories.FirstOrDefaultAsync(c => c.Id == categoryId, ct);
        if (category is null)
        {
            return CommerceResult<bool>.Failure(404, "Không tìm thấy danh mục.");
        }

        category.IsActive = false;
        await _db.SaveChangesAsync(ct);
        _cacheInvalidator?.Invalidate();
        return CommerceResult<bool>.Success(204, true);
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

        var model3DType = string.IsNullOrWhiteSpace(request.Model3DType)
            ? "NONE"
            : request.Model3DType.Trim().ToUpperInvariant();
        if (!AllowedModel3DTypes.Contains(model3DType))
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, InvalidModel3DTypeMessage);
        }

        if (request.IsCustomizable3D && string.Equals(model3DType, "NONE", StringComparison.OrdinalIgnoreCase))
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, Studio3DRequiresModelMessage);
        }

        var urlError = ValidateUrl(request.Model3DUrl, "Model3DUrl")
            ?? ValidateImageUrls(request.ImageUrls)
            ?? ValidateJsonObject(request.SpecsJson, "SpecsJson");
        if (urlError is not null)
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, urlError);
        }

        if (request.InitialStockQty.HasValue && request.InitialStockQty.Value < 0)
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, "Tồn kho ban đầu không hợp lệ.");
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

        var normalizedSlug = NormalizeSlug(request.Slug, 150);
        if (string.IsNullOrWhiteSpace(normalizedSlug))
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, "Slug sản phẩm không được để trống.");
        }

        var slugExists = await _db.Products.AsNoTracking().AnyAsync(p => p.Slug.ToLower() == normalizedSlug, ct);
        if (slugExists)
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(409, $"Slug '{normalizedSlug}' đã tồn tại.");
        }

        string? initialSku = null;
        if (request.InitialStockQty.HasValue)
        {
            if (!string.IsNullOrWhiteSpace(request.InitialSku))
            {
                initialSku = request.InitialSku.Trim().ToUpperInvariant();
                var skuExists = await _db.ProductVariants.AsNoTracking().AnyAsync(v => v.Sku.ToUpper() == initialSku, ct);
                if (skuExists)
                {
                    return CommerceResult<AdminProductSummaryDto>.Failure(409, $"SKU '{initialSku}' đã tồn tại.");
                }
            }
            else
            {
                initialSku = await GenerateUniqueSkuAsync(normalizedSlug, ct);
            }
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
            SpecsJson = string.IsNullOrWhiteSpace(request.SpecsJson) ? null : request.SpecsJson.Trim(),
            IsCustomizable3D = request.IsCustomizable3D,
            IsExperienceable = request.IsExperienceable,
            Model3DType = model3DType,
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

        if (request.InitialStockQty.HasValue && initialSku is not null)
        {
            var variantName = string.IsNullOrWhiteSpace(request.InitialVariantName)
                ? "Tiêu chuẩn"
                : request.InitialVariantName.Trim();
            product.Variants.Add(new ProductVariant
            {
                Product = product,
                Sku = initialSku,
                VariantCode = "standard",
                Name = variantName,
                SwatchPrimary = "#232429",
                StockQty = request.InitialStockQty.Value,
                IsActive = true
            });
        }

        _db.Products.Add(product);
        product.SearchNormalized = VietnameseSearchNormalizer.BuildProductSearchText(
            product.Name,
            product.Slug,
            product.Brand,
            category.Name,
            category.Slug,
            product.ShortDesc,
            product.SpecsJson,
            product.Variants.Select(v => v.Sku));
        await _db.SaveChangesAsync(ct);
        _cacheInvalidator?.Invalidate();
        _aiCatalogSync?.TriggerBackgroundSync("admin-product-create");

        var created = await LoadAdminProductByIdAsync(product.Id, ct);
        return CommerceResult<AdminProductSummaryDto>.Success(201, created!);
    }

    public async Task<CommerceResult<AdminProductSummaryDto>> UpdateProductAsync(
        Guid productId,
        UpdateAdminProductRequest request,
        CancellationToken ct = default)
    {
        var urlError = ValidateUrl(request.Model3DUrl, "Model3DUrl")
            ?? ValidateImageUrls(request.ImageUrls)
            ?? ValidateJsonObject(request.SpecsJson, "SpecsJson");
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
        else if (!string.IsNullOrWhiteSpace(request.CategorySlug))
        {
            var catSlug = request.CategorySlug.Trim().ToLowerInvariant();
            var matchedCat = await _db.Categories.AsNoTracking().FirstOrDefaultAsync(c => c.Slug.ToLower() == catSlug, ct);
            if (matchedCat is null)
            {
                return CommerceResult<AdminProductSummaryDto>.Failure(400, "Danh mục không tồn tại.");
            }
            product.CategoryId = matchedCat.Id;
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
            product.SpecsJson = string.IsNullOrWhiteSpace(request.SpecsJson) ? null : request.SpecsJson.Trim();
        }
        var nextModel3DType = product.Model3DType;
        if (request.Model3DType is not null)
        {
            nextModel3DType = request.Model3DType.Trim().ToUpperInvariant();
            if (!AllowedModel3DTypes.Contains(nextModel3DType))
            {
                return CommerceResult<AdminProductSummaryDto>.Failure(400, InvalidModel3DTypeMessage);
            }
        }

        var nextIsCustomizable3D = request.IsCustomizable3D ?? product.IsCustomizable3D;
        if (nextIsCustomizable3D && string.Equals(nextModel3DType, "NONE", StringComparison.OrdinalIgnoreCase))
        {
            return CommerceResult<AdminProductSummaryDto>.Failure(400, Studio3DRequiresModelMessage);
        }

        product.IsCustomizable3D = nextIsCustomizable3D;
        if (request.IsExperienceable.HasValue)
        {
            product.IsExperienceable = request.IsExperienceable.Value;
        }
        product.Model3DType = nextModel3DType;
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
        await RefreshProductSearchNormalizedAsync(product.Id, ct);
        _cacheInvalidator?.Invalidate();
        _aiCatalogSync?.TriggerBackgroundSync("admin-product-update");

        var updated = await LoadAdminProductByIdAsync(product.Id, ct);
        return CommerceResult<AdminProductSummaryDto>.Success(200, updated!);
    }

    public async Task<CommerceResult<bool>> DeleteProductPermanentlyAsync(Guid productId, CancellationToken ct = default)
    {
        var isRelational = _db.Database.IsRelational();
        (CommerceResult<bool> Result, List<string> CandidateImageUrls) outcome;

        if (isRelational)
        {
            var strategy = _db.Database.CreateExecutionStrategy();
            outcome = await strategy.ExecuteAsync(async () =>
            {
                _db.ChangeTracker.Clear();
                return await ExecuteHardDeleteProductInternalAsync(productId, isRelational: true, ct);
            });
        }
        else
        {
            outcome = await ExecuteHardDeleteProductInternalAsync(productId, isRelational: false, ct);
        }

        if (outcome.Result.Succeeded && outcome.CandidateImageUrls.Count > 0)
        {
            await TryDeleteUnreferencedProductImageFilesAsync(outcome.CandidateImageUrls, ct);
        }
        if (outcome.Result.Succeeded)
        {
            _cacheInvalidator?.Invalidate();
        }

        return outcome.Result;
    }

    private async Task<(CommerceResult<bool> Result, List<string> CandidateImageUrls)> ExecuteHardDeleteProductInternalAsync(
        Guid productId,
        bool isRelational,
        CancellationToken ct)
    {
        await using var tx = isRelational ? await _db.Database.BeginTransactionAsync(ct) : null;

        var product = await _db.Products.FirstOrDefaultAsync(p => p.Id == productId, ct);
        if (product is null)
        {
            return (CommerceResult<bool>.Failure(404, "Không tìm thấy sản phẩm."), []);
        }

        var hasOrderItems = await _db.OrderItems
            .AsNoTracking()
            .AnyAsync(oi => oi.ProductId == productId, ct);
        if (hasOrderItems)
        {
            return (CommerceResult<bool>.Failure(409, HardDeleteBlockedByOrdersMessage), []);
        }

        var variants = await _db.ProductVariants
            .Where(v => v.ProductId == productId)
            .ToListAsync(ct);
        var variantIds = variants.Select(v => v.Id).ToList();

        var savedConfigs = await _db.SavedConfigurations
            .Where(s => s.ProductId == productId)
            .ToListAsync(ct);
        var savedConfigIds = savedConfigs.Select(s => s.Id).ToList();

        var productImages = await _db.ProductImages
            .Where(i => i.ProductId == productId || (i.VariantId.HasValue && variantIds.Contains(i.VariantId.Value)))
            .ToListAsync(ct);

        var candidateImageUrls = productImages
            .Select(i => i.Url)
            .Concat(savedConfigs.Select(s => s.PreviewImageUrl ?? string.Empty))
            .Select(NormalizeLocalProductImageUrl)
            .Where(u => !string.IsNullOrWhiteSpace(u))
            .Select(u => u!)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        // 1. Delete NoAction references (CartItems & BookingItems) before SavedConfigurations / Variants / Product
        var cartItems = await _db.CartItems
            .Where(ci =>
                ci.ProductId == productId ||
                (ci.VariantId.HasValue && variantIds.Contains(ci.VariantId.Value)) ||
                (ci.SavedConfigId.HasValue && savedConfigIds.Contains(ci.SavedConfigId.Value)))
            .ToListAsync(ct);

        var bookingItems = await _db.BookingItems
            .Where(bi =>
                bi.ProductId == productId ||
                (bi.VariantId.HasValue && variantIds.Contains(bi.VariantId.Value)) ||
                (bi.SavedConfigId.HasValue && savedConfigIds.Contains(bi.SavedConfigId.Value)))
            .ToListAsync(ct);

        if (cartItems.Count > 0)
        {
            _db.CartItems.RemoveRange(cartItems);
        }
        if (bookingItems.Count > 0)
        {
            _db.BookingItems.RemoveRange(bookingItems);
        }
        if (cartItems.Count > 0 || bookingItems.Count > 0)
        {
            await _db.SaveChangesAsync(ct);
        }

        // 2. Delete SavedConfigurations, ProductImages (must precede ProductVariants due to VariantId NoAction), Reviews, CustomComponents
        var reviews = await _db.Reviews
            .Where(r => r.ProductId == productId)
            .ToListAsync(ct);

        var customGroups = await _db.CustomComponentGroups
            .Where(g => g.ProductId == productId)
            .ToListAsync(ct);
        var groupIds = customGroups.Select(g => g.Id).ToList();

        var customComponents = groupIds.Count > 0
            ? await _db.CustomComponents.Where(c => groupIds.Contains(c.GroupId)).ToListAsync(ct)
            : [];

        if (savedConfigs.Count > 0)
        {
            _db.SavedConfigurations.RemoveRange(savedConfigs);
        }
        if (productImages.Count > 0)
        {
            _db.ProductImages.RemoveRange(productImages);
        }
        if (reviews.Count > 0)
        {
            _db.Reviews.RemoveRange(reviews);
        }
        if (customComponents.Count > 0)
        {
            _db.CustomComponents.RemoveRange(customComponents);
        }
        if (savedConfigs.Count > 0 || productImages.Count > 0 || reviews.Count > 0 || customComponents.Count > 0)
        {
            await _db.SaveChangesAsync(ct);
        }

        // 3. Delete CustomComponentGroups & ProductVariants
        if (customGroups.Count > 0)
        {
            _db.CustomComponentGroups.RemoveRange(customGroups);
        }
        if (variants.Count > 0)
        {
            _db.ProductVariants.RemoveRange(variants);
        }
        if (customGroups.Count > 0 || variants.Count > 0)
        {
            await _db.SaveChangesAsync(ct);
        }

        // 4. Delete Product itself
        _db.Products.Remove(product);
        await _db.SaveChangesAsync(ct);

        if (tx is not null)
        {
            await tx.CommitAsync(ct);
        }

        return (CommerceResult<bool>.Success(204, true), candidateImageUrls);
    }

    private async Task TryDeleteUnreferencedProductImageFilesAsync(List<string> candidateUrls, CancellationToken ct)
    {
        var productsImagesRoot = ResolveProductsImagesRoot();
        if (string.IsNullOrWhiteSpace(productsImagesRoot) || !Directory.Exists(productsImagesRoot))
        {
            return;
        }

        var remainingImageUrls = await _db.ProductImages
            .AsNoTracking()
            .Where(i => i.Url.StartsWith(LocalProductImagesPrefix))
            .Select(i => i.Url)
            .ToListAsync(ct);

        var remainingConfigUrls = await _db.SavedConfigurations
            .AsNoTracking()
            .Where(s => s.PreviewImageUrl != null && s.PreviewImageUrl.StartsWith(LocalProductImagesPrefix))
            .Select(s => s.PreviewImageUrl!)
            .ToListAsync(ct);

        var remainingOrderUrls = await _db.OrderItems
            .AsNoTracking()
            .Where(oi => oi.PreviewImageUrl != null && oi.PreviewImageUrl.StartsWith(LocalProductImagesPrefix))
            .Select(oi => oi.PreviewImageUrl!)
            .ToListAsync(ct);

        var stillReferenced = new HashSet<string>(
            remainingImageUrls
                .Concat(remainingConfigUrls)
                .Concat(remainingOrderUrls)
                .Select(NormalizeLocalProductImageUrl)
                .Where(u => !string.IsNullOrWhiteSpace(u))
                .Select(u => u!),
            StringComparer.OrdinalIgnoreCase);

        var rootFull = Path.GetFullPath(productsImagesRoot)
            .TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        var rootPrefix = rootFull + Path.DirectorySeparatorChar;

        foreach (var normalizedUrl in candidateUrls)
        {
            if (stillReferenced.Contains(normalizedUrl))
            {
                continue;
            }

            var relativePath = normalizedUrl[LocalProductImagesPrefix.Length..].TrimStart('/');
            if (string.IsNullOrWhiteSpace(relativePath) ||
                relativePath.Contains("..", StringComparison.Ordinal) ||
                Path.IsPathRooted(relativePath))
            {
                continue;
            }

            var fileName = Path.GetFileName(relativePath);
            if (string.Equals(fileName, ProtectedPlaceholderFileName, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            try
            {
                var targetFull = Path.GetFullPath(
                    Path.Combine(rootFull, relativePath.Replace('/', Path.DirectorySeparatorChar)));

                if (!targetFull.StartsWith(rootPrefix, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                if (File.Exists(targetFull))
                {
                    File.Delete(targetFull);
                }

                var parentDir = Path.GetDirectoryName(targetFull);
                while (!string.IsNullOrWhiteSpace(parentDir))
                {
                    var parentFull = Path.GetFullPath(parentDir)
                        .TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
                    if (!parentFull.StartsWith(rootPrefix, StringComparison.OrdinalIgnoreCase))
                    {
                        break;
                    }

                    if (!Directory.Exists(parentFull) || Directory.EnumerateFileSystemEntries(parentFull).Any())
                    {
                        break;
                    }

                    Directory.Delete(parentFull, recursive: false);
                    parentDir = Path.GetDirectoryName(parentFull);
                }
            }
            catch (Exception ex)
            {
                _logger?.LogWarning(
                    ex,
                    "Không thể xóa file ảnh sản phẩm cục bộ cho URL {ImageUrl} sau khi đã xóa sản phẩm khỏi database.",
                    normalizedUrl);
            }
        }
    }

    private string? ResolveProductsImagesRoot()
    {
        var configuredPath = _configuration?["Storage:FrontendProductsImagesPath"];
        if (!string.IsNullOrWhiteSpace(configuredPath))
        {
            return Path.GetFullPath(configuredPath);
        }

        string[] startPaths = [Directory.GetCurrentDirectory(), AppContext.BaseDirectory];
        foreach (var start in startPaths)
        {
            if (string.IsNullOrWhiteSpace(start))
            {
                continue;
            }

            var current = new DirectoryInfo(start);
            while (current is not null)
            {
                var candidate = Path.Combine(current.FullName, "frontend", "public", "images", "products");
                if (Directory.Exists(candidate))
                {
                    return candidate;
                }

                current = current.Parent;
            }
        }

        return null;
    }

    private static string? NormalizeLocalProductImageUrl(string? rawUrl)
    {
        if (string.IsNullOrWhiteSpace(rawUrl))
        {
            return null;
        }

        var trimmed = rawUrl.Trim().Replace('\\', '/');
        var queryIdx = trimmed.IndexOfAny(['?', '#']);
        if (queryIdx >= 0)
        {
            trimmed = trimmed[..queryIdx];
        }

        if (!trimmed.StartsWith(LocalProductImagesPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        return LocalProductImagesPrefix + trimmed[LocalProductImagesPrefix.Length..];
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
        await RefreshProductSearchNormalizedAsync(productId, ct);
        _cacheInvalidator?.Invalidate();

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

        string? nextSku = null;
        if (request.Sku is not null)
        {
            nextSku = request.Sku.Trim().ToUpperInvariant();
            if (string.IsNullOrWhiteSpace(nextSku))
            {
                return CommerceResult<AdminVariantDto>.Failure(400, "SKU biến thể không được để trống.");
            }
            if (nextSku.Length > 64)
            {
                return CommerceResult<AdminVariantDto>.Failure(400, "SKU biến thể không được vượt quá 64 ký tự.");
            }

            var skuConflict = await _db.ProductVariants
                .AsNoTracking()
                .AnyAsync(v => v.Id != variantId && v.Sku.ToUpper() == nextSku, ct);
            if (skuConflict)
            {
                return CommerceResult<AdminVariantDto>.Failure(409, $"SKU '{nextSku}' đã tồn tại ở biến thể khác.");
            }
        }

        string? nextVariantCode = null;
        if (request.VariantCode is not null)
        {
            nextVariantCode = request.VariantCode.Trim();
            if (string.IsNullOrWhiteSpace(nextVariantCode))
            {
                return CommerceResult<AdminVariantDto>.Failure(400, "VariantCode không được để trống.");
            }
            if (nextVariantCode.Length > 64)
            {
                return CommerceResult<AdminVariantDto>.Failure(400, "VariantCode không được vượt quá 64 ký tự.");
            }

            var nextVariantCodeLower = nextVariantCode.ToLowerInvariant();
            var codeConflict = await _db.ProductVariants
                .AsNoTracking()
                .AnyAsync(v =>
                    v.ProductId == variant.ProductId &&
                    v.Id != variantId &&
                    v.VariantCode.ToLower() == nextVariantCodeLower, ct);
            if (codeConflict)
            {
                return CommerceResult<AdminVariantDto>.Failure(409, $"VariantCode '{nextVariantCode}' đã tồn tại trong sản phẩm này.");
            }
        }

        string? nextName = null;
        if (request.Name is not null)
        {
            nextName = request.Name.Trim();
            if (string.IsNullOrWhiteSpace(nextName))
            {
                return CommerceResult<AdminVariantDto>.Failure(400, "Tên biến thể không được để trống.");
            }
            if (nextName.Length > 150)
            {
                return CommerceResult<AdminVariantDto>.Failure(400, "Tên biến thể không được vượt quá 150 ký tự.");
            }
        }

        if (!request.ClearPriceOverride && request.PriceOverride.HasValue && request.PriceOverride.Value < 0)
        {
            return CommerceResult<AdminVariantDto>.Failure(400, "Giá riêng biến thể không hợp lệ.");
        }

        if (request.StockQty.HasValue && request.StockQty.Value < 0)
        {
            return CommerceResult<AdminVariantDto>.Failure(400, "Tồn kho biến thể không hợp lệ.");
        }

        if (request.SwatchPrimary is not null && request.SwatchPrimary.Trim().Length > 20)
        {
            return CommerceResult<AdminVariantDto>.Failure(400, "Mã màu chính (SwatchPrimary) không được vượt quá 20 ký tự.");
        }

        if (request.SwatchAccent is not null && request.SwatchAccent.Trim().Length > 20)
        {
            return CommerceResult<AdminVariantDto>.Failure(400, "Mã màu phụ (SwatchAccent) không được vượt quá 20 ký tự.");
        }

        if (nextSku is not null)
        {
            variant.Sku = nextSku;
        }
        if (nextVariantCode is not null)
        {
            variant.VariantCode = nextVariantCode;
        }
        if (nextName is not null)
        {
            variant.Name = nextName;
        }
        if (request.SwatchPrimary is not null)
        {
            var trimmedPrimary = request.SwatchPrimary.Trim();
            variant.SwatchPrimary = string.IsNullOrWhiteSpace(trimmedPrimary) ? null : trimmedPrimary;
        }
        if (request.SwatchAccent is not null)
        {
            var trimmedAccent = request.SwatchAccent.Trim();
            variant.SwatchAccent = string.IsNullOrWhiteSpace(trimmedAccent) ? null : trimmedAccent;
        }
        if (request.PbrConfigJson is not null)
        {
            variant.PbrConfigJson = request.PbrConfigJson;
        }
        if (request.ClearPriceOverride)
        {
            variant.PriceOverride = null;
        }
        else if (request.PriceOverride.HasValue)
        {
            variant.PriceOverride = request.PriceOverride.Value;
        }
        var previousStock = variant.StockQty;
        if (request.StockQty.HasValue)
        {
            variant.StockQty = request.StockQty.Value;
        }
        if (request.IsActive.HasValue)
        {
            variant.IsActive = request.IsActive.Value;
        }

        await _db.SaveChangesAsync(ct);
        await RefreshProductSearchNormalizedAsync(variant.ProductId, ct);
        _cacheInvalidator?.Invalidate();

        // Trigger Back-in-Stock email alerts ONLY when stock transitions 0 -> >0
        if (previousStock == 0 && variant.StockQty > 0 && _emailSender is not null)
        {
            var subs = await _db.BackInStockSubscriptions
                .Where(b => b.VariantId == variant.Id && !b.IsNotified)
                .ToListAsync(ct);

            foreach (var sub in subs)
            {
                var subject = $"[GEARVN Atelier] {variant.Product.Name} ({variant.Name}) đã có hàng trở lại";
                var body = $"Xin chào,\n\nPhiên bản {variant.Product.Name} - {variant.Name} bạn đang quan tâm đã có hàng trở lại ({variant.StockQty} sản phẩm).\n\nTrân trọng,\nGEARVN Atelier";
                var sendRes = await _emailSender.SendAsync(sub.Email, subject, body, variant.Sku, ct);
                if (sendRes.Sent)
                {
                    sub.IsNotified = true;
                    sub.NotifiedAt = DateTime.UtcNow;
                }
            }
            if (subs.Count > 0)
            {
                await _db.SaveChangesAsync(ct);
            }
        }

        return CommerceResult<AdminVariantDto>.Success(200, MapToAdminVariantDto(variant, variant.Product.BasePrice));
    }

    private async Task RefreshProductSearchNormalizedAsync(Guid productId, CancellationToken ct)
    {
        var product = await _db.Products
            .Include(p => p.Category)
            .Include(p => p.Variants)
            .FirstOrDefaultAsync(p => p.Id == productId, ct);
        if (product is null) return;

        var computed = VietnameseSearchNormalizer.BuildProductSearchText(
            product.Name,
            product.Slug,
            product.Brand,
            product.Category?.Name,
            product.Category?.Slug,
            product.ShortDesc,
            product.SpecsJson,
            product.Variants.Select(v => v.Sku));

        if (!string.Equals(product.SearchNormalized, computed, StringComparison.Ordinal))
        {
            product.SearchNormalized = computed;
            await _db.SaveChangesAsync(ct);
        }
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
        _aiCatalogSync?.TriggerBackgroundSync("admin-component-create");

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
        _aiCatalogSync?.TriggerBackgroundSync("admin-component-update");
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
        _aiCatalogSync?.TriggerBackgroundSync("admin-component-deactivate");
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

    private async Task<string> GenerateUniqueSkuAsync(string normalizedSlug, CancellationToken ct)
    {
        var tokenChars = normalizedSlug
            .ToUpperInvariant()
            .Where(char.IsLetterOrDigit)
            .Take(24)
            .ToArray();
        var token = tokenChars.Length > 0 ? new string(tokenChars) : "ITEM";
        var baseSku = $"GVN-{token}-STD";

        var exists = await _db.ProductVariants.AsNoTracking().AnyAsync(v => v.Sku.ToUpper() == baseSku, ct);
        if (!exists)
        {
            return baseSku;
        }

        for (var i = 0; i < 5; i++)
        {
            var suffix = Guid.NewGuid().ToString("N")[..4].ToUpperInvariant();
            var candidate = $"GVN-{token[..Math.Min(token.Length, 18)]}-{suffix}";
            if (!await _db.ProductVariants.AsNoTracking().AnyAsync(v => v.Sku.ToUpper() == candidate, ct))
            {
                return candidate;
            }
        }

        return $"GVN-{Guid.NewGuid().ToString("N")[..10].ToUpperInvariant()}";
    }

    private static string NormalizeSlug(string? raw, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return string.Empty;
        }

        var replaced = raw.Trim().Replace('đ', 'd').Replace('Đ', 'd');
        var decomposed = replaced.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        var prevHyphen = false;

        foreach (var ch in decomposed)
        {
            var cat = CharUnicodeInfo.GetUnicodeCategory(ch);
            if (cat == UnicodeCategory.NonSpacingMark)
            {
                continue;
            }

            var lower = char.ToLowerInvariant(ch);
            if ((lower >= 'a' && lower <= 'z') || (lower >= '0' && lower <= '9'))
            {
                sb.Append(lower);
                prevHyphen = false;
            }
            else if (!prevHyphen && sb.Length > 0)
            {
                sb.Append('-');
                prevHyphen = true;
            }
        }

        var result = sb.ToString().Trim('-');
        if (result.Length > maxLength)
        {
            result = result[..maxLength].Trim('-');
        }

        return result;
    }

    private static string? ValidateJsonObject(string? rawJson, string fieldName)
    {
        if (string.IsNullOrWhiteSpace(rawJson))
        {
            return null;
        }

        try
        {
            using var doc = JsonDocument.Parse(rawJson);
            return doc.RootElement.ValueKind == JsonValueKind.Object
                ? null
                : $"{fieldName} phải là một JSON object hợp lệ (ví dụ {{\"material\":\"Vải sợi carbon\"}}).";
        }
        catch (JsonException)
        {
            return $"{fieldName} không phải chuỗi JSON hợp lệ.";
        }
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
        ImageUrls = p.Images
            .OrderByDescending(i => i.IsPrimary)
            .ThenBy(i => i.SortOrder)
            .Select(i => i.Url)
            .ToList(),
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
