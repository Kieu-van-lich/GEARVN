using Gearvn.Core.DTOs.Auth;

namespace Gearvn.Core.Interfaces;

public sealed record AuthOperationResult<T>(bool Succeeded, int StatusCode, T? Data, string? ErrorMessage)
{
    public static AuthOperationResult<T> Success(int statusCode, T data) => new(true, statusCode, data, null);
    public static AuthOperationResult<T> Failure(int statusCode, string errorMessage) => new(false, statusCode, default, errorMessage);
}

public interface IAuthService
{
    Task<AuthOperationResult<AuthResponse>> RegisterAsync(RegisterRequest request, CancellationToken ct = default);
    Task<AuthOperationResult<AuthResponse>> LoginAsync(LoginRequest request, CancellationToken ct = default);
    Task<AuthOperationResult<AuthResponse>> GoogleLoginAsync(GoogleLoginRequest request, CancellationToken ct = default);
    Task<UserProfileDto?> GetProfileAsync(Guid userId, CancellationToken ct = default);
    Task<IReadOnlyList<AddressDto>> GetAddressesAsync(Guid userId, CancellationToken ct = default);
    Task<AddressDto> CreateAddressAsync(Guid userId, CreateAddressRequest request, CancellationToken ct = default);
    Task<AddressDto?> UpdateAddressAsync(Guid userId, Guid addressId, UpdateAddressRequest request, CancellationToken ct = default);
    Task<bool> DeleteAddressAsync(Guid userId, Guid addressId, CancellationToken ct = default);
}
