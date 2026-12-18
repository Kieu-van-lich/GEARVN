using System.Globalization;
using System.Text.Json;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Commerce;

public class VoucherService : IVoucherService
{
    private static readonly NumberFormatInfo ViVndNumberFormat = CreateViVndNumberFormat();

    private readonly AppDbContext _db;

    public VoucherService(AppDbContext db)
    {
        _db = db;
    }

    private static NumberFormatInfo CreateViVndNumberFormat()
    {
        var nfi = (NumberFormatInfo)CultureInfo.GetCultureInfo("vi-VN").NumberFormat.Clone();
        nfi.NumberGroupSeparator = ".";
        return nfi;
    }

    public static string FormatVnd(long amount) => $"{amount.ToString("N0", ViVndNumberFormat)} ₫";

    public async Task<VoucherValidationDto> ValidateAsync(ValidateVoucherRequest request, CancellationToken ct = default)
    {
        var normalizedCode = request.Code.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(normalizedCode))
        {
            return new VoucherValidationDto
            {
                IsValid = false,
                Code = string.Empty,
                DiscountAmount = 0,
                Message = "Mã giảm giá không được để trống."
            };
        }

        var voucher = await _db.Vouchers
            .AsNoTracking()
            .FirstOrDefaultAsync(v => v.Code.ToUpper() == normalizedCode, ct);

        return EvaluateVoucher(voucher, normalizedCode, request.Subtotal, DateTime.UtcNow);
    }

    public async Task<List<AvailableVoucherDto>> GetAvailableVouchersAsync(
        Guid? userId,
        AvailableVouchersRequest request,
        CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var subtotal = Math.Max(0L, request.Subtotal);
        var normalizedGuestEmail = request.GuestEmail?.Trim().ToLowerInvariant();

        var vouchers = await _db.Vouchers
            .AsNoTracking()
            .Where(v => v.IsActive && v.IsPublic && v.ValidTo >= now)
            .ToListAsync(ct);

        var isExistingCustomer = false;
        if (userId.HasValue)
        {
            isExistingCustomer = await _db.Orders
                .AsNoTracking()
                .AnyAsync(o => o.UserId == userId.Value && o.OrderStatus != "CANCELLED", ct);
        }
        else if (!string.IsNullOrWhiteSpace(normalizedGuestEmail))
        {
            isExistingCustomer = await _db.Orders
                .AsNoTracking()
                .AnyAsync(o => o.GuestEmail == normalizedGuestEmail && o.OrderStatus != "CANCELLED", ct);
        }

        var userUsageCounts = new Dictionary<Guid, int>();
        if (userId.HasValue || !string.IsNullOrWhiteSpace(normalizedGuestEmail))
        {
            var vIds = vouchers.Select(v => v.Id).ToList();
            var usages = await _db.VoucherUsages
                .AsNoTracking()
                .Where(u => vIds.Contains(u.VoucherId) && u.RestoredAt == null &&
                    ((userId.HasValue && u.UserId == userId.Value) ||
                     (!userId.HasValue && !string.IsNullOrWhiteSpace(normalizedGuestEmail) && u.GuestEmail == normalizedGuestEmail)))
                .GroupBy(u => u.VoucherId)
                .Select(g => new { VoucherId = g.Key, Count = g.Count() })
                .ToListAsync(ct);
            userUsageCounts = usages.ToDictionary(x => x.VoucherId, x => x.Count);
        }

        var result = new List<AvailableVoucherDto>(vouchers.Count);
        foreach (var v in vouchers)
        {
            var eval = EvaluateVoucher(
                v,
                v.Code,
                subtotal,
                now,
                userUsageCounts.GetValueOrDefault(v.Id, 0),
                isExistingCustomer,
                request.CategorySlugs,
                request.ProductSlugs,
                request.Brands);

            var shortfall = subtotal < v.MinOrderValue ? v.MinOrderValue - subtotal : 0L;
            result.Add(new AvailableVoucherDto
            {
                Code = v.Code,
                Description = v.Description ?? BuildDefaultDescription(v),
                DiscountType = v.DiscountType,
                DiscountValue = v.DiscountValue,
                MinOrderValue = v.MinOrderValue,
                MaxDiscount = v.MaxDiscount,
                ValidTo = v.ValidTo,
                IsEligible = eval.IsValid,
                EstimatedDiscount = eval.IsValid ? eval.DiscountAmount : 0L,
                ShortfallAmount = shortfall,
                IneligibleReason = eval.IsValid ? null : eval.Message
            });
        }

        var ordered = result
            .OrderByDescending(x => x.IsEligible)
            .ThenByDescending(x => x.EstimatedDiscount)
            .ThenBy(x => x.ShortfallAmount)
            .ThenBy(x => x.ValidTo)
            .ToList();

        var best = ordered.FirstOrDefault(x => x.IsEligible && x.EstimatedDiscount > 0);
        if (best is not null)
        {
            best.IsBest = true;
        }

        return ordered;
    }

    public static VoucherValidationDto EvaluateVoucher(
        Voucher? voucher,
        string requestedCode,
        long subtotal,
        DateTime utcNow,
        int userUsedCount = 0,
        bool isExistingCustomer = false,
        IReadOnlyCollection<string>? categorySlugs = null,
        IReadOnlyCollection<string>? productSlugs = null,
        IReadOnlyCollection<string>? brands = null)
    {
        if (voucher is null)
        {
            return new VoucherValidationDto
            {
                IsValid = false,
                Code = requestedCode,
                DiscountAmount = 0,
                Message = $"Mã giảm giá '{requestedCode}' không tồn tại."
            };
        }

        if (!voucher.IsActive)
        {
            return Invalid(voucher, "Mã giảm giá hiện đang tạm ngưng.");
        }

        if (utcNow < voucher.ValidFrom || utcNow > voucher.ValidTo)
        {
            return Invalid(voucher, "Mã giảm giá đã hết hạn hoặc chưa đến thời gian áp dụng.");
        }

        if (voucher.UsedCount >= voucher.UsageLimit)
        {
            return Invalid(voucher, "Mã giảm giá đã hết lượt sử dụng.");
        }

        if (voucher.MaxUsagePerUser.HasValue && userUsedCount >= voucher.MaxUsagePerUser.Value)
        {
            return Invalid(voucher, $"Bạn đã dùng hết lượt cho mã {voucher.Code}.");
        }

        if (voucher.NewCustomersOnly && isExistingCustomer)
        {
            return Invalid(voucher, $"Mã {voucher.Code} chỉ áp dụng cho khách hàng lần đầu đặt hàng.");
        }

        if (!MatchesScope(voucher.ApplicableCategorySlugsJson, categorySlugs))
        {
            return Invalid(voucher, $"Mã {voucher.Code} không áp dụng cho danh mục sản phẩm hiện tại.");
        }
        if (!MatchesScope(voucher.ApplicableProductSlugsJson, productSlugs))
        {
            return Invalid(voucher, $"Mã {voucher.Code} không áp dụng cho sản phẩm trong giỏ.");
        }
        if (!MatchesScope(voucher.ApplicableBrandsJson, brands))
        {
            return Invalid(voucher, $"Mã {voucher.Code} không áp dụng cho thương hiệu sản phẩm trong giỏ.");
        }

        if (subtotal < voucher.MinOrderValue)
        {
            return Invalid(voucher, $"Đơn hàng cần tối thiểu {FormatVnd(voucher.MinOrderValue)} để áp dụng mã {voucher.Code}.");
        }

        long discountAmount = voucher.DiscountType.ToUpperInvariant() switch
        {
            "PERCENT" => Math.Min(subtotal * voucher.DiscountValue / 100L, voucher.MaxDiscount ?? long.MaxValue),
            "FIXED" => Math.Min(voucher.DiscountValue, subtotal),
            _ => 0L
        };

        discountAmount = Math.Max(0L, Math.Min(discountAmount, subtotal));

        return new VoucherValidationDto
        {
            IsValid = true,
            Code = voucher.Code,
            DiscountAmount = discountAmount,
            Message = $"Áp dụng mã {voucher.Code} thành công, giảm {FormatVnd(discountAmount)}.",
            DiscountType = voucher.DiscountType,
            MinOrderValue = voucher.MinOrderValue,
            MaxDiscount = voucher.MaxDiscount
        };
    }

    private static bool MatchesScope(string? jsonScope, IReadOnlyCollection<string>? actualValues)
    {
        if (string.IsNullOrWhiteSpace(jsonScope)) return true;
        if (actualValues is null || actualValues.Count == 0) return true; // Keep backward compat on subtotal-only previews

        try
        {
            var allowed = JsonSerializer.Deserialize<List<string>>(jsonScope);
            if (allowed is null || allowed.Count == 0) return true;
            var allowedSet = new HashSet<string>(allowed.Select(x => x.Trim()), StringComparer.OrdinalIgnoreCase);
            return actualValues.Any(v => allowedSet.Contains(v.Trim()));
        }
        catch
        {
            return true;
        }
    }

    private static string BuildDefaultDescription(Voucher v)
    {
        if (string.Equals(v.DiscountType, "PERCENT", StringComparison.OrdinalIgnoreCase))
        {
            var maxPart = v.MaxDiscount.HasValue ? $" · Tối đa {FormatVnd(v.MaxDiscount.Value)}" : string.Empty;
            return $"Giảm {v.DiscountValue}%{maxPart}";
        }
        return $"Giảm {FormatVnd(v.DiscountValue)}";
    }

    private static VoucherValidationDto Invalid(Voucher voucher, string message) => new()
    {
        IsValid = false,
        Code = voucher.Code,
        DiscountAmount = 0,
        Message = message,
        DiscountType = voucher.DiscountType,
        MinOrderValue = voucher.MinOrderValue,
        MaxDiscount = voucher.MaxDiscount
    };
}
