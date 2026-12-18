using System.Security.Claims;
using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Ai;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/ai")]
public class AiAdvisorController : ControllerBase
{
    private readonly IAiAdvisorClient _aiAdvisorClient;
    private readonly IAiCatalogSyncService _catalogSync;

    public AiAdvisorController(
        IAiAdvisorClient aiAdvisorClient,
        IAiCatalogSyncService catalogSync)
    {
        _aiAdvisorClient = aiAdvisorClient;
        _catalogSync = catalogSync;
    }

    [HttpPost("recommend-gear")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(GearRecommendResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<GearRecommendResponse>> RecommendGear(
        [FromBody] GearRecommendRequest request,
        CancellationToken ct)
    {
        var response = await _aiAdvisorClient.RecommendAsync(request, ct);
        return Ok(response);
    }

    [HttpPost("chat")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AiChatResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AiChatResponse>> Chat(
        [FromBody] AiChatRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Message))
        {
            return BadRequest(new { message = "Vui lòng nhập nội dung câu hỏi." });
        }

        var response = await _aiAdvisorClient.ChatAsync(request, ct);
        return Ok(response);
    }

    [HttpPost("suggest-3d-build")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AiSuggest3DBuildResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AiSuggest3DBuildResponse>> Suggest3DBuild(
        [FromBody] AiSuggest3DBuildRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.ProductSlug))
        {
            return BadRequest(new { message = "Thiếu mã sản phẩm 3D cần tư vấn cấu hình." });
        }

        var response = await _aiAdvisorClient.Suggest3DBuildAsync(request, ct);
        return Ok(response);
    }

    [HttpPost("recommend-similar")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AiRelatedProductsResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AiRelatedProductsResponse>> RecommendSimilar(
        [FromBody] AiRelatedProductsRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.ProductSlug))
        {
            return BadRequest(new { message = "Thiếu mã sản phẩm gốc." });
        }

        var response = await _aiAdvisorClient.RecommendSimilarAsync(request, ct);
        return Ok(response);
    }

    [HttpPost("recommend-complementary")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AiRelatedProductsResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AiRelatedProductsResponse>> RecommendComplementary(
        [FromBody] AiRelatedProductsRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.ProductSlug))
        {
            return BadRequest(new { message = "Thiếu mã sản phẩm gốc." });
        }

        var response = await _aiAdvisorClient.RecommendComplementaryAsync(request, ct);
        return Ok(response);
    }

    [HttpPost("recommend-bundle")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AiSetupBundleResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AiSetupBundleResponse>> RecommendBundle(
        [FromBody] AiSetupBundleRequest request,
        CancellationToken ct)
    {
        var response = await _aiAdvisorClient.RecommendBundleAsync(request, ct);
        return Ok(response);
    }

    [HttpPost("feedback")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AiFeedbackResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AiFeedbackResponse>> RecordFeedback(
        [FromBody] AiFeedbackRequest request,
        CancellationToken ct)
    {
        Guid? userId = null;
        var rawSub = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (Guid.TryParse(rawSub, out var parsed))
        {
            userId = parsed;
        }

        var response = await _aiAdvisorClient.RecordFeedbackAsync(request, userId, ct);
        return Ok(response);
    }

    [HttpGet("insights")]
    [Authorize(Roles = $"{RoleNames.Admin},{RoleNames.Staff}")]
    [ProducesResponseType(typeof(AiInsightsResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AiInsightsResponse>> GetInsights(CancellationToken ct)
    {
        var response = await _aiAdvisorClient.GetInsightsAsync(ct);
        return Ok(response);
    }

    [HttpPost("sync-catalog")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(AiCatalogSyncResultDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<AiCatalogSyncResultDto>> TriggerCatalogSync(CancellationToken ct)
    {
        var result = await _catalogSync.SyncCatalogAsync("admin-manual-trigger", ct);
        return Ok(result);
    }
}
