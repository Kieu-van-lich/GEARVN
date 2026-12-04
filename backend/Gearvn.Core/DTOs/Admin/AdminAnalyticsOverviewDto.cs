namespace Gearvn.Core.DTOs.Admin;

public class LowStockAlertDto
{
    public string Type { get; set; } = "VARIANT";
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public int StockQty { get; set; }
}

public class DailyRevenuePointDto
{
    public DateOnly Date { get; set; }
    public long RevenueVnd { get; set; }
    public int OrderCount { get; set; }
}

public class TopCustomComponentDto
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public int TimesUsed { get; set; }
    public int StockQty { get; set; }
}

public class AdminAnalyticsOverviewDto
{
    public long TodayRevenueVnd { get; set; }
    public long MonthRevenueVnd { get; set; }
    public int TotalOrders { get; set; }
    public int StandardOrdersCount { get; set; }
    public int Custom3dOrdersCount { get; set; }
    public int TodayBookingsCount { get; set; }
    public List<LowStockAlertDto> LowStockAlerts { get; set; } = [];
    public List<DailyRevenuePointDto> DailyRevenue30Days { get; set; } = [];
    public List<TopCustomComponentDto> TopCustomComponents { get; set; } = [];
}
