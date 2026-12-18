using Gearvn.Core.DTOs.Commerce;

namespace Gearvn.Core.Interfaces;

public sealed record CommerceResult<T>(
    bool Succeeded,
    int StatusCode,
    T? Data,
    string? ErrorMessage,
    string? ErrorCode = null,
    IReadOnlyDictionary<string, string>? FieldErrors = null)
{
    public static CommerceResult<T> Success(int statusCode, T data) => new(true, statusCode, data, null, null, null);
    public static CommerceResult<T> Failure(
        int statusCode,
        string errorMessage,
        string? errorCode = null,
        IReadOnlyDictionary<string, string>? fieldErrors = null) =>
        new(false, statusCode, default, errorMessage, errorCode, fieldErrors);
}

public interface ICartService
{
    Task<CartDto> GetCartAsync(Guid? userId, string? sessionToken, CancellationToken ct = default);
    Task<CommerceResult<CartDto>> AddItemAsync(Guid? userId, string? sessionToken, AddCartItemRequest request, CancellationToken ct = default);
    Task<CommerceResult<CartDto>> UpdateItemAsync(Guid? userId, string? sessionToken, Guid itemId, UpdateCartItemRequest request, CancellationToken ct = default);
    Task<CommerceResult<bool>> RemoveItemAsync(Guid? userId, string? sessionToken, Guid itemId, CancellationToken ct = default);
    Task<CommerceResult<CartDto>> MergeCartAsync(Guid userId, string? sessionToken, CancellationToken ct = default);
}
