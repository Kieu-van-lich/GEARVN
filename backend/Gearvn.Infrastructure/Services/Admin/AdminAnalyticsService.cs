using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Gearvn.Infrastructure.Services.Commerce;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Admin;

public class AdminAnalyticsService : IAdminAnalyticsService
{
    private readonly AppDbContext _db;

    public AdminAnalyticsService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<AdminAnalyticsOverviewDto> GetOverviewAsync(int lowStockThreshold = 5, CancellationToken ct = default)
    {
        var threshold = Math.Max(0, lowStockThreshold);
        var nowVn = DateTime.UtcNow.AddHours(7);
        var todayVn = DateOnly.FromDateTime(nowVn);
        var monthStartVn = new DateOnly(todayVn.Year, todayVn.Month, 1);
        var windowStartVn = todayVn.AddDays(-29);

        var activeOrders = await _db.Orders
            .AsNoTracking()
            .Include(o => o.Items)
            .Where(o => o.OrderStatus != "CANCELLED" && o.OrderStatus != "RETURNED")
            .ToListAsync(ct);

        long todayRevenue = 0;
        long monthRevenue = 0;
        var custom3dCount = 0;
        var standardCount = 0;

        var dailyMap = new Dictionary<DateOnly, (long Revenue, int Count)>();
        var componentUsageCounts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);

        foreach (var order in activeOrders)
        {
            var orderDateVn = DateOnly.FromDateTime(order.CreatedAt.AddHours(7));
            if (orderDateVn == todayVn)
            {
                todayRevenue += order.TotalAmount;
            }
            if (orderDateVn >= monthStartVn && orderDateVn <= todayVn)
            {
                monthRevenue += order.TotalAmount;
            }

            if (orderDateVn >= windowStartVn && orderDateVn <= todayVn)
            {
                var current = dailyMap.GetValueOrDefault(orderDateVn);
                dailyMap[orderDateVn] = (current.Revenue + order.TotalAmount, current.Count + 1);
            }

            var hasCustom = order.Items.Any(i => string.Equals(i.ItemType, "CUSTOM_3D", StringComparison.OrdinalIgnoreCase));
            if (hasCustom)
            {
                custom3dCount++;
            }
            else
            {
                standardCount++;
            }

            foreach (var item in order.Items.Where(i => string.Equals(i.ItemType, "CUSTOM_3D", StringComparison.OrdinalIgnoreCase)))
            {
                var codes = CartService.ExtractComponentCodes(item.ConfigSnapshotJson);
                foreach (var code in codes)
                {
                    componentUsageCounts[code] = componentUsageCounts.GetValueOrDefault(code, 0) + item.Quantity;
                }
            }
        }

        var dailyRevenue30Days = Enumerable.Range(0, 30)
            .Select(offset =>
            {
                var date = windowStartVn.AddDays(offset);
                var stats = dailyMap.GetValueOrDefault(date);
                return new DailyRevenuePointDto
                {
                    Date = date,
                    RevenueVnd = stats.Revenue,
                    OrderCount = stats.Count
                };
            })
            .ToList();

        var todayBookingsCount = await _db.ExperienceBookings
            .AsNoTracking()
            .CountAsync(b => b.BookingDate == todayVn && b.Status != "CANCELLED", ct);

        var lowStockVariants = await _db.ProductVariants
            .AsNoTracking()
            .Where(v => v.IsActive && v.StockQty <= threshold && v.Product.Status != "ARCHIVED")
            .Select(v => new LowStockAlertDto
            {
                Type = "VARIANT",
                Code = v.Sku,
                Name = v.Name,
                ProductName = v.Product.Name,
                StockQty = v.StockQty
            })
            .ToListAsync(ct);

        var lowStockComponents = await _db.CustomComponents
            .AsNoTracking()
            .Where(c => c.IsActive && c.StockQty <= threshold)
            .Select(c => new LowStockAlertDto
            {
                Type = "COMPONENT",
                Code = c.Code,
                Name = c.Name,
                ProductName = c.Group.Product.Name,
                StockQty = c.StockQty
            })
            .ToListAsync(ct);

        var lowStockAlerts = lowStockVariants
            .Concat(lowStockComponents)
            .OrderBy(a => a.StockQty)
            .ThenBy(a => a.Code, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var componentCatalog = await _db.CustomComponents
            .AsNoTracking()
            .ToDictionaryAsync(c => c.Code, c => new { c.Code, c.Name, c.StockQty }, StringComparer.OrdinalIgnoreCase, ct);

        var topCustomComponents = componentUsageCounts
            .OrderByDescending(kv => kv.Value)
            .ThenBy(kv => kv.Key, StringComparer.OrdinalIgnoreCase)
            .Take(10)
            .Select(kv =>
            {
                componentCatalog.TryGetValue(kv.Key, out var info);
                return new TopCustomComponentDto
                {
                    Code = info?.Code ?? kv.Key,
                    Name = info?.Name ?? kv.Key,
                    TimesUsed = kv.Value,
                    StockQty = info?.StockQty ?? 0
                };
            })
            .ToList();

        return new AdminAnalyticsOverviewDto
        {
            TodayRevenueVnd = todayRevenue,
            MonthRevenueVnd = monthRevenue,
            TotalOrders = activeOrders.Count,
            StandardOrdersCount = standardCount,
            Custom3dOrdersCount = custom3dCount,
            TodayBookingsCount = todayBookingsCount,
            LowStockAlerts = lowStockAlerts,
            DailyRevenue30Days = dailyRevenue30Days,
            TopCustomComponents = topCustomComponents
        };
    }
}
