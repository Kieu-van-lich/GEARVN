namespace Gearvn.Core.DTOs.Showroom;

public class BookingItemDto
{
    public Guid Id { get; set; }
    public Guid ProductId { get; set; }
    public string ProductSlug { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public Guid? VariantId { get; set; }
    public string? VariantName { get; set; }
    public Guid? SavedConfigId { get; set; }
    public string? ShareCode { get; set; }
    public bool PreparedChecked { get; set; }
}

public class BookingDto
{
    public Guid Id { get; set; }
    public string BookingCode { get; set; } = string.Empty;
    public Guid? UserId { get; set; }
    public Guid ShowroomId { get; set; }
    public string ShowroomName { get; set; } = string.Empty;
    public string ShowroomAddress { get; set; } = string.Empty;
    public Guid StationId { get; set; }
    public string StationName { get; set; } = string.Empty;
    public DateOnly BookingDate { get; set; }
    public string TimeSlot { get; set; } = string.Empty;
    public string GuestName { get; set; } = string.Empty;
    public string GuestPhone { get; set; } = string.Empty;
    public string? GuestEmail { get; set; }
    public string? SetupNotes { get; set; }
    public string Status { get; set; } = "PENDING";
    public string QrToken { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public List<BookingItemDto> Items { get; set; } = [];
}
