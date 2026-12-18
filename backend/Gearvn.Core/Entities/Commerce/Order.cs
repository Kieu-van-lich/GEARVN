namespace Gearvn.Core.Entities;

public class Order
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public string OrderCode { get; set; } = string.Empty;
    public Guid? UserId { get; set; }
    public string? GuestEmail { get; set; }
    public string ShippingAddressJson { get; set; } = "{}";
    public Guid? VoucherId { get; set; }
    public long Subtotal { get; set; }
    public long DiscountAmount { get; set; }
    public long ShippingFee { get; set; }
    public long TotalAmount { get; set; }
    public string PaymentMethod { get; set; } = "COD";
    public string PaymentStatus { get; set; } = "UNPAID";
    public string? SepayTransactionId { get; set; }
    public DateTime? PaidAt { get; set; }
    public string OrderStatus { get; set; } = "PENDING";
    public string? Note { get; set; }
    public DateTime? InventoryRestoredAt { get; set; }
    public DateTime? VoucherRestoredAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public User? User { get; set; }
    public Voucher? Voucher { get; set; }
    public ICollection<PaymentTransaction> PaymentTransactions { get; set; } = new List<PaymentTransaction>();
    public ICollection<OrderItem> Items { get; set; } = new List<OrderItem>();
    public ICollection<OrderStatusHistory> StatusHistories { get; set; } = new List<OrderStatusHistory>();
}
