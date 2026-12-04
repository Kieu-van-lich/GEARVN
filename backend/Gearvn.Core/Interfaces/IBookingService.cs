using Gearvn.Core.DTOs.Showroom;

namespace Gearvn.Core.Interfaces;

public sealed record BookingOperationResult<T>(
    bool Succeeded,
    int StatusCode,
    T? Data,
    string? ErrorMessage,
    List<string>? SuggestedSlots = null)
{
    public static BookingOperationResult<T> Success(int statusCode, T data) =>
        new(true, statusCode, data, null, null);

    public static BookingOperationResult<T> Failure(int statusCode, string errorMessage, List<string>? suggestedSlots = null) =>
        new(false, statusCode, default, errorMessage, suggestedSlots);
}

public interface IBookingService
{
    Task<List<ShowroomDto>> GetShowroomsAsync(CancellationToken ct = default);
    Task<StationAvailabilityResponse?> GetAvailabilityAsync(Guid stationId, DateOnly date, Guid? showroomId = null, CancellationToken ct = default);
    Task<BookingOperationResult<BookingDto>> CreateBookingAsync(Guid? userId, CreateBookingRequest request, CancellationToken ct = default);
    Task<BookingOperationResult<BookingDto>> GetBookingByCodeAsync(string bookingCode, Guid? userId, string? userRole, string? guestPhone, string? guestEmail, CancellationToken ct = default);
    Task<List<BookingDto>> GetMyBookingsAsync(Guid userId, CancellationToken ct = default);
    Task<BookingOperationResult<BookingDto>> RescheduleBookingAsync(string bookingCode, Guid? userId, string? userRole, RescheduleBookingRequest request, CancellationToken ct = default);
    Task<BookingOperationResult<BookingDto>> CancelBookingAsync(string bookingCode, Guid? userId, string? userRole, CancelBookingRequest? request, CancellationToken ct = default);
}
