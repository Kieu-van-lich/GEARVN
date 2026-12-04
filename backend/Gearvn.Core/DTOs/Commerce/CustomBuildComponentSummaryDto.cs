namespace Gearvn.Core.DTOs.Commerce;

public class CustomBuildComponentSummaryDto
{
    public string GroupKey { get; set; } = string.Empty;
    public string GroupLabel { get; set; } = string.Empty;
    public string ComponentCode { get; set; } = string.Empty;
    public string ComponentName { get; set; } = string.Empty;
    public long PriceDelta { get; set; }
}
