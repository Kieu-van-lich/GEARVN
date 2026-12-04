namespace Gearvn.Core.DTOs.Catalog;

public class ProductVariantSwatchDto
{
    public Guid Id { get; set; }
    public string VariantCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? SwatchPrimary { get; set; }
    public string? SwatchAccent { get; set; }
    public long EffectivePrice { get; set; }
    public int StockQty { get; set; }
}

public class ProductSummaryDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Brand { get; set; } = string.Empty;
    public string CategorySlug { get; set; } = string.Empty;
    public string CategoryName { get; set; } = string.Empty;
    public long BasePrice { get; set; }
    public string? ShortDesc { get; set; }
    public string? SpecsJson { get; set; }
    public bool IsCustomizable3D { get; set; }
    public bool IsExperienceable { get; set; }
    public string Model3DType { get; set; } = "NONE";
    public string? Model3DUrl { get; set; }
    public string? PrimaryImageUrl { get; set; }
    public int TotalStockQty { get; set; }
    public double AverageRating { get; set; }
    public int ReviewCount { get; set; }
    public List<ProductVariantSwatchDto> Variants { get; set; } = [];
}
