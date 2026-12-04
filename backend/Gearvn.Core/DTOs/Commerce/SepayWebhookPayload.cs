using System.Text.Json;

namespace Gearvn.Core.DTOs.Commerce;

public class SepayWebhookPayload
{
    public JsonElement? Id { get; set; }
    public string? Gateway { get; set; }
    public string? TransactionDate { get; set; }
    public string? AccountNumber { get; set; }
    public string? Code { get; set; }
    public string? Content { get; set; }
    public string? TransferType { get; set; }
    public long TransferAmount { get; set; }
    public long? Accumulated { get; set; }
    public string? SubAccount { get; set; }
    public string? ReferenceCode { get; set; }
    public string? Description { get; set; }

    public string GetExternalTxId()
    {
        if (!Id.HasValue)
        {
            return string.Empty;
        }

        var element = Id.Value;
        return element.ValueKind switch
        {
            JsonValueKind.String => element.GetString()?.Trim() ?? string.Empty,
            JsonValueKind.Number => element.GetRawText(),
            JsonValueKind.Null or JsonValueKind.Undefined => string.Empty,
            _ => element.GetRawText()
        };
    }
}
