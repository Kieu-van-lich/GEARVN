using Gearvn.Core.DTOs.Auth;

namespace Gearvn.Core.Interfaces;

public sealed record AuthOperationResult<T>(
    bool Succeeded,
    int StatusCode,
    T? Data,
    string? ErrorMessage,
    string? ErrorCode = null,
    IReadOnlyDictionary<string, string>? FieldErrors = null)
{
    public static AuthOperationResult<T> Success(int statusCode, T data) => new(true, statusCode, data, null, null, null);
    public static AuthOperationResult<T> Failure(
        int statusCode,
        string errorMessage,
        string? errorCode = null,
        IReadOnlyDictionary<string, string>? fieldErrors = null) =>
        new(false, statusCode, default, errorMessage, errorCode, fieldErrors);
}

public sealed record ClientSessionContext(
    string? DeviceName = null,
    string? Browser = null,
    string? IpAddress = null);

public interface IAuthService
{
    Task<AuthOperationResult<AuthResponse>> RegisterAsync(RegisterRequest request, ClientSessionContext? ctx = null, CancellationToken ct = default);
    Task<AuthOperationResult<AuthResponse>> LoginAsync(LoginRequest request, ClientSessionContext? ctx = null, CancellationToken ct = default);
    Task<AuthOperationResult<AuthResponse>> GoogleLoginAsync(GoogleLoginRequest request, ClientSessionContext? ctx = null, CancellationToken ct = default);
    Task<AuthOperationResult<AuthResponse>> RefreshTokenAsync(string refreshToken, ClientSessionContext? ctx = null, CancellationToken ct = default);
    Task<AuthOperationResult<bool>> LogoutAsync(string? refreshToken, Guid? userId, CancellationToken ct = default);
    Task<AuthOperationResult<bool>> LogoutAllSessionsAsync(Guid userId, CancellationToken ct = default);
    Task<IReadOnlyList<UserSessionDto>> GetSessionsAsync(Guid userId, string? currentRefreshToken, CancellationToken ct = default);
    Task<bool> RevokeSessionAsync(Guid userId, Guid sessionId, CancellationToken ct = default);

    Task<AuthOperationResult<string>> ForgotPasswordAsync(string email, CancellationToken ct = default);
    Task<AuthOperationResult<string>> ResetPasswordAsync(string token, string newPassword, CancellationToken ct = default);
    Task<AuthOperationResult<string>> VerifyEmailAsync(string token, CancellationToken ct = default);
    Task<AuthOperationResult<string>> ResendVerificationEmailAsync(Guid userId, CancellationToken ct = default);

    Task<UserProfileDto?> GetProfileAsync(Guid userId, CancellationToken ct = default);
    Task<IReadOnlyList<AddressDto>> GetAddressesAsync(Guid userId, CancellationToken ct = default);
    Task<AuthOperationResult<AddressDto>> CreateAddressAsync(Guid userId, CreateAddressRequest request, CancellationToken ct = default);
    Task<AuthOperationResult<AddressDto>> UpdateAddressAsync(Guid userId, Guid addressId, UpdateAddressRequest request, CancellationToken ct = default);
    Task<bool> DeleteAddressAsync(Guid userId, Guid addressId, CancellationToken ct = default);
}
