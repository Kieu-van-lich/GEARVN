using System.Reflection;
using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class HealthController : ControllerBase
{
    private const string AiContractVersionValue = "gearvn-hybrid-ml-v2.0";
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

        var asm = typeof(HealthController).Assembly;
        var appVersion = Environment.GetEnvironmentVariable("APP_VERSION")?.Trim();
        if (string.IsNullOrWhiteSpace(appVersion))
        {
            appVersion = asm.GetName().Version?.ToString(3) ?? "2.0.0";
        }

        var rawCommit =
            Environment.GetEnvironmentVariable("RENDER_GIT_COMMIT")?.Trim()
            ?? Environment.GetEnvironmentVariable("GIT_COMMIT")?.Trim();
        var gitCommit = string.IsNullOrWhiteSpace(rawCommit)
            ? "local"
            : (rawCommit.Length > 7 ? rawCommit[..7] : rawCommit);

        var buildTimestamp = Environment.GetEnvironmentVariable("BUILD_TIMESTAMP")?.Trim();
        if (string.IsNullOrWhiteSpace(buildTimestamp) && !string.IsNullOrEmpty(asm.Location) && System.IO.File.Exists(asm.Location))
        {
            buildTimestamp = System.IO.File.GetLastWriteTimeUtc(asm.Location).ToString("O");
        }

        return Ok(new HealthStatusResponse(
            Status: "ok",
            Service: "Gearvn.Api",
            DbConnected: dbConnected,
            DbError: dbError,
            Environment: _env.EnvironmentName,
            TimestampUtc: DateTime.UtcNow,
            ApplicationVersion: appVersion,
            GitCommit: gitCommit,
            BuildTimestamp: buildTimestamp,
            AiContractVersion: AiContractVersionValue));
    }
}

public sealed record HealthStatusResponse(
    string Status,
    string Service,
    bool DbConnected,
    string? DbError,
    string Environment,
    DateTime TimestampUtc,
    string ApplicationVersion = "2.0.0",
    string GitCommit = "local",
    string? BuildTimestamp = null,
    string AiContractVersion = "gearvn-hybrid-ml-v2.0");
