namespace Gearvn.Core.DTOs.Showroom;

public class ExperienceStationDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string StationType { get; set; } = string.Empty;
    public int MaxConcurrentGuests { get; set; }
}
