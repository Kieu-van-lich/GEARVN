using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Gearvn.Core.DTOs.Auth;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;

    public AuthController(IAuthService authService)
    {
        _authService = authService;
    }

    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request, CancellationToken ct)
    {
        var result = await _authService.RegisterAsync(request, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return CreatedAtAction(nameof(Me), null, result.Data);
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken ct)
    {
        var result = await _authService.LoginAsync(request, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return Ok(result.Data);
    }

    [HttpPost("google")]
    [AllowAnonymous]
    public async Task<IActionResult> Google([FromBody] GoogleLoginRequest request, CancellationToken ct)
    {
        var result = await _authService.GoogleLoginAsync(request, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return Ok(result.Data);
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> Me(CancellationToken ct)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var profile = await _authService.GetProfileAsync(userId, ct);
        if (profile is null)
        {
            return Unauthorized(new { error = "Không tìm thấy tài khoản." });
        }

        return Ok(profile);
    }

    [HttpGet("addresses")]
    [Authorize]
    public async Task<IActionResult> GetAddresses(CancellationToken ct)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var addresses = await _authService.GetAddressesAsync(userId, ct);
        return Ok(addresses);
    }

    [HttpPost("addresses")]
    [Authorize]
    public async Task<IActionResult> CreateAddress([FromBody] CreateAddressRequest request, CancellationToken ct)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var created = await _authService.CreateAddressAsync(userId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPut("addresses/{id:guid}")]
    [Authorize]
    public async Task<IActionResult> UpdateAddress(Guid id, [FromBody] UpdateAddressRequest request, CancellationToken ct)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var updated = await _authService.UpdateAddressAsync(userId, id, request, ct);
        if (updated is null)
        {
            return NotFound(new { error = "Không tìm thấy địa chỉ." });
        }

        return Ok(updated);
    }

    [HttpDelete("addresses/{id:guid}")]
    [Authorize]
    public async Task<IActionResult> DeleteAddress(Guid id, CancellationToken ct)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var deleted = await _authService.DeleteAddressAsync(userId, id, ct);
        if (!deleted)
        {
            return NotFound(new { error = "Không tìm thấy địa chỉ." });
        }

        return NoContent();
    }

    private bool TryGetCurrentUserId(out Guid userId)
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out userId);
    }
}
