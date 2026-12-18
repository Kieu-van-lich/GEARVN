namespace Gearvn.Core.Entities;

public class OrderIdempotencyRecord
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public string ScopeKey { get; set; } = string.Empty;
    public string IdempotencyKey { get; set; } = string.Empty;
    public string PayloadHash { get; set; } = string.Empty;
    public string RequestEnvelopeHash { get; set; } = string.Empty;
    public string Status { get; set; } = "PROCESSING";
    public Guid? OrderId { get; set; }
    public string? OrderCode { get; set; }
    public int? ResponseStatusCode { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }
    public DateTime ExpiresAt { get; set; } = DateTime.UtcNow.AddHours(24);
}
