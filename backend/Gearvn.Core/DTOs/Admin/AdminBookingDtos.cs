using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Admin;

public class AdminBookingListQuery
{
    public Guid? ShowroomId { get; set; }
    public Guid? StationId { get; set; }
    public DateOnly? DateFrom { get; set; }
    public DateOnly? DateTo { get; set; }
    public string? Status { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}

public class UpdateBookingStatusRequest
{
    [Required(ErrorMessage = "Trạng thái không được để trống.")]
    [MaxLength(20)]
    public string Status { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Note { get; set; }
}

public class CheckInQrRequest
{
    public string? QrToken { get; set; }
    public string? BookingCode { get; set; }
}

public class UpdateBookingItemPreparedRequest
{
    public bool PreparedChecked { get; set; }
}

public class CreateBlockedSlotRequest
{
    [Required]
    public DateOnly BlockedDate { get; set; }

    [Required(ErrorMessage = "Khung giờ cần khóa không được để trống.")]
    [MaxLength(16)]
    public string TimeSlot { get; set; } = string.Empty;

    [MaxLength(255)]
    public string? Reason { get; set; }
}

public class BlockedSlotDto
{
    public Guid Id { get; set; }
    public Guid StationId { get; set; }
    public string StationName { get; set; } = string.Empty;
    public DateOnly BlockedDate { get; set; }
    public string TimeSlot { get; set; } = string.Empty;
    public string? Reason { get; set; }
}
