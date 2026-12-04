namespace Gearvn.Core.Entities;

public class OrderItem
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid OrderId { get; set; }
    public Guid ProductId { get; set; }
    public string ItemType { get; set; } = "STANDARD";
    public string ProductNameSnapshot { get; set; } = string.Empty;
    public string SkuOrBuildCode { get; set; } = string.Empty;
    public string? ConfigSnapshotJson { get; set; }
    public string? PreviewImageUrl { get; set; }
    public long UnitPriceSnapshot { get; set; }
    public int Quantity { get; set; }

    public Order Order { get; set; } = null!;
    public Product Product { get; set; } = null!;
}
