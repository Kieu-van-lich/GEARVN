"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  RefreshCw,
  ShieldCheck,
  ThumbsUp,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import type { AiCatalogSyncResultDto, AiInsightsResponse } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";

const FEEDBACK_LABELS: Record<string, string> = {
  helpful: "Hữu ích",
  too_expensive: "Quá ngân sách",
  wrong_category: "Sai danh mục",
  not_matching_need: "Chưa đúng nhu cầu",
  want_3d_custom: "Muốn tùy chỉnh 3D",
  want_showroom_demo: "Muốn thử showroom",
  impression: "Lượt hiển thị",
  click_product: "Bấm xem sản phẩm",
  add_to_cart: "Thêm giỏ từ AI",
  studio_build_apply: "Áp dụng build 3D AI",
};

function fmtPercent(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

function fmtMs(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${Math.round(value)} ms`;
}

function freshnessLabel(freshness: string): { text: string; tone: string } {
  switch (freshness) {
    case "fresh":
      return {
        text: "Đang đồng bộ mới nhất",
        tone: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
      };
    case "stale":
      return {
        text: "Catalog cần đồng bộ lại",
        tone: "border-amber-400/35 bg-amber-500/15 text-amber-200",
      };
    case "local_fallback_only":
      return {
        text: "Chế độ Local Fallback (không nối Python AI)",
        tone: "border-white/20 bg-white/10 text-[#D8D8DF]",
      };
    default:
      return {
        text: "Chưa đồng bộ lần nào",
        tone: "border-[#E3482B]/40 bg-[#E3482B]/15 text-[#F05A3E]",
      };
  }
}

export function AdminAiInsightsClient() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role?.toUpperCase() === "ADMIN";

  const [data, setData] = useState<AiInsightsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadInsights = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AiInsightsResponse>("/api/ai/insights", {
        trackColdStart: false,
      });
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể tải dữ liệu thống kê AI lúc này.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInsights();
  }, [loadInsights]);

  const handleSyncCatalog = async () => {
    if (!isAdmin || isSyncing) return;
    setIsSyncing(true);
    setSyncNotice(null);
    try {
      const res = await apiFetch<AiCatalogSyncResultDto>("/api/ai/sync-catalog", {
        method: "POST",
        trackColdStart: false,
      });
      setSyncNotice({
        type: res.succeeded ? "ok" : "err",
        text:
          res.message ||
          (res.succeeded
            ? `Đã đồng bộ ${res.indexedItems} sản phẩm (${res.indexedCategories} danh mục).`
            : "Đồng bộ catalog thất bại."),
      });
      await loadInsights();
    } catch (err) {
      setSyncNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể kích hoạt đồng bộ catalog.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  if (isLoading && !data) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-[#9E9A91]">
        <RefreshCw className="mr-2 h-4 w-4 animate-spin text-[#EA5A3D]" />
        <span>Đang tải chỉ số vận hành AI & ML…</span>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div
        data-testid="admin-ai-insights-error"
        className="rounded-2xl border border-[#E3482B]/50 bg-[#E3482B]/15 p-6 text-sm text-[#F4F1EB]"
      >
        <p className="font-semibold">Không thể tải trang Thống kê AI</p>
        <p className="mt-1 text-xs text-[#D8D8DF]">{error}</p>
        <button
          type="button"
          onClick={() => void loadInsights()}
          className="mt-4 rounded-xl bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-white"
        >
          Thử tải lại
        </button>
      </div>
    );
  }

  if (!data) return null;

  const freshness = freshnessLabel(data.catalogFreshness);
  const feedbackEntries = Object.entries(data.feedbackBreakdown ?? {}).sort((a, b) => b[1] - a[1]);
  const endpointEntries = Object.entries(data.endpointCounts ?? {}).sort((a, b) => b[1] - a[1]);

  return (
    <div data-testid="admin-ai-insights-page" className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-[#131317] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-[#C89B6E]">
            ML Observability · Real Runtime Metrics
          </p>
          <h1 className="font-heading mt-1 text-2xl font-bold text-[#F4F1EB]">
            Thống kê AI & Giám sát Mô hình
          </h1>
          <p className="mt-1 text-xs text-[#9E9A91]">
            Chỉ hiển thị số liệu đo thực tế từ bộ nhớ tiến trình backend trong phiên chạy hiện tại (có thể đặt lại khi restart hoặc Render spin-down). Không tạo dữ liệu giả lập.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadInsights()}
            disabled={isLoading}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/15 bg-[#1B1B21] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:border-white/30"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              data-testid="admin-sync-catalog-btn"
              disabled={isSyncing}
              onClick={() => void handleSyncCatalog()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA5A3D] disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{isSyncing ? "Đang đồng bộ…" : "Đồng bộ Catalog sang AI"}</span>
            </button>
          )}
        </div>
      </div>

      {syncNotice && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-xs ${
            syncNotice.type === "ok"
              ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
              : "border-[#E3482B]/50 bg-[#E3482B]/15 text-[#F4F1EB]"
          }`}
        >
          {syncNotice.text}
        </div>
      )}

      {/* Runtime & Catalog Health Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9E9A91]">Phiên bản mô hình</span>
            <Cpu className="h-4 w-4 text-[#EA5A3D]" />
          </div>
          <p className="font-mono-tech mt-2 text-sm font-bold text-[#F4F1EB]">
            {data.modelVersion}
          </p>
          <p className="mt-1 text-[11px] text-[#9E9A91]">
            Remote AI:{" "}
            <span className={data.remoteAiHealthy ? "text-emerald-300" : "text-amber-200"}>
              {!data.remoteAiConfigured
                ? "Tắt (dùng Local Fallback)"
                : data.remoteAiHealthy
                  ? "Khỏe mạnh"
                  : "Đang chạy Fallback"}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9E9A91]">Trạng thái Catalog</span>
            <Database className="h-4 w-4 text-[#C89B6E]" />
          </div>
          <div className="mt-2">
            <span
              className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${freshness.tone}`}
            >
              {freshness.text}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-[#9E9A91]">
            {data.indexedProducts} sản phẩm · {data.indexedCategories} danh mục
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9E9A91]">Tổng lượt tư vấn đo được</span>
            <Activity className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="tabular-price font-heading mt-2 text-2xl font-bold text-[#F4F1EB]">
            {data.totalConsultations}
          </p>
          <p className="mt-1 text-[11px] text-[#9E9A91]">
            Lần đồng bộ cuối:{" "}
            {data.lastSuccessfulSyncUtc
              ? new Date(data.lastSuccessfulSyncUtc).toLocaleString("vi-VN")
              : "Chưa có"}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9E9A91]">Độ trễ trung bình / P95</span>
            <ShieldCheck className="h-4 w-4 text-[#EA5A3D]" />
          </div>
          <p className="tabular-price font-heading mt-2 text-2xl font-bold text-[#F4F1EB]">
            {fmtMs(data.avgLatencyMs)}{" "}
            <span className="text-sm font-normal text-[#9E9A91]">/ {fmtMs(data.p95LatencyMs)}</span>
          </p>
          <p className="mt-1 text-[11px] text-[#9E9A91]">P50: {fmtMs(data.p50LatencyMs)}</p>
        </div>
      </div>

      {/* Honest Insufficient-Data Banner when 0 consultations */}
      {!data.hasSufficientData ? (
        <div
          data-testid="admin-ai-insufficient-data"
          className="rounded-3xl border border-amber-400/35 bg-amber-500/10 p-6 text-sm text-amber-100"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <p className="font-semibold text-amber-200">{data.statusMessage}</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
                Các tỷ lệ chất lượng (CTR, tỷ lệ không vượt ngân sách, tỷ lệ hữu ích) sẽ tự động
                cập nhật khi khách hàng thực hiện lượt tư vấn thật qua Trợ lý AI hoặc Studio 3D.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Quality & Constraint Compliance KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
              <p className="text-xs text-[#9E9A91]">Tỷ lệ thành công / Lỗi</p>
              <p className="tabular-price mt-2 text-xl font-bold text-emerald-300">
                {fmtPercent(data.successRate)}
              </p>
              <p className="mt-1 text-[11px] text-[#9E9A91]">
                Lỗi: {fmtPercent(data.errorRate)} · Fallback: {fmtPercent(data.fallbackRate)}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
              <p className="text-xs text-[#9E9A91]">Vi phạm Hard Constraints</p>
              <p className="tabular-price mt-2 text-xl font-bold text-[#F4F1EB]">
                {fmtPercent(data.overBudgetViolationRate)}{" "}
                <span className="text-xs font-normal text-[#9E9A91]">vượt ngân sách</span>
              </p>
              <p className="mt-1 text-[11px] text-[#9E9A91]">
                Sai danh mục: {fmtPercent(data.wrongCategoryViolationRate)} · Build lỗi:{" "}
                {fmtPercent(data.incompatibleBuildRate)}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
              <p className="text-xs text-[#9E9A91]">Hiệu quả chuyển đổi AI</p>
              <p className="tabular-price mt-2 text-xl font-bold text-[#F4F1EB]">
                CTR {fmtPercent(data.recommendationCtr)}
              </p>
              <p className="mt-1 text-[11px] text-[#9E9A91]">
                Thêm giỏ từ AI: {fmtPercent(data.addToCartRate)} ({data.totalAddToCartFromAi} lượt)
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#131317] p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[#9E9A91]">Đánh giá hữu ích</p>
                <ThumbsUp className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="tabular-price mt-2 text-xl font-bold text-emerald-300">
                {fmtPercent(data.helpfulFeedbackRate)}
              </p>
              <p className="mt-1 text-[11px] text-[#9E9A91]">
                Không tìm thấy phù hợp: {fmtPercent(data.noMatchRate)} · {data.totalFeedbackCount}{" "}
                phản hồi
              </p>
            </div>
          </div>

          {/* Breakdown Tables */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-[#131317] p-5">
              <h2 className="font-heading text-sm font-bold text-[#F4F1EB]">
                Lượt gọi theo chức năng AI
              </h2>
              {endpointEntries.length === 0 ? (
                <p className="mt-3 text-xs text-[#9E9A91]">Chưa có dữ liệu phân bổ endpoint.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {endpointEntries.map(([name, count]) => (
                    <li
                      key={name}
                      className="flex items-center justify-between rounded-xl border border-white/8 bg-[#0E0E12] px-3 py-2"
                    >
                      <span className="font-mono-tech text-[#D8D8DF]">{name}</span>
                      <span className="tabular-price font-semibold text-[#F4F1EB]">{count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#131317] p-5">
              <h2 className="font-heading text-sm font-bold text-[#F4F1EB]">
                Phân bổ phản hồi & tín hiệu khách hàng
              </h2>
              {feedbackEntries.length === 0 ? (
                <p className="mt-3 text-xs text-[#9E9A91]">
                  Chưa có phản hồi người dùng trong phiên này.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {feedbackEntries.map(([key, count]) => (
                    <li
                      key={key}
                      className="flex items-center justify-between rounded-xl border border-white/8 bg-[#0E0E12] px-3 py-2"
                    >
                      <span className="inline-flex items-center gap-2 text-[#D8D8DF]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#C89B6E]" />
                        {FEEDBACK_LABELS[key] ?? key}
                      </span>
                      <span className="tabular-price font-semibold text-[#F4F1EB]">{count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
