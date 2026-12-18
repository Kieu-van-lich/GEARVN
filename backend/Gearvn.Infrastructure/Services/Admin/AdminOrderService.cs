using System.Text.Json;
using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Gearvn.Infrastructure.Services.Commerce;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Admin;

public class AdminOrderService : IAdminOrderService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly SemaphoreSlim InMemoryRestoreLock = new(1, 1);

    private static readonly Dictionary<string, HashSet<string>> AllowedTransitions = new(StringComparer.OrdinalIgnoreCase)
    {
        ["PENDING"] = new(StringComparer.OrdinalIgnoreCase) { "CONFIRMED", "CANCELLED" },
        ["CONFIRMED"] = new(StringComparer.OrdinalIgnoreCase) { "BUILDING_CUSTOM", "SHIPPING", "CANCELLED" },
        ["BUILDING_CUSTOM"] = new(StringComparer.OrdinalIgnoreCase) { "SHIPPING", "CANCELLED" },
        ["SHIPPING"] = new(StringComparer.OrdinalIgnoreCase) { "DELIVERED", "RETURNED" }
    };

    private readonly AppDbContext _db;

    public AdminOrderService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<PagedResult<AdminOrderDetailDto>> GetOrdersAsync(
        AdminOrderListQuery query,
        CancellationToken ct = default)
    {
        var page = query.Page < 1 ? 1 : query.Page;
        var pageSize = Math.Clamp(query.PageSize, 1, 50);

        var dbQuery = _db.Orders
            .AsNoTracking()
            .Include(o => o.User)
            .Include(o => o.Items)
            .Include(o => o.StatusHistories)
            .Include(o => o.PaymentTransactions)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(query.OrderStatus))
        {
            var status = query.OrderStatus.Trim().ToUpperInvariant();
            dbQuery = dbQuery.Where(o => o.OrderStatus.ToUpper() == status);
        }

        if (!string.IsNullOrWhiteSpace(query.PaymentStatus))
        {
            var pStatus = query.PaymentStatus.Trim().ToUpperInvariant();
            dbQuery = dbQuery.Where(o => o.PaymentStatus.ToUpper() == pStatus);
        }

        var orders = await dbQuery
            .OrderByDescending(o => o.CreatedAt)
            .ToListAsync(ct);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            orders = orders.Where(o =>
                o.OrderCode.Contains(search, StringComparison.OrdinalIgnoreCase) ||
                (!string.IsNullOrEmpty(o.GuestEmail) && o.GuestEmail.Contains(search, StringComparison.OrdinalIgnoreCase)) ||
                (o.User is not null && o.User.Email.Contains(search, StringComparison.OrdinalIgnoreCase)))
                .ToList();
        }

        var totalItems = orders.Count;
        var totalPages = totalItems == 0 ? 0 : (int)Math.Ceiling(totalItems / (double)pageSize);

        var pageOrders = orders
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        var items = await MapToAdminOrderDetailsAsync(pageOrders, ct);

        return new PagedResult<AdminOrderDetailDto>
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalItems = totalItems,
            TotalPages = totalPages
        };
    }

    public async Task<AdminOrderDetailDto?> GetOrderByIdAsync(Guid orderId, CancellationToken ct = default)
    {
        var order = await _db.Orders
            .AsNoTracking()
            .Include(o => o.User)
            .Include(o => o.Items)
            .Include(o => o.StatusHistories)
            .Include(o => o.PaymentTransactions)
            .FirstOrDefaultAsync(o => o.Id == orderId, ct);

        if (order is null)
        {
            return null;
        }

        var mapped = await MapToAdminOrderDetailsAsync([order], ct);
        return mapped[0];
    }

    public async Task<CommerceResult<AdminOrderDetailDto>> UpdateOrderStatusAsync(
        Guid orderId,
        UpdateOrderStatusRequest request,
        string changedBy,
        CancellationToken ct = default)
    {
        var toStatus = request.ToStatus.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(toStatus))
        {
            return CommerceResult<AdminOrderDetailDto>.Failure(400, "Trạng thái mới không được để trống.");
        }

        var isRelational = _db.Database.IsRelational();
        if (!isRelational)
        {
            await InMemoryRestoreLock.WaitAsync(ct);
        }

        try
        {
            async Task<CommerceResult<AdminOrderDetailDto>> ExecuteUpdateAsync()
            {
                await using var tx = isRelational ? await _db.Database.BeginTransactionAsync(ct) : null;

                var order = await _db.Orders
                    .Include(o => o.Items)
                    .FirstOrDefaultAsync(o => o.Id == orderId, ct);

                if (order is null)
                {
                    return CommerceResult<AdminOrderDetailDto>.Failure(404, "Không tìm thấy đơn hàng.");
                }

                var fromStatus = order.OrderStatus.ToUpperInvariant();
                if (!AllowedTransitions.TryGetValue(fromStatus, out var allowedNext) || !allowedNext.Contains(toStatus))
                {
                    var code = toStatus == "CANCELLED" ? "ORDER_NOT_CANCELLABLE" : "INVALID_ORDER_TRANSITION";
                    return CommerceResult<AdminOrderDetailDto>.Failure(
                        400,
                        $"Không thể chuyển trạng thái đơn hàng từ '{fromStatus}' sang '{toStatus}'.",
                        code);
                }

                var now = DateTime.UtcNow;
                if (toStatus is "CANCELLED" or "RETURNED")
                {
                    await RestoreInventoryAndVoucherAsync(order, isRelational, now, ct);
                }

                order.OrderStatus = toStatus;
                _db.OrderStatusHistories.Add(new OrderStatusHistory
                {
                    OrderId = order.Id,
                    FromStatus = fromStatus,
                    ToStatus = toStatus,
                    ChangedBy = changedBy,
                    Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
                    CreatedAt = now
                });

                await _db.SaveChangesAsync(ct);

                if (tx is not null)
                {
                    await tx.CommitAsync(ct);
                }

                var updated = await GetOrderByIdAsync(order.Id, ct);
                return CommerceResult<AdminOrderDetailDto>.Success(200, updated!);
            }

            if (isRelational)
            {
                var strategy = _db.Database.CreateExecutionStrategy();
                return await strategy.ExecuteAsync(async () =>
                {
                    _db.ChangeTracker.Clear();
                    return await ExecuteUpdateAsync();
                });
            }

            return await ExecuteUpdateAsync();
        }
        finally
        {
            if (!isRelational)
            {
                InMemoryRestoreLock.Release();
            }
        }
    }

    private async Task RestoreInventoryAndVoucherAsync(Order order, bool isRelational, DateTime now, CancellationToken ct)
    {
        var skuQtyMap = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var componentQtyMap = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);

        foreach (var item in order.Items)
        {
            if (string.Equals(item.ItemType, "STANDARD", StringComparison.OrdinalIgnoreCase))
            {
                skuQtyMap[item.SkuOrBuildCode] = skuQtyMap.GetValueOrDefault(item.SkuOrBuildCode, 0) + item.Quantity;
            }
            else if (string.Equals(item.ItemType, "CUSTOM_3D", StringComparison.OrdinalIgnoreCase))
            {
                var codes = CartService.ExtractComponentCodes(item.ConfigSnapshotJson);
                foreach (var code in codes)
                {
                    componentQtyMap[code] = componentQtyMap.GetValueOrDefault(code, 0) + item.Quantity;
                }
            }
        }

        var shouldRestoreInventory = order.InventoryRestoredAt is null;
        var shouldRestoreVoucher = order.VoucherId.HasValue && order.VoucherRestoredAt is null;

        if (isRelational)
        {
            if (shouldRestoreInventory)
            {
                var marked = await _db.Database.ExecuteSqlInterpolatedAsync(
                    $"UPDATE Orders SET InventoryRestoredAt = {now} WHERE Id = {order.Id} AND InventoryRestoredAt IS NULL",
                    ct);
                if (marked > 0)
                {
                    foreach (var (sku, qty) in skuQtyMap)
                    {
                        await _db.Database.ExecuteSqlInterpolatedAsync(
                            $"UPDATE ProductVariants SET StockQty = StockQty + {qty} WHERE Sku = {sku}",
                            ct);
                    }

                    foreach (var (code, qty) in componentQtyMap)
                    {
                        await _db.Database.ExecuteSqlInterpolatedAsync(
                            $"UPDATE CustomComponents SET StockQty = StockQty + {qty} WHERE Code = {code}",
                            ct);
                    }
                    order.InventoryRestoredAt = now;
                }
            }

            if (shouldRestoreVoucher)
            {
                var markedVoucher = await _db.Database.ExecuteSqlInterpolatedAsync(
                    $"UPDATE Orders SET VoucherRestoredAt = {now} WHERE Id = {order.Id} AND VoucherRestoredAt IS NULL",
                    ct);
                if (markedVoucher > 0)
                {
                    var voucherId = order.VoucherId!.Value;
                    await _db.Database.ExecuteSqlInterpolatedAsync(
                        $"UPDATE Vouchers SET UsedCount = CASE WHEN UsedCount > 0 THEN UsedCount - 1 ELSE 0 END WHERE Id = {voucherId}",
                        ct);
                    await _db.Database.ExecuteSqlInterpolatedAsync(
                        $"UPDATE VoucherUsages SET RestoredAt = {now} WHERE OrderId = {order.Id} AND RestoredAt IS NULL",
                        ct);
                    order.VoucherRestoredAt = now;
                }
            }
        }
        else
        {
            if (shouldRestoreInventory)
            {
                order.InventoryRestoredAt = now;
                if (skuQtyMap.Count > 0)
                {
                    var skus = skuQtyMap.Keys.ToList();
                    var variants = await _db.ProductVariants.Where(v => skus.Contains(v.Sku)).ToListAsync(ct);
                    foreach (var v in variants)
                    {
                        if (skuQtyMap.TryGetValue(v.Sku, out var qty))
                        {
                            v.StockQty += qty;
                        }
                    }
                }

                if (componentQtyMap.Count > 0)
                {
                    var codes = componentQtyMap.Keys.ToList();
                    var components = await _db.CustomComponents.Where(c => codes.Contains(c.Code)).ToListAsync(ct);
                    foreach (var c in components)
                    {
                        if (componentQtyMap.TryGetValue(c.Code, out var qty))
                        {
                            c.StockQty += qty;
                        }
                    }
                }
            }

            if (shouldRestoreVoucher)
            {
                order.VoucherRestoredAt = now;
                var voucher = await _db.Vouchers.FirstOrDefaultAsync(v => v.Id == order.VoucherId!.Value, ct);
                if (voucher is not null && voucher.UsedCount > 0)
                {
                    voucher.UsedCount -= 1;
                }
                var usage = await _db.VoucherUsages.FirstOrDefaultAsync(u => u.OrderId == order.Id && u.RestoredAt == null, ct);
                if (usage is not null)
                {
                    usage.RestoredAt = now;
                }
            }
        }
    }

    private async Task<List<AdminOrderDetailDto>> MapToAdminOrderDetailsAsync(List<Order> orders, CancellationToken ct)
    {
        if (orders.Count == 0)
        {
            return [];
        }

        var allItems = orders.SelectMany(o => o.Items).ToList();
        var productIds = allItems.Select(i => i.ProductId).Distinct().ToList();
        var slugLookup = productIds.Count > 0
            ? await _db.Products
                .AsNoTracking()
                .Where(p => productIds.Contains(p.Id))
                .ToDictionaryAsync(p => p.Id, p => p.Slug, ct)
            : new Dictionary<Guid, string>();

        var customJsons = allItems
            .Where(i => string.Equals(i.ItemType, "CUSTOM_3D", StringComparison.OrdinalIgnoreCase))
            .Select(i => i.ConfigSnapshotJson)
            .ToList();
        var resolvedSnapshots = await CustomBuildSnapshotResolver.ResolveBatchAsync(_db, customJsons, ct);

        return orders.Select(order => MapToAdminOrderDetail(order, slugLookup, resolvedSnapshots)).ToList();
    }

    private static AdminOrderDetailDto MapToAdminOrderDetail(
        Order order,
        IReadOnlyDictionary<Guid, string> slugLookup,
        IReadOnlyDictionary<string, CustomBuildSnapshotResolver.ResolvedBuildSnapshot> resolvedSnapshots)
    {
        ShippingAddressDto address;
        try
        {
            address = JsonSerializer.Deserialize<ShippingAddressDto>(order.ShippingAddressJson, JsonOptions)
                ?? new ShippingAddressDto();
        }
        catch (JsonException)
        {
            address = new ShippingAddressDto();
        }

        return new AdminOrderDetailDto
        {
            Id = order.Id,
            OrderCode = order.OrderCode,
            UserId = order.UserId,
            CustomerName = order.User?.FullName ?? address.ReceiverName,
            GuestEmail = order.GuestEmail ?? order.User?.Email,
            ShippingAddress = address,
            Subtotal = order.Subtotal,
            DiscountAmount = order.DiscountAmount,
            ShippingFee = order.ShippingFee,
            TotalAmount = order.TotalAmount,
            PaymentMethod = order.PaymentMethod,
            PaymentStatus = order.PaymentStatus,
            OrderStatus = order.OrderStatus,
            SepayTransactionId = order.SepayTransactionId,
            PaidAt = order.PaidAt,
            Note = order.Note,
            CreatedAt = order.CreatedAt,
            Items = order.Items.Select(i =>
            {
                CustomBuildSnapshotResolver.ResolvedBuildSnapshot? resolved = null;
                if (string.Equals(i.ItemType, "CUSTOM_3D", StringComparison.OrdinalIgnoreCase) &&
                    !string.IsNullOrWhiteSpace(i.ConfigSnapshotJson))
                {
                    resolvedSnapshots.TryGetValue(i.ConfigSnapshotJson, out resolved);
                }

                return new OrderItemDto
                {
                    Id = i.Id,
                    ProductId = i.ProductId,
                    ProductSlug = slugLookup.GetValueOrDefault(i.ProductId),
                    ItemType = i.ItemType,
                    ProductNameSnapshot = i.ProductNameSnapshot,
                    SkuOrBuildCode = i.SkuOrBuildCode,
                    ConfigSnapshotJson = i.ConfigSnapshotJson,
                    EngravingText = resolved?.EngravingText,
                    CustomComponents = resolved?.Components ?? [],
                    PreviewImageUrl = i.PreviewImageUrl,
                    UnitPriceSnapshot = i.UnitPriceSnapshot,
                    Quantity = i.Quantity,
                    LineTotal = i.UnitPriceSnapshot * i.Quantity
                };
            }).ToList(),
            StatusHistories = order.StatusHistories
                .OrderBy(h => h.CreatedAt)
                .Select(h => new AdminOrderStatusHistoryDto
                {
                    Id = h.Id,
                    FromStatus = h.FromStatus,
                    ToStatus = h.ToStatus,
                    ChangedBy = h.ChangedBy,
                    Note = h.Note,
                    CreatedAt = h.CreatedAt
                })
                .ToList(),
            PaymentTransactions = order.PaymentTransactions
                .OrderBy(t => t.CreatedAt)
                .Select(t => new AdminPaymentTransactionDto
                {
                    Id = t.Id,
                    Gateway = t.Gateway,
                    ExternalTxId = t.ExternalTxId,
                    TransferAmount = t.TransferAmount,
                    Content = t.Content,
                    ReferenceCode = t.ReferenceCode,
                    CreatedAt = t.CreatedAt
                })
                .ToList()
        };
    }
}
