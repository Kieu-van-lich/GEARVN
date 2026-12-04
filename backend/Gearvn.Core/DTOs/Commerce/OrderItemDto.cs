namespace Gearvn.Core.DTOs.Commerce;

public class OrderItemDto
{
    public Guid Id { get; set; }
    public Guid ProductId { get; set; }
    public string? ProductSlug { get; set; }
    public string ItemType { get; set; } = "STANDARD";
    public string ProductNameSnapshot { get; set; } = string.Empty;
    public string SkuOrBuildCode { get; set; } = string.Empty;
    public string? ConfigSnapshotJson { get; set; }
    public string? EngravingText { get; set; }
    public List<CustomBuildComponentSummaryDto> CustomComponents { get; set; } = [];
    public string? PreviewImageUrl { get; set; }
    public long UnitPriceSnapshot { get; set; }
    public int Quantity { get; set; }
    public long LineTotal { get; set; }
}
