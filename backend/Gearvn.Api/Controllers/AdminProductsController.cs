using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize(Roles = $"{RoleNames.Admin},{RoleNames.Staff}")]
public class AdminProductsController : ControllerBase
{
    private readonly IAdminCatalogService _catalogService;

    public AdminProductsController(IAdminCatalogService catalogService)
    {
        _catalogService = catalogService;
    }

    [HttpGet("categories")]
    [ProducesResponseType(typeof(List<AdminCategoryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<List<AdminCategoryDto>>> GetCategories(CancellationToken ct)
    {
        var list = await _catalogService.GetCategoriesAsync(ct);
        return Ok(list);
    }

    [HttpPost("categories")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(AdminCategoryDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateCategory([FromBody] CreateAdminCategoryRequest request, CancellationToken ct)
    {
        var result = await _catalogService.CreateCategoryAsync(request, ct);
        return ToActionResult(result);
    }

    [HttpPatch("categories/{id:guid}")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(AdminCategoryDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateCategory(Guid id, [FromBody] UpdateAdminCategoryRequest request, CancellationToken ct)
    {
        var result = await _catalogService.UpdateCategoryAsync(id, request, ct);
        return ToActionResult(result);
    }

    [HttpDelete("categories/{id:guid}")]
    [Authorize(Roles = RoleNames.Admin)]
    public async Task<IActionResult> DeactivateCategory(Guid id, CancellationToken ct)
    {
        var result = await _catalogService.DeactivateCategoryAsync(id, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return NoContent();
    }

    [HttpGet("products")]
    [ProducesResponseType(typeof(PagedResult<AdminProductSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<AdminProductSummaryDto>>> GetProducts(
        [FromQuery] AdminProductListQuery query,
        CancellationToken ct)
    {
        var result = await _catalogService.GetProductsAsync(query, ct);
        return Ok(result);
    }

    [HttpPost("products")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(AdminProductSummaryDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateProduct([FromBody] CreateAdminProductRequest request, CancellationToken ct)
    {
        var result = await _catalogService.CreateProductAsync(request, ct);
        return ToActionResult(result);
    }

    [HttpPatch("products/{id:guid}")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(AdminProductSummaryDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateProduct(Guid id, [FromBody] UpdateAdminProductRequest request, CancellationToken ct)
    {
        var result = await _catalogService.UpdateProductAsync(id, request, ct);
        return ToActionResult(result);
    }

    [HttpDelete("products/{id:guid}")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DeleteProductPermanently(Guid id, CancellationToken ct)
    {
        var result = await _catalogService.DeleteProductPermanentlyAsync(id, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return NoContent();
    }

    [HttpPost("products/{productId:guid}/variants")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(AdminVariantDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateVariant(Guid productId, [FromBody] CreateAdminVariantRequest request, CancellationToken ct)
    {
        var result = await _catalogService.CreateVariantAsync(productId, request, ct);
        return ToActionResult(result);
    }

    [HttpPatch("variants/{variantId:guid}")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(AdminVariantDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateVariant(Guid variantId, [FromBody] UpdateAdminVariantRequest request, CancellationToken ct)
    {
        var result = await _catalogService.UpdateVariantAsync(variantId, request, ct);
        return ToActionResult(result);
    }

    [HttpDelete("variants/{variantId:guid}")]
    [Authorize(Roles = RoleNames.Admin)]
    public async Task<IActionResult> DeactivateVariant(Guid variantId, CancellationToken ct)
    {
        var result = await _catalogService.DeactivateVariantAsync(variantId, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return NoContent();
    }

    [HttpGet("custom-components")]
    [ProducesResponseType(typeof(List<AdminCustomComponentDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<List<AdminCustomComponentDto>>> GetCustomComponents(
        [FromQuery] string? productSlug,
        CancellationToken ct)
    {
        var list = await _catalogService.GetCustomComponentsAsync(productSlug, ct);
        return Ok(list);
    }

    [HttpPost("custom-components")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(AdminCustomComponentDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateCustomComponent([FromBody] CreateAdminCustomComponentRequest request, CancellationToken ct)
    {
        var result = await _catalogService.CreateCustomComponentAsync(request, ct);
        return ToActionResult(result);
    }

    [HttpPatch("custom-components/{id:guid}")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(AdminCustomComponentDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateCustomComponent(Guid id, [FromBody] UpdateAdminCustomComponentRequest request, CancellationToken ct)
    {
        var result = await _catalogService.UpdateCustomComponentAsync(id, request, ct);
        return ToActionResult(result);
    }

    [HttpDelete("custom-components/{id:guid}")]
    [Authorize(Roles = RoleNames.Admin)]
    public async Task<IActionResult> DeactivateCustomComponent(Guid id, CancellationToken ct)
    {
        var result = await _catalogService.DeactivateCustomComponentAsync(id, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return NoContent();
    }

    private IActionResult ToActionResult<T>(CommerceResult<T> result)
    {
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return StatusCode(result.StatusCode, result.Data);
    }
}
