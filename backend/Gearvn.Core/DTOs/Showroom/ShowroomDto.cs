namespace Gearvn.Core.DTOs.Showroom;

public class ShowroomDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public TimeOnly OpenTime { get; set; }
    public TimeOnly CloseTime { get; set; }
    public int SlotDurationMin { get; set; }
    public List<ExperienceStationDto> Stations { get; set; } = [];
}
