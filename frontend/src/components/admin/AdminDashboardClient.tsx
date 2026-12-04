"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  Cpu,
  Layers,
  Package,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import type { AdminAnalyticsOverviewDto, DailyRevenuePointDto } from "@/lib/types";

export function AdminDashboardClient() {
  const [overview, setOverview] = useState<AdminAnalyticsOverviewDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<DailyRevenuePointDto | null>(null);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await apiFetch<AdminAnalyticsOverviewDto>(
        "/api/admin/analytics/overview?lowStockThreshold=5",
        { trackColdStart: true },
      );
      setOverview(data);
      if (data.dailyRevenue30Days.length > 0) {
        setHoveredDay(data.dailyRevenue30Days[data.dailyRevenue30Days.length - 1]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể tải dữ liệu phân tích từ máy chủ.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const maxDailyRevenue = useMemo(() => {
    if (!overview?.dailyRevenue30Days.length) return 1;
    return Math.max(1, ...overview.dailyRevenue30Days.map((d) => d.revenueVnd));
  }, [overview]);

  const kpiCards = [
    {
      label: "Doanh thu hôm nay",
      value: overview ? formatVnd(overview.todayRevenueVnd) : "—",
      icon: TrendingUp,
      accent: "text-emerald-300",
    },
    {
      label: "Doanh thu tháng này",
      value: overview ? formatVnd(overview.monthRevenueVnd) : "—",
      icon: BarChart3,
      accent: "text-[#EA5A3D]",
    },
    {
      label: "Tổng đơn hàng",
      value: overview ? String(overview.totalOrders) : "—",
      icon: Package,
      accent: "text-[#F4F1EB]",
    },
    {
      label: "Đơn Standard",
      value: overview ? String(overview.standardOrdersCount) : "—",
      icon: Layers,
      accent: "text-[#9E9A91]",
    },
    {
      label: "Đơn Build Custom 3D",
      value: overview ? String(overview.custom3dOrdersCount) : "—",
      icon: Cpu,
      accent: "text-[#C89B6E]",
    },
    {
      label: "Lịch Showroom hôm nay",
      value: overview ? String(overview.todayBookingsCount) : "—",
      icon: CalendarClock,
      accent: "text-sky-300",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#C89B6E]">
            Admin Analytics
          </p>
          <h1 className="font-heading text-2xl font-bold sm:text-3xl">
            Tổng quan Vận hành GEARVN
          </h1>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#131317] px-4 py-2 text-xs font-semibold text-[#F4F1EB] transition hover:border-[#D84A2E] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-[#D84A2E]/60 bg-[#D84A2E]/15 p-4 text-xs text-[#F4F1EB]">
          {error}
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-white/10 bg-[#131317] p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[11px] uppercase tracking-wider text-[#9E9A91]">
                  {card.label}
                </span>
                <Icon className={`h-4 w-4 ${card.accent}`} />
              </div>
              <p className={`font-heading mt-3 text-2xl font-bold ${card.accent}`}>
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* 30-Day Revenue Lightweight Bar Chart */}
      <section className="rounded-2xl border border-white/10 bg-[#131317] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-semibold">
              Doanh thu 30 ngày gần nhất
            </h2>
            <p className="text-xs text-[#9E9A91]">
              Chạm hoặc di chuột vào từng cột để xem doanh thu & số đơn chi tiết.
            </p>
          </div>
          {hoveredDay && (
            <div className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3.5 py-2 text-right">
              <p className="font-mono-tech text-[10px] text-[#9E9A91]">{hoveredDay.date}</p>
              <p className="font-mono-tech text-xs font-semibold text-[#EA5A3D]">
                {formatVnd(hoveredDay.revenueVnd)} · {hoveredDay.orderCount} đơn
              </p>
            </div>
          )}
        </div>

        {overview?.dailyRevenue30Days.length ? (
          <div className="flex h-44 items-end gap-1 rounded-xl border border-white/5 bg-[#0A0A0C]/70 p-3">
            {overview.dailyRevenue30Days.map((point) => {
              const heightPct = Math.max(
                4,
                Math.round((point.revenueVnd / maxDailyRevenue) * 100),
              );
              const active = hoveredDay?.date === point.date;
              return (
                <button
                  key={point.date}
                  type="button"
                  onMouseEnter={() => setHoveredDay(point)}
                  onFocus={() => setHoveredDay(point)}
                  onClick={() => setHoveredDay(point)}
                  aria-label={`${point.date}: ${formatVnd(point.revenueVnd)} (${point.orderCount} đơn)`}
                  className="group flex h-full flex-1 flex-col justify-end focus:outline-none"
                >
                  <span
                    className={`block w-full rounded-t transition-all ${
                      active
                        ? "bg-[#EA5A3D]"
                        : point.revenueVnd > 0
                          ? "bg-[#D84A2E]/70 group-hover:bg-[#EA5A3D]"
                          : "bg-white/10"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-[#9E9A91]">
            {isLoading ? "Đang dựng biểu đồ doanh thu..." : "Chưa có dữ liệu doanh thu 30 ngày."}
          </div>
        )}
      </section>

      {/* Low Stock Alerts & Top 3D Components */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-[#131317] p-5">
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-300" />
            <h2 className="font-heading text-base font-semibold">
              Cảnh báo tồn kho thấp (&le; 5)
            </h2>
          </div>

          {overview?.lowStockAlerts.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 font-mono-tech text-[10px] uppercase text-[#9E9A91]">
                  <tr>
                    <th className="py-2 pr-3">Loại</th>
                    <th className="py-2 pr-3">Mã / Tên</th>
                    <th className="py-2 pr-3">Sản phẩm</th>
                    <th className="py-2 text-right">Tồn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {overview.lowStockAlerts.map((alert) => (
                    <tr key={`${alert.type}-${alert.code}`}>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`font-mono-tech rounded px-2 py-0.5 text-[10px] ${
                            alert.type === "CUSTOM_COMPONENT"
                              ? "bg-[#C89B6E]/20 text-[#C89B6E]"
                              : "bg-white/10 text-[#F4F1EB]"
                          }`}
                        >
                          {alert.type === "CUSTOM_COMPONENT" ? "LINH KIỆN 3D" : "BIẾN THỂ"}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-[#F4F1EB]">{alert.name}</p>
                        <p className="font-mono-tech text-[10px] text-[#9E9A91]">{alert.code}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-[#9E9A91]">{alert.productName}</td>
                      <td className="py-2.5 text-right font-mono-tech font-bold text-[#EA5A3D]">
                        {alert.stockQty}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-6 text-xs text-[#9E9A91]">
              Không có biến thể hoặc linh kiện 3D nào dưới ngưỡng tồn kho.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#131317] p-5">
          <div className="mb-3 flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#C89B6E]" />
            <h2 className="font-heading text-base font-semibold">
              Top linh kiện 3D được build nhiều nhất
            </h2>
          </div>

          {overview?.topCustomComponents.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 font-mono-tech text-[10px] uppercase text-[#9E9A91]">
                  <tr>
                    <th className="py-2 pr-3">Linh kiện</th>
                    <th className="py-2 pr-3 text-right">Lượt build</th>
                    <th className="py-2 text-right">Tồn kho</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {overview.topCustomComponents.map((comp) => (
                    <tr key={comp.code}>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-[#F4F1EB]">{comp.name}</p>
                        <p className="font-mono-tech text-[10px] text-[#9E9A91]">{comp.code}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-tech font-semibold text-[#C89B6E]">
                        {comp.timesUsed}
                      </td>
                      <td className="py-2.5 text-right font-mono-tech text-[#F4F1EB]">
                        {comp.stockQty}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-6 text-xs text-[#9E9A91]">
              Chưa có thống kê cấu hình build 3D.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
