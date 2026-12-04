using Gearvn.Core.DTOs.Customizer;

namespace Gearvn.Core.Interfaces;

public interface ICustomizerService
{
    Task<CustomizerCatalogDto?> GetCatalogByProductSlugAsync(string productSlug, CancellationToken ct = default);
    Task<CommerceResult<CalculatePriceResponse>> CalculatePriceAsync(CalculatePriceRequest request, CancellationToken ct = default);
    Task<CommerceResult<SavedConfigurationDto>> SaveConfigurationAsync(Guid? userId, SaveConfigurationRequest request, CancellationToken ct = default);
    Task<SavedConfigurationDto?> GetConfigurationByShareCodeAsync(string shareCode, CancellationToken ct = default);
    Task<List<SavedConfigurationDto>> GetMyConfigurationsAsync(Guid userId, CancellationToken ct = default);
}
