using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Showroom;

public class CreateBookingItemRequest
{
    public Guid? ProductId { get; set; }
    public string? ProductSlug { get; set; }
    public Guid? VariantId { get; set; }
    public Guid? SavedConfigId { get; set; }
    public string? ShareCode { get; set; }
}

public class CreateBookingRequest
{
    [Required]
    public Guid ShowroomId { get; set; }

    [Required]
    public Guid StationId { get; set; }

    [Required]
    public DateOnly BookingDate { get; set; }

    [Required(ErrorMessage = "Khung giờ trải nghiệm không được để trống.")]
    [MaxLength(16)]
    public string TimeSlot { get; set; } = string.Empty;

    [Required(ErrorMessage = "Họ tên khách hàng không được để trống.")]
    [MaxLength(150)]
    public string GuestName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Số điện thoại khách hàng không được để trống.")]
    [MaxLength(30)]
    public string GuestPhone { get; set; } = string.Empty;

    [EmailAddress(ErrorMessage = "Email không đúng định dạng.")]
    [MaxLength(255)]
    public string? GuestEmail { get; set; }

    [MaxLength(500)]
    public string? SetupNotes { get; set; }

    public List<CreateBookingItemRequest> Items { get; set; } = [];
}
