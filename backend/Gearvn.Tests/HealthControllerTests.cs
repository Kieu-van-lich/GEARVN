using Gearvn.Api.Controllers;
using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gearvn.Tests;

public class HealthControllerTests
{
    [Fact]
    public async Task GetHealth_ReturnsOkWithGearvnService_WhenDbIsNotConfigured()
    {
        var dbOptions = new DbContextOptions<AppDbContext>();
        await using var db = new AppDbContext(dbOptions);
        var env = new StubWebHostEnvironment { EnvironmentName = "Development" };
        var controller = new HealthController(db, env, NullLogger<HealthController>.Instance);

        var result = await controller.GetHealth(CancellationToken.None);

        var okResult = Assert.IsType<OkObjectResult>(result);
        var payload = Assert.IsType<HealthStatusResponse>(okResult.Value);
        Assert.Equal("ok", payload.Status);
        Assert.Equal("Gearvn.Api", payload.Service);
        Assert.False(payload.DbConnected);
        Assert.False(string.IsNullOrWhiteSpace(payload.DbError));
        Assert.Equal("Development", payload.Environment);
    }

    private sealed class StubWebHostEnvironment : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "Gearvn.Api";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = string.Empty;
        public string EnvironmentName { get; set; } = "Development";
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
