using Gearvn.Core.DTOs.Commerce;

namespace Gearvn.Core.Interfaces;

public interface ISepayPaymentService
{
    Task<CommerceResult<SepayWebhookResultDto>> ProcessWebhookAsync(
        string? authorizationHeader,
        SepayWebhookPayload payload,
        string rawPayloadJson,
        CancellationToken ct = default);

    Task<CommerceResult<SepayWebhookResultDto>> SimulateSandboxPaymentAsync(
        string orderCode,
        CancellationToken ct = default);
}
