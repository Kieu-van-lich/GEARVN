using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.DTOs.Ai;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Gearvn.Infrastructure.Services.Ai;

/// <summary>
/// Synchronizes active commercial catalog (products, categories, variants, 3D customizer groups/components)
/// from SQL Server DB to Python AI Service via authenticated POST /internal/catalog/sync.
/// - Single-flight SemaphoreSlim prevents overlapping syncs.
/// - Non-blocking TriggerBackgroundSync guarantees Admin CRUD never fails if AI Service is down/asleep.
/// - Never exports PII, orders, credentials, or secrets.
/// </summary>
public sealed class AiCatalogSyncService : IAiCatalogSyncService
{
    private const string HttpClientName = "AiService";
    private const string SyncEndpoint = "internal/catalog/sync";
    private static readonly JsonSerializerOptions CamelCaseJson = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private static readonly SemaphoreSlim SyncGate = new(1, 1);

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly AiObservabilityStore _observability;
    private readonly IConfiguration _configuration;
    private readonly ILogger<AiCatalogSyncService> _logger;

    public AiCatalogSyncService(
        IServiceScopeFactory scopeFactory,
        IHttpClientFactory httpClientFactory,
        AiObservabilityStore observability,
        IConfiguration configuration,
        ILogger<AiCatalogSyncService> logger)
    {
        _scopeFactory = scopeFactory;
        _httpClientFactory = httpClientFactory;
        _observability = observability;
        _configuration = configuration;
        _logger = logger;
    }

    public void TriggerBackgroundSync(string reason)
    {
        if (!_configuration.GetValue<bool>("AiService:UseRemote"))
        {
            return;
        }

        _ = Task.Run(async () =>
        {
            try
            {
                await SyncCatalogAsync(reason, CancellationToken.None);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Background AI catalog sync ({Reason}) failed safely.", reason);
            }
        });
    }

    public async Task<AiCatalogSyncResultDto> SyncCatalogAsync(string reason, CancellationToken ct = default)
    {
        if (!await SyncGate.WaitAsync(TimeSpan.FromSeconds(1), ct))
        {
            return new AiCatalogSyncResultDto
            {
                Succeeded = false,
                Message = "Đang có tiến trình đồng bộ catalog khác chạy song song."
            };
        }

        try
        {
            var client = _httpClientFactory.CreateClient(HttpClientName);
            if (client.BaseAddress is null)
            {
                return new AiCatalogSyncResultDto
                {
                    Succeeded = false,
                    Message = "Chưa cấu hình AiService:BaseUrl."
                };
            }

            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

            var productQuery = db.Products
                .AsNoTracking()
                .Where(p => p.Status == "ACTIVE" && p.Category.IsActive)
                .Include(p => p.Category)
                .Include(p => p.Variants)
                .Include(p => p.Images)
                .Include(p => p.CustomComponentGroups)
                    .ThenInclude(g => g.Components)
                .OrderBy(p => p.Slug);

            var products = db.Database.IsRelational()
                ? await productQuery.AsSplitQuery().ToListAsync(ct)
                : await productQuery.ToListAsync(ct);

            var payloadProducts = products.Select(p =>
            {
                var activeVariants = p.Variants.Where(v => v.IsActive).ToList();
                var minPrice = activeVariants.Count > 0
                    ? activeVariants.Min(v => v.PriceOverride ?? p.BasePrice)
                    : p.BasePrice;
                var totalStock = activeVariants.Sum(v => v.StockQty);
                var primaryImg = p.Images
                    .OrderByDescending(i => i.IsPrimary)
                    .ThenBy(i => i.SortOrder)
                    .Select(i => i.Url)
                    .FirstOrDefault();

                return new
                {
                    productId = p.Id.ToString(),
                    slug = p.Slug,
                    name = p.Name,
                    brand = p.Brand,
                    categoryId = p.CategoryId.ToString(),
                    categorySlug = p.Category.Slug,
                    categoryName = p.Category.Name,
                    basePrice = p.BasePrice,
                    sellingPrice = minPrice,
                    status = p.Status,
                    stockQty = totalStock,
                    isCustomizable3D = p.IsCustomizable3D,
                    isExperienceable = p.IsExperienceable,
                    model3DType = p.Model3DType,
                    shortDesc = p.ShortDesc ?? string.Empty,
                    descriptionMd = p.DescriptionMd ?? string.Empty,
                    specsJson = p.SpecsJson,
                    primaryImageUrl = primaryImg,
                    variants = activeVariants.Select(v => new
                    {
                        variantCode = v.VariantCode,
                        name = v.Name,
                        effectivePrice = v.PriceOverride ?? p.BasePrice,
                        stockQty = v.StockQty,
                        swatchPrimary = v.SwatchPrimary,
                        swatchAccent = v.SwatchAccent,
                        isActive = v.IsActive
                    }).ToList(),
                    customGroups = p.CustomComponentGroups
                        .OrderBy(g => g.SortOrder)
                        .Select(g => new
                        {
                            groupKey = g.GroupKey,
                            label = g.Label,
                            selectionType = g.SelectionType,
                            isRequired = g.IsRequired,
                            sortOrder = g.SortOrder,
                            options = g.Components
                                .Where(c => c.IsActive)
                                .OrderBy(c => c.PriceDelta)
                                .ThenBy(c => c.Name)
                                .Select(c => new
                                {
                                    code = c.Code,
                                    name = c.Name,
                                    priceDelta = c.PriceDelta,
                                    stockQty = c.StockQty,
                                    swatchHex = c.SwatchHex,
                                    pbrMaterialJson = c.PbrMaterialJson,
                                    soundProfile = c.SoundProfile,
                                    compatibilityRulesJson = c.CompatibilityRulesJson,
                                    isActive = c.IsActive
                                }).ToList()
                        }).ToList(),
                    updatedAt = DateTime.UtcNow.ToString("O")
                };
            }).ToList();

            var body = new { products = payloadProducts };

            // Bounded retry (max 2 attempts with short timeout)
            Exception? lastError = null;
            for (var attempt = 1; attempt <= 2; attempt++)
            {
                using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                timeoutCts.CancelAfter(TimeSpan.FromSeconds(10));
                try
                {
                    using var resp = await client.PostAsJsonAsync(SyncEndpoint, body, CamelCaseJson, timeoutCts.Token);
                    if (resp.IsSuccessStatusCode)
                    {
                        using var doc = await JsonDocument.ParseAsync(
                            await resp.Content.ReadAsStreamAsync(timeoutCts.Token),
                            cancellationToken: timeoutCts.Token);
                        var root = doc.RootElement;
                        var result = new AiCatalogSyncResultDto
                        {
                            Succeeded = true,
                            CatalogVersion = root.TryGetProperty("catalogVersion", out var cv) ? cv.GetString() : null,
                            IndexedItems = root.TryGetProperty("indexedItems", out var ii) ? ii.GetInt32() : payloadProducts.Count,
                            IndexedCategories = root.TryGetProperty("indexedCategories", out var ic) ? ic.GetInt32() : 0,
                            ReindexedVectors = root.TryGetProperty("reindexedVectors", out var rv) && rv.GetBoolean(),
                            AttemptedAtUtc = DateTime.UtcNow,
                            Message = $"Đồng bộ catalog thành công ({reason})."
                        };
                        _observability.RecordCatalogSync(result);
                        _logger.LogInformation(
                            "AI Catalog synced ({Reason}): version={Version}, items={Items}, reindexed={Reindexed}",
                            reason,
                            result.CatalogVersion,
                            result.IndexedItems,
                            result.ReindexedVectors);
                        return result;
                    }

                    lastError = new HttpRequestException($"HTTP {(int)resp.StatusCode}");
                }
                catch (Exception ex) when (!ct.IsCancellationRequested)
                {
                    lastError = ex;
                }

                if (attempt < 2)
                {
                    await Task.Delay(TimeSpan.FromMilliseconds(400), ct);
                }
            }

            var fail = new AiCatalogSyncResultDto
            {
                Succeeded = false,
                AttemptedAtUtc = DateTime.UtcNow,
                Message = $"Không thể đồng bộ catalog tới AI Service ({lastError?.Message ?? "timeout"})."
            };
            _observability.RecordCatalogSync(fail);
            _logger.LogWarning("AI Catalog sync failed ({Reason}): {Message}", reason, fail.Message);
            return fail;
        }
        finally
        {
            SyncGate.Release();
        }
    }
}
