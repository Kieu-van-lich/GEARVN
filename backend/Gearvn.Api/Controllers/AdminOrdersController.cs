using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/admin/orders")]
[Authorize(Roles = $"{RoleNames.Admin},{RoleNames.Staff}")]
public class AdminOrdersController : ControllerBase
{
    private readonly IAdminOrderService _orderService;

    public AdminOrdersController(IAdminOrderService orderService)
    {
        _orderService = orderService;
    }

    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<AdminOrderDetailDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<AdminOrderDetailDto>>> GetOrders(
        [FromQuery] AdminOrderListQuery query,
        CancellationToken ct)
    {
        var result = await _orderService.GetOrdersAsync(query, ct);
        return Ok(result);
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(AdminOrderDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetOrderById(Guid id, CancellationToken ct)
    {
        var order = await _orderService.GetOrderByIdAsync(id, ct);
        if (order is null)
        {
            return NotFound(new { error = "Không tìm thấy đơn hàng." });
        }

        return Ok(order);
    }

    [HttpPatch("{id:guid}/status")]
    [ProducesResponseType(typeof(AdminOrderDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateStatus(
        Guid id,
        [FromBody] UpdateOrderStatusRequest request,
        CancellationToken ct)
    {
        var actor = User.FindFirstValue(ClaimTypes.Email)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Email)
            ?? User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? "ADMIN";

        var result = await _orderService.UpdateOrderStatusAsync(id, request, actor, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return Ok(result.Data);
    }
}
