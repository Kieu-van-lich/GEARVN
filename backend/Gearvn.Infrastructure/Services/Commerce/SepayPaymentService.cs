using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Gearvn.Infrastructure.Services.Commerce;

public partial class SepayPaymentService : ISepayPaymentService
{
    private const string ApikeyPrefix = "Apikey ";
    private readonly AppDbContext _db;
    private readonly IConfiguration _configuration;
    private readonly ILogger<SepayPaymentService> _logger;

    public SepayPaymentService(
        AppDbContext db,
        IConfiguration configuration,
        ILogger<SepayPaymentService> logger)
    {
        _db = db;
        _configuration = configuration;
        _logger = logger;
    }

    [GeneratedRegex(@"GVN[A-Z0-9]{8,20}", RegexOptions.IgnoreCase | RegexOptions.Compiled)]
    private static partial Regex OrderCodeRegex();

    public async Task<CommerceResult<SepayWebhookResultDto>> ProcessWebhookAsync(
        string? authorizationHeader,
        SepayWebhookPayload payload,
        string rawPayloadJson,
        CancellationToken ct = default)
    {
        var configuredApiKey = _configuration["SePay:WebhookApiKey"];
        if (!IsValidApikeyHeader(authorizationHeader, configuredApiKey))
        {
            return CommerceResult<SepayWebhookResultDto>.Failure(401, "Unauthorized SePay webhook API key.");
        }

        if (!string.Equals(payload.TransferType?.Trim(), "in", StringComparison.OrdinalIgnoreCase))
        {
            return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
            {
                Success = true,
                Status = "ignored",
                Message = "Bỏ qua giao dịch không phải chuyển tiền vào."
            });
        }

        var externalTxId = payload.GetExternalTxId();
        if (string.IsNullOrWhiteSpace(externalTxId))
        {
            return CommerceResult<SepayWebhookResultDto>.Failure(400, "Thiếu mã giao dịch SePay.");
        }

        var existingTx = await _db.PaymentTransactions
            .AsNoTracking()
            .Where(t => t.ExternalTxId == externalTxId)
            .Select(t => new { t.OrderId })
            .FirstOrDefaultAsync(ct);

        if (existingTx is not null)
        {
            var existingOrderCode = await _db.Orders
                .AsNoTracking()
                .Where(o => o.Id == existingTx.OrderId)
                .Select(o => o.OrderCode)
                .FirstOrDefaultAsync(ct);

            return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
            {
                Success = true,
                Status = "already_processed",
                AlreadyProcessed = true,
                OrderCode = existingOrderCode,
                Message = "Giao dịch đã được xử lý trước đó."
            });
        }

        var extractedOrderCode = ExtractOrderCode(payload.Code, payload.Content, payload.Description);
        if (string.IsNullOrWhiteSpace(extractedOrderCode))
        {
            return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
            {
                Success = true,
                Status = "ignored",
                Message = "Không tìm thấy mã đơn hàng GEARVN trong nội dung chuyển khoản."
            });
        }

        var order = await _db.Orders
            .FirstOrDefaultAsync(o => o.OrderCode.ToUpper() == extractedOrderCode, ct);

        if (order is null)
        {
            return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
            {
                Success = true,
                Status = "ignored",
                OrderCode = extractedOrderCode,
                Message = $"Không tìm thấy đơn hàng {extractedOrderCode}."
            });
        }

        if (string.Equals(order.SepayTransactionId, externalTxId, StringComparison.OrdinalIgnoreCase))
        {
            return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
            {
                Success = true,
                Status = "already_processed",
                AlreadyProcessed = true,
                OrderCode = order.OrderCode,
                Message = "Giao dịch đã được ghi nhận trên đơn hàng."
            });
        }

        if (payload.TransferAmount < order.TotalAmount)
        {
            _logger.LogWarning(
                "SePay underpayment for Order {OrderCode}: received {Received} < expected {Expected}",
                order.OrderCode,
                payload.TransferAmount,
                order.TotalAmount);

            return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
            {
                Success = false,
                Status = "amount_mismatch",
                AlreadyProcessed = false,
                OrderCode = order.OrderCode,
                Message = $"Số tiền chuyển ({payload.TransferAmount:N0}₫) nhỏ hơn tổng đơn hàng ({order.TotalAmount:N0}₫)."
            });
        }

        var now = DateTime.UtcNow;
        order.PaymentStatus = "PAID";
        order.SepayTransactionId = externalTxId;
        order.PaidAt = now;

        if (string.Equals(order.OrderStatus, "PENDING", StringComparison.OrdinalIgnoreCase))
        {
            order.OrderStatus = "CONFIRMED";
            _db.OrderStatusHistories.Add(new OrderStatusHistory
            {
                OrderId = order.Id,
                FromStatus = "PENDING",
                ToStatus = "CONFIRMED",
                ChangedBy = "SEPAY_WEBHOOK",
                Note = $"Thanh toán SePay VietQR #{externalTxId} ({payload.TransferAmount:N0}₫).",
                CreatedAt = now
            });
        }

        _db.PaymentTransactions.Add(new PaymentTransaction
        {
            OrderId = order.Id,
            Gateway = "SEPAY",
            ExternalTxId = externalTxId,
            TransferAmount = payload.TransferAmount,
            Content = payload.Content,
            ReferenceCode = payload.ReferenceCode,
            RawPayloadJson = string.IsNullOrWhiteSpace(rawPayloadJson) ? null : rawPayloadJson,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(ct);

        return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
        {
            Success = true,
            Status = "processed",
            AlreadyProcessed = false,
            OrderCode = order.OrderCode,
            Message = $"Đã xác nhận thanh toán đơn hàng {order.OrderCode}."
        });
    }

    private static bool IsValidApikeyHeader(string? authorizationHeader, string? configuredApiKey)
    {
        if (string.IsNullOrWhiteSpace(configuredApiKey) || string.IsNullOrWhiteSpace(authorizationHeader))
        {
            return false;
        }

        if (!authorizationHeader.StartsWith(ApikeyPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        var providedKey = authorizationHeader[ApikeyPrefix.Length..].Trim();
        var expectedBytes = Encoding.UTF8.GetBytes(configuredApiKey.Trim());
        var providedBytes = Encoding.UTF8.GetBytes(providedKey);

        return CryptographicOperations.FixedTimeEquals(expectedBytes, providedBytes);
    }

    private static string? ExtractOrderCode(params string?[] fields)
    {
        foreach (var field in fields)
        {
            if (string.IsNullOrWhiteSpace(field))
            {
                continue;
            }

            var match = OrderCodeRegex().Match(field);
            if (match.Success)
            {
                return match.Value.ToUpperInvariant();
            }
        }

        return null;
    }
}
