using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Commerce;

public class ValidateVoucherRequest
{
    [Required(ErrorMessage = "Mã giảm giá không được để trống.")]
    [MaxLength(50)]
    public string Code { get; set; } = string.Empty;

    [Range(0, long.MaxValue)]
    public long Subtotal { get; set; }
}
