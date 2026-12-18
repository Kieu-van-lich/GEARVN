namespace Gearvn.Core.DTOs.Auth;

public class UserProfileDto
{
    public Guid Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public string Role { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public bool HasPassword { get; set; }
    public bool IsGoogleLinked { get; set; }
    public bool EmailVerified { get; set; } = true;
    public DateTime CreatedAt { get; set; }
    public List<AddressDto> Addresses { get; set; } = new();
}
