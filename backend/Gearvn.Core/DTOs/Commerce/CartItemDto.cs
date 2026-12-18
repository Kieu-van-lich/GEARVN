namespace Gearvn.Core.DTOs.Commerce;

public class CartItemDto
{
    public Guid Id { get; set; }
    public Guid ProductId { get; set; }
    public string ProductName { get; set; } = string.Empty;
    public string ProductSlug { get; set; } = string.Empty;
    public string ItemType { get; set; } = "STANDARD";
    public Guid? VariantId { get; set; }
    public string? VariantName { get; set; }
    public string SkuOrBuildCode { get; set; } = string.Empty;
    public Guid? SavedConfigId { get; set; }
    public string? ShareCode { get; set; }
    public string? CustomSnapshotJson { get; set; }
    public string? EngravingText { get; set; }
    public List<CustomBuildComponentSummaryDto> CustomComponents { get; set; } = [];
    public string? PreviewImageUrl { get; set; }
    public long UnitPrice { get; set; }
    public long? PreviousUnitPrice { get; set; }
    public bool PriceChanged { get; set; }
    public int Quantity { get; set; }
    public long LineTotal { get; set; }
    public int AvailableStock { get; set; }
    public bool IsUnavailable { get; set; }
    public string? UnavailableReason { get; set; }
    public bool StockAdjusted { get; set; }
}
