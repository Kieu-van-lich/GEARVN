using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Gearvn.Core.Constants;
using Gearvn.Infrastructure.Data;
using Gearvn.Infrastructure.Services.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Api.Controllers;

public class MfaCodeRequest
{
    public string TotpCode { get; set; } = string.Empty;
}

[ApiController]
[Route("api/auth/mfa")]
[Authorize(Roles = $"{RoleNames.Admin},{RoleNames.Staff}")]
public class AdminMfaController : ControllerBase
{
    private readonly AppDbContext _db;

    public AdminMfaController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet("status")]
    public async Task<IActionResult> Status(CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null) return NotFound();
        return Ok(new { mfaEnabled = user.MfaEnabled });
    }

    [HttpPost("setup")]
    public async Task<IActionResult> Setup(CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null) return NotFound();

        var secret = TotpHelper.GenerateBase32Secret();
        user.MfaSecretKey = secret;
        user.MfaEnabled = false;
        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            secretKey = secret,
            otpAuthUri = TotpHelper.BuildOtpAuthUri("GEARVN Atelier", user.Email, secret)
        });
    }

    [HttpPost("enable")]
    public async Task<IActionResult> Enable([FromBody] MfaCodeRequest request, CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null || string.IsNullOrWhiteSpace(user.MfaSecretKey))
        {
            return BadRequest(new { error = "Vui lòng gọi /setup trước khi kích hoạt MFA.", errorCode = "MFA_NOT_INITIALIZED" });
        }

        if (!TotpHelper.VerifyCode(user.MfaSecretKey, request?.TotpCode))
        {
            return BadRequest(new { error = "Mã TOTP 6 số không hợp lệ.", errorCode = "MFA_INVALID_CODE" });
        }

        var recoveryCodes = TotpHelper.GenerateRecoveryCodes(6);
        var hashedCodes = recoveryCodes
            .Select(c => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(c.Trim().ToUpperInvariant()))))
            .ToList();

        user.MfaEnabled = true;
        user.MfaRecoveryCodesJson = JsonSerializer.Serialize(hashedCodes);
        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            mfaEnabled = true,
            recoveryCodes
        });
    }

    [HttpPost("disable")]
    public async Task<IActionResult> Disable([FromBody] MfaCodeRequest request, CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null) return NotFound();

        if (user.MfaEnabled && !string.IsNullOrWhiteSpace(user.MfaSecretKey) && !TotpHelper.VerifyCode(user.MfaSecretKey, request?.TotpCode))
        {
            return BadRequest(new { error = "Mã TOTP không hợp lệ.", errorCode = "MFA_INVALID_CODE" });
        }

        user.MfaEnabled = false;
        user.MfaSecretKey = null;
        user.MfaRecoveryCodesJson = null;
        await _db.SaveChangesAsync(ct);

        return Ok(new { mfaEnabled = false });
    }

    private bool TryGetUserId(out Guid userId)
    {
        var raw = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(raw, out userId);
    }
}
