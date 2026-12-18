namespace Gearvn.Core.DTOs.Commerce;

public class OrderQuoteRequest
{
    public string? SessionToken { get; set; }
    public string? VoucherCode { get; set; }
    public List<CreateOrderItemRequest>? Items { get; set; }
}

public class OrderQuoteDto
{
    public long Subtotal { get; set; }
    public long DiscountAmount { get; set; }
    public long ShippingFee { get; set; }
    public long GrandTotal { get; set; }
    public long FreeShippingThreshold { get; set; }
    public long RemainingForFreeShipping { get; set; }
    public bool IsFreeShipping { get; set; }
    public double FreeShippingProgressPercent { get; set; }
    public bool ApplyFreeShippingAfterDiscount { get; set; }
    public VoucherValidationDto? AppliedVoucher { get; set; }
    public List<string> InventoryWarnings { get; set; } = [];
    public bool HasBlockingIssues { get; set; }
    public long QuoteTotalSnapshot { get; set; }
}
