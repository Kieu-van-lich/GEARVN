import { formatVnd } from "@/lib/format";

interface PriceDisplayProps {
  amount: number;
  label?: string | null;
  size?: "sm" | "md" | "lg" | "hero";
  surface?: "light" | "dark";
  live?: boolean;
  testId?: string;
  className?: string;
}

export function PriceDisplay({
  amount,
  label,
  size = "md",
  surface = "light",
  live = false,
  testId,
  className = "",
}: PriceDisplayProps) {
  const sizeClass =
    size === "hero"
      ? "type-price-primary"
      : size === "lg"
        ? "text-2xl sm:text-3xl font-bold"
        : size === "sm"
          ? "text-sm font-semibold"
          : "text-lg font-bold";

  const textClass = surface === "dark" ? "text-[#F5F5F7]" : "text-[#171719]";
  const labelClass = surface === "dark" ? "text-[#B1B1B8]" : "text-[#595962]";

  return (
    <div
      className={className}
      aria-live={live ? "polite" : undefined}
      aria-atomic={live ? "true" : undefined}
    >
      {label && (
        <p className={`text-xs font-medium leading-tight ${labelClass}`}>{label}</p>
      )}
      <p
        data-testid={testId}
        className={`tabular-price tracking-tight ${sizeClass} ${textClass}`}
      >
        {formatVnd(amount)}
      </p>
    </div>
  );
}
