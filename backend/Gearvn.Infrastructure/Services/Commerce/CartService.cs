using System.Text.Json;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Commerce;

public class CartService : ICartService
{
    private const string ActiveStatus = "ACTIVE";
    private static readonly SemaphoreSlim MergeLock = new(1, 1);
    private readonly AppDbContext _db;

    public CartService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<CartDto> GetCartAsync(Guid? userId, string? sessionToken, CancellationToken ct = default)
    {
        var cart = await LoadCartAsync(userId, sessionToken, asNoTracking: true, ct);
        if (cart is null)
        {
            return new CartDto
            {
                SessionToken = userId.HasValue ? null : sessionToken?.Trim(),
                Items = [],
                TotalQuantity = 0,
                Subtotal = 0,
                UpdatedAt = DateTime.UtcNow
            };
        }

        return await MapToCartDtoAsync(cart, ct);
    }

    public async Task<CommerceResult<CartDto>> AddItemAsync(
        Guid? userId,
        string? sessionToken,
        AddCartItemRequest request,
        CancellationToken ct = default)
    {
        var normalizedSession = sessionToken?.Trim();
        if (!userId.HasValue && string.IsNullOrWhiteSpace(normalizedSession))
        {
            return CommerceResult<CartDto>.Failure(400, "Thiếu thông tin người dùng hoặc X-Cart-Session.");
        }

        if (request.Quantity <= 0)
        {
            return CommerceResult<CartDto>.Failure(400, "Số lượng phải lớn hơn 0.");
        }

        var hasVariant = request.VariantId.HasValue;
        var hasCustom = request.SavedConfigId.HasValue || !string.IsNullOrWhiteSpace(request.ShareCode);
        if (hasVariant == hasCustom)
        {
            return CommerceResult<CartDto>.Failure(400, "Vui lòng chọn variantId hoặc savedConfigId/shareCode hợp lệ.");
        }

        var cart = await LoadCartAsync(userId, normalizedSession, asNoTracking: false, ct);
        if (cart is null)
        {
            cart = new Cart
            {
                UserId = userId,
                SessionToken = userId.HasValue ? null : normalizedSession,
                UpdatedAt = DateTime.UtcNow
            };
            _db.Carts.Add(cart);
        }

        if (hasVariant)
        {
            var variant = await _db.ProductVariants
                .Include(v => v.Product)
                .FirstOrDefaultAsync(v => v.Id == request.VariantId!.Value, ct);

            if (variant is null || !variant.IsActive || variant.Product.Status != ActiveStatus)
            {
                return CommerceResult<CartDto>.Failure(404, "Không tìm thấy biến thể sản phẩm đang mở bán.");
            }

            var existingItem = cart.Items.FirstOrDefault(i => i.VariantId == variant.Id && i.SavedConfigId == null);
            var newQuantity = (existingItem?.Quantity ?? 0) + request.Quantity;
            if (newQuantity > variant.StockQty)
            {
                return CommerceResult<CartDto>.Failure(409, $"Sản phẩm {variant.Product.Name} ({variant.Name}) chỉ còn {variant.StockQty} sản phẩm trong kho.");
            }

            if (existingItem is not null)
            {
                existingItem.Quantity = newQuantity;
                existingItem.UnitPriceSnapshot ??= variant.PriceOverride ?? variant.Product.BasePrice;
            }
            else
            {
                _db.CartItems.Add(new CartItem
                {
                    CartId = cart.Id,
                    ProductId = variant.ProductId,
                    VariantId = variant.Id,
                    UnitPriceSnapshot = variant.PriceOverride ?? variant.Product.BasePrice,
                    Quantity = request.Quantity,
                    CreatedAt = DateTime.UtcNow
                });
            }
        }
        else
        {
            var shareCode = request.ShareCode?.Trim();
            var savedConfig = await _db.SavedConfigurations
                .Include(s => s.Product)
                .FirstOrDefaultAsync(s =>
                    (request.SavedConfigId.HasValue && s.Id == request.SavedConfigId.Value) ||
                    (!string.IsNullOrWhiteSpace(shareCode) && s.ShareCode.ToLower() == shareCode.ToLower()), ct);

            if (savedConfig is null || savedConfig.Product.Status != ActiveStatus)
            {
                return CommerceResult<CartDto>.Failure(404, "Không tìm thấy cấu hình Custom 3D hợp lệ.");
            }

            var existingItem = cart.Items.FirstOrDefault(i => i.SavedConfigId == savedConfig.Id);
            var newQuantity = (existingItem?.Quantity ?? 0) + request.Quantity;

            var stockLimit = await ResolveCustomBuildStockAsync(savedConfig.SelectedComponentsJson, ct);
            if (newQuantity > stockLimit)
            {
                return CommerceResult<CartDto>.Failure(409, $"Linh kiện cho bản build {savedConfig.ShareCode} chỉ đủ tối đa {stockLimit} bộ.");
            }

            if (existingItem is not null)
            {
                existingItem.Quantity = newQuantity;
                existingItem.UnitPriceSnapshot ??= savedConfig.ComputedPrice;
            }
            else
            {
                _db.CartItems.Add(new CartItem
                {
                    CartId = cart.Id,
                    ProductId = savedConfig.ProductId,
                    SavedConfigId = savedConfig.Id,
                    CustomSnapshotJson = savedConfig.SelectedComponentsJson,
                    UnitPriceSnapshot = savedConfig.ComputedPrice,
                    Quantity = request.Quantity,
                    CreatedAt = DateTime.UtcNow
                });
            }
        }

        cart.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        var reloaded = await LoadCartAsync(userId, normalizedSession, asNoTracking: true, ct);
        return CommerceResult<CartDto>.Success(200, await MapToCartDtoAsync(reloaded!, ct));
    }

    public async Task<CommerceResult<CartDto>> UpdateItemAsync(
        Guid? userId,
        string? sessionToken,
        Guid itemId,
        UpdateCartItemRequest request,
        CancellationToken ct = default)
    {
        var normalizedSession = sessionToken?.Trim();
        if (!userId.HasValue && string.IsNullOrWhiteSpace(normalizedSession))
        {
            return CommerceResult<CartDto>.Failure(400, "Thiếu thông tin người dùng hoặc X-Cart-Session.");
        }

        var cart = await LoadCartAsync(userId, normalizedSession, asNoTracking: false, ct);
        var item = cart?.Items.FirstOrDefault(i => i.Id == itemId);
        if (cart is null || item is null)
        {
            return CommerceResult<CartDto>.Failure(404, "Không tìm thấy sản phẩm trong giỏ hàng.");
        }

        if (request.Quantity <= 0)
        {
            cart.Items.Remove(item);
            _db.CartItems.Remove(item);
        }
        else
        {
            if (item.VariantId.HasValue)
            {
                var stock = item.Variant?.StockQty ?? 0;
                if (item.Variant is null || !item.Variant.IsActive || item.Product.Status != ActiveStatus)
                {
                    return CommerceResult<CartDto>.Failure(409, "Biến thể sản phẩm không còn khả dụng.");
                }
                if (request.Quantity > stock)
                {
                    return CommerceResult<CartDto>.Failure(409, $"Số lượng yêu cầu vượt quá tồn kho ({stock}).");
                }
            }
            else if (item.SavedConfig is not null)
            {
                var stockLimit = await ResolveCustomBuildStockAsync(item.SavedConfig.SelectedComponentsJson, ct);
                if (request.Quantity > stockLimit)
                {
                    return CommerceResult<CartDto>.Failure(409, $"Số lượng yêu cầu vượt quá tồn kho linh kiện ({stockLimit}).");
                }
            }

            item.Quantity = request.Quantity;
        }

        cart.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        var reloaded = await LoadCartAsync(userId, normalizedSession, asNoTracking: true, ct);
        return CommerceResult<CartDto>.Success(200, await MapToCartDtoAsync(reloaded!, ct));
    }

    public async Task<CommerceResult<bool>> RemoveItemAsync(
        Guid? userId,
        string? sessionToken,
        Guid itemId,
        CancellationToken ct = default)
    {
        var normalizedSession = sessionToken?.Trim();
        if (!userId.HasValue && string.IsNullOrWhiteSpace(normalizedSession))
        {
            return CommerceResult<bool>.Failure(400, "Thiếu thông tin người dùng hoặc X-Cart-Session.");
        }

        var cart = await LoadCartAsync(userId, normalizedSession, asNoTracking: false, ct);
        var item = cart?.Items.FirstOrDefault(i => i.Id == itemId);
        if (cart is null || item is null)
        {
            return CommerceResult<bool>.Failure(404, "Không tìm thấy sản phẩm trong giỏ hàng.");
        }

        cart.Items.Remove(item);
        _db.CartItems.Remove(item);
        cart.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return CommerceResult<bool>.Success(204, true);
    }

    public async Task<CommerceResult<CartDto>> MergeCartAsync(
        Guid userId,
        string? sessionToken,
        CancellationToken ct = default)
    {
        var normalizedSession = sessionToken?.Trim();
        if (string.IsNullOrWhiteSpace(normalizedSession))
        {
            return CommerceResult<CartDto>.Success(200, await GetCartAsync(userId, null, ct));
        }

        await MergeLock.WaitAsync(ct);
        try
        {
            var guestCart = await _db.Carts
                .Include(c => c.Items)
                    .ThenInclude(i => i.Product)
                .Include(c => c.Items)
                    .ThenInclude(i => i.Variant)
                .Include(c => c.Items)
                    .ThenInclude(i => i.SavedConfig)
                .FirstOrDefaultAsync(c => c.UserId == null && c.SessionToken == normalizedSession, ct);

            if (guestCart is null)
            {
                return CommerceResult<CartDto>.Success(200, await GetCartAsync(userId, null, ct));
            }

            var userCart = await LoadCartAsync(userId, null, asNoTracking: false, ct);
            if (userCart is null)
            {
                userCart = new Cart
                {
                    UserId = userId,
                    UpdatedAt = DateTime.UtcNow
                };
                _db.Carts.Add(userCart);
            }

            var warnings = new List<string>();
            var adjustedItemKeys = new HashSet<Guid>();

            foreach (var guestItem in guestCart.Items.ToList())
            {
                var isCustom = guestItem.SavedConfigId.HasValue;
                var match = userCart.Items.FirstOrDefault(u =>
                    u.ProductId == guestItem.ProductId &&
                    u.VariantId == guestItem.VariantId &&
                    u.SavedConfigId == guestItem.SavedConfigId &&
                    (!isCustom || string.Equals(u.CustomSnapshotJson, guestItem.CustomSnapshotJson, StringComparison.Ordinal)));

                var isProductActive = guestItem.Product.Status == ActiveStatus;
                var availableStock = 0;
                if (!isCustom)
                {
                    var isVariantActive = guestItem.Variant is not null && guestItem.Variant.IsActive && isProductActive;
                    availableStock = isVariantActive ? Math.Max(0, guestItem.Variant!.StockQty) : 0;
                }
                else if (guestItem.SavedConfig is not null && isProductActive)
                {
                    availableStock = Math.Max(0, await ResolveCustomBuildStockAsync(guestItem.SavedConfig.SelectedComponentsJson, ct));
                }

                if (match is not null)
                {
                    var combinedQty = match.Quantity + guestItem.Quantity;
                    if (availableStock <= 0)
                    {
                        // Keep record intact without forcing buyable quantity 1 — marked unavailable during mapping
                        warnings.Add($"Sản phẩm '{guestItem.Product.Name}' hiện đã hết hàng hoặc ngừng kinh doanh và được đánh dấu tạm không khả dụng.");
                    }
                    else if (combinedQty > availableStock)
                    {
                        match.Quantity = availableStock;
                        adjustedItemKeys.Add(match.Id);
                        warnings.Add($"Số lượng '{guestItem.Product.Name}' đã được điều chỉnh về mức tồn kho tối đa ({availableStock}).");
                    }
                    else
                    {
                        match.Quantity = combinedQty;
                    }
                    match.UnitPriceSnapshot ??= guestItem.UnitPriceSnapshot;
                }
                else
                {
                    var targetQty = guestItem.Quantity;
                    if (availableStock <= 0)
                    {
                        warnings.Add($"Sản phẩm '{guestItem.Product.Name}' hiện đã hết hàng hoặc ngừng kinh doanh và được đánh dấu tạm không khả dụng.");
                    }
                    else if (targetQty > availableStock)
                    {
                        targetQty = availableStock;
                        warnings.Add($"Số lượng '{guestItem.Product.Name}' đã được điều chỉnh về mức tồn kho tối đa ({availableStock}).");
                    }

                    var newItem = new CartItem
                    {
                        CartId = userCart.Id,
                        ProductId = guestItem.ProductId,
                        VariantId = guestItem.VariantId,
                        SavedConfigId = guestItem.SavedConfigId,
                        CustomSnapshotJson = guestItem.CustomSnapshotJson,
                        UnitPriceSnapshot = guestItem.UnitPriceSnapshot,
                        Quantity = Math.Max(1, targetQty),
                        CreatedAt = DateTime.UtcNow
                    };
                    if (availableStock > 0 && guestItem.Quantity > availableStock)
                    {
                        adjustedItemKeys.Add(newItem.Id);
                    }
                    _db.CartItems.Add(newItem);
                }
            }

            userCart.UpdatedAt = DateTime.UtcNow;
            _db.Carts.Remove(guestCart);
            await _db.SaveChangesAsync(ct);

            var reloaded = await LoadCartAsync(userId, null, asNoTracking: true, ct);
            var dto = await MapToCartDtoAsync(reloaded!, ct);
            foreach (var warning in warnings.Distinct())
            {
                if (!dto.Warnings.Contains(warning))
                {
                    dto.Warnings.Add(warning);
                }
            }
            foreach (var itemDto in dto.Items)
            {
                if (adjustedItemKeys.Contains(itemDto.Id))
                {
                    itemDto.StockAdjusted = true;
                }
            }
            return CommerceResult<CartDto>.Success(200, dto);
        }
        finally
        {
            MergeLock.Release();
        }
    }

    private async Task<Cart?> LoadCartAsync(Guid? userId, string? sessionToken, bool asNoTracking, CancellationToken ct)
    {
        if (!userId.HasValue && string.IsNullOrWhiteSpace(sessionToken))
        {
            return null;
        }

        IQueryable<Cart> query = _db.Carts
            .Include(c => c.Items)
                .ThenInclude(i => i.Product)
                    .ThenInclude(p => p.Images)
            .Include(c => c.Items)
                .ThenInclude(i => i.Variant)
            .Include(c => c.Items)
                .ThenInclude(i => i.SavedConfig);

        if (asNoTracking)
        {
            query = query.AsNoTracking();
        }

        if (userId.HasValue)
        {
            return await query.FirstOrDefaultAsync(c => c.UserId == userId.Value, ct);
        }

        var normalizedSession = sessionToken!.Trim();
        return await query.FirstOrDefaultAsync(c => c.UserId == null && c.SessionToken == normalizedSession, ct);
    }

    private async Task<CartDto> MapToCartDtoAsync(Cart cart, CancellationToken ct)
    {
        var itemDtos = new List<CartItemDto>(cart.Items.Count);
        var warnings = new List<string>();
        var customSnapshotJsons = cart.Items
            .Where(i => i.SavedConfigId.HasValue && i.SavedConfig is not null)
            .Select(i => i.CustomSnapshotJson ?? i.SavedConfig!.SelectedComponentsJson)
            .ToList();
        var resolvedSnapshots = await CustomBuildSnapshotResolver.ResolveBatchAsync(_db, customSnapshotJsons, ct);

        foreach (var item in cart.Items.OrderBy(i => i.CreatedAt))
        {
            var productImages = item.Product.Images
                .OrderByDescending(img => img.IsPrimary)
                .ThenBy(img => img.SortOrder)
                .ToList();

            var productPrimaryUrl = productImages.FirstOrDefault()?.Url;
            var productActive = item.Product.Status == ActiveStatus;

            if (item.SavedConfigId.HasValue && item.SavedConfig is not null)
            {
                var stock = productActive
                    ? await ResolveCustomBuildStockAsync(item.SavedConfig.SelectedComponentsJson, ct)
                    : 0;
                var unitPrice = item.SavedConfig.ComputedPrice;
                var priceChanged = item.UnitPriceSnapshot.HasValue && item.UnitPriceSnapshot.Value != unitPrice;
                var isUnavailable = !productActive || stock <= 0;
                var unavailableReason = !productActive
                    ? "Sản phẩm đã ngừng kinh doanh."
                    : stock <= 0
                        ? "Một hoặc nhiều linh kiện 3D đã hết hàng."
                        : null;

                if (isUnavailable && unavailableReason is not null)
                {
                    warnings.Add($"{item.Product.Name} ({item.SavedConfig.ShareCode}): {unavailableReason}");
                }
                if (priceChanged)
                {
                    warnings.Add($"Giá bản dựng {item.SavedConfig.ShareCode} đã cập nhật từ {item.UnitPriceSnapshot!.Value:N0}₫ thành {unitPrice:N0}₫.");
                }

                var snapshotJson = item.CustomSnapshotJson ?? item.SavedConfig.SelectedComponentsJson;
                resolvedSnapshots.TryGetValue(snapshotJson ?? string.Empty, out var resolvedBuild);

                itemDtos.Add(new CartItemDto
                {
                    Id = item.Id,
                    ProductId = item.ProductId,
                    ProductName = item.Product.Name,
                    ProductSlug = item.Product.Slug,
                    ItemType = "CUSTOM_3D",
                    SavedConfigId = item.SavedConfigId,
                    ShareCode = item.SavedConfig.ShareCode,
                    SkuOrBuildCode = item.SavedConfig.ShareCode,
                    CustomSnapshotJson = snapshotJson,
                    EngravingText = resolvedBuild?.EngravingText,
                    CustomComponents = resolvedBuild?.Components ?? [],
                    PreviewImageUrl = item.SavedConfig.PreviewImageUrl ?? productPrimaryUrl,
                    UnitPrice = unitPrice,
                    PreviousUnitPrice = priceChanged ? item.UnitPriceSnapshot : null,
                    PriceChanged = priceChanged,
                    Quantity = item.Quantity,
                    LineTotal = isUnavailable ? 0 : unitPrice * item.Quantity,
                    AvailableStock = stock,
                    IsUnavailable = isUnavailable,
                    UnavailableReason = unavailableReason,
                    StockAdjusted = !isUnavailable && item.Quantity > stock
                });
            }
            else if (item.Variant is not null)
            {
                var unitPrice = item.Variant.PriceOverride ?? item.Product.BasePrice;
                var priceChanged = item.UnitPriceSnapshot.HasValue && item.UnitPriceSnapshot.Value != unitPrice;
                var variantActive = productActive && item.Variant.IsActive;
                var stock = variantActive ? Math.Max(0, item.Variant.StockQty) : 0;
                var isUnavailable = !variantActive || stock <= 0;
                var unavailableReason = !productActive
                    ? "Sản phẩm đã ngừng kinh doanh."
                    : !item.Variant.IsActive
                        ? "Biến thể này đã ngừng kinh doanh."
                        : stock <= 0
                            ? "Biến thể hiện đã hết hàng."
                            : null;

                if (isUnavailable && unavailableReason is not null)
                {
                    warnings.Add($"{item.Product.Name} ({item.Variant.Name}): {unavailableReason}");
                }
                if (priceChanged)
                {
                    warnings.Add($"Giá {item.Product.Name} ({item.Variant.Name}) đã thay đổi từ {item.UnitPriceSnapshot!.Value:N0}₫ thành {unitPrice:N0}₫.");
                }

                var variantImageUrl = productImages.FirstOrDefault(img => img.VariantId == item.VariantId)?.Url ?? productPrimaryUrl;

                itemDtos.Add(new CartItemDto
                {
                    Id = item.Id,
                    ProductId = item.ProductId,
                    ProductName = item.Product.Name,
                    ProductSlug = item.Product.Slug,
                    ItemType = "STANDARD",
                    VariantId = item.VariantId,
                    VariantName = item.Variant.Name,
                    SkuOrBuildCode = item.Variant.Sku,
                    PreviewImageUrl = variantImageUrl,
                    UnitPrice = unitPrice,
                    PreviousUnitPrice = priceChanged ? item.UnitPriceSnapshot : null,
                    PriceChanged = priceChanged,
                    Quantity = item.Quantity,
                    LineTotal = isUnavailable ? 0 : unitPrice * item.Quantity,
                    AvailableStock = stock,
                    IsUnavailable = isUnavailable,
                    UnavailableReason = unavailableReason,
                    StockAdjusted = !isUnavailable && item.Quantity > stock
                });
            }
        }

        var availableItems = itemDtos.Where(i => !i.IsUnavailable).ToList();
        return new CartDto
        {
            Id = cart.Id,
            SessionToken = cart.SessionToken,
            Items = itemDtos,
            TotalQuantity = availableItems.Sum(i => i.Quantity),
            Subtotal = availableItems.Sum(i => i.LineTotal),
            HasUnavailableItems = itemDtos.Any(i => i.IsUnavailable),
            Warnings = warnings,
            UpdatedAt = cart.UpdatedAt
        };
    }

    private async Task<int> ResolveCustomBuildStockAsync(string? selectedComponentsJson, CancellationToken ct)
    {
        var codes = ExtractComponentCodes(selectedComponentsJson);
        if (codes.Count == 0)
        {
            return 99;
        }

        var components = await _db.CustomComponents
            .AsNoTracking()
            .Where(c => codes.Contains(c.Code))
            .Select(c => new { c.IsActive, c.StockQty })
            .ToListAsync(ct);

        if (components.Count == 0)
        {
            return 99;
        }

        if (components.Any(c => !c.IsActive))
        {
            return 0;
        }

        return components.Min(c => c.StockQty);
    }

    public static List<string> ExtractComponentCodes(string? json)
    {
        var result = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrWhiteSpace(json))
        {
            return [];
        }

        try
        {
            using var doc = JsonDocument.Parse(json);
            CollectComponentStrings(doc.RootElement, result);
        }
        catch (JsonException)
        {
            return [];
        }

        return result.ToList();
    }

    private static void CollectComponentStrings(JsonElement element, HashSet<string> codes)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var prop in element.EnumerateObject())
                {
                    if (prop.Name.Equals("engravingText", StringComparison.OrdinalIgnoreCase) ||
                        prop.Name.Equals("text", StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }
                    CollectComponentStrings(prop.Value, codes);
                }
                break;

            case JsonValueKind.Array:
                foreach (var item in element.EnumerateArray())
                {
                    CollectComponentStrings(item, codes);
                }
                break;

            case JsonValueKind.String:
                var s = element.GetString()?.Trim();
                if (!string.IsNullOrWhiteSpace(s))
                {
                    codes.Add(s);
                }
                break;
        }
    }
}
