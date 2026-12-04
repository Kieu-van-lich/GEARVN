using System.Text;
using System.Text.Json;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/payments")]
public class PaymentsController : ControllerBase
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly ISepayPaymentService _sepayPaymentService;

    public PaymentsController(ISepayPaymentService sepayPaymentService)
    {
        _sepayPaymentService = sepayPaymentService;
    }

    [HttpPost("sepay-webhook")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(SepayWebhookResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> HandleSepayWebhook(CancellationToken ct)
    {
        using var reader = new StreamReader(Request.Body, Encoding.UTF8);
        var rawBody = await reader.ReadToEndAsync(ct);

        SepayWebhookPayload? payload;
        try
        {
            payload = JsonSerializer.Deserialize<SepayWebhookPayload>(rawBody, JsonOptions);
        }
        catch (JsonException)
        {
            return BadRequest(new { error = "Payload webhook SePay không hợp lệ." });
        }

        if (payload is null)
        {
            return BadRequest(new { error = "Payload webhook SePay rỗng." });
        }

        var authHeader = Request.Headers.Authorization.ToString();
        var result = await _sepayPaymentService.ProcessWebhookAsync(authHeader, payload, rawBody, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return Ok(result.Data);
    }
}
