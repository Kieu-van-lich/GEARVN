namespace Gearvn.Core.DTOs.Showroom;

public class SlotAvailabilityDto
{
    public string TimeSlot { get; set; } = string.Empty;
    public int BookedCount { get; set; }
    public int AvailableSpots { get; set; }
    public bool IsBlocked { get; set; }
    public string? BlockReason { get; set; }
    public string Status { get; set; } = "AVAILABLE";
}

public class StationAvailabilityResponse
{
    public Guid ShowroomId { get; set; }
    public Guid StationId { get; set; }
    public string StationName { get; set; } = string.Empty;
    public DateOnly BookingDate { get; set; }
    public int MaxConcurrentGuests { get; set; }
    public List<SlotAvailabilityDto> Slots { get; set; } = [];
}
