namespace Gearvn.Core.Entities;

public class ProductVariant
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid ProductId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string VariantCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? SwatchPrimary { get; set; }
    public string? SwatchAccent { get; set; }
    public string? PbrConfigJson { get; set; }
    public long? PriceOverride { get; set; }
    public int StockQty { get; set; }
    public bool IsActive { get; set; } = true;

    public Product Product { get; set; } = null!;
    public ICollection<ProductImage> Images { get; set; } = new List<ProductImage>();
    public ICollection<CartItem> CartItems { get; set; } = new List<CartItem>();
    public ICollection<BookingItem> BookingItems { get; set; } = new List<BookingItem>();
}
