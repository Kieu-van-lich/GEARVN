using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Admin;

public class AdminCategoryDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public Guid? ParentId { get; set; }
    public string? Description { get; set; }
    public string? SpecSchemaJson { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
    public int ProductCount { get; set; }
}

public class CreateAdminCategoryRequest
{
    [Required(ErrorMessage = "Tên danh mục không được để trống.")]
    [MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(120)]
    public string? Slug { get; set; }

    public Guid? ParentId { get; set; }

    [MaxLength(500)]
    public string? Description { get; set; }

    public string? SpecSchemaJson { get; set; }
    public int? SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}

public class UpdateAdminCategoryRequest
{
    [MaxLength(120)]
    public string? Name { get; set; }

    [MaxLength(500)]
    public string? Description { get; set; }

    public string? SpecSchemaJson { get; set; }
    public int? SortOrder { get; set; }
    public bool? IsActive { get; set; }
}

public class AdminProductListQuery
{
    public string Status { get; set; } = "ALL";
    public string? CategorySlug { get; set; }
    public string? Search { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}

public class AdminVariantDto
{
    public Guid Id { get; set; }
    public Guid ProductId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string VariantCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? SwatchPrimary { get; set; }
    public string? SwatchAccent { get; set; }
    public string? PbrConfigJson { get; set; }
    public long? PriceOverride { get; set; }
    public long EffectivePrice { get; set; }
    public int StockQty { get; set; }
    public bool IsActive { get; set; }
}

public class AdminProductSummaryDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Brand { get; set; } = string.Empty;
    public Guid CategoryId { get; set; }
    public string CategorySlug { get; set; } = string.Empty;
    public string CategoryName { get; set; } = string.Empty;
    public long BasePrice { get; set; }
    public string? ShortDesc { get; set; }
    public string? DescriptionMd { get; set; }
    public string? SpecsJson { get; set; }
    public bool IsCustomizable3D { get; set; }
    public bool IsExperienceable { get; set; }
    public string Model3DType { get; set; } = "NONE";
    public string? Model3DUrl { get; set; }
    public string Status { get; set; } = "ACTIVE";
    public string? PrimaryImageUrl { get; set; }
    public List<string> ImageUrls { get; set; } = [];
    public int TotalStockQty { get; set; }
    public DateTime CreatedAt { get; set; }
    public List<AdminVariantDto> Variants { get; set; } = [];
}

public class CreateAdminProductRequest
{
    public Guid? CategoryId { get; set; }
    public string? CategorySlug { get; set; }

    [Required(ErrorMessage = "Tên sản phẩm không được để trống.")]
    [MaxLength(200)]
    public string Name { get; set; } = string.Empty;

    [Required(ErrorMessage = "Slug sản phẩm không được để trống.")]
    [MaxLength(200)]
    public string Slug { get; set; } = string.Empty;

    [Required(ErrorMessage = "Thương hiệu không được để trống.")]
    [MaxLength(100)]
    public string Brand { get; set; } = "GEARVN";

    [Range(0, long.MaxValue)]
    public long BasePrice { get; set; }

    [MaxLength(500)]
    public string? ShortDesc { get; set; }

    public string? DescriptionMd { get; set; }
    public string? SpecsJson { get; set; }
    public bool IsCustomizable3D { get; set; }
    public bool IsExperienceable { get; set; }

    [MaxLength(50)]
    public string Model3DType { get; set; } = "NONE";

    [MaxLength(500)]
    public string? Model3DUrl { get; set; }

    [MaxLength(20)]
    public string Status { get; set; } = "ACTIVE";

    public List<string>? ImageUrls { get; set; }

    [Range(0, int.MaxValue)]
    public int? InitialStockQty { get; set; }

    [MaxLength(150)]
    public string? InitialVariantName { get; set; }

    [MaxLength(64)]
    public string? InitialSku { get; set; }
}

public class UpdateAdminProductRequest
{
    public Guid? CategoryId { get; set; }
    public string? CategorySlug { get; set; }
    public string? Name { get; set; }
    public string? Brand { get; set; }
    public long? BasePrice { get; set; }
    public string? ShortDesc { get; set; }
    public string? DescriptionMd { get; set; }
    public string? SpecsJson { get; set; }
    public bool? IsCustomizable3D { get; set; }
    public bool? IsExperienceable { get; set; }
    public string? Model3DType { get; set; }
    public string? Model3DUrl { get; set; }
    public string? Status { get; set; }
    public List<string>? ImageUrls { get; set; }
}

public class CreateAdminVariantRequest
{
    [Required]
    [MaxLength(64)]
    public string Sku { get; set; } = string.Empty;

    [Required]
    [MaxLength(64)]
    public string VariantCode { get; set; } = string.Empty;

    [Required]
    [MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(20)]
    public string? SwatchPrimary { get; set; }

    [MaxLength(20)]
    public string? SwatchAccent { get; set; }

    public string? PbrConfigJson { get; set; }
    public long? PriceOverride { get; set; }

    [Range(0, int.MaxValue)]
    public int StockQty { get; set; }

    public bool IsActive { get; set; } = true;
}

public class UpdateAdminVariantRequest
{
    public string? Sku { get; set; }
    public string? VariantCode { get; set; }
    public string? Name { get; set; }
    public string? SwatchPrimary { get; set; }
    public string? SwatchAccent { get; set; }
    public string? PbrConfigJson { get; set; }
    public long? PriceOverride { get; set; }
    public bool ClearPriceOverride { get; set; }
    public int? StockQty { get; set; }
    public bool? IsActive { get; set; }
}

public class AdminCustomComponentDto
{
    public Guid Id { get; set; }
    public Guid GroupId { get; set; }
    public string GroupKey { get; set; } = string.Empty;
    public string GroupLabel { get; set; } = string.Empty;
    public Guid ProductId { get; set; }
    public string ProductSlug { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public long PriceDelta { get; set; }
    public int StockQty { get; set; }
    public string? SwatchHex { get; set; }
    public string? PbrMaterialJson { get; set; }
    public string? SoundProfile { get; set; }
    public string? CompatibilityRulesJson { get; set; }
    public bool IsActive { get; set; }
}

public class CreateAdminCustomComponentRequest
{
    [Required]
    public Guid GroupId { get; set; }

    [Required]
    [MaxLength(64)]
    public string Code { get; set; } = string.Empty;

    [Required]
    [MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    public long PriceDelta { get; set; }

    [Range(0, int.MaxValue)]
    public int StockQty { get; set; }

    [MaxLength(20)]
    public string? SwatchHex { get; set; }

    public string? PbrMaterialJson { get; set; }

    [MaxLength(50)]
    public string? SoundProfile { get; set; }

    public string? CompatibilityRulesJson { get; set; }
    public bool IsActive { get; set; } = true;
}

public class UpdateAdminCustomComponentRequest
{
    public string? Name { get; set; }
    public long? PriceDelta { get; set; }
    public int? StockQty { get; set; }
    public string? SwatchHex { get; set; }
    public string? PbrMaterialJson { get; set; }
    public string? SoundProfile { get; set; }
    public string? CompatibilityRulesJson { get; set; }
    public bool? IsActive { get; set; }
}
