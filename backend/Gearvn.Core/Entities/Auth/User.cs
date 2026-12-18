using Gearvn.Core.Constants;

namespace Gearvn.Core.Entities;

public class User
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public string Email { get; set; } = string.Empty;
    public string? PasswordHash { get; set; }
    public string? GoogleSub { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public string Role { get; set; } = RoleNames.Customer;
    public string? AvatarUrl { get; set; }
    public bool EmailVerified { get; set; } = true;
    public DateTime? EmailVerifiedAt { get; set; }
    public bool IsLocked { get; set; }
    public bool MfaEnabled { get; set; }
    public string? MfaSecretKey { get; set; }
    public string? MfaRecoveryCodesJson { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<Address> Addresses { get; set; } = new List<Address>();
    public ICollection<UserSession> Sessions { get; set; } = new List<UserSession>();
    public ICollection<AuthToken> AuthTokens { get; set; } = new List<AuthToken>();
    public ICollection<Review> Reviews { get; set; } = new List<Review>();
    public ICollection<SavedConfiguration> SavedConfigurations { get; set; } = new List<SavedConfiguration>();
    public ICollection<Cart> Carts { get; set; } = new List<Cart>();
    public ICollection<Order> Orders { get; set; } = new List<Order>();
    public ICollection<ExperienceBooking> ExperienceBookings { get; set; } = new List<ExperienceBooking>();
}
