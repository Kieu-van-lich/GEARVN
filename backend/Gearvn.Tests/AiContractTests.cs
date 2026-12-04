using System.Text.Json;
using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Ai;

namespace Gearvn.Tests;

public class AiContractTests
{
    private static readonly JsonSerializerOptions CamelCaseJson = new(JsonSerializerDefaults.Web);

    [Fact]
    public void GearRecommendRequest_HasExpectedDefaults()
    {
        var request = new GearRecommendRequest();

        Assert.NotNull(request.GameGenres);
        Assert.Empty(request.GameGenres);
        Assert.Null(request.GripStyle);
        Assert.Null(request.SoundPreference);
        Assert.Equal(0L, request.BudgetVnd);
        Assert.Null(request.CategorySlug);
    }

    [Fact]
    public void GearRecommendResponse_HasExpectedDefaults_AndSerializesCamelCaseContract()
    {
        var defaultResponse = new GearRecommendResponse();
        Assert.Equal(string.Empty, defaultResponse.Source);
        Assert.Equal(string.Empty, defaultResponse.SummaryReason);
        Assert.NotNull(defaultResponse.RecommendedProducts);
        Assert.Empty(defaultResponse.RecommendedProducts);
        Assert.Null(defaultResponse.SuggestedCustomBuild);

        var populated = new GearRecommendResponse
        {
            Source = "gearvn-ai-phase0-skeleton",
            SummaryReason = "Tối ưu FPS và ngân sách 5 triệu VNĐ",
            RecommendedProducts =
            [
                new RecommendedProductDto
                {
                    Slug = "gearvn-arc-01",
                    MatchScore = 0.92,
                    Reason = "Âm trường chính xác"
                }
            ],
            SuggestedCustomBuild = new SuggestedCustomBuildDto
            {
                ProductSlug = "gearvn-arc-01",
                ComponentCodes = ["ARC-SHELL-OBS", "ARC-PAD-VEL"]
            }
        };

        var json = JsonSerializer.Serialize(populated, CamelCaseJson);
        Assert.Contains("\"source\":", json);
        Assert.Contains("\"summaryReason\":", json);
        Assert.Contains("\"recommendedProducts\":", json);
        Assert.Contains("\"matchScore\":", json);
        Assert.Contains("\"suggestedCustomBuild\":", json);
        Assert.Contains("\"productSlug\":", json);
        Assert.Contains("\"componentCodes\":", json);

        var roundTrip = JsonSerializer.Deserialize<GearRecommendResponse>(json, CamelCaseJson);
        Assert.NotNull(roundTrip);
        Assert.Single(roundTrip.RecommendedProducts);
        Assert.Equal("gearvn-arc-01", roundTrip.RecommendedProducts[0].Slug);
        Assert.NotNull(roundTrip.SuggestedCustomBuild);
        Assert.Equal(2, roundTrip.SuggestedCustomBuild.ComponentCodes.Count);
    }

    [Fact]
    public void SharedConstants_MatchGearvnSpecification()
    {
        Assert.Equal("CUSTOMER", RoleNames.Customer);
        Assert.Equal("STAFF", RoleNames.Staff);
        Assert.Equal("ADMIN", RoleNames.Admin);
        Assert.Equal("VND", CurrencyDefaults.Code);
        Assert.Equal("₫", CurrencyDefaults.Symbol);
    }
}
