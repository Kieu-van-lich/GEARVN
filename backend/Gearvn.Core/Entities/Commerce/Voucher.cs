namespace Gearvn.Core.Entities;

public class Voucher
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public string Code { get; set; } = string.Empty;
    public string DiscountType { get; set; } = "PERCENT";
    public long DiscountValue { get; set; }
    public long MinOrderValue { get; set; }
    public long? MaxDiscount { get; set; }
    public int UsageLimit { get; set; }
    public int UsedCount { get; set; }
    public DateTime ValidFrom { get; set; }
    public DateTime ValidTo { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<Order> Orders { get; set; } = new List<Order>();
}
