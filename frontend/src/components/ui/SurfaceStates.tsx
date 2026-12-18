import type { ReactNode } from "react";
import { AlertCircle, PackageX, RefreshCw } from "lucide-react";
import type { StatusBadgeInfo } from "@/lib/status-labels";

export function StatusBadge({
  info,
  surface = "light",
}: {
  info: StatusBadgeInfo;
  surface?: "light" | "dark";
}) {
  const classes =
    surface === "dark"
      ? {
          neutral: "border-white/15 bg-white/8 text-[#F5F5F7]",
          accent: "border-[#E3482B]/40 bg-[#E3482B]/15 text-[#F05A3E]",
          success: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
          warning: "border-amber-400/35 bg-amber-500/15 text-amber-200",
          danger: "border-red-400/40 bg-red-500/15 text-red-200",
        }[info.tone]
      : {
          neutral: "border-[#171719]/15 bg-[#ECEAE4] text-[#171719]",
          accent: "border-[#C7381E]/25 bg-[#FFF1EE] text-[#C7381E]",
          success: "border-emerald-700/20 bg-emerald-50 text-[#0F6E4A]",
          warning: "border-amber-700/20 bg-amber-50 text-[#8A4F00]",
          danger: "border-red-700/20 bg-red-50 text-[#B91C1C]",
        }[info.tone];

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-semibold leading-none ${classes}`}
    >
      {info.label}
    </span>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  surface = "light",
  action,
}: {
  message: string;
  onRetry?: () => void;
  surface?: "light" | "dark";
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
        surface === "dark"
          ? "border-[#E3482B]/45 bg-[#E3482B]/15 text-[#F5F5F7]"
          : "border-[#B91C1C]/25 bg-[#FEF2F2] text-[#7F1D1D]"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C7381E]" />
        <p className="leading-relaxed">{message}</p>
      </div>
      <div className="flex items-center gap-2">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              surface === "dark"
                ? "border-white/20 bg-white/10 text-[#F5F5F7] hover:bg-white/15"
                : "border-[#171719]/20 bg-white text-[#171719] hover:bg-[#F6F5F2]"
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Thử lại</span>
          </button>
        )}
        {action}
      </div>
    </div>
  );
}

export function EmptyStatePanel({
  title,
  description,
  action,
  surface = "light",
}: {
  title: string;
  description: string;
  action?: ReactNode;
  surface?: "light" | "dark";
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border px-6 py-14 text-center ${
        surface === "dark"
          ? "border-white/10 bg-[#19191C] text-[#F5F5F7]"
          : "border-[#171719]/10 bg-white text-[#171719]"
      }`}
    >
      <div
        className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${
          surface === "dark" ? "bg-white/5 text-[#B1B1B8]" : "bg-[#F6F5F2] text-[#595962]"
        }`}
      >
        <PackageX className="h-6 w-6" />
      </div>
      <h2 className="font-heading text-lg font-bold">{title}</h2>
      <p
        className={`mt-1.5 max-w-md text-sm leading-relaxed ${
          surface === "dark" ? "text-[#B1B1B8]" : "text-[#595962]"
        }`}
      >
        {description}
      </p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2.5">{action}</div>}
    </div>
  );
}
