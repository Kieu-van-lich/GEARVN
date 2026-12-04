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
