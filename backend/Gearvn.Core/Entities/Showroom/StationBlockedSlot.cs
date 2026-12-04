namespace Gearvn.Core.Entities;

public class StationBlockedSlot
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid StationId { get; set; }
    public DateOnly BlockedDate { get; set; }
    public string TimeSlot { get; set; } = string.Empty;
    public string? Reason { get; set; }

    public ExperienceStation Station { get; set; } = null!;
}
