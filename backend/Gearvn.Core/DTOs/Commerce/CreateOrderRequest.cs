using System.ComponentModel.DataAnnotations;

namespace Gearvn.Core.DTOs.Commerce;

public class CreateOrderItemRequest
{
    public Guid? VariantId { get; set; }
    public Guid? SavedConfigId { get; set; }
    public string? ShareCode { get; set; }

    [Range(1, 99, ErrorMessage = "Số lượng phải từ 1 đến 99.")]
    public int Quantity { get; set; } = 1;
}

public class CreateOrderRequest
{
    [Required(ErrorMessage = "Địa chỉ giao hàng không được để trống.")]
    public ShippingAddressDto ShippingAddress { get; set; } = null!;

    [EmailAddress(ErrorMessage = "Email không đúng định dạng.")]
    [MaxLength(255)]
    public string? GuestEmail { get; set; }

    [Required(ErrorMessage = "Phương thức thanh toán không được để trống.")]
    [MaxLength(30)]
    public string PaymentMethod { get; set; } = "COD";

    [MaxLength(50)]
    public string? VoucherCode { get; set; }

    [MaxLength(500)]
    public string? Note { get; set; }

    [MaxLength(128)]
    public string? SessionToken { get; set; }

    public long? ExpectedTotalAmount { get; set; }

    public List<CreateOrderItemRequest>? Items { get; set; }
}
