namespace Gearvn.Core.DTOs.Commerce;

public class VoucherValidationDto
{
    public bool IsValid { get; set; }
    public string Code { get; set; } = string.Empty;
    public long DiscountAmount { get; set; }
    public string Message { get; set; } = string.Empty;
    public string? DiscountType { get; set; }
    public long? MinOrderValue { get; set; }
    public long? MaxDiscount { get; set; }
}

public class AvailableVouchersRequest
{
    public long Subtotal { get; set; }
    public string? GuestEmail { get; set; }
    public List<string> CategorySlugs { get; set; } = [];
    public List<string> ProductSlugs { get; set; } = [];
    public List<string> Brands { get; set; } = [];
}

public class AvailableVoucherDto
{
    public string Code { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string DiscountType { get; set; } = "PERCENT";
    public long DiscountValue { get; set; }
    public long MinOrderValue { get; set; }
    public long? MaxDiscount { get; set; }
    public DateTime ValidTo { get; set; }
    public bool IsEligible { get; set; }
    public bool IsBest { get; set; }
    public long EstimatedDiscount { get; set; }
    public long ShortfallAmount { get; set; }
    public string? IneligibleReason { get; set; }
}
