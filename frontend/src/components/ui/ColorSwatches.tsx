"use client";

import { Check } from "lucide-react";

export interface SwatchItem {
  key: string;
  name: string;
  primaryHex: string;
  accentHex?: string | null;
  disabled?: boolean;
}

function isLightHex(hex: string): boolean {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length !== 6) return false;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

interface ColorSwatchesProps {
  items: SwatchItem[];
  selectedKey: string;
  onSelect: (key: string) => void;
  surface?: "light" | "dark";
  showNames?: boolean;
  compact?: boolean;
  ariaLabel?: string;
}

export function ColorSwatches({
  items,
  selectedKey,
  onSelect,
  surface = "light",
  showNames = false,
  compact = false,
  ariaLabel = "Chọn màu sắc",
}: ColorSwatchesProps) {
  if (items.length === 0) return null;

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label={ariaLabel}
    >
      {items.map((item) => {
        const selected = item.key === selectedKey;
        const lightSwatch = isLightHex(item.primaryHex);

        if (showNames) {
          return (
            <button
              key={item.key}
              type="button"
              disabled={item.disabled}
              aria-pressed={selected}
              onClick={() => onSelect(item.key)}
              className={`inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors ${
                selected
                  ? surface === "dark"
                    ? "border-[#E3482B] bg-[#19191C] text-[#F5F5F7] ring-1 ring-[#E3482B]"
                    : "border-[#C7381E] bg-[#FFF7F5] text-[#171719] ring-1 ring-[#C7381E]"
                  : surface === "dark"
                    ? "border-white/15 bg-[#19191C]/80 text-[#B1B1B8] hover:border-white/35 hover:text-[#F5F5F7]"
                    : "border-[#171719]/15 bg-white text-[#171719] hover:border-[#171719]/40"
              } ${item.disabled ? "cursor-not-allowed opacity-45" : ""}`}
            >
              <span
                className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-black/20 shadow-inner"
                style={{ backgroundColor: item.primaryHex }}
              >
                {selected && (
                  <Check
                    className={`h-3 w-3 stroke-[3] ${
                      lightSwatch ? "text-[#171719]" : "text-white"
                    }`}
                  />
                )}
              </span>
              <span>{item.name}</span>
            </button>
          );
        }

        return (
          <button
            key={item.key}
            type="button"
            disabled={item.disabled}
            aria-pressed={selected}
            aria-label={`Chọn màu ${item.name}`}
            title={item.name}
            onClick={() => onSelect(item.key)}
            className={`group relative flex items-center justify-center rounded-full transition-transform ${
              compact ? "h-8 w-8" : "h-11 w-11"
            } ${item.disabled ? "cursor-not-allowed opacity-40" : ""}`}
          >
            <span
              className={`flex items-center justify-center rounded-full border transition-all ${
                compact ? "h-5 w-5" : "h-7 w-7"
              } ${
                selected
                  ? surface === "dark"
                    ? "scale-110 border-[#E3482B] ring-2 ring-[#E3482B] ring-offset-2 ring-offset-[#0D0D0F]"
                    : "scale-110 border-[#C7381E] ring-2 ring-[#C7381E] ring-offset-2 ring-offset-white"
                  : surface === "dark"
                    ? "border-white/25 group-hover:scale-105"
                    : "border-[#171719]/25 group-hover:scale-105"
              }`}
              style={{ backgroundColor: item.primaryHex }}
            >
              {selected && (
                <Check
                  className={`h-3.5 w-3.5 stroke-[3] ${
                    lightSwatch ? "text-[#171719]" : "text-white"
                  }`}
                />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
