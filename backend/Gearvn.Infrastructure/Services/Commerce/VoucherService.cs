using System.Globalization;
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

    public static VoucherValidationDto EvaluateVoucher(
        Voucher? voucher,
        string requestedCode,
        long subtotal,
        DateTime utcNow)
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
