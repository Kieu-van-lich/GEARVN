using System.Text.Json;
using Gearvn.Core.DTOs.Commerce;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Commerce;

public static class CustomBuildSnapshotResolver
{
    public sealed record ResolvedBuildSnapshot(
        List<CustomBuildComponentSummaryDto> Components,
        string? EngravingText);

    public static async Task<Dictionary<string, ResolvedBuildSnapshot>> ResolveBatchAsync(
        AppDbContext db,
        IEnumerable<string?> snapshotJsons,
        CancellationToken ct = default)
    {
        var distinctJsons = snapshotJsons
            .Where(j => !string.IsNullOrWhiteSpace(j))
            .Select(j => j!)
            .Distinct(StringComparer.Ordinal)
            .ToList();

        var result = new Dictionary<string, ResolvedBuildSnapshot>(StringComparer.Ordinal);
        if (distinctJsons.Count == 0)
        {
            return result;
        }

        var parsedByJson = new Dictionary<string, (List<string> Codes, string? EngravingText)>(StringComparer.Ordinal);
        var allCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var json in distinctJsons)
        {
            var codes = CartService.ExtractComponentCodes(json);
            var engraving = ExtractEngravingText(json);
            parsedByJson[json] = (codes, engraving);
            foreach (var code in codes)
            {
                allCodes.Add(code);
            }
        }

        var codeLookup = new Dictionary<string, (int SortOrder, CustomBuildComponentSummaryDto Dto)>(StringComparer.OrdinalIgnoreCase);
        if (allCodes.Count > 0)
        {
            var codeList = allCodes.ToList();
            var dbComponents = await db.CustomComponents
                .AsNoTracking()
                .Include(c => c.Group)
                .Where(c => codeList.Contains(c.Code))
                .ToListAsync(ct);

            foreach (var c in dbComponents)
            {
                codeLookup[c.Code] = (
                    c.Group.SortOrder,
                    new CustomBuildComponentSummaryDto
                    {
                        GroupKey = c.Group.GroupKey,
                        GroupLabel = c.Group.Label,
                        ComponentCode = c.Code,
                        ComponentName = c.Name,
                        PriceDelta = c.PriceDelta
                    });
            }
        }

        foreach (var (json, (codes, engraving)) in parsedByJson)
        {
            var components = codes
                .Where(code => codeLookup.ContainsKey(code))
                .Select(code => codeLookup[code])
                .OrderBy(x => x.SortOrder)
                .ThenBy(x => x.Dto.ComponentCode, StringComparer.OrdinalIgnoreCase)
                .Select(x => new CustomBuildComponentSummaryDto
                {
                    GroupKey = x.Dto.GroupKey,
                    GroupLabel = x.Dto.GroupLabel,
                    ComponentCode = x.Dto.ComponentCode,
                    ComponentName = x.Dto.ComponentName,
                    PriceDelta = x.Dto.PriceDelta
                })
                .ToList();

            result[json] = new ResolvedBuildSnapshot(components, engraving);
        }

        return result;
    }

    public static string? ExtractEngravingText(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return null;
        }

        try
        {
            using var doc = JsonDocument.Parse(json);
            return FindEngravingText(doc.RootElement);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string? FindEngravingText(JsonElement element)
    {
        if (element.ValueKind != JsonValueKind.Object)
        {
            return null;
        }

        foreach (var prop in element.EnumerateObject())
        {
            if ((prop.Name.Equals("engravingText", StringComparison.OrdinalIgnoreCase) ||
                 prop.Name.Equals("text", StringComparison.OrdinalIgnoreCase)) &&
                prop.Value.ValueKind == JsonValueKind.String)
            {
                var val = prop.Value.GetString()?.Trim();
                if (!string.IsNullOrWhiteSpace(val))
                {
                    return val;
                }
            }

            if (prop.Value.ValueKind == JsonValueKind.Object)
            {
                var nested = FindEngravingText(prop.Value);
                if (!string.IsNullOrWhiteSpace(nested))
                {
                    return nested;
                }
            }
        }

        return null;
    }
}
