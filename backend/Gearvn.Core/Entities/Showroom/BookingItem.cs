namespace Gearvn.Core.Entities;

public class BookingItem
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid BookingId { get; set; }
    public Guid ProductId { get; set; }
    public Guid? VariantId { get; set; }
    public Guid? SavedConfigId { get; set; }
    public bool PreparedChecked { get; set; }

    public ExperienceBooking Booking { get; set; } = null!;
    public Product Product { get; set; } = null!;
    public ProductVariant? Variant { get; set; }
    public SavedConfiguration? SavedConfig { get; set; }
}
