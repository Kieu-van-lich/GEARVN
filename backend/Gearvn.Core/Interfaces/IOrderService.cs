using Gearvn.Core.DTOs.Commerce;

namespace Gearvn.Core.Interfaces;

public interface IOrderService
{
    Task<CommerceResult<OrderQuoteDto>> GetQuoteAsync(
        Guid? userId,
        string? headerSessionToken,
        OrderQuoteRequest request,
        CancellationToken ct = default);

    Task<CommerceResult<OrderDto>> CreateOrderAsync(
        Guid? userId,
        string? headerSessionToken,
        CreateOrderRequest request,
        string? idempotencyKey = null,
        CancellationToken ct = default);

    Task<CommerceResult<OrderDto>> GetOrderByCodeAsync(
        string orderCode,
        Guid? userId,
        string? userRole,
        string? trackingToken,
        CancellationToken ct = default);

    Task<CommerceResult<TrackingTokenResponse>> IssueGuestTrackingTokenAsync(
        string orderCode,
        string email,
        CancellationToken ct = default);

    Task<CommerceResult<OrderPaymentStatusDto>> GetPaymentStatusAuthorizedAsync(
        string orderCode,
        Guid? userId,
        string? userRole,
        string? trackingToken,
        CancellationToken ct = default);

    Task<CommerceResult<OrderDto>> CancelOrderByCustomerAsync(
        string orderCode,
        Guid? userId,
        string? userRole,
        string? trackingToken,
        string? reason,
        CancellationToken ct = default);

    Task<CommerceResult<ReorderResultDto>> ReorderAsync(
        string orderCode,
        Guid? userId,
        string? userRole,
        string? sessionToken,
        string? trackingToken,
        CancellationToken ct = default);

    Task<OrderPaymentStatusDto?> GetPaymentStatusAsync(string orderCode, CancellationToken ct = default);
    Task<List<OrderDto>> GetMyOrdersAsync(Guid userId, CancellationToken ct = default);
}
