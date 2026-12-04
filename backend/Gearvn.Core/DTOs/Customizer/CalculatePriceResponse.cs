namespace Gearvn.Core.DTOs.Customizer;

public class CalculatePriceResponse
{
    public string ProductSlug { get; set; } = string.Empty;
    public long BasePrice { get; set; }
    public long ComponentsTotal { get; set; }
    public long TotalPrice { get; set; }
    public bool IsValid { get; set; }
    public bool IsInStock { get; set; }
    public int MaxBuildableQty { get; set; }
    public string? SoundProfileSummary { get; set; }
    public List<BomLineDto> BomItems { get; set; } = [];
    public List<string> CompatibilityErrors { get; set; } = [];
    public List<string> OutOfStockCodes { get; set; } = [];
    public List<string> Warnings { get; set; } = [];
}
