using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/vouchers")]
public class VouchersController : ControllerBase
{
    private readonly IVoucherService _voucherService;

    public VouchersController(IVoucherService voucherService)
    {
        _voucherService = voucherService;
    }

    [HttpPost("validate")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(VoucherValidationDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<VoucherValidationDto>> Validate(
        [FromBody] ValidateVoucherRequest request,
        CancellationToken ct)
    {
        var result = await _voucherService.ValidateAsync(request, ct);
        return Ok(result);
    }

    [HttpPost("available")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(List<AvailableVoucherDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<List<AvailableVoucherDto>>> GetAvailable(
        [FromBody] AvailableVouchersRequest? request,
        CancellationToken ct)
    {
        Guid? userId = null;
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        if (Guid.TryParse(raw, out var parsed))
        {
            userId = parsed;
        }

        var list = await _voucherService.GetAvailableVouchersAsync(userId, request ?? new AvailableVouchersRequest(), ct);
        return Ok(list);
    }
}
