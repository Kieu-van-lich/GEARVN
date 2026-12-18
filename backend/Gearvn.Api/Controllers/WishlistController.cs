using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace Gearvn.Api.Controllers;

public class AddWishlistRequest
{
    public Guid? ProductId { get; set; }
    public string? ProductSlug { get; set; }
    public Guid? VariantId { get; set; }
}

public class MergeWishlistRequest
{
    public List<string> ProductSlugs { get; set; } = [];
}

public class WishlistItemDto
{
    public Guid Id { get; set; }
    public Guid ProductId { get; set; }
    public string ProductSlug { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string Brand { get; set; } = string.Empty;
    public Guid? VariantId { get; set; }
    public string? VariantName { get; set; }
    public long EffectivePrice { get; set; }
    public int StockQty { get; set; }
    public string? PrimaryImageUrl { get; set; }
    public bool IsCustomizable3D { get; set; }
    public DateTime CreatedAt { get; set; }
}

[ApiController]
[Route("api/wishlist")]
[Authorize]
public class WishlistController : ControllerBase
{
    private readonly AppDbContext _db;

    public WishlistController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> GetWishlist(CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var items = await LoadDtosAsync(userId, ct);
        return Ok(items);
    }

    [HttpPost("items")]
    public async Task<IActionResult> AddItem([FromBody] AddWishlistRequest request, CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();

        Product? product = null;
        if (request.ProductId.HasValue)
        {
            product = await _db.Products.Include(p => p.Variants).FirstOrDefaultAsync(p => p.Id == request.ProductId.Value && p.Status == "ACTIVE", ct);
        }
        else if (!string.IsNullOrWhiteSpace(request.ProductSlug))
        {
            var slug = request.ProductSlug.Trim().ToLowerInvariant();
            product = await _db.Products.Include(p => p.Variants).FirstOrDefaultAsync(p => p.Slug.ToLower() == slug && p.Status == "ACTIVE", ct);
        }

        if (product is null)
        {
            return NotFound(new { error = "Không tìm thấy sản phẩm.", errorCode = "PRODUCT_NOT_FOUND" });
        }

        var existing = await _db.WishlistItems.FirstOrDefaultAsync(w => w.UserId == userId && w.ProductId == product.Id, ct);
        if (existing is null)
        {
            var variantId = request.VariantId.HasValue && product.Variants.Any(v => v.Id == request.VariantId.Value && v.IsActive)
                ? request.VariantId.Value
                : product.Variants.Where(v => v.IsActive).Select(v => (Guid?)v.Id).FirstOrDefault();

            _db.WishlistItems.Add(new WishlistItem
            {
                UserId = userId,
                ProductId = product.Id,
                VariantId = variantId,
                CreatedAt = DateTime.UtcNow
            });
            await _db.SaveChangesAsync(ct);
        }

        return Ok(await LoadDtosAsync(userId, ct));
    }

    [HttpDelete("items/{productId:guid}")]
    public async Task<IActionResult> RemoveItem(Guid productId, CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var item = await _db.WishlistItems.FirstOrDefaultAsync(w => w.UserId == userId && w.ProductId == productId, ct);
        if (item is not null)
        {
            _db.WishlistItems.Remove(item);
            await _db.SaveChangesAsync(ct);
        }
        return Ok(await LoadDtosAsync(userId, ct));
    }

    [HttpPost("merge")]
    public async Task<IActionResult> MergeGuestWishlist([FromBody] MergeWishlistRequest request, CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();
        var slugs = (request?.ProductSlugs ?? [])
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .Select(s => s.Trim().ToLowerInvariant())
            .Distinct()
            .Take(50)
            .ToList();

        if (slugs.Count > 0)
        {
            var products = await _db.Products
                .Include(p => p.Variants)
                .Where(p => p.Status == "ACTIVE" && slugs.Contains(p.Slug.ToLower()))
                .ToListAsync(ct);

            var existingIds = (await _db.WishlistItems
                .Where(w => w.UserId == userId)
                .Select(w => w.ProductId)
                .ToListAsync(ct)).ToHashSet();

            var added = false;
            foreach (var p in products)
            {
                if (existingIds.Contains(p.Id)) continue;
                _db.WishlistItems.Add(new WishlistItem
                {
                    UserId = userId,
                    ProductId = p.Id,
                    VariantId = p.Variants.Where(v => v.IsActive).Select(v => (Guid?)v.Id).FirstOrDefault(),
                    CreatedAt = DateTime.UtcNow
                });
                added = true;
            }
            if (added) await _db.SaveChangesAsync(ct);
        }

        return Ok(await LoadDtosAsync(userId, ct));
    }

    private async Task<List<WishlistItemDto>> LoadDtosAsync(Guid userId, CancellationToken ct)
    {
        var items = await _db.WishlistItems
            .AsNoTracking()
            .Include(w => w.Product).ThenInclude(p => p.Images)
            .Include(w => w.Product).ThenInclude(p => p.Variants)
            .Include(w => w.Variant)
            .Where(w => w.UserId == userId)
            .OrderByDescending(w => w.CreatedAt)
            .ToListAsync(ct);

        return items.Select(w =>
        {
            var chosenVariant = w.Variant ?? w.Product.Variants.FirstOrDefault(v => v.IsActive);
            var price = chosenVariant?.PriceOverride ?? w.Product.BasePrice;
            var stock = chosenVariant?.StockQty ?? w.Product.Variants.Where(v => v.IsActive).Sum(v => v.StockQty);
            var img = w.Product.Images.OrderByDescending(i => i.IsPrimary).ThenBy(i => i.SortOrder).Select(i => i.Url).FirstOrDefault();
            return new WishlistItemDto
            {
                Id = w.Id,
                ProductId = w.ProductId,
                ProductSlug = w.Product.Slug,
                ProductName = w.Product.Name,
                Brand = w.Product.Brand,
                VariantId = chosenVariant?.Id,
                VariantName = chosenVariant?.Name,
                EffectivePrice = price,
                StockQty = stock,
                PrimaryImageUrl = img,
                IsCustomizable3D = w.Product.IsCustomizable3D,
                CreatedAt = w.CreatedAt
            };
        }).ToList();
    }

    private bool TryGetUserId(out Guid userId)
    {
        var raw = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(raw, out userId);
    }
}
