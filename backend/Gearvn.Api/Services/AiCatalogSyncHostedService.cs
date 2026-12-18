using Gearvn.Core.Interfaces;

namespace Gearvn.Api.Services;

/// <summary>
/// Periodic background reconciler: pushes active DB catalog to Python AI Service
/// at startup and every 15 minutes when AiService:UseRemote is enabled.
/// </summary>
public sealed class AiCatalogSyncHostedService : BackgroundService
{
    private readonly IAiCatalogSyncService _syncService;
    private readonly IConfiguration _configuration;
    private readonly ILogger<AiCatalogSyncHostedService> _logger;

    public AiCatalogSyncHostedService(
        IAiCatalogSyncService syncService,
        IConfiguration configuration,
        ILogger<AiCatalogSyncHostedService> logger)
    {
        _syncService = syncService;
        _configuration = configuration;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!_configuration.GetValue<bool>("AiService:UseRemote"))
        {
            return;
        }

        await Task.Delay(TimeSpan.FromSeconds(2), stoppingToken);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await _syncService.SyncCatalogAsync("scheduled-reconcile", stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Scheduled AI catalog reconciliation failed safely.");
            }

            await Task.Delay(TimeSpan.FromMinutes(15), stoppingToken);
        }
    }
}
