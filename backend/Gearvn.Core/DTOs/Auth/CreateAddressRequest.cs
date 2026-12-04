using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Auth;

public class CreateAddressRequest
{
    [Required(ErrorMessage = "Tên người nhận không được để trống.")]
    [MaxLength(150)]
    public string ReceiverName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Số điện thoại không được để trống.")]
    [MaxLength(30)]
    public string Phone { get; set; } = string.Empty;

    [Required(ErrorMessage = "Tỉnh/Thành phố không được để trống.")]
    [MaxLength(100)]
    public string ProvinceCity { get; set; } = string.Empty;

    [Required(ErrorMessage = "Quận/Huyện không được để trống.")]
    [MaxLength(100)]
    public string District { get; set; } = string.Empty;

    [Required(ErrorMessage = "Phường/Xã không được để trống.")]
    [MaxLength(100)]
    public string Ward { get; set; } = string.Empty;

    [Required(ErrorMessage = "Địa chỉ chi tiết không được để trống.")]
    [MaxLength(255)]
    public string StreetDetail { get; set; } = string.Empty;

    public bool IsDefault { get; set; }
}
