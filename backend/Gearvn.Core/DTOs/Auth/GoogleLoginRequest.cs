using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Auth;

public class GoogleLoginRequest
{
    [Required(ErrorMessage = "idToken không được để trống.")]
    public string IdToken { get; set; } = string.Empty;
}
