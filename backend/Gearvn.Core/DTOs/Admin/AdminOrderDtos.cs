using System.ComponentModel.DataAnnotations;
using Gearvn.Core.DTOs.Commerce;

namespace Gearvn.Core.DTOs.Admin;

public class AdminOrderListQuery
{
    public string? OrderStatus { get; set; }
    public string? PaymentStatus { get; set; }
    public string? Search { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}

public class AdminOrderStatusHistoryDto
{
    public Guid Id { get; set; }
    public string? FromStatus { get; set; }
    public string ToStatus { get; set; } = string.Empty;
    public string? ChangedBy { get; set; }
    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class AdminPaymentTransactionDto
{
    public Guid Id { get; set; }
    public string Gateway { get; set; } = "SEPAY";
    public string ExternalTxId { get; set; } = string.Empty;
    public long TransferAmount { get; set; }
    public string? Content { get; set; }
    public string? ReferenceCode { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class AdminOrderDetailDto
{
    public Guid Id { get; set; }
    public string OrderCode { get; set; } = string.Empty;
    public Guid? UserId { get; set; }
    public string? CustomerName { get; set; }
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
    public List<AdminOrderStatusHistoryDto> StatusHistories { get; set; } = [];
    public List<AdminPaymentTransactionDto> PaymentTransactions { get; set; } = [];
}

public class UpdateOrderStatusRequest
{
    [Required(ErrorMessage = "Trạng thái mới không được để trống.")]
    [MaxLength(30)]
    public string ToStatus { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Note { get; set; }
}
