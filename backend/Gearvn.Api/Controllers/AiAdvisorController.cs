using Gearvn.Core.DTOs.Ai;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/ai")]
[AllowAnonymous]
public class AiAdvisorController : ControllerBase
{
    private readonly IAiAdvisorClient _aiAdvisorClient;

    public AiAdvisorController(IAiAdvisorClient aiAdvisorClient)
    {
        _aiAdvisorClient = aiAdvisorClient;
    }

    [HttpPost("recommend-gear")]
    [ProducesResponseType(typeof(GearRecommendResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<GearRecommendResponse>> RecommendGear(
        [FromBody] GearRecommendRequest request,
        CancellationToken ct)
    {
        var response = await _aiAdvisorClient.RecommendAsync(request, ct);
        return Ok(response);
    }
}
