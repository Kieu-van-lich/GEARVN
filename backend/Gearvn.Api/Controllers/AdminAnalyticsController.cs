using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/admin/analytics")]
[Authorize(Roles = $"{RoleNames.Admin},{RoleNames.Staff}")]
public class AdminAnalyticsController : ControllerBase
{
    private readonly IAdminAnalyticsService _analyticsService;

    public AdminAnalyticsController(IAdminAnalyticsService analyticsService)
    {
        _analyticsService = analyticsService;
    }

    [HttpGet("overview")]
    [ProducesResponseType(typeof(AdminAnalyticsOverviewDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<AdminAnalyticsOverviewDto>> GetOverview(
        [FromQuery] int lowStockThreshold = 5,
        CancellationToken ct = default)
    {
        var overview = await _analyticsService.GetOverviewAsync(lowStockThreshold, ct);
        return Ok(overview);
    }
}
