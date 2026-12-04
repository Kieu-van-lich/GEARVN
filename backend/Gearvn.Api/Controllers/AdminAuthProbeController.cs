using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Gearvn.Core.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/admin")]
public class AdminAuthProbeController : ControllerBase
{
    [HttpGet("ping")]
    [Authorize(Roles = $"{RoleNames.Admin},{RoleNames.Staff}")]
    public IActionResult Ping()
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub)
            ?? string.Empty;
        var role = User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;

        return Ok(new
        {
            status = "ok",
            role,
            userId
        });
    }
}
