namespace Gearvn.Core.Entities;

public class CartItem
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid CartId { get; set; }
    public Guid ProductId { get; set; }
    public Guid? VariantId { get; set; }
    public Guid? SavedConfigId { get; set; }
    public string? CustomSnapshotJson { get; set; }
    public long? UnitPriceSnapshot { get; set; }
    public int Quantity { get; set; } = 1;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Cart Cart { get; set; } = null!;
    public Product Product { get; set; } = null!;
    public ProductVariant? Variant { get; set; }
    public SavedConfiguration? SavedConfig { get; set; }
}
