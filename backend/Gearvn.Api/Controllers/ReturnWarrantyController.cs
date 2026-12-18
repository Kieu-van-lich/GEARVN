using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using Gearvn.Core.Constants;
using Gearvn.Core.Entities;
using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Api.Controllers;

public class CreateReturnWarrantyRequest
{
    public Guid OrderItemId { get; set; }
    public string RequestType { get; set; } = "RETURN"; // RETURN | WARRANTY
    public string Reason { get; set; } = string.Empty;
}

public class UpdateReturnWarrantyStatusRequest
{
    public string Status { get; set; } = "APPROVED"; // APPROVED | REJECTED | COMPLETED
    public string? ResolutionNote { get; set; }
}

public class ReturnWarrantyDto
{
    public Guid Id { get; set; }
    public Guid OrderId { get; set; }
    public string OrderCode { get; set; } = string.Empty;
    public Guid OrderItemId { get; set; }
    public string ProductName { get; set; } = string.Empty;
    public string RequestType { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string? ResolutionNote { get; set; }
    public string PolicySnapshotJson { get; set; } = "{}";
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

[ApiController]
public class ReturnWarrantyController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IConfiguration _config;

    public ReturnWarrantyController(AppDbContext db, IConfiguration config)
    {
        _db = db;
        _config = config;
    }

    [HttpPost("api/orders/{orderCode}/returns")]
    [Authorize]
    public async Task<IActionResult> CreateRequest(string orderCode, [FromBody] CreateReturnWarrantyRequest request, CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var reqType = request?.RequestType?.Trim().ToUpperInvariant() ?? "RETURN";
        if (reqType is not ("RETURN" or "WARRANTY"))
        {
            return BadRequest(new { error = "Loại yêu cầu chỉ hỗ trợ RETURN hoặc WARRANTY.", errorCode = "INVALID_REQUEST_TYPE" });
        }
        if (string.IsNullOrWhiteSpace(request?.Reason) || request.Reason.Trim().Length < 5)
        {
            return BadRequest(new { error = "Vui lòng mô tả lý do tối thiểu 5 ký tự.", errorCode = "INVALID_REASON" });
        }

        var normCode = orderCode.Trim().ToUpperInvariant();
        var order = await _db.Orders.Include(o => o.Items).FirstOrDefaultAsync(o => o.OrderCode.ToUpper() == normCode, ct);
        if (order is null) return NotFound(new { error = "Không tìm thấy đơn hàng.", errorCode = "ORDER_NOT_FOUND" });
        if (order.UserId != userId) return StatusCode(StatusCodes.Status403Forbidden, new { error = "Bạn không có quyền thao tác đơn hàng này.", errorCode = "FORBIDDEN" });

        var item = order.Items.FirstOrDefault(i => i.Id == request.OrderItemId);
        if (item is null) return BadRequest(new { error = "Sản phẩm không thuộc đơn hàng này.", errorCode = "ITEM_NOT_FOUND" });

        if (order.OrderStatus is not ("DELIVERED" or "COMPLETED"))
        {
            return BadRequest(new { error = "Chỉ có thể gửi yêu cầu đổi trả/bảo hành cho đơn hàng đã giao.", errorCode = "ORDER_NOT_DELIVERED" });
        }

        var returnWindowDays = _config.GetValue<int?>("ReturnWarrantyPolicy:ReturnWindowDays") ?? 7;
        var warrantyWindowDays = _config.GetValue<int?>("ReturnWarrantyPolicy:WarrantyWindowDays") ?? 365;
        var policyNote = _config["ReturnWarrantyPolicy:PolicyStatusNote"] ?? "Chính sách chính thức GEARVN Atelier: đổi trả trong 7 ngày và bảo hành 12 tháng (365 ngày).";
        var maxDays = reqType == "RETURN" ? returnWindowDays : warrantyWindowDays;

        if ((DateTime.UtcNow - order.CreatedAt).TotalDays > maxDays)
        {
            return BadRequest(new
            {
                error = $"Đã quá thời hạn {maxDays} ngày cho yêu cầu {(reqType == "RETURN" ? "đổi trả" : "bảo hành")}.",
                errorCode = "POLICY_WINDOW_EXPIRED"
            });
        }

        var entity = new ReturnWarrantyRequest
        {
            OrderId = order.Id,
            OrderItemId = item.Id,
            UserId = userId,
            RequestType = reqType,
            Reason = request.Reason.Trim(),
            Status = "SUBMITTED",
            PolicySnapshotJson = JsonSerializer.Serialize(new
            {
                returnWindowDays,
                warrantyWindowDays,
                policyNote
            }),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        _db.ReturnWarrantyRequests.Add(entity);
        await _db.SaveChangesAsync(ct);

        return StatusCode(StatusCodes.Status201Created, new ReturnWarrantyDto
        {
            Id = entity.Id,
            OrderId = order.Id,
            OrderCode = order.OrderCode,
            OrderItemId = item.Id,
            ProductName = item.ProductNameSnapshot,
            RequestType = entity.RequestType,
            Reason = entity.Reason,
            Status = entity.Status,
            PolicySnapshotJson = entity.PolicySnapshotJson,
            CreatedAt = entity.CreatedAt,
            UpdatedAt = entity.UpdatedAt
        });
    }

    [HttpGet("api/orders/returns/my")]
    [Authorize]
    public async Task<IActionResult> GetMyRequests(CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var items = await _db.ReturnWarrantyRequests
            .AsNoTracking()
            .Include(r => r.Order)
            .Include(r => r.OrderItem)
            .Where(r => r.UserId == userId)
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new ReturnWarrantyDto
            {
                Id = r.Id,
                OrderId = r.OrderId,
                OrderCode = r.Order.OrderCode,
                OrderItemId = r.OrderItemId,
                ProductName = r.OrderItem.ProductNameSnapshot,
                RequestType = r.RequestType,
                Reason = r.Reason,
                Status = r.Status,
                ResolutionNote = r.ResolutionNote,
                PolicySnapshotJson = r.PolicySnapshotJson,
                CreatedAt = r.CreatedAt,
                UpdatedAt = r.UpdatedAt
            })
            .ToListAsync(ct);

        return Ok(items);
    }

    [HttpGet("api/admin/returns")]
    [Authorize(Roles = $"{RoleNames.Admin},{RoleNames.Staff}")]
    public async Task<IActionResult> AdminList(CancellationToken ct)
    {
        var items = await _db.ReturnWarrantyRequests
            .AsNoTracking()
            .Include(r => r.Order)
            .Include(r => r.OrderItem)
            .OrderByDescending(r => r.CreatedAt)
            .Take(100)
            .Select(r => new ReturnWarrantyDto
            {
                Id = r.Id,
                OrderId = r.OrderId,
                OrderCode = r.Order.OrderCode,
                OrderItemId = r.OrderItemId,
                ProductName = r.OrderItem.ProductNameSnapshot,
                RequestType = r.RequestType,
                Reason = r.Reason,
                Status = r.Status,
                ResolutionNote = r.ResolutionNote,
                PolicySnapshotJson = r.PolicySnapshotJson,
                CreatedAt = r.CreatedAt,
                UpdatedAt = r.UpdatedAt
            })
            .ToListAsync(ct);

        return Ok(items);
    }

    [HttpPatch("api/admin/returns/{id:guid}")]
    [Authorize(Roles = $"{RoleNames.Admin},{RoleNames.Staff}")]
    public async Task<IActionResult> AdminUpdate(Guid id, [FromBody] UpdateReturnWarrantyStatusRequest request, CancellationToken ct)
    {
        var nextStatus = request?.Status?.Trim().ToUpperInvariant();
        if (nextStatus is not ("APPROVED" or "REJECTED" or "COMPLETED"))
        {
            return BadRequest(new { error = "Trạng thái không hợp lệ.", errorCode = "INVALID_STATUS" });
        }

        var entity = await _db.ReturnWarrantyRequests.FirstOrDefaultAsync(r => r.Id == id, ct);
        if (entity is null) return NotFound();

        entity.Status = nextStatus;
        entity.ResolutionNote = string.IsNullOrWhiteSpace(request?.ResolutionNote) ? null : request.ResolutionNote.Trim();
        entity.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return Ok(new { id = entity.Id, status = entity.Status, resolutionNote = entity.ResolutionNote });
    }

    private bool TryGetUserId(out Guid userId)
    {
        var raw = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(raw, out userId);
    }
}
