namespace Gearvn.Core.DTOs.Catalog;

public class ProductVariantDetailDto
{
    public Guid Id { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string VariantCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? SwatchPrimary { get; set; }
    public string? SwatchAccent { get; set; }
    public string? PbrConfigJson { get; set; }
    public long EffectivePrice { get; set; }
    public int StockQty { get; set; }
}

public class ProductImageDto
{
    public Guid Id { get; set; }
    public Guid? VariantId { get; set; }
    public string Url { get; set; } = string.Empty;
    public string? AltText { get; set; }
    public int SortOrder { get; set; }
    public bool IsPrimary { get; set; }
}

public class ProductReviewDto
{
    public Guid Id { get; set; }
    public string AuthorName { get; set; } = string.Empty;
    public int Rating { get; set; }
    public string? Comment { get; set; }
    public bool IsVerifiedPurchase { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class ProductDetailDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Brand { get; set; } = string.Empty;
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
    public double AverageRating { get; set; }
    public int ReviewCount { get; set; }
    public List<ProductVariantDetailDto> Variants { get; set; } = [];
    public List<ProductImageDto> Images { get; set; } = [];
    public List<ProductReviewDto> Reviews { get; set; } = [];
}
