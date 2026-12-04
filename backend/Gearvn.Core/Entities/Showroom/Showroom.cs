namespace Gearvn.Core.Entities;

public class Showroom
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public TimeOnly OpenTime { get; set; }
    public TimeOnly CloseTime { get; set; }
    public int SlotDurationMin { get; set; } = 90;
    public bool IsActive { get; set; } = true;

    public ICollection<ExperienceStation> Stations { get; set; } = new List<ExperienceStation>();
    public ICollection<ExperienceBooking> Bookings { get; set; } = new List<ExperienceBooking>();
}
