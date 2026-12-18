namespace Gearvn.Core.Entities;

public class Product
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid CategoryId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Brand { get; set; } = string.Empty;
    public long BasePrice { get; set; }
    public string? ShortDesc { get; set; }
    public string? DescriptionMd { get; set; }
    public string? SpecsJson { get; set; }

    // Computed columns derived from SpecsJson in SQL Server
    public string? SpecLayout { get; private set; }
    public string? SpecSwitchType { get; private set; }
    public int? SpecWeightG { get; private set; }

    public bool IsCustomizable3D { get; set; }
    public bool IsExperienceable { get; set; }
    public string Model3DType { get; set; } = "NONE";
    public string? Model3DUrl { get; set; }
    public string Status { get; set; } = "ACTIVE";
    public string? SearchNormalized { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Category Category { get; set; } = null!;
    public ICollection<ProductVariant> Variants { get; set; } = new List<ProductVariant>();
    public ICollection<ProductImage> Images { get; set; } = new List<ProductImage>();
    public ICollection<Review> Reviews { get; set; } = new List<Review>();
    public ICollection<CustomComponentGroup> CustomComponentGroups { get; set; } = new List<CustomComponentGroup>();
    public ICollection<SavedConfiguration> SavedConfigurations { get; set; } = new List<SavedConfiguration>();
    public ICollection<CartItem> CartItems { get; set; } = new List<CartItem>();
    public ICollection<OrderItem> OrderItems { get; set; } = new List<OrderItem>();
    public ICollection<BookingItem> BookingItems { get; set; } = new List<BookingItem>();
}
