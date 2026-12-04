namespace Gearvn.Core.DTOs.Customizer;

public class BomLineDto
{
    public string GroupKey { get; set; } = string.Empty;
    public string GroupLabel { get; set; } = string.Empty;
    public string ComponentCode { get; set; } = string.Empty;
    public string ComponentName { get; set; } = string.Empty;
    public long PriceDelta { get; set; }
    public int StockQty { get; set; }
    public string? SoundProfile { get; set; }
}
