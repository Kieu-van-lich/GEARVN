using System.Globalization;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/products")]
[AllowAnonymous]
public class ProductsController : ControllerBase
{
    private static readonly HashSet<string> DirectSpecKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        "layout",
        "switchType",
        "mount",
        "connection",
        "pollingRate",
        "gripShape",
        "acousticType",
        "driverType",
        "weightClass",
        "maxWeightG",
        "weightG",
        "surface",
        "material",
        "size",
        "angle"
    };

    private readonly ICatalogService _catalogService;

    public ProductsController(ICatalogService catalogService)
    {
        _catalogService = catalogService;
    }

    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<ProductSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<ProductSummaryDto>>> GetProducts(
        [FromQuery] ProductListQuery query,
        CancellationToken ct)
    {
        MergeSpecQueryParameters(query);
        var result = await _catalogService.GetProductsAsync(query, ct);
        return Ok(result);
    }

    [HttpGet("{slug}")]
    [ProducesResponseType(typeof(ProductDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ProductDetailDto>> GetProductBySlug(string slug, CancellationToken ct)
    {
        var product = await _catalogService.GetProductBySlugAsync(slug, ct);
        if (product is null)
        {
            return NotFound(new { error = "Không tìm thấy sản phẩm." });
        }

        return Ok(product);
    }

    private void MergeSpecQueryParameters(ProductListQuery query)
    {
        query.Specs ??= new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        foreach (var (rawKey, rawValues) in Request.Query)
        {
            var value = rawValues.FirstOrDefault();
            if (string.IsNullOrWhiteSpace(value))
            {
                continue;
            }

            if (rawKey.StartsWith("specs[", StringComparison.OrdinalIgnoreCase) && rawKey.EndsWith(']'))
            {
                var specKey = rawKey[6..^1].Trim();
                if (!string.IsNullOrWhiteSpace(specKey))
                {
                    query.Specs[specKey] = value;
                }
            }
            else if (rawKey.StartsWith("spec.", StringComparison.OrdinalIgnoreCase))
            {
                var specKey = rawKey[5..].Trim();
                if (!string.IsNullOrWhiteSpace(specKey))
                {
                    query.Specs[specKey] = value;
                }
            }
            else if (DirectSpecKeys.Contains(rawKey))
            {
                query.Specs[rawKey] = value;
            }
        }

        if (!query.MaxWeightG.HasValue &&
            query.Specs.TryGetValue("maxWeightG", out var maxWeightRaw) &&
            int.TryParse(maxWeightRaw.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var maxWeightG))
        {
            query.MaxWeightG = maxWeightG;
        }
    }
}
