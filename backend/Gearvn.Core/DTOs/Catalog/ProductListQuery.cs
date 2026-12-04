namespace Gearvn.Core.DTOs.Catalog;

public class ProductListQuery
{
    public string? Search { get; set; }
    public string? CategorySlug { get; set; }
    public string? Brand { get; set; }
    public long? MinPrice { get; set; }
    public long? MaxPrice { get; set; }
    public bool? Customizable3D { get; set; }
    public bool? Experienceable { get; set; }
    public bool? InStockOnly { get; set; }
    public int? MaxWeightG { get; set; }
    public Dictionary<string, string> Specs { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public string SortBy { get; set; } = "featured";
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 12;
}
