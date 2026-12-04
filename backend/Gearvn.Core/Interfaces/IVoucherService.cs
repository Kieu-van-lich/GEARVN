using Gearvn.Core.DTOs.Commerce;

namespace Gearvn.Core.Interfaces;

public interface IVoucherService
{
    Task<VoucherValidationDto> ValidateAsync(ValidateVoucherRequest request, CancellationToken ct = default);
}
