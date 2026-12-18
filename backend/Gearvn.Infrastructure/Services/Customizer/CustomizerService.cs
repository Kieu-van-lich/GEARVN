using System.Security.Cryptography;
using System.Text.Json;
using Gearvn.Core.DTOs.Customizer;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Gearvn.Infrastructure.Services.Commerce;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Customizer;

public class CustomizerService : ICustomizerService
{
    private const string ActiveStatus = "ACTIVE";
    private const string ShareAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private const int MaxShareCodeSaveAttempts = 5;
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly AppDbContext _db;

    public CustomizerService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<CustomizerCatalogDto?> GetCatalogByProductSlugAsync(string productSlug, CancellationToken ct = default)
    {
        var product = await LoadCustomizableProductAsync(productSlug, ct);
        if (product is null)
        {
            return null;
        }

        return new CustomizerCatalogDto
        {
            ProductId = product.Id,
            ProductSlug = product.Slug,
            ProductName = product.Name,
            BasePrice = product.BasePrice,
            Model3DType = product.Model3DType,
            Model3DUrl = product.Model3DUrl,
            Groups = product.CustomComponentGroups
                .OrderBy(g => g.SortOrder)
                .Select(g => new CustomComponentGroupDto
                {
                    Id = g.Id,
                    GroupKey = g.GroupKey,
                    Label = g.Label,
                    SelectionType = g.SelectionType,
                    IsRequired = g.IsRequired,
                    SortOrder = g.SortOrder,
                    Options = g.Components
                        .Where(c => c.IsActive)
                        .OrderBy(c => c.PriceDelta)
                        .ThenBy(c => c.Name)
                        .Select(c => new CustomComponentOptionDto
                        {
                            Id = c.Id,
                            Code = c.Code,
                            Name = c.Name,
                            PriceDelta = c.PriceDelta,
                            StockQty = c.StockQty,
                            SwatchHex = c.SwatchHex,
                            PbrMaterialJson = c.PbrMaterialJson,
                            SoundProfile = c.SoundProfile,
                            CompatibilityRulesJson = c.CompatibilityRulesJson
                        })
                        .ToList()
                })
                .ToList()
        };
    }

    public async Task<CommerceResult<CalculatePriceResponse>> CalculatePriceAsync(
        CalculatePriceRequest request,
        CancellationToken ct = default)
    {
        var product = await LoadCustomizableProductAsync(request.ProductSlug, ct);
        if (product is null)
        {
            return CommerceResult<CalculatePriceResponse>.Failure(404, "Không tìm thấy sản phẩm hỗ trợ tùy chỉnh 3D.");
        }

        var (pricing, _) = EvaluateConfiguration(product, request.SelectedComponentCodes, request.EngravingText);
        return CommerceResult<CalculatePriceResponse>.Success(200, pricing);
    }

    public async Task<CommerceResult<SavedConfigurationDto>> SaveConfigurationAsync(
        Guid? userId,
        SaveConfigurationRequest request,
        CancellationToken ct = default)
    {
        var previewValidationError = ValidatePreviewImageUrl(request.PreviewImageUrl, out var normalizedPreviewUrl);
        if (previewValidationError is not null)
        {
            return CommerceResult<SavedConfigurationDto>.Failure(400, previewValidationError);
        }

        var product = await LoadCustomizableProductAsync(request.ProductSlug, ct);
        if (product is null)
        {
            return CommerceResult<SavedConfigurationDto>.Failure(404, "Không tìm thấy sản phẩm hỗ trợ tùy chỉnh 3D.");
        }

        var trimmedEngraving = string.IsNullOrWhiteSpace(request.EngravingText)
            ? null
            : request.EngravingText.Trim();

        var (pricing, selectedPairs) = EvaluateConfiguration(product, request.SelectedComponentCodes, trimmedEngraving);
        if (!pricing.IsValid)
        {
            return CommerceResult<SavedConfigurationDto>.Failure(400, string.Join(" ", pricing.CompatibilityErrors));
        }

        if (!pricing.IsInStock)
        {
            return CommerceResult<SavedConfigurationDto>.Failure(
                409,
                $"Một số linh kiện đã hết hàng: {string.Join(", ", pricing.OutOfStockCodes)}.");
        }

        var orderedCodes = pricing.BomItems.Select(b => b.ComponentCode).ToList();
        var byGroup = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);

        foreach (var groupGroup in selectedPairs.GroupBy(p => p.Group.Id))
        {
            var group = groupGroup.First().Group;
            var codes = groupGroup.Select(x => x.Component.Code).ToList();
            byGroup[group.GroupKey] = string.Equals(group.SelectionType, "MULTI", StringComparison.OrdinalIgnoreCase)
                ? codes
                : codes[0];
        }

        var selectedComponentsJson = JsonSerializer.Serialize(new
        {
            componentCodes = orderedCodes,
            byGroup,
            engravingText = trimmedEngraving
        }, JsonOptions);

        var now = DateTime.UtcNow;
        var entity = new SavedConfiguration
        {
            ShareCode = await GenerateUniqueShareCodeAsync(product.Slug, ct),
            UserId = userId,
            ProductId = product.Id,
            SelectedComponentsJson = selectedComponentsJson,
            EngravingText = trimmedEngraving,
            ComputedPrice = pricing.TotalPrice,
            PreviewImageUrl = normalizedPreviewUrl,
            CreatedAt = now
        };

        _db.SavedConfigurations.Add(entity);
        await SaveWithShareCodeRetryAsync(entity, product.Slug, ct);

        return CommerceResult<SavedConfigurationDto>.Success(201, new SavedConfigurationDto
        {
            Id = entity.Id,
            ShareCode = entity.ShareCode,
            ProductId = product.Id,
            ProductSlug = product.Slug,
            ProductName = product.Name,
            Model3DType = product.Model3DType,
            SelectedComponentCodes = orderedCodes,
            SelectedComponentsJson = entity.SelectedComponentsJson,
            EngravingText = entity.EngravingText,
            ComputedPrice = entity.ComputedPrice,
            PreviewImageUrl = entity.PreviewImageUrl,
            CreatedAt = entity.CreatedAt,
            Pricing = pricing
        });
    }

    public async Task<SavedConfigurationDto?> GetConfigurationByShareCodeAsync(string shareCode, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(shareCode))
        {
            return null;
        }

        var normalizedUpper = shareCode.Trim().ToUpperInvariant();
        var baseQuery = _db.SavedConfigurations
            .AsNoTracking()
            .Include(s => s.Product)
                .ThenInclude(p => p.CustomComponentGroups)
                    .ThenInclude(g => g.Components.Where(c => c.IsActive));

        var config = _db.Database.IsRelational()
            ? await baseQuery
                .AsSplitQuery()
                .FirstOrDefaultAsync(s => s.ShareCode == normalizedUpper, ct)
            : await baseQuery
                .FirstOrDefaultAsync(s => string.Equals(s.ShareCode, normalizedUpper, StringComparison.OrdinalIgnoreCase), ct);

        return config is null ? null : MapToSavedDto(config, config.Product.CustomComponentGroups);
    }

    public async Task<List<SavedConfigurationDto>> GetMyConfigurationsAsync(Guid userId, CancellationToken ct = default)
    {
        var configs = await _db.SavedConfigurations
            .AsNoTracking()
            .Include(s => s.Product)
            .Where(s => s.UserId == userId)
            .OrderByDescending(s => s.CreatedAt)
            .ToListAsync(ct);

        if (configs.Count == 0)
        {
            return [];
        }

        var productIds = configs.Select(c => c.ProductId).Distinct().ToList();
        var groupsByProduct = await _db.CustomComponentGroups
            .AsNoTracking()
            .Include(g => g.Components.Where(c => c.IsActive))
            .Where(g => productIds.Contains(g.ProductId))
            .ToListAsync(ct);

        var catalogLookup = groupsByProduct
            .GroupBy(g => g.ProductId)
            .ToDictionary(g => g.Key, g => (ICollection<CustomComponentGroup>)g.ToList());

        return configs
            .Select(config => MapToSavedDto(
                config,
                catalogLookup.GetValueOrDefault(config.ProductId) ?? []))
            .ToList();
    }

    private async Task<Product?> LoadCustomizableProductAsync(string productSlug, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(productSlug))
        {
            return null;
        }

        var normalizedSlug = productSlug.Trim().ToLowerInvariant();
        var baseQuery = _db.Products
            .AsNoTracking()
            .Include(p => p.CustomComponentGroups)
                .ThenInclude(g => g.Components.Where(c => c.IsActive));

        var product = _db.Database.IsRelational()
            ? await baseQuery
                .AsSplitQuery()
                .FirstOrDefaultAsync(
                    p => p.Status == ActiveStatus && p.IsCustomizable3D && p.Slug == normalizedSlug,
                    ct)
            : await baseQuery
                .FirstOrDefaultAsync(
                    p => p.Status == ActiveStatus && p.IsCustomizable3D &&
                         string.Equals(p.Slug, normalizedSlug, StringComparison.OrdinalIgnoreCase),
                    ct);

        if (product is null || product.CustomComponentGroups.Count == 0)
        {
            return null;
        }

        return product;
    }

    private static SavedConfigurationDto MapToSavedDto(
        SavedConfiguration config,
        ICollection<CustomComponentGroup> productGroups)
    {
        var codes = ExtractSavedCodes(config.SelectedComponentsJson);
        var (pricing, _) = EvaluateConfiguration(config.Product, productGroups, codes, config.EngravingText);

        return new SavedConfigurationDto
        {
            Id = config.Id,
            ShareCode = config.ShareCode,
            ProductId = config.ProductId,
            ProductSlug = config.Product.Slug,
            ProductName = config.Product.Name,
            Model3DType = config.Product.Model3DType,
            SelectedComponentCodes = codes,
            SelectedComponentsJson = config.SelectedComponentsJson,
            EngravingText = config.EngravingText,
            ComputedPrice = config.ComputedPrice,
            PreviewImageUrl = config.PreviewImageUrl,
            CreatedAt = config.CreatedAt,
            Pricing = pricing
        };
    }

    private static (CalculatePriceResponse Pricing, List<(CustomComponentGroup Group, CustomComponent Component)> SelectedPairs)
        EvaluateConfiguration(Product product, IEnumerable<string>? requestedCodes, string? engravingText) =>
        EvaluateConfiguration(product, product.CustomComponentGroups, requestedCodes, engravingText);

    private static (CalculatePriceResponse Pricing, List<(CustomComponentGroup Group, CustomComponent Component)> SelectedPairs)
        EvaluateConfiguration(
            Product product,
            ICollection<CustomComponentGroup> productGroups,
            IEnumerable<string>? requestedCodes,
            string? engravingText)
    {
        var distinctCodes = (requestedCodes ?? [])
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var activeComponentsByCode = productGroups
            .SelectMany(g => g.Components.Where(c => c.IsActive).Select(c => (Group: g, Component: c)))
            .ToDictionary(x => x.Component.Code, x => x, StringComparer.OrdinalIgnoreCase);

        var errors = new List<string>();
        var warnings = new List<string>();
        var selectedPairs = new List<(CustomComponentGroup Group, CustomComponent Component)>();

        if (!string.IsNullOrWhiteSpace(engravingText))
        {
            var trimmedEngraving = engravingText.Trim();
            if (trimmedEngraving.Length > 100)
            {
                errors.Add("Nội dung khắc cá nhân hóa không được vượt quá 100 ký tự.");
            }
            else if (trimmedEngraving.Any(char.IsControl))
            {
                errors.Add("Nội dung khắc cá nhân hóa không được chứa ký tự điều khiển.");
            }
        }

        foreach (var code in distinctCodes)
        {
            if (activeComponentsByCode.TryGetValue(code, out var found))
            {
                selectedPairs.Add(found);
            }
            else
            {
                errors.Add($"Linh kiện '{code}' không tồn tại, đã ngưng bán hoặc không thuộc sản phẩm '{product.Slug}'.");
            }
        }

        var selectedByGroup = selectedPairs
            .GroupBy(x => x.Group.Id)
            .ToDictionary(g => g.Key, g => g.ToList());

        foreach (var group in productGroups.OrderBy(g => g.SortOrder))
        {
            var chosen = selectedByGroup.GetValueOrDefault(group.Id, []);
            if (group.IsRequired && chosen.Count == 0)
            {
                errors.Add($"Nhóm bắt buộc '{group.Label}' chưa được chọn linh kiện.");
            }

            if (string.Equals(group.SelectionType, "SINGLE", StringComparison.OrdinalIgnoreCase) && chosen.Count > 1)
            {
                errors.Add($"Nhóm '{group.Label}' chỉ được chọn tối đa 1 linh kiện.");
            }
        }

        // Compatibility checks (bidirectional incompatibleWith + recommendedPlates warnings)
        var selectedByCode = selectedPairs
            .ToDictionary(x => x.Component.Code, x => x.Component, StringComparer.OrdinalIgnoreCase);

        var reportedIncompatPairs = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var selectedPlateCodes = selectedPairs
            .Where(x => string.Equals(x.Group.GroupKey, "plate", StringComparison.OrdinalIgnoreCase))
            .Select(x => x.Component.Code)
            .ToList();

        foreach (var (_, comp) in selectedPairs)
        {
            if (string.IsNullOrWhiteSpace(comp.CompatibilityRulesJson))
            {
                continue;
            }

            try
            {
                using var doc = JsonDocument.Parse(comp.CompatibilityRulesJson);
                if (doc.RootElement.ValueKind != JsonValueKind.Object)
                {
                    continue;
                }

                if (doc.RootElement.TryGetProperty("incompatibleWith", out var incompatProp) &&
                    incompatProp.ValueKind == JsonValueKind.Array)
                {
                    foreach (var targetElem in incompatProp.EnumerateArray())
                    {
                        var targetCode = targetElem.GetString()?.Trim();
                        if (string.IsNullOrWhiteSpace(targetCode) ||
                            !selectedByCode.TryGetValue(targetCode, out var otherComp))
                        {
                            continue;
                        }

                        var pairKey = string.Compare(comp.Code, otherComp.Code, StringComparison.OrdinalIgnoreCase) <= 0
                            ? $"{comp.Code}|{otherComp.Code}"
                            : $"{otherComp.Code}|{comp.Code}";

                        if (reportedIncompatPairs.Add(pairKey))
                        {
                            errors.Add($"Linh kiện '{comp.Name}' ({comp.Code}) không tương thích với '{otherComp.Name}' ({otherComp.Code}).");
                        }
                    }
                }

                if (doc.RootElement.TryGetProperty("recommendedPlates", out var platesProp) &&
                    platesProp.ValueKind == JsonValueKind.Array &&
                    selectedPlateCodes.Count > 0)
                {
                    var recommended = platesProp.EnumerateArray()
                        .Select(e => e.GetString()?.Trim())
                        .Where(s => !string.IsNullOrWhiteSpace(s))
                        .Cast<string>()
                        .ToList();

                    if (recommended.Count > 0 &&
                        !selectedPlateCodes.Any(pc => recommended.Contains(pc, StringComparer.OrdinalIgnoreCase)))
                    {
                        warnings.Add($"'{comp.Name}' hoạt động tối ưu hơn khi đi cùng plate: {string.Join(", ", recommended)}.");
                    }
                }
            }
            catch (JsonException)
            {
                // Ignore malformed compatibility JSON
            }
        }

        var orderedPairs = selectedPairs
            .OrderBy(x => x.Group.SortOrder)
            .ThenBy(x => x.Component.Name)
            .ToList();

        var bomItems = orderedPairs
            .Select(x => new BomLineDto
            {
                GroupKey = x.Group.GroupKey,
                GroupLabel = x.Group.Label,
                ComponentCode = x.Component.Code,
                ComponentName = x.Component.Name,
                PriceDelta = x.Component.PriceDelta,
                StockQty = x.Component.StockQty,
                SoundProfile = x.Component.SoundProfile
            })
            .ToList();

        var componentsTotal = orderedPairs.Sum(x => x.Component.PriceDelta);
        var outOfStockCodes = orderedPairs
            .Where(x => x.Component.StockQty <= 0)
            .Select(x => x.Component.Code)
            .ToList();

        var soundProfiles = orderedPairs
            .Select(x => x.Component.SoundProfile)
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var maxBuildableQty = orderedPairs.Count > 0
            ? Math.Max(0, orderedPairs.Min(x => x.Component.StockQty))
            : 0;

        var pricing = new CalculatePriceResponse
        {
            ProductSlug = product.Slug,
            BasePrice = product.BasePrice,
            ComponentsTotal = componentsTotal,
            TotalPrice = product.BasePrice + componentsTotal,
            IsValid = errors.Count == 0,
            IsInStock = outOfStockCodes.Count == 0,
            MaxBuildableQty = maxBuildableQty,
            SoundProfileSummary = soundProfiles.Count > 0 ? string.Join(" · ", soundProfiles) : null,
            BomItems = bomItems,
            CompatibilityErrors = errors,
            OutOfStockCodes = outOfStockCodes,
            Warnings = warnings
        };

        return (pricing, orderedPairs);
    }

    private static string? ValidatePreviewImageUrl(string? rawUrl, out string? normalizedUrl)
    {
        if (string.IsNullOrWhiteSpace(rawUrl))
        {
            normalizedUrl = null;
            return null;
        }

        var trimmed = rawUrl.Trim();
        if (trimmed.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            normalizedUrl = null;
            return "PreviewImageUrl không được phép chứa dữ liệu base64 inline (data:).";
        }

        if (trimmed.Length > 500)
        {
            normalizedUrl = null;
            return "PreviewImageUrl không được vượt quá 500 ký tự.";
        }

        if (trimmed.Any(char.IsControl))
        {
            normalizedUrl = null;
            return "PreviewImageUrl không được chứa ký tự điều khiển.";
        }

        if (trimmed.StartsWith("/", StringComparison.Ordinal))
        {
            if (trimmed.StartsWith("//", StringComparison.Ordinal))
            {
                normalizedUrl = null;
                return "PreviewImageUrl tương đối không được bắt đầu bằng '//'.";
            }

            normalizedUrl = trimmed;
            return null;
        }

        if (Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) &&
            (uri.Scheme.Equals(Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase) ||
             uri.Scheme.Equals(Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase)) &&
            !string.IsNullOrWhiteSpace(uri.Host))
        {
            normalizedUrl = trimmed;
            return null;
        }

        normalizedUrl = null;
        return "PreviewImageUrl phải là đường dẫn http://, https:// hợp lệ hoặc đường dẫn tương đối bắt đầu bằng '/'.";
    }

    private async Task SaveWithShareCodeRetryAsync(SavedConfiguration entity, string productSlug, CancellationToken ct)
    {
        for (var attempt = 1; attempt <= MaxShareCodeSaveAttempts; attempt++)
        {
            try
            {
                await _db.SaveChangesAsync(ct);
                return;
            }
            catch (DbUpdateException) when (attempt < MaxShareCodeSaveAttempts)
            {
                var isCollision = await _db.SavedConfigurations
                    .AsNoTracking()
                    .AnyAsync(s => s.ShareCode == entity.ShareCode, ct);

                if (!isCollision)
                {
                    throw;
                }

                entity.ShareCode = await GenerateUniqueShareCodeAsync(productSlug, ct);
            }
        }
    }

    private async Task<string> GenerateUniqueShareCodeAsync(string productSlug, CancellationToken ct)
    {
        var prefix = productSlug.ToLowerInvariant() switch
        {
            "gearvn-k75-pro" => "K75",
            "gearvn-k65-he" => "K65",
            "gearvn-arc-01" => "ARC",
            "gearvn-m1-pro" => "M1P",
            _ => "BLD"
        };

        for (var attempt = 0; attempt < 10; attempt++)
        {
            var suffix = new char[6];
            for (var i = 0; i < suffix.Length; i++)
            {
                suffix[i] = ShareAlphabet[RandomNumberGenerator.GetInt32(ShareAlphabet.Length)];
            }

            var candidate = $"{prefix}-{new string(suffix)}";
            var exists = await _db.SavedConfigurations
                .AsNoTracking()
                .AnyAsync(s => s.ShareCode == candidate, ct);
            if (!exists)
            {
                return candidate;
            }
        }

        return $"{prefix}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";
    }

    private static List<string> ExtractSavedCodes(string json) =>
        CustomBuildSnapshotResolver.ExtractComponentCodes(json);
}
