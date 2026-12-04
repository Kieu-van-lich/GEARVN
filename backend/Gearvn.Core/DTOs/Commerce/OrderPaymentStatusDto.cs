namespace Gearvn.Core.DTOs.Commerce;

public class OrderPaymentStatusDto
{
    public string OrderCode { get; set; } = string.Empty;
    public string PaymentMethod { get; set; } = string.Empty;
    public string PaymentStatus { get; set; } = string.Empty;
    public string OrderStatus { get; set; } = string.Empty;
    public long TotalAmount { get; set; }
    public DateTime? PaidAt { get; set; }
}
