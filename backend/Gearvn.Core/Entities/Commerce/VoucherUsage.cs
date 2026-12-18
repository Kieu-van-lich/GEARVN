namespace Gearvn.Core.Entities;

public class VoucherUsage
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid VoucherId { get; set; }
    public Guid OrderId { get; set; }
    public Guid? UserId { get; set; }
    public string? GuestEmail { get; set; }
    public long DiscountAmount { get; set; }
    public DateTime UsedAt { get; set; } = DateTime.UtcNow;
    public DateTime? RestoredAt { get; set; }

    public Voucher Voucher { get; set; } = null!;
    public Order Order { get; set; } = null!;
}
