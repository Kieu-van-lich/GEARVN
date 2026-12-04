namespace Gearvn.Core.DTOs.Commerce;

public class OrderDto
{
    public Guid Id { get; set; }
    public string OrderCode { get; set; } = string.Empty;
    public Guid? UserId { get; set; }
    public string? GuestEmail { get; set; }
    public ShippingAddressDto ShippingAddress { get; set; } = new();
    public long Subtotal { get; set; }
    public long DiscountAmount { get; set; }
    public long ShippingFee { get; set; }
    public long TotalAmount { get; set; }
    public string PaymentMethod { get; set; } = "COD";
    public string PaymentStatus { get; set; } = "UNPAID";
    public string OrderStatus { get; set; } = "PENDING";
    public string? SepayTransactionId { get; set; }
    public DateTime? PaidAt { get; set; }
    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; }
    public List<OrderItemDto> Items { get; set; } = [];
    public SepayQrInfoDto? SepayQr { get; set; }
}
