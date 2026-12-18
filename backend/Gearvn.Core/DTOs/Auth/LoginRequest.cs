using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Auth;

public class LoginRequest
{
    [Required(ErrorMessage = "Email không được để trống.")]
    [EmailAddress(ErrorMessage = "Email không đúng định dạng.")]
    [MaxLength(255)]
    public string Email { get; set; } = string.Empty;

    [Required(ErrorMessage = "Mật khẩu không được để trống.")]
    public string Password { get; set; } = string.Empty;

    public string? TotpCode { get; set; }
    public string? RecoveryCode { get; set; }
}
