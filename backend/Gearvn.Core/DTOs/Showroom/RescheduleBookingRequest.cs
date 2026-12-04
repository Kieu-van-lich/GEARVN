using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Showroom;

public class RescheduleBookingRequest
{
    public Guid? StationId { get; set; }

    [Required]
    public DateOnly BookingDate { get; set; }

    [Required(ErrorMessage = "Khung giờ mới không được để trống.")]
    [MaxLength(16)]
    public string TimeSlot { get; set; } = string.Empty;

    public string? GuestPhone { get; set; }
    public string? GuestEmail { get; set; }
}
