using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/cart")]
public class CartController : ControllerBase
{
    private const string CartSessionHeader = "X-Cart-Session";
    private readonly ICartService _cartService;

    public CartController(ICartService cartService)
    {
        _cartService = cartService;
    }

    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType(typeof(CartDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<CartDto>> GetCart(CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var sessionToken = GetSessionTokenHeader();
        var cart = await _cartService.GetCartAsync(userId, sessionToken, ct);
        return Ok(cart);
    }

    [HttpPost("items")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(CartDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> AddItem([FromBody] AddCartItemRequest request, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var sessionToken = GetSessionTokenHeader();
        var result = await _cartService.AddItemAsync(userId, sessionToken, request, ct);
        return ToActionResult(result);
    }

    [HttpPatch("items/{id:guid}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(CartDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateItem(Guid id, [FromBody] UpdateCartItemRequest request, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var sessionToken = GetSessionTokenHeader();
        var result = await _cartService.UpdateItemAsync(userId, sessionToken, id, request, ct);
        return ToActionResult(result);
    }

    [HttpDelete("items/{id:guid}")]
    [AllowAnonymous]
    public async Task<IActionResult> RemoveItem(Guid id, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var sessionToken = GetSessionTokenHeader();
        var result = await _cartService.RemoveItemAsync(userId, sessionToken, id, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return NoContent();
    }

    [HttpPost("merge")]
    [Authorize]
    [ProducesResponseType(typeof(CartDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> MergeCart([FromBody] MergeCartRequest? request, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        if (!userId.HasValue)
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var sessionToken = !string.IsNullOrWhiteSpace(request?.SessionToken)
            ? request.SessionToken
            : GetSessionTokenHeader();

        var result = await _cartService.MergeCartAsync(userId.Value, sessionToken, ct);
        return ToActionResult(result);
    }

    private IActionResult ToActionResult<T>(CommerceResult<T> result)
    {
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return StatusCode(result.StatusCode, result.Data);
    }

    private string? GetSessionTokenHeader() =>
        Request.Headers.TryGetValue(CartSessionHeader, out var values) ? values.FirstOrDefault() : null;

    private Guid? GetCurrentUserIdOrNull()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var userId) ? userId : null;
    }
}
