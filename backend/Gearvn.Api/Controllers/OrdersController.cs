using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    private const string CartSessionHeader = "X-Cart-Session";
    private readonly IOrderService _orderService;

    public OrdersController(IOrderService orderService)
    {
        _orderService = orderService;
    }

    [HttpPost]
    [AllowAnonymous]
    [ProducesResponseType(typeof(OrderDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateOrder([FromBody] CreateOrderRequest request, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var headerSession = Request.Headers.TryGetValue(CartSessionHeader, out var values)
            ? values.FirstOrDefault()
            : null;

        var result = await _orderService.CreateOrderAsync(userId, headerSession, request, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return CreatedAtAction(nameof(GetOrderByCode), new { orderCode = result.Data!.OrderCode }, result.Data);
    }

    [HttpGet("my")]
    [Authorize]
    [ProducesResponseType(typeof(List<OrderDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMyOrders(CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        if (!userId.HasValue)
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var orders = await _orderService.GetMyOrdersAsync(userId.Value, ct);
        return Ok(orders);
    }

    [HttpGet("{orderCode}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(OrderDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetOrderByCode(
        string orderCode,
        [FromQuery] string? guestEmail,
        CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var role = User.FindFirstValue(ClaimTypes.Role);

        var result = await _orderService.GetOrderByCodeAsync(orderCode, userId, role, guestEmail, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return Ok(result.Data);
    }

    [HttpGet("{orderCode}/payment-status")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(OrderPaymentStatusDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetPaymentStatus(string orderCode, CancellationToken ct)
    {
        var status = await _orderService.GetPaymentStatusAsync(orderCode, ct);
        if (status is null)
        {
            return NotFound(new { error = "Không tìm thấy đơn hàng." });
        }

        return Ok(status);
    }

    private Guid? GetCurrentUserIdOrNull()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var userId) ? userId : null;
    }
}
