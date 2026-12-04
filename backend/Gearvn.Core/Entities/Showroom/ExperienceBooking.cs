namespace Gearvn.Core.Entities;

public class ExperienceBooking
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public string BookingCode { get; set; } = string.Empty;
    public Guid? UserId { get; set; }
    public Guid ShowroomId { get; set; }
    public Guid StationId { get; set; }
    public DateOnly BookingDate { get; set; }
    public string TimeSlot { get; set; } = string.Empty;
    public string GuestName { get; set; } = string.Empty;
    public string GuestPhone { get; set; } = string.Empty;
    public string? GuestEmail { get; set; }
    public string? SetupNotes { get; set; }
    public string Status { get; set; } = "PENDING";
    public string QrToken { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public User? User { get; set; }
    public Showroom Showroom { get; set; } = null!;
    public ExperienceStation Station { get; set; } = null!;
    public ICollection<BookingItem> Items { get; set; } = new List<BookingItem>();
}
