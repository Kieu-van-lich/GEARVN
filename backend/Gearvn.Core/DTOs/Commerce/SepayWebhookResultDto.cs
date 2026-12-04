namespace Gearvn.Core.DTOs.Commerce;

public class SepayWebhookResultDto
{
    public bool Success { get; set; }
    public string Status { get; set; } = string.Empty;
    public bool AlreadyProcessed { get; set; }
    public string? OrderCode { get; set; }
    public string? Message { get; set; }
}
