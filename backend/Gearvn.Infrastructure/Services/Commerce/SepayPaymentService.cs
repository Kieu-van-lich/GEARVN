using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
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
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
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
        var isSandbox = IsSandboxMode();
        var configuredApiKey = isSandbox
            ? _configuration["SePay:Sandbox:WebhookApiKey"]
            : _configuration["SePay:WebhookApiKey"];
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
                IsSandbox = isSandbox,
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
            .Select(t => new { t.OrderId, t.ReferenceCode })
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
                ExternalTxId = externalTxId,
                ReferenceCode = existingTx.ReferenceCode ?? payload.ReferenceCode,
                IsSandbox = isSandbox,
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
                IsSandbox = isSandbox,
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
                IsSandbox = isSandbox,
                Message = $"Không tìm thấy đơn hàng {extractedOrderCode}."
            });
        }

        if (string.Equals(order.SepayTransactionId, externalTxId, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(order.PaymentStatus, "PAID", StringComparison.OrdinalIgnoreCase))
        {
            return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
            {
                Success = true,
                Status = "already_processed",
                AlreadyProcessed = true,
                OrderCode = order.OrderCode,
                ExternalTxId = order.SepayTransactionId ?? externalTxId,
                ReferenceCode = payload.ReferenceCode,
                IsSandbox = isSandbox,
                Message = "Giao dịch đã được ghi nhận trên đơn hàng."
            });
        }

        if (order.OrderStatus is "CANCELLED" or "RETURNED" || order.PaymentStatus is "EXPIRED" or "REFUNDED")
        {
            var reconcileNow = DateTime.UtcNow;
            _db.PaymentTransactions.Add(new PaymentTransaction
            {
                OrderId = order.Id,
                Gateway = isSandbox ? "SEPAY_SANDBOX" : "SEPAY",
                ExternalTxId = externalTxId,
                TransferAmount = payload.TransferAmount,
                Content = payload.Content,
                ReferenceCode = payload.ReferenceCode,
                RawPayloadJson = string.IsNullOrWhiteSpace(rawPayloadJson) ? null : rawPayloadJson,
                CreatedAt = reconcileNow
            });
            _db.OrderStatusHistories.Add(new OrderStatusHistory
            {
                OrderId = order.Id,
                FromStatus = order.OrderStatus,
                ToStatus = order.OrderStatus,
                ChangedBy = isSandbox ? "SEPAY_SANDBOX" : "SEPAY_WEBHOOK",
                Note = $"[ĐỐI SOÁT] Nhận chuyển khoản muộn #{externalTxId} ({payload.TransferAmount:N0}₫) khi đơn đang ở trạng thái {order.OrderStatus}/{order.PaymentStatus}.",
                CreatedAt = reconcileNow
            });
            try
            {
                await _db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
                {
                    Success = true,
                    Status = "already_processed",
                    AlreadyProcessed = true,
                    OrderCode = order.OrderCode,
                    ExternalTxId = externalTxId,
                    ReferenceCode = payload.ReferenceCode,
                    IsSandbox = isSandbox,
                    Message = "Giao dịch đã được ghi nhận đối soát trước đó."
                });
            }

            return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
            {
                Success = false,
                Status = "late_payment_reconciliation",
                AlreadyProcessed = false,
                OrderCode = order.OrderCode,
                ExternalTxId = externalTxId,
                ReferenceCode = payload.ReferenceCode,
                IsSandbox = isSandbox,
                Message = $"Đơn hàng {order.OrderCode} đang ở trạng thái {order.OrderStatus}/{order.PaymentStatus}; giao dịch đã được ghi nhận để đối soát hoàn tiền."
            });
        }

        if (payload.TransferAmount < order.TotalAmount)
        {
            _logger.LogWarning(
                "SePay underpayment for Order {OrderCode}: received {Received} < expected {Expected}",
                order.OrderCode,
                payload.TransferAmount,
                order.TotalAmount);

            _db.OrderStatusHistories.Add(new OrderStatusHistory
            {
                OrderId = order.Id,
                FromStatus = order.OrderStatus,
                ToStatus = order.OrderStatus,
                ChangedBy = isSandbox ? "SEPAY_SANDBOX" : "SEPAY_WEBHOOK",
                Note = $"[ĐỐI SOÁT] Chuyển khoản thiếu #{externalTxId}: nhận {payload.TransferAmount:N0}₫ / cần {order.TotalAmount:N0}₫.",
                CreatedAt = DateTime.UtcNow
            });
            await _db.SaveChangesAsync(ct);

            return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
            {
                Success = false,
                Status = "amount_mismatch",
                AlreadyProcessed = false,
                OrderCode = order.OrderCode,
                ExternalTxId = externalTxId,
                ReferenceCode = payload.ReferenceCode,
                IsSandbox = isSandbox,
                Message = $"Số tiền chuyển ({payload.TransferAmount:N0}₫) nhỏ hơn tổng đơn hàng ({order.TotalAmount:N0}₫)."
            });
        }

        var now = DateTime.UtcNow;
        var isRelational = _db.Database.IsRelational();
        await using var tx = isRelational ? await _db.Database.BeginTransactionAsync(ct) : null;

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
                ChangedBy = isSandbox ? "SEPAY_SANDBOX" : "SEPAY_WEBHOOK",
                Note = isSandbox
                    ? $"[SANDBOX] Thanh toán SePay VietQR #{externalTxId} ({payload.TransferAmount:N0}₫)."
                    : $"Thanh toán SePay VietQR #{externalTxId} ({payload.TransferAmount:N0}₫).",
                CreatedAt = now
            });
        }

        _db.PaymentTransactions.Add(new PaymentTransaction
        {
            OrderId = order.Id,
            Gateway = isSandbox ? "SEPAY_SANDBOX" : "SEPAY",
            ExternalTxId = externalTxId,
            TransferAmount = payload.TransferAmount,
            Content = payload.Content,
            ReferenceCode = payload.ReferenceCode,
            RawPayloadJson = string.IsNullOrWhiteSpace(rawPayloadJson) ? null : rawPayloadJson,
            CreatedAt = now
        });

        try
        {
            await _db.SaveChangesAsync(ct);
            if (tx is not null)
            {
                await tx.CommitAsync(ct);
            }
        }
        catch (DbUpdateException)
        {
            if (tx is not null)
            {
                await tx.RollbackAsync(ct);
            }
            return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
            {
                Success = true,
                Status = "already_processed",
                AlreadyProcessed = true,
                OrderCode = order.OrderCode,
                ExternalTxId = externalTxId,
                ReferenceCode = payload.ReferenceCode,
                IsSandbox = isSandbox,
                Message = "Giao dịch đã được xử lý trước đó."
            });
        }

        return CommerceResult<SepayWebhookResultDto>.Success(200, new SepayWebhookResultDto
        {
            Success = true,
            Status = "processed",
            AlreadyProcessed = false,
            OrderCode = order.OrderCode,
            ExternalTxId = externalTxId,
            ReferenceCode = payload.ReferenceCode,
            IsSandbox = isSandbox,
            Message = isSandbox
                ? $"[SANDBOX] Đã xác nhận thanh toán đơn hàng {order.OrderCode}."
                : $"Đã xác nhận thanh toán đơn hàng {order.OrderCode}."
        });
    }

    public async Task<CommerceResult<SepayWebhookResultDto>> SimulateSandboxPaymentAsync(
        string orderCode,
        CancellationToken ct = default)
    {
        if (!IsSandboxMode())
        {
            return CommerceResult<SepayWebhookResultDto>.Failure(
                403,
                "Chế độ SePay Sandbox đang tắt. Không thể mô phỏng thanh toán trong môi trường Live.");
        }

        if (string.IsNullOrWhiteSpace(orderCode))
        {
            return CommerceResult<SepayWebhookResultDto>.Failure(400, "Vui lòng cung cấp mã đơn hàng (orderCode).");
        }

        var sandboxWebhookKey = _configuration["SePay:Sandbox:WebhookApiKey"];
        if (string.IsNullOrWhiteSpace(sandboxWebhookKey))
        {
            return CommerceResult<SepayWebhookResultDto>.Failure(
                500,
                "Chưa cấu hình SePay:Sandbox:WebhookApiKey cho chế độ Sandbox.");
        }

        var normalizedCode = orderCode.Trim().ToUpperInvariant();
        var order = await _db.Orders
            .AsNoTracking()
            .FirstOrDefaultAsync(o => o.OrderCode.ToUpper() == normalizedCode, ct);

        if (order is null)
        {
            return CommerceResult<SepayWebhookResultDto>.Failure(404, $"Không tìm thấy đơn hàng {normalizedCode}.");
        }

        if (!string.Equals(order.PaymentMethod, "SEPAY_VIETQR", StringComparison.OrdinalIgnoreCase))
        {
            return CommerceResult<SepayWebhookResultDto>.Failure(
                400,
                "Chỉ hỗ trợ mô phỏng thanh toán cho đơn hàng sử dụng phương thức SEPAY_VIETQR.");
        }

        if (string.Equals(order.OrderStatus, "CANCELLED", StringComparison.OrdinalIgnoreCase))
        {
            return CommerceResult<SepayWebhookResultDto>.Failure(
                400,
                "Đơn hàng đã bị hủy, không thể mô phỏng thanh toán.");
        }

        var rawInt = BitConverter.ToInt64(order.Id.ToByteArray(), 0) & 0x0FFF_FFFF_FFFF_FFFFL;
        var sandboxTxId = (rawInt % 8_999_999_999L) + 1_000_000_000L;
        var sandboxBank = _configuration["SePay:Sandbox:BankCode"] ?? "MB";
        var sandboxAcc = _configuration["SePay:Sandbox:AccountNumber"] ?? "0000000001";
        var referenceCode = $"SBX-{order.OrderCode}";

        var payload = new SepayWebhookPayload
        {
            Id = JsonSerializer.SerializeToElement(sandboxTxId),
            Gateway = sandboxBank,
            TransactionDate = DateTime.UtcNow.AddHours(7).ToString("yyyy-MM-dd HH:mm:ss"),
            AccountNumber = sandboxAcc,
            Code = order.OrderCode,
            Content = $"SEPAY SANDBOX {order.OrderCode}",
            TransferType = "in",
            TransferAmount = order.TotalAmount,
            ReferenceCode = referenceCode,
            Description = $"[SANDBOX] Mô phỏng thanh toán SePay VietQR cho đơn {order.OrderCode}"
        };

        var rawJson = JsonSerializer.Serialize(payload, JsonOptions);
        return await ProcessWebhookAsync($"{ApikeyPrefix}{sandboxWebhookKey}", payload, rawJson, ct);
    }

    private bool IsSandboxMode() =>
        bool.TryParse(_configuration["SePay:SandboxMode"], out var parsed) && parsed;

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
