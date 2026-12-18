namespace Gearvn.Core.DTOs.Common;

public class ApiErrorResponse
{
    public string Error { get; set; } = string.Empty;
    public string ErrorCode { get; set; } = "INTERNAL_SERVER_ERROR";
    public string? CorrelationId { get; set; }
    public Dictionary<string, string>? FieldErrors { get; set; }
}
