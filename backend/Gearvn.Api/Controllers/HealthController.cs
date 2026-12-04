using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class HealthController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IWebHostEnvironment _env;
    private readonly ILogger<HealthController> _logger;

    public HealthController(
        AppDbContext db,
        IWebHostEnvironment env,
        ILogger<HealthController> logger)
    {
        _db = db;
        _env = env;
        _logger = logger;
    }

    /// <summary>
    /// Endpoint warm-up cho Render và thực hiện SELECT 1 giữ SQL Server Somee hoạt động dưới 30 ngày.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> GetHealth(CancellationToken cancellationToken)
    {
        var dbConnected = false;
        string? dbError = null;

        try
        {
            await _db.Database.ExecuteSqlRawAsync("SELECT 1", cancellationToken);
            dbConnected = true;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Database health probe failed.");
            dbError = _env.IsDevelopment() ? ex.Message : "Database unreachable";
        }

        return Ok(new HealthStatusResponse(
            Status: "ok",
            Service: "Gearvn.Api",
            DbConnected: dbConnected,
            DbError: dbError,
            Environment: _env.EnvironmentName,
            TimestampUtc: DateTime.UtcNow));
    }
}

public sealed record HealthStatusResponse(
    string Status,
    string Service,
    bool DbConnected,
    string? DbError,
    string Environment,
    DateTime TimestampUtc);
