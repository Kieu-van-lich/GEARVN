using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Core.Validation;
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
    private readonly IOrderTrackingTokenService _trackingTokenService;

    public OrderService(
        AppDbContext db,
        IConfiguration configuration,
        IOrderTrackingTokenService trackingTokenService)
    {
        _db = db;
        _configuration = configuration;
        _trackingTokenService = trackingTokenService;
    }

    public async Task<CommerceResult<OrderQuoteDto>> GetQuoteAsync(
        Guid? userId,
        string? headerSessionToken,
        OrderQuoteRequest request,
        CancellationToken ct = default)
    {
        var effectiveSession = !string.IsNullOrWhiteSpace(request.SessionToken)
            ? request.SessionToken.Trim()
            : headerSessionToken?.Trim();

        var warnings = new List<string>();
        var hasBlocking = false;
        long subtotal = 0;

        if (request.Items is { Count: > 0 })
        {
            foreach (var item in request.Items)
            {
                if (item.Quantity <= 0)
                {
                    warnings.Add("Số lượng sản phẩm phải lớn hơn 0.");
                    hasBlocking = true;
                    continue;
                }
                if (item.VariantId.HasValue)
                {
                    var variant = await _db.ProductVariants
                        .AsNoTracking()
                        .Include(v => v.Product)
                        .FirstOrDefaultAsync(v => v.Id == item.VariantId.Value, ct);
                    if (variant is null || !variant.IsActive || variant.Product.Status != ActiveStatus)
                    {
                        warnings.Add("Một biến thể sản phẩm không còn khả dụng.");
                        hasBlocking = true;
                        continue;
                    }
                    if (variant.StockQty < item.Quantity)
                    {
                        warnings.Add($"{variant.Product.Name} ({variant.Name}) chỉ còn {variant.StockQty} sản phẩm.");
                        hasBlocking = true;
                    }
                    subtotal += (variant.PriceOverride ?? variant.Product.BasePrice) * item.Quantity;
                }
                else if (item.SavedConfigId.HasValue || !string.IsNullOrWhiteSpace(item.ShareCode))
                {
                    var sc = item.ShareCode?.Trim().ToLower();
                    var saved = await _db.SavedConfigurations
                        .AsNoTracking()
                        .Include(s => s.Product)
                        .FirstOrDefaultAsync(s =>
                            (item.SavedConfigId.HasValue && s.Id == item.SavedConfigId.Value) ||
                            (!string.IsNullOrWhiteSpace(sc) && s.ShareCode.ToLower() == sc), ct);
                    if (saved is null || saved.Product.Status != ActiveStatus)
                    {
                        warnings.Add("Một cấu hình 3D không còn hợp lệ.");
                        hasBlocking = true;
                        continue;
                    }
                    subtotal += saved.ComputedPrice * item.Quantity;
                }
            }
        }
        else
        {
            var cart = await LoadOwnedCartForCheckoutAsync(userId, effectiveSession, ct);
            if (cart is not null && cart.Items.Count > 0)
            {
                foreach (var ci in cart.Items)
                {
                    if (ci.VariantId.HasValue)
                    {
                        var variant = await _db.ProductVariants
                            .AsNoTracking()
                            .Include(v => v.Product)
                            .FirstOrDefaultAsync(v => v.Id == ci.VariantId.Value, ct);
                        if (variant is null || !variant.IsActive || variant.Product.Status != ActiveStatus || variant.StockQty <= 0)
                        {
                            warnings.Add("Một sản phẩm trong giỏ đã hết hàng hoặc ngừng bán.");
                            hasBlocking = true;
                            continue;
                        }
                        if (variant.StockQty < ci.Quantity)
                        {
                            warnings.Add($"{variant.Product.Name} ({variant.Name}) chỉ còn {variant.StockQty} sản phẩm.");
                            hasBlocking = true;
                        }
                        subtotal += (variant.PriceOverride ?? variant.Product.BasePrice) * ci.Quantity;
                    }
                    else if (ci.SavedConfigId.HasValue)
                    {
                        var saved = await _db.SavedConfigurations
                            .AsNoTracking()
                            .Include(s => s.Product)
                            .FirstOrDefaultAsync(s => s.Id == ci.SavedConfigId.Value, ct);
                        if (saved is null || saved.Product.Status != ActiveStatus)
                        {
                            warnings.Add("Một cấu hình 3D trong giỏ không còn hợp lệ.");
                            hasBlocking = true;
                            continue;
                        }
                        subtotal += saved.ComputedPrice * ci.Quantity;
                    }
                }
            }
        }

        VoucherValidationDto? voucherResult = null;
        long discountAmount = 0;
        if (!string.IsNullOrWhiteSpace(request.VoucherCode) && subtotal > 0)
        {
            var code = request.VoucherCode.Trim().ToUpperInvariant();
            var voucher = await _db.Vouchers
                .AsNoTracking()
                .FirstOrDefaultAsync(v => v.Code.ToUpper() == code, ct);
            voucherResult = VoucherService.EvaluateVoucher(voucher, code, subtotal, DateTime.UtcNow);
            if (voucherResult.IsValid)
            {
                discountAmount = voucherResult.DiscountAmount;
            }
        }

        var (freeThreshold, standardFee, afterDiscount) = ReadShippingPolicy();
        var shippingBasis = afterDiscount ? Math.Max(0L, subtotal - discountAmount) : subtotal;
        var shippingFee = subtotal == 0 || shippingBasis >= freeThreshold ? 0L : standardFee;
        var grandTotal = Math.Max(0L, subtotal - discountAmount + shippingFee);
        var remaining = subtotal == 0 ? freeThreshold : Math.Max(0L, freeThreshold - shippingBasis);
        var isFree = subtotal > 0 && shippingBasis >= freeThreshold;
        var progress = freeThreshold <= 0
            ? 100.0
            : Math.Clamp(Math.Round((double)shippingBasis / freeThreshold * 100.0, 2), 0.0, 100.0);

        return CommerceResult<OrderQuoteDto>.Success(200, new OrderQuoteDto
        {
            Subtotal = subtotal,
            DiscountAmount = discountAmount,
            ShippingFee = shippingFee,
            GrandTotal = grandTotal,
            FreeShippingThreshold = freeThreshold,
            RemainingForFreeShipping = remaining,
            IsFreeShipping = isFree,
            FreeShippingProgressPercent = progress,
            ApplyFreeShippingAfterDiscount = afterDiscount,
            AppliedVoucher = voucherResult,
            InventoryWarnings = warnings,
            HasBlockingIssues = hasBlocking,
            QuoteTotalSnapshot = grandTotal
        });
    }

    private (long FreeThreshold, long StandardFee, bool AfterDiscount) ReadShippingPolicy()
    {
        var freeThreshold = long.TryParse(_configuration["Shipping:FreeShippingThresholdVnd"], out var parsedThreshold)
            ? parsedThreshold
            : 1_000_000L;
        var standardFee = long.TryParse(_configuration["Shipping:StandardFeeVnd"], out var parsedFee)
            ? parsedFee
            : 30_000L;
        var afterDiscount = bool.TryParse(_configuration["Shipping:ApplyFreeShippingAfterDiscount"], out var parsedAfter) && parsedAfter;
        return (freeThreshold, standardFee, afterDiscount);
    }

    public async Task<CommerceResult<OrderDto>> CreateOrderAsync(
        Guid? userId,
        string? headerSessionToken,
        CreateOrderRequest request,
        string? idempotencyKey = null,
        CancellationToken ct = default)
    {
        if (request.ShippingAddress is null)
        {
            return CommerceResult<OrderDto>.Failure(400, "Địa chỉ giao hàng không được để trống.", "INVALID_SHIPPING_ADDRESS");
        }

        var addrValidation = VietnamAddressValidator.Validate(
            request.ShippingAddress.ReceiverName,
            request.ShippingAddress.Phone,
            request.ShippingAddress.ProvinceCity,
            request.ShippingAddress.District,
            request.ShippingAddress.Ward,
            request.ShippingAddress.StreetDetail);

        if (!addrValidation.IsValid || addrValidation.Normalized is null)
        {
            return CommerceResult<OrderDto>.Failure(
                400,
                addrValidation.SummaryError ?? "Địa chỉ giao hàng chưa hợp lệ.",
                "INVALID_SHIPPING_ADDRESS",
                addrValidation.FieldErrors);
        }

        request.ShippingAddress.ReceiverName = addrValidation.Normalized.ReceiverName;
        request.ShippingAddress.Phone = addrValidation.Normalized.Phone;
        request.ShippingAddress.ProvinceCity = addrValidation.Normalized.ProvinceCity;
        request.ShippingAddress.District = addrValidation.Normalized.District;
        request.ShippingAddress.Ward = addrValidation.Normalized.Ward;
        request.ShippingAddress.StreetDetail = addrValidation.Normalized.StreetDetail;

        var paymentMethod = request.PaymentMethod.Trim().ToUpperInvariant();
        if (paymentMethod is not ("COD" or "SEPAY_VIETQR"))
        {
            return CommerceResult<OrderDto>.Failure(400, "Phương thức thanh toán chỉ hỗ trợ COD hoặc SEPAY_VIETQR.", "INVALID_PAYMENT_METHOD");
        }

        string? guestEmail = null;
        if (!userId.HasValue)
        {
            if (string.IsNullOrWhiteSpace(request.GuestEmail))
            {
                return CommerceResult<OrderDto>.Failure(400, "Vui lòng cung cấp email khách hàng cho đơn hàng.", "EMAIL_REQUIRED");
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

        var normalizedIdemKey = string.IsNullOrWhiteSpace(idempotencyKey) ? null : idempotencyKey.Trim();
        if (normalizedIdemKey is not null && normalizedIdemKey.Length > 128)
        {
            return CommerceResult<OrderDto>.Failure(400, "Idempotency-Key không được vượt quá 128 ký tự.", "INVALID_IDEMPOTENCY_KEY");
        }

        var scopeKey = BuildIdempotencyScopeKey(userId, effectiveSession, guestEmail);
        var envelopeHash = ComputeEnvelopeHash(guestEmail, paymentMethod, request.VoucherCode, request.Note, request.ShippingAddress);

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
                        normalizedIdemKey,
                        scopeKey,
                        envelopeHash,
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
                normalizedIdemKey,
                scopeKey,
                envelopeHash,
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

    public async Task<CommerceResult<TrackingTokenResponse>> IssueGuestTrackingTokenAsync(
        string orderCode,
        string email,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(orderCode) || string.IsNullOrWhiteSpace(email))
        {
            return CommerceResult<TrackingTokenResponse>.Failure(400, "Vui lòng nhập mã đơn hàng và email đặt hàng.", "INVALID_REQUEST");
        }

        var normalizedCode = orderCode.Trim().ToUpperInvariant();
        var normalizedEmail = email.Trim().ToLowerInvariant();

        var order = await _db.Orders
            .AsNoTracking()
            .Where(o => o.OrderCode.ToUpper() == normalizedCode)
            .Select(o => new { o.OrderCode, o.UserId, o.GuestEmail })
            .FirstOrDefaultAsync(ct);

        if (order is null)
        {
            return CommerceResult<TrackingTokenResponse>.Failure(403, "Thông tin tra cứu đơn hàng chưa chính xác.", "TRACKING_DENIED");
        }

        if (order.UserId.HasValue)
        {
            return CommerceResult<TrackingTokenResponse>.Failure(401, "Đơn hàng thuộc tài khoản đã đăng ký. Vui lòng đăng nhập để xem chi tiết.", "LOGIN_REQUIRED");
        }

        if (string.IsNullOrWhiteSpace(order.GuestEmail) ||
            !string.Equals(order.GuestEmail.Trim(), normalizedEmail, StringComparison.OrdinalIgnoreCase))
        {
            return CommerceResult<TrackingTokenResponse>.Failure(403, "Thông tin tra cứu đơn hàng chưa chính xác.", "TRACKING_DENIED");
        }

        var (token, expiresAt) = _trackingTokenService.GenerateToken(order.OrderCode);
        return CommerceResult<TrackingTokenResponse>.Success(200, new TrackingTokenResponse
        {
            OrderCode = order.OrderCode,
            TrackingToken = token,
            ExpiresAtUtc = expiresAt
        });
    }

    public async Task<CommerceResult<OrderDto>> GetOrderByCodeAsync(
        string orderCode,
        Guid? userId,
        string? userRole,
        string? trackingToken,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(orderCode))
        {
            return CommerceResult<OrderDto>.Failure(404, "Không tìm thấy đơn hàng.", "ORDER_NOT_FOUND");
        }

        var normalizedCode = orderCode.Trim().ToUpperInvariant();
        var order = await _db.Orders
            .AsNoTracking()
            .Include(o => o.Items)
            .Include(o => o.StatusHistories)
            .FirstOrDefaultAsync(o => o.OrderCode.ToUpper() == normalizedCode, ct);

        if (order is null)
        {
            return CommerceResult<OrderDto>.Failure(404, "Không tìm thấy đơn hàng.", "ORDER_NOT_FOUND");
        }

        var authCheck = AuthorizeOrderAccess(order.OrderCode, order.UserId, userId, userRole, trackingToken);
        if (!authCheck.Allowed)
        {
            return CommerceResult<OrderDto>.Failure(authCheck.StatusCode, authCheck.Message, authCheck.ErrorCode);
        }

        var dto = await MapToOrderDtoAsync(order, ct);
        if (!order.UserId.HasValue && !string.IsNullOrWhiteSpace(trackingToken))
        {
            dto.TrackingToken = trackingToken;
        }
        return CommerceResult<OrderDto>.Success(200, dto);
    }

    public async Task<CommerceResult<OrderPaymentStatusDto>> GetPaymentStatusAuthorizedAsync(
        string orderCode,
        Guid? userId,
        string? userRole,
        string? trackingToken,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(orderCode))
        {
            return CommerceResult<OrderPaymentStatusDto>.Failure(404, "Không tìm thấy đơn hàng.", "ORDER_NOT_FOUND");
        }

        var normalizedCode = orderCode.Trim().ToUpperInvariant();
        var order = await _db.Orders
            .AsNoTracking()
            .Where(o => o.OrderCode.ToUpper() == normalizedCode)
            .Select(o => new
            {
                o.OrderCode,
                o.UserId,
                o.PaymentMethod,
                o.PaymentStatus,
                o.OrderStatus,
                o.TotalAmount,
                o.PaidAt
            })
            .FirstOrDefaultAsync(ct);

        if (order is null)
        {
            return CommerceResult<OrderPaymentStatusDto>.Failure(404, "Không tìm thấy đơn hàng.", "ORDER_NOT_FOUND");
        }

        var authCheck = AuthorizeOrderAccess(order.OrderCode, order.UserId, userId, userRole, trackingToken);
        if (!authCheck.Allowed)
        {
            return CommerceResult<OrderPaymentStatusDto>.Failure(authCheck.StatusCode, authCheck.Message, authCheck.ErrorCode);
        }

        return CommerceResult<OrderPaymentStatusDto>.Success(200, new OrderPaymentStatusDto
        {
            OrderCode = order.OrderCode,
            PaymentMethod = order.PaymentMethod,
            PaymentStatus = order.PaymentStatus,
            OrderStatus = order.OrderStatus,
            TotalAmount = order.TotalAmount,
            PaidAt = order.PaidAt
        });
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
            .Include(o => o.StatusHistories)
            .Where(o => o.UserId == userId)
            .OrderByDescending(o => o.CreatedAt)
            .ToListAsync(ct);

        return await MapToOrderDtosAsync(orders, ct);
    }

    public async Task<CommerceResult<OrderDto>> CancelOrderByCustomerAsync(
        string orderCode,
        Guid? userId,
        string? userRole,
        string? trackingToken,
        string? reason,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(orderCode))
        {
            return CommerceResult<OrderDto>.Failure(404, "Không tìm thấy đơn hàng.", "ORDER_NOT_FOUND");
        }

        var normalizedCode = orderCode.Trim().ToUpperInvariant();
        var order = await _db.Orders
            .Include(o => o.Items)
            .Include(o => o.StatusHistories)
            .FirstOrDefaultAsync(o => o.OrderCode.ToUpper() == normalizedCode, ct);

        if (order is null)
        {
            return CommerceResult<OrderDto>.Failure(404, "Không tìm thấy đơn hàng.", "ORDER_NOT_FOUND");
        }

        var authCheck = AuthorizeOrderAccess(order.OrderCode, order.UserId, userId, userRole, trackingToken);
        if (!authCheck.Allowed)
        {
            return CommerceResult<OrderDto>.Failure(authCheck.StatusCode, authCheck.Message, authCheck.ErrorCode);
        }

        if (string.Equals(order.OrderStatus, "CANCELLED", StringComparison.OrdinalIgnoreCase))
        {
            return CommerceResult<OrderDto>.Failure(409, "Đơn hàng này đã được hủy trước đó.", "ORDER_NOT_CANCELLABLE");
        }

        if (order.OrderStatus is not ("PENDING" or "CONFIRMED"))
        {
            return CommerceResult<OrderDto>.Failure(
                409,
                $"Đơn hàng đang ở trạng thái '{order.OrderStatus}' nên khách hàng không thể tự hủy. Vui lòng liên hệ hỗ trợ.",
                "ORDER_NOT_CANCELLABLE");
        }

        var now = DateTime.UtcNow;
        var prevStatus = order.OrderStatus;
        order.OrderStatus = "CANCELLED";

        // Restore inventory & voucher ONCE using InventoryRestoredAt / VoucherRestoredAt guard
        var isRelational = _db.Database.IsRelational();
        if (!order.InventoryRestoredAt.HasValue)
        {
            var skuQty = order.Items
                .Where(i => string.Equals(i.ItemType, "STANDARD", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(i.SkuOrBuildCode))
                .GroupBy(i => i.SkuOrBuildCode, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.Sum(x => x.Quantity), StringComparer.OrdinalIgnoreCase);

            var componentQty = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            foreach (var item in order.Items.Where(i => string.Equals(i.ItemType, "CUSTOM_3D", StringComparison.OrdinalIgnoreCase)))
            {
                foreach (var code in CartService.ExtractComponentCodes(item.ConfigSnapshotJson))
                {
                    componentQty[code] = componentQty.GetValueOrDefault(code) + item.Quantity;
                }
            }

            if (isRelational)
            {
                var marked = await _db.Database.ExecuteSqlInterpolatedAsync(
                    $"UPDATE Orders SET InventoryRestoredAt = {now} WHERE Id = {order.Id} AND InventoryRestoredAt IS NULL", ct);
                if (marked > 0)
                {
                    foreach (var (sku, qty) in skuQty)
                    {
                        await _db.Database.ExecuteSqlInterpolatedAsync(
                            $"UPDATE ProductVariants SET StockQty = StockQty + {qty} WHERE Sku = {sku}", ct);
                    }
                    foreach (var (code, qty) in componentQty)
                    {
                        await _db.Database.ExecuteSqlInterpolatedAsync(
                            $"UPDATE CustomComponents SET StockQty = StockQty + {qty} WHERE Code = {code}", ct);
                    }
                    order.InventoryRestoredAt = now;
                }
            }
            else
            {
                order.InventoryRestoredAt = now;
                if (skuQty.Count > 0)
                {
                    var skus = skuQty.Keys.ToList();
                    var variants = await _db.ProductVariants.Where(v => skus.Contains(v.Sku)).ToListAsync(ct);
                    foreach (var v in variants)
                    {
                        if (skuQty.TryGetValue(v.Sku, out var qty)) v.StockQty += qty;
                    }
                }
                if (componentQty.Count > 0)
                {
                    var codes = componentQty.Keys.ToList();
                    var comps = await _db.CustomComponents.Where(c => codes.Contains(c.Code)).ToListAsync(ct);
                    foreach (var c in comps)
                    {
                        if (componentQty.TryGetValue(c.Code, out var qty)) c.StockQty += qty;
                    }
                }
            }
        }

        if (order.VoucherId.HasValue && !order.VoucherRestoredAt.HasValue)
        {
            if (isRelational)
            {
                var markedV = await _db.Database.ExecuteSqlInterpolatedAsync(
                    $"UPDATE Orders SET VoucherRestoredAt = {now} WHERE Id = {order.Id} AND VoucherRestoredAt IS NULL", ct);
                if (markedV > 0)
                {
                    var vid = order.VoucherId.Value;
                    await _db.Database.ExecuteSqlInterpolatedAsync(
                        $"UPDATE Vouchers SET UsedCount = CASE WHEN UsedCount > 0 THEN UsedCount - 1 ELSE 0 END WHERE Id = {vid}", ct);
                    await _db.Database.ExecuteSqlInterpolatedAsync(
                        $"UPDATE VoucherUsages SET RestoredAt = {now} WHERE OrderId = {order.Id} AND RestoredAt IS NULL", ct);
                    order.VoucherRestoredAt = now;
                }
            }
            else
            {
                order.VoucherRestoredAt = now;
                var voucher = await _db.Vouchers.FirstOrDefaultAsync(v => v.Id == order.VoucherId.Value, ct);
                if (voucher is not null && voucher.UsedCount > 0) voucher.UsedCount -= 1;
                var usage = await _db.VoucherUsages.FirstOrDefaultAsync(u => u.OrderId == order.Id && u.RestoredAt == null, ct);
                if (usage is not null) usage.RestoredAt = now;
            }
        }

        var noteText = string.IsNullOrWhiteSpace(reason)
            ? "Khách hàng hủy đơn hàng."
            : $"Khách hàng hủy đơn: {reason.Trim()}";
        _db.OrderStatusHistories.Add(new OrderStatusHistory
        {
            OrderId = order.Id,
            FromStatus = prevStatus,
            ToStatus = "CANCELLED",
            ChangedBy = userId?.ToString() ?? "GUEST",
            Note = noteText.Length > 500 ? noteText[..500] : noteText,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(ct);

        var dto = await MapToOrderDtoAsync(order, ct);
        return CommerceResult<OrderDto>.Success(200, dto);
    }

    public async Task<CommerceResult<ReorderResultDto>> ReorderAsync(
        string orderCode,
        Guid? userId,
        string? userRole,
        string? sessionToken,
        string? trackingToken,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(orderCode))
        {
            return CommerceResult<ReorderResultDto>.Failure(404, "Không tìm thấy đơn hàng.", "ORDER_NOT_FOUND");
        }

        var normalizedCode = orderCode.Trim().ToUpperInvariant();
        var order = await _db.Orders
            .AsNoTracking()
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.OrderCode.ToUpper() == normalizedCode, ct);

        if (order is null)
        {
            return CommerceResult<ReorderResultDto>.Failure(404, "Không tìm thấy đơn hàng.", "ORDER_NOT_FOUND");
        }

        var authCheck = AuthorizeOrderAccess(order.OrderCode, order.UserId, userId, userRole, trackingToken);
        if (!authCheck.Allowed)
        {
            return CommerceResult<ReorderResultDto>.Failure(authCheck.StatusCode, authCheck.Message, authCheck.ErrorCode);
        }

        var normalizedSession = sessionToken?.Trim();
        var cart = await LoadOwnedCartForCheckoutAsync(userId, normalizedSession, ct);
        if (cart is null)
        {
            if (!userId.HasValue && string.IsNullOrWhiteSpace(normalizedSession))
            {
                return CommerceResult<ReorderResultDto>.Failure(400, "Thiếu thông tin người dùng hoặc X-Cart-Session.", "MISSING_CART_SESSION");
            }
            cart = new Cart
            {
                UserId = userId,
                SessionToken = userId.HasValue ? null : normalizedSession,
                UpdatedAt = DateTime.UtcNow
            };
            _db.Carts.Add(cart);
            await _db.SaveChangesAsync(ct);
        }

        var result = new ReorderResultDto();
        foreach (var item in order.Items)
        {
            if (string.Equals(item.ItemType, "STANDARD", StringComparison.OrdinalIgnoreCase))
            {
                var variant = await _db.ProductVariants
                    .Include(v => v.Product)
                    .FirstOrDefaultAsync(v => v.Sku == item.SkuOrBuildCode && v.IsActive && v.Product.Status == ActiveStatus, ct);

                if (variant is null)
                {
                    result.SkippedItems.Add($"{item.ProductNameSnapshot} ({item.SkuOrBuildCode}) — đã ngừng kinh doanh.");
                    continue;
                }
                if (variant.StockQty <= 0)
                {
                    result.SkippedItems.Add($"{item.ProductNameSnapshot} ({variant.Name}) — tạm hết hàng.");
                    continue;
                }

                var currentPrice = variant.PriceOverride ?? variant.Product.BasePrice;
                if (currentPrice != item.UnitPriceSnapshot)
                {
                    result.PriceChangedItems.Add($"{item.ProductNameSnapshot}: {item.UnitPriceSnapshot:N0}₫ → {currentPrice:N0}₫");
                }

                var qtyToAdd = Math.Min(item.Quantity, variant.StockQty);
                if (qtyToAdd < item.Quantity)
                {
                    result.Warnings.Add($"{item.ProductNameSnapshot}: chỉ còn {variant.StockQty} sản phẩm, đã thêm {qtyToAdd}.");
                }

                var existing = cart.Items.FirstOrDefault(ci => ci.VariantId == variant.Id && ci.SavedConfigId == null);
                if (existing is not null)
                {
                    existing.Quantity = Math.Min(existing.Quantity + qtyToAdd, variant.StockQty);
                    existing.UnitPriceSnapshot = currentPrice;
                }
                else
                {
                    _db.CartItems.Add(new CartItem
                    {
                        CartId = cart.Id,
                        ProductId = variant.ProductId,
                        VariantId = variant.Id,
                        UnitPriceSnapshot = currentPrice,
                        Quantity = qtyToAdd,
                        CreatedAt = DateTime.UtcNow
                    });
                }
                result.AddedCount++;
            }
            else
            {
                var savedCfg = await _db.SavedConfigurations
                    .Include(s => s.Product)
                    .FirstOrDefaultAsync(s => s.ShareCode == item.SkuOrBuildCode && s.Product.Status == ActiveStatus, ct);

                if (savedCfg is null)
                {
                    result.SkippedItems.Add($"{item.ProductNameSnapshot} (Build {item.SkuOrBuildCode}) — không còn khả dụng.");
                    continue;
                }

                if (savedCfg.ComputedPrice != item.UnitPriceSnapshot)
                {
                    result.PriceChangedItems.Add($"{item.ProductNameSnapshot} ({savedCfg.ShareCode}): {item.UnitPriceSnapshot:N0}₫ → {savedCfg.ComputedPrice:N0}₫");
                }

                var existing = cart.Items.FirstOrDefault(ci => ci.SavedConfigId == savedCfg.Id);
                if (existing is not null)
                {
                    existing.Quantity += item.Quantity;
                    existing.UnitPriceSnapshot = savedCfg.ComputedPrice;
                }
                else
                {
                    _db.CartItems.Add(new CartItem
                    {
                        CartId = cart.Id,
                        ProductId = savedCfg.ProductId,
                        SavedConfigId = savedCfg.Id,
                        CustomSnapshotJson = savedCfg.SelectedComponentsJson,
                        UnitPriceSnapshot = savedCfg.ComputedPrice,
                        Quantity = item.Quantity,
                        CreatedAt = DateTime.UtcNow
                    });
                }
                result.AddedCount++;
            }
        }

        cart.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        var cartService = new CartService(_db);
        result.Cart = await cartService.GetCartAsync(userId, normalizedSession, ct);
        return CommerceResult<ReorderResultDto>.Success(200, result);
    }

    private (bool Allowed, int StatusCode, string ErrorCode, string Message) AuthorizeOrderAccess(
        string orderCode,
        Guid? orderOwnerId,
        Guid? callerUserId,
        string? callerRole,
        string? trackingToken)
    {
        var isPrivileged = string.Equals(callerRole, RoleNames.Admin, StringComparison.OrdinalIgnoreCase)
            || string.Equals(callerRole, RoleNames.Staff, StringComparison.OrdinalIgnoreCase);

        if (isPrivileged)
        {
            return (true, 200, string.Empty, string.Empty);
        }

        if (orderOwnerId.HasValue)
        {
            if (!callerUserId.HasValue)
            {
                return (false, 401, "UNAUTHORIZED", "Vui lòng đăng nhập để xem đơn hàng này.");
            }
            if (orderOwnerId.Value != callerUserId.Value)
            {
                return (false, 403, "FORBIDDEN", "Bạn không có quyền xem đơn hàng này.");
            }
            return (true, 200, string.Empty, string.Empty);
        }

        // Guest order strictly requires signed tracking token in header
        var (isValid, isExpired) = _trackingTokenService.ValidateToken(trackingToken, orderCode);
        if (isExpired)
        {
            return (false, 401, "TRACKING_TOKEN_EXPIRED", "Phiên tra cứu đơn hàng đã hết hạn. Vui lòng xác minh lại email đặt hàng.");
        }
        if (!isValid)
        {
            return (false, 403, "TRACKING_DENIED", "Cần mã xác thực tra cứu hợp lệ để xem đơn hàng này.");
        }

        return (true, 200, string.Empty, string.Empty);
    }

    private async Task<CommerceResult<OrderDto>> ExecuteCreateOrderInternalAsync(
        Guid? userId,
        string? guestEmail,
        string? effectiveSession,
        string paymentMethod,
        CreateOrderRequest request,
        string? idempotencyKey,
        string scopeKey,
        string envelopeHash,
        bool isRelational,
        CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var hasDirectItems = request.Items is { Count: > 0 };

        // Check existing idempotency record BEFORE checking cart emptiness so retries after cart clear work
        OrderIdempotencyRecord? idemRecord = null;
        if (idempotencyKey is not null)
        {
            idemRecord = await _db.OrderIdempotencyRecords
                .FirstOrDefaultAsync(r => r.ScopeKey == scopeKey && r.IdempotencyKey == idempotencyKey, ct);

            if (idemRecord is not null)
            {
                if (string.Equals(idemRecord.Status, "COMPLETED", StringComparison.OrdinalIgnoreCase) && idemRecord.OrderId.HasValue)
                {
                    bool payloadMatches;
                    if (hasDirectItems)
                    {
                        var directHash = ComputePayloadHash(envelopeHash, request.Items!.Select(i => (i.VariantId, i.SavedConfigId, i.ShareCode, i.Quantity)));
                        payloadMatches = string.Equals(idemRecord.PayloadHash, directHash, StringComparison.Ordinal);
                    }
                    else
                    {
                        payloadMatches = string.Equals(idemRecord.RequestEnvelopeHash, envelopeHash, StringComparison.Ordinal);
                    }

                    if (!payloadMatches)
                    {
                        return CommerceResult<OrderDto>.Failure(
                            409,
                            "Idempotency-Key đã được dùng cho một nội dung đơn hàng khác.",
                            "IDEMPOTENCY_CONFLICT");
                    }

                    var existingOrder = await _db.Orders
                        .AsNoTracking()
                        .Include(o => o.Items)
                        .FirstOrDefaultAsync(o => o.Id == idemRecord.OrderId.Value, ct);

                    if (existingOrder is not null)
                    {
                        var existingDto = await MapToOrderDtoAsync(existingOrder, ct);
                        AttachGuestTrackingTokenIfNeeded(existingOrder, existingDto);
                        return CommerceResult<OrderDto>.Success(200, existingDto);
                    }
                }
                else if (string.Equals(idemRecord.Status, "PROCESSING", StringComparison.OrdinalIgnoreCase) &&
                         idemRecord.CreatedAt > now.AddSeconds(-60))
                {
                    return CommerceResult<OrderDto>.Failure(
                        409,
                        "Đơn hàng của bạn đang được xử lý. Vui lòng không đặt lại.",
                        "ORDER_IN_PROGRESS");
                }
                else
                {
                    // Previous attempt failed or expired processing lock -> allow retry reuse
                    idemRecord.Status = "PROCESSING";
                    idemRecord.RequestEnvelopeHash = envelopeHash;
                    idemRecord.CreatedAt = now;
                    idemRecord.ExpiresAt = now.AddHours(24);
                    await _db.SaveChangesAsync(ct);
                }
            }
        }

        Cart? sourceCart = null;
        var itemSpecs = new List<(Guid? VariantId, Guid? SavedConfigId, string? ShareCode, int Quantity)>();

        if (hasDirectItems)
        {
            foreach (var item in request.Items!)
            {
                if (item.Quantity <= 0)
                {
                    await MarkIdempotencyFailedAsync(idemRecord, ct);
                    return CommerceResult<OrderDto>.Failure(400, "Số lượng sản phẩm phải lớn hơn 0.", "INVALID_QUANTITY");
                }
                itemSpecs.Add((item.VariantId, item.SavedConfigId, item.ShareCode, item.Quantity));
            }
        }
        else
        {
            sourceCart = await LoadOwnedCartForCheckoutAsync(userId, effectiveSession, ct);
            if (sourceCart is null || sourceCart.Items.Count == 0)
            {
                await MarkIdempotencyFailedAsync(idemRecord, ct);
                return CommerceResult<OrderDto>.Failure(400, "Giỏ hàng trống, vui lòng thêm sản phẩm trước khi đặt hàng.", "CART_EMPTY");
            }

            foreach (var ci in sourceCart.Items)
            {
                itemSpecs.Add((ci.VariantId, ci.SavedConfigId, null, ci.Quantity));
            }
        }

        var payloadHash = ComputePayloadHash(envelopeHash, itemSpecs);

        if (idempotencyKey is not null && idemRecord is null)
        {
            idemRecord = new OrderIdempotencyRecord
            {
                ScopeKey = scopeKey,
                IdempotencyKey = idempotencyKey,
                PayloadHash = payloadHash,
                RequestEnvelopeHash = envelopeHash,
                Status = "PROCESSING",
                CreatedAt = now,
                ExpiresAt = now.AddHours(24)
            };
            _db.OrderIdempotencyRecords.Add(idemRecord);
            try
            {
                await _db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                _db.Entry(idemRecord).State = EntityState.Detached;
                return CommerceResult<OrderDto>.Failure(
                    409,
                    "Đơn hàng của bạn đang được xử lý. Vui lòng không đặt lại.",
                    "ORDER_IN_PROGRESS");
            }
        }
        else if (idemRecord is not null && idemRecord.PayloadHash != payloadHash)
        {
            idemRecord.PayloadHash = payloadHash;
        }

        var resolvedLines = new List<ResolvedOrderLine>();

        foreach (var spec in itemSpecs)
        {
            var hasVariant = spec.VariantId.HasValue;
            var hasCustom = spec.SavedConfigId.HasValue || !string.IsNullOrWhiteSpace(spec.ShareCode);
            if (hasVariant == hasCustom)
            {
                await MarkIdempotencyFailedAsync(idemRecord, ct);
                return CommerceResult<OrderDto>.Failure(400, "Mỗi sản phẩm phải chỉ định variantId hoặc savedConfigId/shareCode.", "INVALID_ORDER_ITEM");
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
                    await MarkIdempotencyFailedAsync(idemRecord, ct);
                    return CommerceResult<OrderDto>.Failure(404, "Một biến thể sản phẩm không tồn tại hoặc đã ngừng kinh doanh.", "PRODUCT_UNAVAILABLE");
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
                    await MarkIdempotencyFailedAsync(idemRecord, ct);
                    return CommerceResult<OrderDto>.Failure(404, "Không tìm thấy cấu hình Custom 3D hợp lệ.", "CUSTOM_CONFIG_NOT_FOUND");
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

            var userUsedCount = 0;
            var isExistingCustomer = false;
            if (appliedVoucher is not null && (appliedVoucher.MaxUsagePerUser.HasValue || appliedVoucher.NewCustomersOnly))
            {
                userUsedCount = await _db.VoucherUsages
                    .AsNoTracking()
                    .CountAsync(u => u.VoucherId == appliedVoucher.Id && u.RestoredAt == null &&
                        ((userId.HasValue && u.UserId == userId.Value) ||
                         (!userId.HasValue && !string.IsNullOrWhiteSpace(guestEmail) && u.GuestEmail == guestEmail)), ct);

                if (appliedVoucher.NewCustomersOnly)
                {
                    isExistingCustomer = await _db.Orders
                        .AsNoTracking()
                        .AnyAsync(o => o.OrderStatus != "CANCELLED" &&
                            ((userId.HasValue && o.UserId == userId.Value) ||
                             (!userId.HasValue && !string.IsNullOrWhiteSpace(guestEmail) && o.GuestEmail == guestEmail)), ct);
                }
            }

            var prodIds = resolvedLines.Select(l => l.ProductId).Distinct().ToList();
            var prodMeta = prodIds.Count > 0
                ? await _db.Products
                    .AsNoTracking()
                    .Where(p => prodIds.Contains(p.Id))
                    .Select(p => new { p.Slug, p.Brand, CategorySlug = p.Category.Slug })
                    .ToListAsync(ct)
                : [];

            var validation = VoucherService.EvaluateVoucher(
                appliedVoucher,
                normalizedVoucherCode,
                subtotal,
                now,
                userUsedCount,
                isExistingCustomer,
                prodMeta.Select(x => x.CategorySlug).Distinct().ToList(),
                prodMeta.Select(x => x.Slug).Distinct().ToList(),
                prodMeta.Select(x => x.Brand).Distinct().ToList());
            if (!validation.IsValid)
            {
                await MarkIdempotencyFailedAsync(idemRecord, ct);
                return CommerceResult<OrderDto>.Failure(400, validation.Message, "VOUCHER_INVALID");
            }

            discountAmount = validation.DiscountAmount;
        }

        var (freeThreshold, standardFee, afterDiscount) = ReadShippingPolicy();
        var shippingBasis = afterDiscount ? Math.Max(0L, subtotal - discountAmount) : subtotal;
        var shippingFee = shippingBasis >= freeThreshold ? 0L : standardFee;
        var totalAmount = Math.Max(0L, subtotal - discountAmount + shippingFee);

        if (request.ExpectedTotalAmount.HasValue && request.ExpectedTotalAmount.Value != totalAmount)
        {
            await MarkIdempotencyFailedAsync(idemRecord, ct);
            return CommerceResult<OrderDto>.Failure(
                409,
                "Giá sản phẩm hoặc phí vận chuyển đã thay đổi. Vui lòng kiểm tra lại đơn hàng.",
                "PRICE_CHANGED");
        }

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
                    await MarkIdempotencyFailedAsync(idemRecord, ct);
                    return CommerceResult<OrderDto>.Failure(409, "Sản phẩm đã hết hàng hoặc không đủ số lượng trong kho.", "INSUFFICIENT_STOCK");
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
                    await MarkIdempotencyFailedAsync(idemRecord, ct);
                    return CommerceResult<OrderDto>.Failure(409, $"Linh kiện {code} không đủ tồn kho cho đơn hàng.", "INSUFFICIENT_STOCK");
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
                    await MarkIdempotencyFailedAsync(idemRecord, ct);
                    return CommerceResult<OrderDto>.Failure(409, "Mã giảm giá đã hết lượt sử dụng.", "VOUCHER_USAGE_EXCEEDED");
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
                    await MarkIdempotencyFailedAsync(idemRecord, ct);
                    return CommerceResult<OrderDto>.Failure(409, $"Sản phẩm {trackedVariant.Name} chỉ còn {trackedVariant.StockQty} sản phẩm trong kho.", "INSUFFICIENT_STOCK");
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
                            await MarkIdempotencyFailedAsync(idemRecord, ct);
                            return CommerceResult<OrderDto>.Failure(409, $"Linh kiện {code} không đủ tồn kho.", "INSUFFICIENT_STOCK");
                        }
                        comp.StockQty -= qty;
                    }
                }
            }

            if (appliedVoucher is not null)
            {
                if (appliedVoucher.UsedCount >= appliedVoucher.UsageLimit)
                {
                    await MarkIdempotencyFailedAsync(idemRecord, ct);
                    return CommerceResult<OrderDto>.Failure(409, "Mã giảm giá đã hết lượt sử dụng.", "VOUCHER_USAGE_EXCEEDED");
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
            ChangedBy = userId?.ToString() ?? "GUEST",
            Note = $"Tạo đơn hàng {orderCode} ({paymentMethod}).",
            CreatedAt = now
        });

        _db.Orders.Add(order);

        if (appliedVoucher is not null)
        {
            _db.VoucherUsages.Add(new VoucherUsage
            {
                VoucherId = appliedVoucher.Id,
                Order = order,
                UserId = userId,
                GuestEmail = guestEmail,
                DiscountAmount = discountAmount,
                UsedAt = now
            });
        }

        if (sourceCart is not null && sourceCart.Items.Count > 0)
        {
            _db.CartItems.RemoveRange(sourceCart.Items.ToList());
            sourceCart.Items.Clear();
            sourceCart.UpdatedAt = now;
        }

        if (idemRecord is not null)
        {
            idemRecord.Status = "COMPLETED";
            idemRecord.OrderId = order.Id;
            idemRecord.OrderCode = order.OrderCode;
            idemRecord.ResponseStatusCode = 201;
            idemRecord.CompletedAt = now;
        }

        await _db.SaveChangesAsync(ct);

        if (tx is not null)
        {
            await tx.CommitAsync(ct);
        }

        var dto = await MapToOrderDtoAsync(order, ct);
        AttachGuestTrackingTokenIfNeeded(order, dto);
        return CommerceResult<OrderDto>.Success(201, dto);
    }

    private void AttachGuestTrackingTokenIfNeeded(Order order, OrderDto dto)
    {
        if (!order.UserId.HasValue)
        {
            var (token, expiresAt) = _trackingTokenService.GenerateToken(order.OrderCode);
            dto.TrackingToken = token;
            dto.TrackingTokenExpiresAtUtc = expiresAt;
        }
    }

    private async Task MarkIdempotencyFailedAsync(OrderIdempotencyRecord? record, CancellationToken ct)
    {
        if (record is null) return;
        record.Status = "FAILED";
        record.CompletedAt = DateTime.UtcNow;
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch
        {
            // Keep original business failure clean
        }
    }

    private static string BuildIdempotencyScopeKey(Guid? userId, string? sessionToken, string? guestEmail)
    {
        if (userId.HasValue) return $"user:{userId.Value:N}";
        if (!string.IsNullOrWhiteSpace(sessionToken)) return $"sess:{sessionToken}";
        if (!string.IsNullOrWhiteSpace(guestEmail)) return $"guest:{guestEmail}";
        return "anon";
    }

    private static string ComputeEnvelopeHash(
        string? guestEmail,
        string paymentMethod,
        string? voucherCode,
        string? note,
        ShippingAddressDto addr)
    {
        var raw = string.Join("|", [
            (guestEmail ?? string.Empty).Trim().ToLowerInvariant(),
            paymentMethod.Trim().ToUpperInvariant(),
            (voucherCode ?? string.Empty).Trim().ToUpperInvariant(),
            (note ?? string.Empty).Trim(),
            addr.ReceiverName.Trim(),
            addr.Phone.Trim(),
            addr.ProvinceCity.Trim(),
            addr.District.Trim(),
            addr.Ward.Trim(),
            addr.StreetDetail.Trim()
        ]);
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
    }

    private static string ComputePayloadHash(
        string envelopeHash,
        IEnumerable<(Guid? VariantId, Guid? SavedConfigId, string? ShareCode, int Quantity)> items)
    {
        var canonicalItems = items
            .Select(i => $"{i.VariantId?.ToString("N") ?? ""}:{i.SavedConfigId?.ToString("N") ?? ""}:{(i.ShareCode ?? "").Trim().ToUpperInvariant()}:{i.Quantity}")
            .OrderBy(x => x, StringComparer.Ordinal);
        var raw = $"{envelopeHash}||{string.Join(",", canonicalItems)}";
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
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
            StatusHistory = order.StatusHistories
                .OrderBy(h => h.CreatedAt)
                .Select(h => new OrderStatusHistoryDto
                {
                    FromStatus = h.FromStatus,
                    ToStatus = h.ToStatus,
                    ChangedAt = h.CreatedAt,
                    Note = h.Note
                }).ToList(),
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
