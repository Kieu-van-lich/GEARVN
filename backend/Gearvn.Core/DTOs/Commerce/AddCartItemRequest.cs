using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Commerce;

public class AddCartItemRequest
{
    public Guid? VariantId { get; set; }
    public Guid? SavedConfigId { get; set; }
    public string? ShareCode { get; set; }

    [Range(1, 99, ErrorMessage = "Số lượng phải từ 1 đến 99.")]
    public int Quantity { get; set; } = 1;
}

public class MergeCartRequest
{
    public string? SessionToken { get; set; }
}
