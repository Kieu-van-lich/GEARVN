namespace Gearvn.Core.Entities;

public class SavedConfiguration
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public string ShareCode { get; set; } = string.Empty;
    public Guid? UserId { get; set; }
    public Guid ProductId { get; set; }
    public string SelectedComponentsJson { get; set; } = "{}";
    public string? EngravingText { get; set; }
    public long ComputedPrice { get; set; }
    public string? PreviewImageUrl { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public User? User { get; set; }
    public Product Product { get; set; } = null!;
    public ICollection<CartItem> CartItems { get; set; } = new List<CartItem>();
    public ICollection<BookingItem> BookingItems { get; set; } = new List<BookingItem>();
}
