namespace Gearvn.Core.Interfaces;

public record GoogleUserPayload(
    string Subject,
    string Email,
    bool EmailVerified,
    string FullName,
    string? AvatarUrl);

public interface IGoogleTokenValidator
{
    Task<GoogleUserPayload> ValidateAsync(string idToken, CancellationToken ct = default);
}
