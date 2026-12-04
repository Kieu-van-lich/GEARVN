using Gearvn.Core.DTOs.Ai;

namespace Gearvn.Core.Interfaces;

public interface IAiAdvisorClient
{
    Task<GearRecommendResponse> RecommendAsync(GearRecommendRequest request, CancellationToken ct = default);
}
