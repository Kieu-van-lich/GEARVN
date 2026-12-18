using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Gearvn.Core.DTOs.Auth;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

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
        var result = await _authService.RegisterAsync(request, BuildSessionContext(), ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage, errorCode = result.ErrorCode });
        }

        return CreatedAtAction(nameof(Me), null, result.Data);
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken ct)
    {
        var result = await _authService.LoginAsync(request, BuildSessionContext(), ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage, errorCode = result.ErrorCode });
        }

        return Ok(result.Data);
    }

    [HttpPost("google")]
    [AllowAnonymous]
    public async Task<IActionResult> Google([FromBody] GoogleLoginRequest request, CancellationToken ct)
    {
        var result = await _authService.GoogleLoginAsync(request, BuildSessionContext(), ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage, errorCode = result.ErrorCode });
        }

        return Ok(result.Data);
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    public async Task<IActionResult> Refresh([FromBody] RefreshTokenRequest request, CancellationToken ct)
    {
        var result = await _authService.RefreshTokenAsync(request?.RefreshToken ?? string.Empty, BuildSessionContext(), ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage, errorCode = result.ErrorCode });
        }

        return Ok(result.Data);
    }

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<IActionResult> Logout([FromBody] RefreshTokenRequest? request, CancellationToken ct)
    {
        TryGetCurrentUserId(out var userId);
        await _authService.LogoutAsync(request?.RefreshToken, userId == Guid.Empty ? null : userId, ct);
        return Ok(new { message = "Đăng xuất thành công." });
    }

    [HttpPost("logout-all")]
    [Authorize]
    public async Task<IActionResult> LogoutAll(CancellationToken ct)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        await _authService.LogoutAllSessionsAsync(userId, ct);
        return Ok(new { message = "Đã đăng xuất khỏi tất cả thiết bị." });
    }

    [HttpGet("sessions")]
    [Authorize]
    public async Task<IActionResult> GetSessions(CancellationToken ct)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var currentRefresh = Request.Headers.TryGetValue("X-Refresh-Token", out var vals) ? vals.FirstOrDefault() : null;
        var sessions = await _authService.GetSessionsAsync(userId, currentRefresh, ct);
        return Ok(sessions);
    }

    [HttpDelete("sessions/{id:guid}")]
    [Authorize]
    public async Task<IActionResult> RevokeSession(Guid id, CancellationToken ct)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var revoked = await _authService.RevokeSessionAsync(userId, id, ct);
        if (!revoked)
        {
            return NotFound(new { error = "Không tìm thấy phiên đăng nhập." });
        }

        return NoContent();
    }

    [HttpPost("forgot-password")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-sensitive")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest request, CancellationToken ct)
    {
        var result = await _authService.ForgotPasswordAsync(request?.Email ?? string.Empty, ct);
        return Ok(new { message = result.Data });
    }

    [HttpPost("reset-password")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-sensitive")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest request, CancellationToken ct)
    {
        var result = await _authService.ResetPasswordAsync(request?.Token ?? string.Empty, request?.NewPassword ?? string.Empty, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage, errorCode = result.ErrorCode });
        }

        return Ok(new { message = result.Data });
    }

    [HttpPost("verify-email")]
    [AllowAnonymous]
    public async Task<IActionResult> VerifyEmail([FromBody] VerifyEmailRequest request, CancellationToken ct)
    {
        var result = await _authService.VerifyEmailAsync(request?.Token ?? string.Empty, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage, errorCode = result.ErrorCode });
        }

        return Ok(new { message = result.Data });
    }

    [HttpPost("resend-verification")]
    [Authorize]
    [EnableRateLimiting("auth-sensitive")]
    public async Task<IActionResult> ResendVerification(CancellationToken ct)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var result = await _authService.ResendVerificationEmailAsync(userId, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage, errorCode = result.ErrorCode });
        }

        return Ok(new { message = result.Data });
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

        var result = await _authService.CreateAddressAsync(userId, request, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new
            {
                error = result.ErrorMessage,
                errorCode = result.ErrorCode,
                fieldErrors = result.FieldErrors
            });
        }

        return StatusCode(StatusCodes.Status201Created, result.Data);
    }

    [HttpPut("addresses/{id:guid}")]
    [Authorize]
    public async Task<IActionResult> UpdateAddress(Guid id, [FromBody] UpdateAddressRequest request, CancellationToken ct)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var result = await _authService.UpdateAddressAsync(userId, id, request, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new
            {
                error = result.ErrorMessage,
                errorCode = result.ErrorCode,
                fieldErrors = result.FieldErrors
            });
        }

        return Ok(result.Data);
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

    private ClientSessionContext BuildSessionContext()
    {
        var ua = Request.Headers.UserAgent.ToString();
        var browser = ua.Contains("Edg/", StringComparison.OrdinalIgnoreCase) ? "Edge"
            : ua.Contains("Chrome/", StringComparison.OrdinalIgnoreCase) ? "Chrome"
            : ua.Contains("Firefox/", StringComparison.OrdinalIgnoreCase) ? "Firefox"
            : ua.Contains("Safari/", StringComparison.OrdinalIgnoreCase) ? "Safari"
            : "Trình duyệt Web";

        var device = ua.Contains("Mobile", StringComparison.OrdinalIgnoreCase) || ua.Contains("Android", StringComparison.OrdinalIgnoreCase) || ua.Contains("iPhone", StringComparison.OrdinalIgnoreCase)
            ? "Thiết bị di động"
            : ua.Contains("Windows", StringComparison.OrdinalIgnoreCase) ? "Windows PC"
            : ua.Contains("Mac", StringComparison.OrdinalIgnoreCase) ? "Mac"
            : "Máy tính";

        return new ClientSessionContext(
            DeviceName: device,
            Browser: browser,
            IpAddress: HttpContext.Connection.RemoteIpAddress?.ToString());
    }

    private bool TryGetCurrentUserId(out Guid userId)
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out userId);
    }
}
