using Gearvn.Core.DTOs.Catalog;

namespace Gearvn.Core.Interfaces;

public interface ICatalogService
{
    Task<List<CategoryDto>> GetCategoriesAsync(CancellationToken ct = default);
    Task<PagedResult<ProductSummaryDto>> GetProductsAsync(ProductListQuery query, CancellationToken ct = default);
    Task<ProductDetailDto?> GetProductBySlugAsync(string slug, CancellationToken ct = default);
}
