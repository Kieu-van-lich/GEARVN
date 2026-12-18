namespace Gearvn.Core.DTOs.Commerce;

public class OrderStatusHistoryDto
{
    public string? FromStatus { get; set; }
    public string ToStatus { get; set; } = string.Empty;
    public DateTime ChangedAt { get; set; }
    public string? Note { get; set; }
}

public class CancelOrderRequest
{
    public string? Reason { get; set; }
}

public class ReorderResultDto
{
    public int AddedCount { get; set; }
    public List<string> SkippedItems { get; set; } = [];
    public List<string> PriceChangedItems { get; set; } = [];
    public List<string> Warnings { get; set; } = [];
    public CartDto? Cart { get; set; }
}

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
    public List<OrderStatusHistoryDto> StatusHistory { get; set; } = [];
    public SepayQrInfoDto? SepayQr { get; set; }
    public string? TrackingToken { get; set; }
    public DateTime? TrackingTokenExpiresAtUtc { get; set; }
}

public class IssueTrackingTokenRequest
{
    public string Email { get; set; } = string.Empty;
}

public class TrackingTokenResponse
{
    public string OrderCode { get; set; } = string.Empty;
    public string TrackingToken { get; set; } = string.Empty;
    public DateTime ExpiresAtUtc { get; set; }
}
