using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using Gearvn.Core.Constants;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Api.Controllers;

public class BackInStockSubscribeRequest
{
    public string Email { get; set; } = string.Empty;
}

public class CreateReviewRequest
{
    public int Rating { get; set; }
    public string? Comment { get; set; }
}

public class ReviewItemDto
{
    public Guid Id { get; set; }
    public Guid ProductId { get; set; }
    public string ProductSlug { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string AuthorName { get; set; } = string.Empty;
    public int Rating { get; set; }
    public string? Comment { get; set; }
    public bool IsVerifiedPurchase { get; set; }
    public string Status { get; set; } = "APPROVED";
    public DateTime CreatedAt { get; set; }
}

public class ReviewSummaryDto
{
    public double AverageRating { get; set; }
    public int TotalCount { get; set; }
    public Dictionary<int, int> Histogram { get; set; } = new() { [5] = 0, [4] = 0, [3] = 0, [2] = 0, [1] = 0 };
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 10;
    public List<ReviewItemDto> Items { get; set; } = [];
}

public class ModerateReviewRequest
{
    public string Status { get; set; } = "APPROVED"; // APPROVED | HIDDEN
}

[ApiController]
[Route("api/products")]
public class ProductEngagementController : ControllerBase
{
    private readonly AppDbContext _db;

    public ProductEngagementController(AppDbContext db)
    {
        _db = db;
    }

    [HttpPost("variants/{variantId:guid}/back-in-stock")]
    [AllowAnonymous]
    public async Task<IActionResult> SubscribeBackInStock(Guid variantId, [FromBody] BackInStockSubscribeRequest request, CancellationToken ct)
    {
        var email = request?.Email?.Trim().ToLowerInvariant() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
        {
            return BadRequest(new { error = "Vui lòng nhập địa chỉ email hợp lệ.", errorCode = "INVALID_EMAIL" });
        }

        var variant = await _db.ProductVariants.Include(v => v.Product).FirstOrDefaultAsync(v => v.Id == variantId && v.IsActive, ct);
        if (variant is null)
        {
            return NotFound(new { error = "Không tìm thấy biến thể sản phẩm.", errorCode = "VARIANT_NOT_FOUND" });
        }

        if (variant.StockQty > 0)
        {
            return BadRequest(new { error = "Biến thể này hiện đang còn hàng.", errorCode = "ALREADY_IN_STOCK" });
        }

        TryGetUserId(out var userId);
        var existing = await _db.BackInStockSubscriptions.FirstOrDefaultAsync(b => b.VariantId == variantId && b.Email == email, ct);
        if (existing is null)
        {
            _db.BackInStockSubscriptions.Add(new BackInStockSubscription
            {
                ProductId = variant.ProductId,
                VariantId = variant.Id,
                UserId = userId == Guid.Empty ? null : userId,
                Email = email,
                IsNotified = false,
                CreatedAt = DateTime.UtcNow
            });
            await _db.SaveChangesAsync(ct);
        }
        else if (existing.IsNotified)
        {
            existing.IsNotified = false;
            existing.NotifiedAt = null;
            await _db.SaveChangesAsync(ct);
        }

        return Ok(new { message = "Đã đăng ký nhận thông báo khi sản phẩm có hàng trở lại." });
    }

    [HttpDelete("variants/{variantId:guid}/back-in-stock")]
    [AllowAnonymous]
    public async Task<IActionResult> UnsubscribeBackInStock(Guid variantId, [FromQuery] string email, CancellationToken ct)
    {
        var cleanEmail = email?.Trim().ToLowerInvariant() ?? string.Empty;
        var existing = await _db.BackInStockSubscriptions.FirstOrDefaultAsync(b => b.VariantId == variantId && b.Email == cleanEmail, ct);
        if (existing is not null)
        {
            _db.BackInStockSubscriptions.Remove(existing);
            await _db.SaveChangesAsync(ct);
        }
        return NoContent();
    }

    [HttpGet("{slug}/reviews")]
    [AllowAnonymous]
    public async Task<IActionResult> GetReviews(string slug, [FromQuery] int page = 1, [FromQuery] int pageSize = 10, CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var normSlug = slug.Trim().ToLowerInvariant();
        var product = await _db.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Slug.ToLower() == normSlug, ct);
        if (product is null)
        {
            return NotFound(new { error = "Không tìm thấy sản phẩm.", errorCode = "PRODUCT_NOT_FOUND" });
        }

        var approvedQuery = _db.Reviews
            .AsNoTracking()
            .Include(r => r.User)
            .Where(r => r.ProductId == product.Id && r.Status == "APPROVED");

        var allRatings = await approvedQuery.Select(r => r.Rating).ToListAsync(ct);
        var histogram = new Dictionary<int, int> { [5] = 0, [4] = 0, [3] = 0, [2] = 0, [1] = 0 };
        foreach (var r in allRatings)
        {
            if (r is >= 1 and <= 5) histogram[r]++;
        }

        var paged = await approvedQuery
            .OrderByDescending(r => r.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new ReviewItemDto
            {
                Id = r.Id,
                ProductId = r.ProductId,
                ProductSlug = product.Slug,
                ProductName = product.Name,
                AuthorName = r.User.FullName,
                Rating = r.Rating,
                Comment = r.Comment,
                IsVerifiedPurchase = r.IsVerifiedPurchase,
                Status = r.Status,
                CreatedAt = r.CreatedAt
            })
            .ToListAsync(ct);

        return Ok(new ReviewSummaryDto
        {
            AverageRating = allRatings.Count > 0 ? Math.Round(allRatings.Average(), 1) : 0,
            TotalCount = allRatings.Count,
            Histogram = histogram,
            Page = page,
            PageSize = pageSize,
            Items = paged
        });
    }

    [HttpPost("{slug}/reviews")]
    [Authorize]
    public async Task<IActionResult> CreateReview(string slug, [FromBody] CreateReviewRequest request, CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        if (request.Rating < 1 || request.Rating > 5)
        {
            return BadRequest(new { error = "Số sao đánh giá phải từ 1 đến 5.", errorCode = "INVALID_RATING" });
        }

        var normSlug = slug.Trim().ToLowerInvariant();
        var product = await _db.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Slug.ToLower() == normSlug, ct);
        if (product is null)
        {
            return NotFound(new { error = "Không tìm thấy sản phẩm.", errorCode = "PRODUCT_NOT_FOUND" });
        }

        var existing = await _db.Reviews.AnyAsync(r => r.ProductId == product.Id && r.UserId == userId, ct);
        if (existing)
        {
            return Conflict(new { error = "Bạn đã đánh giá sản phẩm này rồi.", errorCode = "REVIEW_ALREADY_EXISTS" });
        }

        var hasPurchased = await _db.OrderItems
            .AsNoTracking()
            .AnyAsync(oi => oi.ProductId == product.Id
                && oi.Order.UserId == userId
                && oi.Order.OrderStatus != "CANCELLED"
                && oi.Order.OrderStatus != "RETURNED", ct);

        if (!hasPurchased)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new
            {
                error = "Chỉ khách hàng đã mua sản phẩm này (đơn không bị hủy) mới có thể gửi đánh giá.",
                errorCode = "VERIFIED_PURCHASE_REQUIRED"
            });
        }

        var user = await _db.Users.AsNoTracking().FirstAsync(u => u.Id == userId, ct);
        var review = new Review
        {
            ProductId = product.Id,
            UserId = userId,
            Rating = request.Rating,
            Comment = string.IsNullOrWhiteSpace(request.Comment) ? null : request.Comment.Trim(),
            IsVerifiedPurchase = true,
            Status = "APPROVED",
            CreatedAt = DateTime.UtcNow
        };
        _db.Reviews.Add(review);
        await _db.SaveChangesAsync(ct);

        return StatusCode(StatusCodes.Status201Created, new ReviewItemDto
        {
            Id = review.Id,
            ProductId = review.ProductId,
            ProductSlug = product.Slug,
            ProductName = product.Name,
            AuthorName = user.FullName,
            Rating = review.Rating,
            Comment = review.Comment,
            IsVerifiedPurchase = true,
            Status = review.Status,
            CreatedAt = review.CreatedAt
        });
    }

    private bool TryGetUserId(out Guid userId)
    {
        var raw = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(raw, out userId);
    }
}

[ApiController]
[Route("api/admin/reviews")]
[Authorize(Roles = $"{RoleNames.Admin},{RoleNames.Staff}")]
public class AdminReviewsController : ControllerBase
{
    private readonly AppDbContext _db;

    public AdminReviewsController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> ListReviews([FromQuery] string? status = null, CancellationToken ct = default)
    {
        var query = _db.Reviews.AsNoTracking().Include(r => r.Product).Include(r => r.User).AsQueryable();
        if (!string.IsNullOrWhiteSpace(status))
        {
            var s = status.Trim().ToUpperInvariant();
            query = query.Where(r => r.Status == s);
        }

        var items = await query.OrderByDescending(r => r.CreatedAt).Take(100)
            .Select(r => new ReviewItemDto
            {
                Id = r.Id,
                ProductId = r.ProductId,
                ProductSlug = r.Product.Slug,
                ProductName = r.Product.Name,
                AuthorName = r.User.FullName,
                Rating = r.Rating,
                Comment = r.Comment,
                IsVerifiedPurchase = r.IsVerifiedPurchase,
                Status = r.Status,
                CreatedAt = r.CreatedAt
            })
            .ToListAsync(ct);

        return Ok(items);
    }

    [HttpPatch("{id:guid}")]
    public async Task<IActionResult> Moderate(Guid id, [FromBody] ModerateReviewRequest request, CancellationToken ct)
    {
        var nextStatus = request?.Status?.Trim().ToUpperInvariant();
        if (nextStatus is not ("APPROVED" or "HIDDEN"))
        {
            return BadRequest(new { error = "Trạng thái chỉ chấp nhận APPROVED hoặc HIDDEN.", errorCode = "INVALID_STATUS" });
        }

        var review = await _db.Reviews.FirstOrDefaultAsync(r => r.Id == id, ct);
        if (review is null) return NotFound();

        review.Status = nextStatus;
        review.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = review.Id, status = review.Status });
    }
}
