using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    private const string CartSessionHeader = "X-Cart-Session";
    private const string IdempotencyKeyHeader = "Idempotency-Key";
    private const string TrackingTokenHeader = "X-Order-Tracking-Token";
    private readonly IOrderService _orderService;

    public OrdersController(IOrderService orderService)
    {
        _orderService = orderService;
    }

    [HttpPost("quote")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(OrderQuoteDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> QuoteOrder([FromBody] OrderQuoteRequest request, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var headerSession = Request.Headers.TryGetValue(CartSessionHeader, out var values)
            ? values.FirstOrDefault()
            : null;

        var result = await _orderService.GetQuoteAsync(userId, headerSession, request ?? new OrderQuoteRequest(), ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new
            {
                error = result.ErrorMessage,
                errorCode = result.ErrorCode
            });
        }

        return Ok(result.Data);
    }

    [HttpPost]
    [AllowAnonymous]
    [ProducesResponseType(typeof(OrderDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(OrderDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> CreateOrder([FromBody] CreateOrderRequest request, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var headerSession = Request.Headers.TryGetValue(CartSessionHeader, out var values)
            ? values.FirstOrDefault()
            : null;
        var idempotencyKey = Request.Headers.TryGetValue(IdempotencyKeyHeader, out var idemValues)
            ? idemValues.FirstOrDefault()?.Trim()
            : null;

        if (!string.IsNullOrEmpty(idempotencyKey) && idempotencyKey.Length > 128)
        {
            return BadRequest(new
            {
                error = "Idempotency-Key không được vượt quá 128 ký tự.",
                errorCode = "INVALID_IDEMPOTENCY_KEY"
            });
        }

        var result = await _orderService.CreateOrderAsync(userId, headerSession, request, idempotencyKey, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new
            {
                error = result.ErrorMessage,
                errorCode = result.ErrorCode,
                fieldErrors = result.FieldErrors
            });
        }

        if (result.StatusCode == StatusCodes.Status200OK)
        {
            return Ok(result.Data);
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
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ.", errorCode = "UNAUTHORIZED" });
        }

        var orders = await _orderService.GetMyOrdersAsync(userId.Value, ct);
        return Ok(orders);
    }

    [HttpPost("{orderCode}/tracking-token")]
    [AllowAnonymous]
    [EnableRateLimiting("order-tracking")]
    [ProducesResponseType(typeof(TrackingTokenResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> IssueTrackingToken(
        string orderCode,
        [FromBody] IssueTrackingTokenRequest request,
        CancellationToken ct)
    {
        var result = await _orderService.IssueGuestTrackingTokenAsync(orderCode, request?.Email ?? string.Empty, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new
            {
                error = result.ErrorMessage,
                errorCode = result.ErrorCode
            });
        }

        return Ok(result.Data);
    }

    [HttpGet("{orderCode}")]
    [AllowAnonymous]
    [EnableRateLimiting("order-tracking")]
    [ProducesResponseType(typeof(OrderDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetOrderByCode(string orderCode, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var role = User.FindFirstValue(ClaimTypes.Role);
        var trackingToken = Request.Headers.TryGetValue(TrackingTokenHeader, out var tokValues)
            ? tokValues.FirstOrDefault()?.Trim()
            : null;

        var result = await _orderService.GetOrderByCodeAsync(orderCode, userId, role, trackingToken, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new
            {
                error = result.ErrorMessage,
                errorCode = result.ErrorCode
            });
        }

        return Ok(result.Data);
    }

    [HttpGet("{orderCode}/payment-status")]
    [AllowAnonymous]
    [EnableRateLimiting("payment-polling")]
    [ProducesResponseType(typeof(OrderPaymentStatusDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetPaymentStatus(string orderCode, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var role = User.FindFirstValue(ClaimTypes.Role);
        var trackingToken = Request.Headers.TryGetValue(TrackingTokenHeader, out var tokValues)
            ? tokValues.FirstOrDefault()?.Trim()
            : null;

        var result = await _orderService.GetPaymentStatusAuthorizedAsync(orderCode, userId, role, trackingToken, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new
            {
                error = result.ErrorMessage,
                errorCode = result.ErrorCode
            });
        }

        return Ok(result.Data);
    }

    [HttpPost("{orderCode}/cancel")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(OrderDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> CancelOrder(
        string orderCode,
        [FromBody] CancelOrderRequest? request,
        CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var role = User.FindFirstValue(ClaimTypes.Role);
        var trackingToken = Request.Headers.TryGetValue(TrackingTokenHeader, out var tokValues)
            ? tokValues.FirstOrDefault()?.Trim()
            : null;

        var result = await _orderService.CancelOrderByCustomerAsync(orderCode, userId, role, trackingToken, request?.Reason, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new
            {
                error = result.ErrorMessage,
                errorCode = result.ErrorCode
            });
        }

        return Ok(result.Data);
    }

    [HttpPost("{orderCode}/reorder")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ReorderResultDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Reorder(string orderCode, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var role = User.FindFirstValue(ClaimTypes.Role);
        var headerSession = Request.Headers.TryGetValue(CartSessionHeader, out var values)
            ? values.FirstOrDefault()
            : null;
        var trackingToken = Request.Headers.TryGetValue(TrackingTokenHeader, out var tokValues)
            ? tokValues.FirstOrDefault()?.Trim()
            : null;

        var result = await _orderService.ReorderAsync(orderCode, userId, role, headerSession, trackingToken, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new
            {
                error = result.ErrorMessage,
                errorCode = result.ErrorCode
            });
        }

        return Ok(result.Data);
    }

    private Guid? GetCurrentUserIdOrNull()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var userId) ? userId : null;
    }
}
