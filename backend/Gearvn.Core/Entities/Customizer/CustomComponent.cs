namespace Gearvn.Core.Entities;

public class CustomComponent
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid GroupId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public long PriceDelta { get; set; }
    public int StockQty { get; set; }
    public string? SwatchHex { get; set; }
    public string? PbrMaterialJson { get; set; }
    public string? SoundProfile { get; set; }
    public string? CompatibilityRulesJson { get; set; }
    public bool IsActive { get; set; } = true;

    public CustomComponentGroup Group { get; set; } = null!;
}
