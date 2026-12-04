namespace Gearvn.Core.DTOs.Customizer;

public class CustomComponentOptionDto
{
    public Guid Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public long PriceDelta { get; set; }
    public int StockQty { get; set; }
    public string? SwatchHex { get; set; }
    public string? PbrMaterialJson { get; set; }
    public string? SoundProfile { get; set; }
    public string? CompatibilityRulesJson { get; set; }
}

public class CustomComponentGroupDto
{
    public Guid Id { get; set; }
    public string GroupKey { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string SelectionType { get; set; } = "SINGLE";
    public bool IsRequired { get; set; }
    public int SortOrder { get; set; }
    public List<CustomComponentOptionDto> Options { get; set; } = [];
}

public class CustomizerCatalogDto
{
    public Guid ProductId { get; set; }
    public string ProductSlug { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public long BasePrice { get; set; }
    public string Model3DType { get; set; } = string.Empty;
    public string? Model3DUrl { get; set; }
    public List<CustomComponentGroupDto> Groups { get; set; } = [];
}
