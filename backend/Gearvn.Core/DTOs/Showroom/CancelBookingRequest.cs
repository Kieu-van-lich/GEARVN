namespace Gearvn.Core.DTOs.Showroom;

public class CancelBookingRequest
{
    public string? GuestPhone { get; set; }
    public string? GuestEmail { get; set; }
    public string? Reason { get; set; }
}
