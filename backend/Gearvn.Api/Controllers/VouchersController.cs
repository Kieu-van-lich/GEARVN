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
}
