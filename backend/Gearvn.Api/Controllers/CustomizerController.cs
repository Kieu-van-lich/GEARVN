using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Gearvn.Core.DTOs.Customizer;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/customizer")]
public class CustomizerController : ControllerBase
{
    private readonly ICustomizerService _customizerService;

    public CustomizerController(ICustomizerService customizerService)
    {
        _customizerService = customizerService;
    }

    [HttpGet("{productSlug}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(CustomizerCatalogDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetCatalog(string productSlug, CancellationToken ct)
    {
        var catalog = await _customizerService.GetCatalogByProductSlugAsync(productSlug, ct);
        if (catalog is null)
        {
            return NotFound(new { error = "Không tìm thấy sản phẩm hỗ trợ Customizer 3D." });
        }

        return Ok(catalog);
    }

    [HttpPost("calculate-price")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(CalculatePriceResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CalculatePrice([FromBody] CalculatePriceRequest request, CancellationToken ct)
    {
        var result = await _customizerService.CalculatePriceAsync(request, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return Ok(result.Data);
    }

    [HttpPost("configurations")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(SavedConfigurationDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> SaveConfiguration([FromBody] SaveConfigurationRequest request, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var result = await _customizerService.SaveConfigurationAsync(userId, request, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return CreatedAtAction(
            nameof(GetConfigurationByShareCode),
            new { shareCode = result.Data!.ShareCode },
            result.Data);
    }

    [HttpGet("configurations/my")]
    [Authorize]
    [ProducesResponseType(typeof(List<SavedConfigurationDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetMyConfigurations(CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        if (!userId.HasValue)
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var configs = await _customizerService.GetMyConfigurationsAsync(userId.Value, ct);
        return Ok(configs);
    }

    [HttpGet("configurations/{shareCode}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(SavedConfigurationDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetConfigurationByShareCode(string shareCode, CancellationToken ct)
    {
        var config = await _customizerService.GetConfigurationByShareCodeAsync(shareCode, ct);
        if (config is null)
        {
            return NotFound(new { error = "Không tìm thấy cấu hình đã lưu." });
        }

        return Ok(config);
    }

    private Guid? GetCurrentUserIdOrNull()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var userId) ? userId : null;
    }
}
