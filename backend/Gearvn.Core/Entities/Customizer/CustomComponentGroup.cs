namespace Gearvn.Core.Entities;

public class CustomComponentGroup
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid ProductId { get; set; }
    public string GroupKey { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string SelectionType { get; set; } = "SINGLE";
    public bool IsRequired { get; set; } = true;
    public int SortOrder { get; set; }

    public Product Product { get; set; } = null!;
    public ICollection<CustomComponent> Components { get; set; } = new List<CustomComponent>();
}
