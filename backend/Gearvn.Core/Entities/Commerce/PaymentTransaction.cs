namespace Gearvn.Core.Entities;

public class PaymentTransaction
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid OrderId { get; set; }
    public string Gateway { get; set; } = "SEPAY";
    public string ExternalTxId { get; set; } = string.Empty;
    public long TransferAmount { get; set; }
    public string? Content { get; set; }
    public string? ReferenceCode { get; set; }
    public string? RawPayloadJson { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Order Order { get; set; } = null!;
}
