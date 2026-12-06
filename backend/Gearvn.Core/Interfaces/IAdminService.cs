using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.DTOs.Showroom;

namespace Gearvn.Core.Interfaces;

public interface IAdminAnalyticsService
{
    Task<AdminAnalyticsOverviewDto> GetOverviewAsync(int lowStockThreshold = 5, CancellationToken ct = default);
}

public interface IAdminCatalogService
{
    Task<List<AdminCategoryDto>> GetCategoriesAsync(CancellationToken ct = default);
    Task<CommerceResult<AdminCategoryDto>> CreateCategoryAsync(CreateAdminCategoryRequest request, CancellationToken ct = default);
    Task<CommerceResult<AdminCategoryDto>> UpdateCategoryAsync(Guid categoryId, UpdateAdminCategoryRequest request, CancellationToken ct = default);
    Task<CommerceResult<bool>> DeactivateCategoryAsync(Guid categoryId, CancellationToken ct = default);

    Task<PagedResult<AdminProductSummaryDto>> GetProductsAsync(AdminProductListQuery query, CancellationToken ct = default);
    Task<CommerceResult<AdminProductSummaryDto>> CreateProductAsync(CreateAdminProductRequest request, CancellationToken ct = default);
    Task<CommerceResult<AdminProductSummaryDto>> UpdateProductAsync(Guid productId, UpdateAdminProductRequest request, CancellationToken ct = default);
    Task<CommerceResult<bool>> DeleteProductPermanentlyAsync(Guid productId, CancellationToken ct = default);

    Task<CommerceResult<AdminVariantDto>> CreateVariantAsync(Guid productId, CreateAdminVariantRequest request, CancellationToken ct = default);
    Task<CommerceResult<AdminVariantDto>> UpdateVariantAsync(Guid variantId, UpdateAdminVariantRequest request, CancellationToken ct = default);
    Task<CommerceResult<bool>> DeactivateVariantAsync(Guid variantId, CancellationToken ct = default);

    Task<List<AdminCustomComponentDto>> GetCustomComponentsAsync(string? productSlug = null, CancellationToken ct = default);
    Task<CommerceResult<AdminCustomComponentDto>> CreateCustomComponentAsync(CreateAdminCustomComponentRequest request, CancellationToken ct = default);
    Task<CommerceResult<AdminCustomComponentDto>> UpdateCustomComponentAsync(Guid componentId, UpdateAdminCustomComponentRequest request, CancellationToken ct = default);
    Task<CommerceResult<bool>> DeactivateCustomComponentAsync(Guid componentId, CancellationToken ct = default);
}

public interface IAdminOrderService
{
    Task<PagedResult<AdminOrderDetailDto>> GetOrdersAsync(AdminOrderListQuery query, CancellationToken ct = default);
    Task<AdminOrderDetailDto?> GetOrderByIdAsync(Guid orderId, CancellationToken ct = default);
    Task<CommerceResult<AdminOrderDetailDto>> UpdateOrderStatusAsync(Guid orderId, UpdateOrderStatusRequest request, string changedBy, CancellationToken ct = default);
}

public interface IAdminBookingService
{
    Task<PagedResult<BookingDto>> GetBookingsAsync(AdminBookingListQuery query, CancellationToken ct = default);
    Task<CommerceResult<BookingDto>> UpdateBookingStatusAsync(Guid bookingId, UpdateBookingStatusRequest request, CancellationToken ct = default);
    Task<CommerceResult<BookingDto>> CheckInQrAsync(CheckInQrRequest request, CancellationToken ct = default);
    Task<CommerceResult<BookingItemDto>> UpdateBookingItemPreparedAsync(Guid bookingId, Guid itemId, UpdateBookingItemPreparedRequest request, CancellationToken ct = default);
    Task<CommerceResult<BlockedSlotDto>> BlockSlotAsync(Guid stationId, CreateBlockedSlotRequest request, CancellationToken ct = default);
    Task<CommerceResult<bool>> UnblockSlotAsync(Guid blockedSlotId, CancellationToken ct = default);
}
