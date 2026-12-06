using System.Security.Cryptography;
using System.Text.Json;
using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Gearvn.Infrastructure.Services.Commerce;

public class OrderService : IOrderService
{
    private const string ActiveStatus = "ACTIVE";
    private const string CodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static readonly SemaphoreSlim InMemoryCheckoutLock = new(1, 1);
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly AppDbContext _db;
    private readonly IConfiguration _configuration;

    public OrderService(AppDbContext db, IConfiguration configuration)
    {
        _db = db;
        _configuration = configuration;
    }

    public async Task<CommerceResult<OrderDto>> CreateOrderAsync(
        Guid? userId,
        string? headerSessionToken,
        CreateOrderRequest request,
        CancellationToken ct = default)
    {
        if (request.ShippingAddress is null)
        {
            return CommerceResult<OrderDto>.Failure(400, "Địa chỉ giao hàng không được để trống.");
        }

        var paymentMethod = request.PaymentMethod.Trim().ToUpperInvariant();
        if (paymentMethod is not ("COD" or "SEPAY_VIETQR"))
        {
            return CommerceResult<OrderDto>.Failure(400, "Phương thức thanh toán chỉ hỗ trợ COD hoặc SEPAY_VIETQR.");
        }

        string? guestEmail = null;
        if (!userId.HasValue)
        {
            if (string.IsNullOrWhiteSpace(request.GuestEmail))
            {
                return CommerceResult<OrderDto>.Failure(400, "Vui lòng cung cấp email khách hàng cho đơn hàng.");
            }
            guestEmail = request.GuestEmail.Trim().ToLowerInvariant();
        }
        else if (!string.IsNullOrWhiteSpace(request.GuestEmail))
        {
            guestEmail = request.GuestEmail.Trim().ToLowerInvariant();
        }

        var effectiveSession = !string.IsNullOrWhiteSpace(request.SessionToken)
            ? request.SessionToken.Trim()
            : headerSessionToken?.Trim();

        var isRelational = _db.Database.IsRelational();
        if (!isRelational)
        {
            await InMemoryCheckoutLock.WaitAsync(ct);
        }

        try
        {
            if (isRelational)
            {
                var strategy = _db.Database.CreateExecutionStrategy();
                return await strategy.ExecuteAsync(async () =>
                {
                    _db.ChangeTracker.Clear();
                    return await ExecuteCreateOrderInternalAsync(
                        userId,
                        guestEmail,
                        effectiveSession,
                        paymentMethod,
                        request,
                        isRelational: true,
                        ct);
                });
            }

            return await ExecuteCreateOrderInternalAsync(
                userId,
                guestEmail,
                effectiveSession,
                paymentMethod,
                request,
                isRelational: false,
                ct);
        }
        finally
        {
            if (!isRelational)
            {
                InMemoryCheckoutLock.Release();
            }
        }
    }

    public async Task<CommerceResult<OrderDto>> GetOrderByCodeAsync(
        string orderCode,
        Guid? userId,
        string? userRole,
        string? guestEmail,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(orderCode))
        {
            return CommerceResult<OrderDto>.Failure(404, "Không tìm thấy đơn hàng.");
        }

        var normalizedCode = orderCode.Trim().ToUpperInvariant();
        var order = await _db.Orders
            .AsNoTracking()
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.OrderCode.ToUpper() == normalizedCode, ct);

        if (order is null)
        {
            return CommerceResult<OrderDto>.Failure(404, "Không tìm thấy đơn hàng.");
        }

        var isPrivileged = string.Equals(userRole, RoleNames.Admin, StringComparison.OrdinalIgnoreCase)
            || string.Equals(userRole, RoleNames.Staff, StringComparison.OrdinalIgnoreCase);

        if (!isPrivileged)
        {
            if (order.UserId.HasValue)
            {
                if (!userId.HasValue)
                {
                    return CommerceResult<OrderDto>.Failure(401, "Vui lòng đăng nhập để xem đơn hàng này.");
                }

                if (order.UserId.Value != userId.Value)
                {
                    return CommerceResult<OrderDto>.Failure(403, "Bạn không có quyền xem đơn hàng này.");
                }
            }
            else
            {
                if (string.IsNullOrWhiteSpace(guestEmail) ||
                    !string.Equals(order.GuestEmail, guestEmail.Trim(), StringComparison.OrdinalIgnoreCase))
                {
                    return CommerceResult<OrderDto>.Failure(403, "Email đối chiếu đơn hàng không khớp.");
                }
            }
        }

        return CommerceResult<OrderDto>.Success(200, await MapToOrderDtoAsync(order, ct));
    }

    public async Task<OrderPaymentStatusDto?> GetPaymentStatusAsync(string orderCode, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(orderCode))
        {
            return null;
        }

        var normalizedCode = orderCode.Trim().ToUpperInvariant();
        return await _db.Orders
            .AsNoTracking()
            .Where(o => o.OrderCode.ToUpper() == normalizedCode)
            .Select(o => new OrderPaymentStatusDto
            {
                OrderCode = o.OrderCode,
                PaymentMethod = o.PaymentMethod,
                PaymentStatus = o.PaymentStatus,
                OrderStatus = o.OrderStatus,
                TotalAmount = o.TotalAmount,
                PaidAt = o.PaidAt
            })
            .FirstOrDefaultAsync(ct);
    }

    public async Task<List<OrderDto>> GetMyOrdersAsync(Guid userId, CancellationToken ct = default)
    {
        var orders = await _db.Orders
            .AsNoTracking()
            .Include(o => o.Items)
            .Where(o => o.UserId == userId)
            .OrderByDescending(o => o.CreatedAt)
            .ToListAsync(ct);

        return await MapToOrderDtosAsync(orders, ct);
    }

    private async Task<CommerceResult<OrderDto>> ExecuteCreateOrderInternalAsync(
        Guid? userId,
        string? guestEmail,
        string? effectiveSession,
        string paymentMethod,
        CreateOrderRequest request,
        bool isRelational,
        CancellationToken ct)
    {
        Cart? sourceCart = null;
        var itemSpecs = new List<(Guid? VariantId, Guid? SavedConfigId, string? ShareCode, int Quantity)>();

        if (request.Items is { Count: > 0 })
        {
            foreach (var item in request.Items)
            {
                if (item.Quantity <= 0)
                {
                    return CommerceResult<OrderDto>.Failure(400, "Số lượng sản phẩm phải lớn hơn 0.");
                }
                itemSpecs.Add((item.VariantId, item.SavedConfigId, item.ShareCode, item.Quantity));
            }
        }
        else
        {
            sourceCart = await LoadOwnedCartForCheckoutAsync(userId, effectiveSession, ct);
            if (sourceCart is null || sourceCart.Items.Count == 0)
            {
                return CommerceResult<OrderDto>.Failure(400, "Giỏ hàng trống, vui lòng thêm sản phẩm trước khi đặt hàng.");
            }

            foreach (var ci in sourceCart.Items)
            {
                itemSpecs.Add((ci.VariantId, ci.SavedConfigId, null, ci.Quantity));
            }
        }

        var now = DateTime.UtcNow;
        var resolvedLines = new List<ResolvedOrderLine>();

        foreach (var spec in itemSpecs)
        {
            var hasVariant = spec.VariantId.HasValue;
            var hasCustom = spec.SavedConfigId.HasValue || !string.IsNullOrWhiteSpace(spec.ShareCode);
            if (hasVariant == hasCustom)
            {
                return CommerceResult<OrderDto>.Failure(400, "Mỗi sản phẩm phải chỉ định variantId hoặc savedConfigId/shareCode.");
            }

            if (hasVariant)
            {
                IQueryable<ProductVariant> vQuery = _db.ProductVariants
                    .Include(v => v.Product)
                        .ThenInclude(p => p.Images);
                if (isRelational)
                {
                    vQuery = vQuery.AsNoTracking();
                }

                var variant = await vQuery.FirstOrDefaultAsync(v => v.Id == spec.VariantId!.Value, ct);
                if (variant is null || !variant.IsActive || variant.Product.Status != ActiveStatus)
                {
                    return CommerceResult<OrderDto>.Failure(404, "Một biến thể sản phẩm không tồn tại hoặc đã ngừng kinh doanh.");
                }

                var unitPrice = variant.PriceOverride ?? variant.Product.BasePrice;
                var productImages = variant.Product.Images
                    .OrderByDescending(i => i.IsPrimary)
                    .ThenBy(i => i.SortOrder)
                    .ToList();
                var previewUrl = productImages.FirstOrDefault(i => i.VariantId == variant.Id)?.Url
                    ?? productImages.FirstOrDefault()?.Url;

                var configSnapshot = JsonSerializer.Serialize(new
                {
                    variantCode = variant.VariantCode,
                    variantName = variant.Name,
                    swatchPrimary = variant.SwatchPrimary,
                    swatchAccent = variant.SwatchAccent
                }, JsonOptions);

                resolvedLines.Add(new ResolvedOrderLine
                {
                    ProductId = variant.ProductId,
                    VariantId = variant.Id,
                    Variant = variant,
                    ItemType = "STANDARD",
                    ProductNameSnapshot = variant.Product.Name,
                    SkuOrBuildCode = variant.Sku,
                    ConfigSnapshotJson = configSnapshot,
                    PreviewImageUrl = previewUrl,
                    UnitPriceSnapshot = unitPrice,
                    Quantity = spec.Quantity
                });
            }
            else
            {
                var shareCode = spec.ShareCode?.Trim();
                IQueryable<SavedConfiguration> cQuery = _db.SavedConfigurations
                    .Include(s => s.Product)
                        .ThenInclude(p => p.Images);
                if (isRelational)
                {
                    cQuery = cQuery.AsNoTracking();
                }

                var savedConfig = await cQuery.FirstOrDefaultAsync(s =>
                    (spec.SavedConfigId.HasValue && s.Id == spec.SavedConfigId.Value) ||
                    (!string.IsNullOrWhiteSpace(shareCode) && s.ShareCode.ToLower() == shareCode.ToLower()), ct);

                if (savedConfig is null || savedConfig.Product.Status != ActiveStatus)
                {
                    return CommerceResult<OrderDto>.Failure(404, "Không tìm thấy cấu hình Custom 3D hợp lệ.");
                }

                var codes = CartService.ExtractComponentCodes(savedConfig.SelectedComponentsJson);
                var previewUrl = savedConfig.PreviewImageUrl
                    ?? savedConfig.Product.Images
                        .OrderByDescending(i => i.IsPrimary)
                        .ThenBy(i => i.SortOrder)
                        .Select(i => i.Url)
                        .FirstOrDefault();

                resolvedLines.Add(new ResolvedOrderLine
                {
                    ProductId = savedConfig.ProductId,
                    ItemType = "CUSTOM_3D",
                    ProductNameSnapshot = savedConfig.Product.Name,
                    SkuOrBuildCode = savedConfig.ShareCode,
                    ConfigSnapshotJson = savedConfig.SelectedComponentsJson,
                    PreviewImageUrl = previewUrl,
                    UnitPriceSnapshot = savedConfig.ComputedPrice,
                    Quantity = spec.Quantity,
                    CustomComponentCodes = codes
                });
            }
        }

        var subtotal = resolvedLines.Sum(l => l.UnitPriceSnapshot * l.Quantity);

        Voucher? appliedVoucher = null;
        long discountAmount = 0;

        if (!string.IsNullOrWhiteSpace(request.VoucherCode))
        {
            var normalizedVoucherCode = request.VoucherCode.Trim().ToUpperInvariant();
            IQueryable<Voucher> voucherQuery = _db.Vouchers;
            if (isRelational)
            {
                voucherQuery = voucherQuery.AsNoTracking();
            }

            appliedVoucher = await voucherQuery.FirstOrDefaultAsync(v => v.Code.ToUpper() == normalizedVoucherCode, ct);
            var validation = VoucherService.EvaluateVoucher(appliedVoucher, normalizedVoucherCode, subtotal, now);
            if (!validation.IsValid)
            {
                return CommerceResult<OrderDto>.Failure(400, validation.Message);
            }

            discountAmount = validation.DiscountAmount;
        }

        var freeThreshold = long.TryParse(_configuration["Shipping:FreeShippingThresholdVnd"], out var parsedThreshold)
            ? parsedThreshold
            : 1_000_000L;
        var standardFee = long.TryParse(_configuration["Shipping:StandardFeeVnd"], out var parsedFee)
            ? parsedFee
            : 30_000L;
        var shippingFee = subtotal >= freeThreshold ? 0L : standardFee;
        var totalAmount = Math.Max(0L, subtotal - discountAmount + shippingFee);

        // Aggregate required quantities per SKU and per CustomComponent code
        var variantQtyRequired = resolvedLines
            .Where(l => l.VariantId.HasValue)
            .GroupBy(l => l.VariantId!.Value)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.Quantity));

        var componentQtyRequired = resolvedLines
            .SelectMany(l => l.CustomComponentCodes.Select(code => (Code: code, l.Quantity)))
            .GroupBy(x => x.Code, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.Quantity), StringComparer.OrdinalIgnoreCase);

        await using var tx = isRelational ? await _db.Database.BeginTransactionAsync(ct) : null;

        if (isRelational)
        {
            foreach (var (variantId, qty) in variantQtyRequired)
            {
                var affected = await _db.Database.ExecuteSqlInterpolatedAsync(
                    $"UPDATE ProductVariants SET StockQty = StockQty - {qty} WHERE Id = {variantId} AND IsActive = 1 AND StockQty >= {qty}",
                    ct);
                if (affected == 0)
                {
                    await tx!.RollbackAsync(ct);
                    return CommerceResult<OrderDto>.Failure(409, "Sản phẩm đã hết hàng hoặc không đủ số lượng trong kho.");
                }
            }

            foreach (var (code, qty) in componentQtyRequired)
            {
                var affected = await _db.Database.ExecuteSqlInterpolatedAsync(
                    $"UPDATE CustomComponents SET StockQty = StockQty - {qty} WHERE Code = {code} AND IsActive = 1 AND StockQty >= {qty}",
                    ct);
                if (affected == 0)
                {
                    await tx!.RollbackAsync(ct);
                    return CommerceResult<OrderDto>.Failure(409, $"Linh kiện {code} không đủ tồn kho cho đơn hàng.");
                }
            }

            if (appliedVoucher is not null)
            {
                var voucherId = appliedVoucher.Id;
                var affected = await _db.Database.ExecuteSqlInterpolatedAsync(
                    $"UPDATE Vouchers SET UsedCount = UsedCount + 1 WHERE Id = {voucherId} AND IsActive = 1 AND UsedCount < UsageLimit",
                    ct);
                if (affected == 0)
                {
                    await tx!.RollbackAsync(ct);
                    return CommerceResult<OrderDto>.Failure(409, "Mã giảm giá đã hết lượt sử dụng.");
                }
            }
        }
        else
        {
            foreach (var (variantId, qty) in variantQtyRequired)
            {
                var trackedVariant = resolvedLines.First(l => l.VariantId == variantId).Variant!;
                if (trackedVariant.StockQty < qty)
                {
                    return CommerceResult<OrderDto>.Failure(409, $"Sản phẩm {trackedVariant.Name} chỉ còn {trackedVariant.StockQty} sản phẩm trong kho.");
                }
                trackedVariant.StockQty -= qty;
            }

            if (componentQtyRequired.Count > 0)
            {
                var requiredCodeList = componentQtyRequired.Keys.ToList();
                var components = await _db.CustomComponents
                    .Where(c => requiredCodeList.Contains(c.Code))
                    .ToListAsync(ct);

                foreach (var (code, qty) in componentQtyRequired)
                {
                    var comp = components.FirstOrDefault(c => string.Equals(c.Code, code, StringComparison.OrdinalIgnoreCase));
                    if (comp is not null)
                    {
                        if (!comp.IsActive || comp.StockQty < qty)
                        {
                            return CommerceResult<OrderDto>.Failure(409, $"Linh kiện {code} không đủ tồn kho.");
                        }
                        comp.StockQty -= qty;
                    }
                }
            }

            if (appliedVoucher is not null)
            {
                if (appliedVoucher.UsedCount >= appliedVoucher.UsageLimit)
                {
                    return CommerceResult<OrderDto>.Failure(409, "Mã giảm giá đã hết lượt sử dụng.");
                }
                appliedVoucher.UsedCount += 1;
            }
        }

        var orderCode = await GenerateUniqueOrderCodeAsync(now, ct);
        var shippingAddressJson = JsonSerializer.Serialize(request.ShippingAddress, JsonOptions);

        var order = new Order
        {
            OrderCode = orderCode,
            UserId = userId,
            GuestEmail = guestEmail,
            ShippingAddressJson = shippingAddressJson,
            VoucherId = appliedVoucher?.Id,
            Subtotal = subtotal,
            DiscountAmount = discountAmount,
            ShippingFee = shippingFee,
            TotalAmount = totalAmount,
            PaymentMethod = paymentMethod,
            PaymentStatus = "UNPAID",
            OrderStatus = "PENDING",
            Note = request.Note?.Trim(),
            CreatedAt = now
        };

        foreach (var line in resolvedLines)
        {
            order.Items.Add(new OrderItem
            {
                Order = order,
                ProductId = line.ProductId,
                ItemType = line.ItemType,
                ProductNameSnapshot = line.ProductNameSnapshot,
                SkuOrBuildCode = line.SkuOrBuildCode,
                ConfigSnapshotJson = line.ConfigSnapshotJson,
                PreviewImageUrl = line.PreviewImageUrl,
                UnitPriceSnapshot = line.UnitPriceSnapshot,
                Quantity = line.Quantity
            });
        }

        order.StatusHistories.Add(new OrderStatusHistory
        {
            Order = order,
            FromStatus = null,
            ToStatus = "PENDING",
            ChangedBy = userId?.ToString() ?? guestEmail ?? "GUEST",
            Note = $"Tạo đơn hàng {orderCode} ({paymentMethod}).",
            CreatedAt = now
        });

        _db.Orders.Add(order);

        if (sourceCart is not null && sourceCart.Items.Count > 0)
        {
            _db.CartItems.RemoveRange(sourceCart.Items.ToList());
            sourceCart.Items.Clear();
            sourceCart.UpdatedAt = now;
        }

        await _db.SaveChangesAsync(ct);

        if (tx is not null)
        {
            await tx.CommitAsync(ct);
        }

        return CommerceResult<OrderDto>.Success(201, await MapToOrderDtoAsync(order, ct));
    }

    private async Task<Cart?> LoadOwnedCartForCheckoutAsync(Guid? userId, string? sessionToken, CancellationToken ct)
    {
        if (userId.HasValue)
        {
            return await _db.Carts
                .Include(c => c.Items)
                .FirstOrDefaultAsync(c => c.UserId == userId.Value, ct);
        }

        if (!string.IsNullOrWhiteSpace(sessionToken))
        {
            return await _db.Carts
                .Include(c => c.Items)
                .FirstOrDefaultAsync(c => c.UserId == null && c.SessionToken == sessionToken, ct);
        }

        return null;
    }

    private async Task<string> GenerateUniqueOrderCodeAsync(DateTime utcNow, CancellationToken ct)
    {
        var datePart = utcNow.ToString("yyyyMMdd");
        for (var attempt = 0; attempt < 8; attempt++)
        {
            var suffix = new char[4];
            for (var i = 0; i < 4; i++)
            {
                suffix[i] = CodeAlphabet[RandomNumberGenerator.GetInt32(CodeAlphabet.Length)];
            }

            var candidate = $"GVN{datePart}{new string(suffix)}";
            var exists = await _db.Orders.AsNoTracking().AnyAsync(o => o.OrderCode == candidate, ct);
            if (!exists)
            {
                return candidate;
            }
        }

        return $"GVN{datePart}{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";
    }

    private async Task<OrderDto> MapToOrderDtoAsync(Order order, CancellationToken ct)
    {
        var list = await MapToOrderDtosAsync([order], ct);
        return list[0];
    }

    private async Task<List<OrderDto>> MapToOrderDtosAsync(List<Order> orders, CancellationToken ct)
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

        return orders.Select(order => MapToOrderDto(order, slugLookup, resolvedSnapshots)).ToList();
    }

    private OrderDto MapToOrderDto(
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

        SepayQrInfoDto? sepayQr = null;
        if (string.Equals(order.PaymentMethod, "SEPAY_VIETQR", StringComparison.OrdinalIgnoreCase))
        {
            var isSandbox = bool.TryParse(_configuration["SePay:SandboxMode"], out var parsedSandbox) && parsedSandbox;
            var bankCode = isSandbox
                ? (_configuration["SePay:Sandbox:BankCode"] ?? "MB")
                : (_configuration["SePay:BankCode"] ?? "MB");
            var accountNumber = isSandbox
                ? (_configuration["SePay:Sandbox:AccountNumber"] ?? string.Empty)
                : (_configuration["SePay:AccountNumber"] ?? string.Empty);
            var accountName = isSandbox
                ? (_configuration["SePay:Sandbox:AccountName"] ?? "KIEU VAN LICH (SANDBOX)")
                : (_configuration["SePay:AccountName"] ?? "GEARVN ATELIER");

            sepayQr = new SepayQrInfoDto
            {
                BankCode = bankCode,
                AccountNumber = accountNumber,
                AccountName = accountName,
                Amount = order.TotalAmount,
                TransferContent = order.OrderCode,
                QrImageUrl =
                    $"https://qr.sepay.vn/img?acc={Uri.EscapeDataString(accountNumber)}&bank={Uri.EscapeDataString(bankCode)}&amount={order.TotalAmount}&des={Uri.EscapeDataString(order.OrderCode)}",
                IsSandbox = isSandbox
            };
        }

        return new OrderDto
        {
            Id = order.Id,
            OrderCode = order.OrderCode,
            UserId = order.UserId,
            GuestEmail = order.GuestEmail,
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
            SepayQr = sepayQr
        };
    }

    private sealed class ResolvedOrderLine
    {
        public Guid ProductId { get; init; }
        public Guid? VariantId { get; init; }
        public ProductVariant? Variant { get; init; }
        public string ItemType { get; init; } = "STANDARD";
        public string ProductNameSnapshot { get; init; } = string.Empty;
        public string SkuOrBuildCode { get; init; } = string.Empty;
        public string? ConfigSnapshotJson { get; init; }
        public string? PreviewImageUrl { get; init; }
        public long UnitPriceSnapshot { get; init; }
        public int Quantity { get; init; }
        public List<string> CustomComponentCodes { get; init; } = [];
    }
}
