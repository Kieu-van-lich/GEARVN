using Gearvn.Core.DTOs.Commerce;

namespace Gearvn.Core.Interfaces;

public interface IOrderService
{
    Task<CommerceResult<OrderDto>> CreateOrderAsync(Guid? userId, string? headerSessionToken, CreateOrderRequest request, CancellationToken ct = default);
    Task<CommerceResult<OrderDto>> GetOrderByCodeAsync(string orderCode, Guid? userId, string? userRole, string? guestEmail, CancellationToken ct = default);
    Task<OrderPaymentStatusDto?> GetPaymentStatusAsync(string orderCode, CancellationToken ct = default);
    Task<List<OrderDto>> GetMyOrdersAsync(Guid userId, CancellationToken ct = default);
}
