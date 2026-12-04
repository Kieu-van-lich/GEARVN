namespace Gearvn.Core.DTOs.Customizer;

public class SavedConfigurationDto
{
    public Guid Id { get; set; }
    public string ShareCode { get; set; } = string.Empty;
    public Guid ProductId { get; set; }
    public string ProductSlug { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string Model3DType { get; set; } = string.Empty;
    public List<string> SelectedComponentCodes { get; set; } = [];
    public string SelectedComponentsJson { get; set; } = "{}";
    public string? EngravingText { get; set; }
    public long ComputedPrice { get; set; }
    public string? PreviewImageUrl { get; set; }
    public DateTime CreatedAt { get; set; }
    public CalculatePriceResponse Pricing { get; set; } = new();
}
