namespace Gearvn.Core.Entities;

public class ReturnWarrantyRequest
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid OrderId { get; set; }
    public Guid OrderItemId { get; set; }
    public Guid UserId { get; set; }
    public string RequestType { get; set; } = "RETURN"; // RETURN | WARRANTY
    public string Reason { get; set; } = string.Empty;
    public string Status { get; set; } = "SUBMITTED"; // SUBMITTED | APPROVED | REJECTED | COMPLETED
    public string? ResolutionNote { get; set; }
    public string PolicySnapshotJson { get; set; } = "{}";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Order Order { get; set; } = null!;
    public OrderItem OrderItem { get; set; } = null!;
    public User User { get; set; } = null!;
}
