namespace Gearvn.Core.DTOs.Commerce;

public class CartDto
{
    public Guid? Id { get; set; }
    public string? SessionToken { get; set; }
    public List<CartItemDto> Items { get; set; } = [];
    public int TotalQuantity { get; set; }
    public long Subtotal { get; set; }
    public bool HasUnavailableItems { get; set; }
    public List<string> Warnings { get; set; } = [];
    public DateTime UpdatedAt { get; set; }
}
