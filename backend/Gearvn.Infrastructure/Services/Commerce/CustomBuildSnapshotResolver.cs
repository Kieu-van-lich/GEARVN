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
            var parsed = ParseSnapshot(json);
            parsedByJson[json] = parsed;
            foreach (var code in parsed.Codes)
            {
                allCodes.Add(code);
            }
        }

        var codeLookup = new Dictionary<string, (int SortOrder, CustomBuildComponentSummaryDto Dto)>(StringComparer.OrdinalIgnoreCase);
        if (allCodes.Count > 0)
        {
            var codeList = allCodes.ToList();
            var dbComponents = db.Database.IsRelational()
                ? await db.CustomComponents
                    .AsNoTracking()
                    .Include(c => c.Group)
                    .Where(c => codeList.Contains(c.Code))
                    .ToListAsync(ct)
                : (await db.CustomComponents
                    .AsNoTracking()
                    .Include(c => c.Group)
                    .ToListAsync(ct))
                    .Where(c => allCodes.Contains(c.Code))
                    .ToList();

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
                .Distinct(StringComparer.OrdinalIgnoreCase)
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

    public static List<string> ExtractComponentCodes(string? json) =>
        ParseSnapshot(json).Codes;

    public static string? ExtractEngravingText(string? json) =>
        ParseSnapshot(json).EngravingText;

    private static (List<string> Codes, string? EngravingText) ParseSnapshot(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return ([], null);
        }

        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            var engraving = FindEngravingText(root);

            if (root.ValueKind == JsonValueKind.Object &&
                root.TryGetProperty("componentCodes", out var codesArray) &&
                codesArray.ValueKind == JsonValueKind.Array)
            {
                var canonical = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var elem in codesArray.EnumerateArray())
                {
                    if (elem.ValueKind == JsonValueKind.String)
                    {
                        var val = elem.GetString()?.Trim();
                        if (!string.IsNullOrWhiteSpace(val))
                        {
                            canonical.Add(val);
                        }
                    }
                }

                return (canonical.ToList(), engraving);
            }

            var generic = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            CollectComponentStrings(root, generic);
            return (generic.ToList(), engraving);
        }
        catch (JsonException)
        {
            return ([], null);
        }
    }

    private static void CollectComponentStrings(JsonElement element, HashSet<string> codes)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var prop in element.EnumerateObject())
                {
                    if (prop.Name.Equals("engravingText", StringComparison.OrdinalIgnoreCase) ||
                        prop.Name.Equals("text", StringComparison.OrdinalIgnoreCase) ||
                        prop.Name.Equals("previewImageUrl", StringComparison.OrdinalIgnoreCase) ||
                        prop.Name.Equals("shareCode", StringComparison.OrdinalIgnoreCase) ||
                        prop.Name.Equals("productSlug", StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }

                    CollectComponentStrings(prop.Value, codes);
                }
                break;

            case JsonValueKind.Array:
                foreach (var item in element.EnumerateArray())
                {
                    CollectComponentStrings(item, codes);
                }
                break;

            case JsonValueKind.String:
                var s = element.GetString()?.Trim();
                if (!string.IsNullOrWhiteSpace(s))
                {
                    codes.Add(s);
                }
                break;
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
