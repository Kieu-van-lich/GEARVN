namespace Gearvn.Core.Entities;

public class ExperienceStation
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid ShowroomId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string StationType { get; set; } = string.Empty;
    public int MaxConcurrentGuests { get; set; } = 2;
    public bool IsActive { get; set; } = true;

    public Showroom Showroom { get; set; } = null!;
    public ICollection<StationBlockedSlot> BlockedSlots { get; set; } = new List<StationBlockedSlot>();
    public ICollection<ExperienceBooking> Bookings { get; set; } = new List<ExperienceBooking>();
}
