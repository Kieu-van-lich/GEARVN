using Gearvn.Core.DTOs.Ai;

namespace Gearvn.Core.Interfaces;

public interface IAiAdvisorClient
{
    Task<GearRecommendResponse> RecommendAsync(GearRecommendRequest request, CancellationToken ct = default);
    Task<AiChatResponse> ChatAsync(AiChatRequest request, CancellationToken ct = default);
    Task<AiSuggest3DBuildResponse> Suggest3DBuildAsync(AiSuggest3DBuildRequest request, CancellationToken ct = default);
    Task<AiRelatedProductsResponse> RecommendSimilarAsync(AiRelatedProductsRequest request, CancellationToken ct = default);
    Task<AiRelatedProductsResponse> RecommendComplementaryAsync(AiRelatedProductsRequest request, CancellationToken ct = default);
    Task<AiSetupBundleResponse> RecommendBundleAsync(AiSetupBundleRequest request, CancellationToken ct = default);
    Task<AiFeedbackResponse> RecordFeedbackAsync(AiFeedbackRequest request, Guid? userId, CancellationToken ct = default);
    Task<AiInsightsResponse> GetInsightsAsync(CancellationToken ct = default);
}

public interface IAiCatalogSyncService
{
    Task<AiCatalogSyncResultDto> SyncCatalogAsync(string reason, CancellationToken ct = default);
    void TriggerBackgroundSync(string reason);
}
