"use client";

import { useMemo } from "react";

interface QrTicketSvgProps {
  token: string;
  size?: number;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function nextRand(state: { value: number }): number {
  let t = (state.value += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function isFinderCell(row: number, col: number, size: number): boolean | null {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= size - 7;
  const inBottomLeft = row >= size - 7 && col < 7;

  if (!inTopLeft && !inTopRight && !inBottomLeft) {
    if (
      (row === 7 && col <= 7) ||
      (col === 7 && row <= 7) ||
      (row === 7 && col >= size - 8) ||
      (col === size - 8 && row <= 7) ||
      (row === size - 8 && col <= 7) ||
      (col === 7 && row >= size - 8)
    ) {
      return false;
    }
    return null;
  }

  const r = inBottomLeft ? row - (size - 7) : row;
  const c = inTopRight ? col - (size - 7) : col;

  if (r === 0 || r === 6 || c === 0 || c === 6) return true;
  if (r >= 2 && r <= 4 && c >= 2 && c <= 4) return true;
  return false;
}

function isAlignmentCell(row: number, col: number, size: number): boolean | null {
  const center = size - 7;
  const dr = Math.abs(row - center);
  const dc = Math.abs(col - center);
  if (dr > 2 || dc > 2) return null;
  if (dr === 2 || dc === 2) return true;
  if (dr === 0 && dc === 0) return true;
  return false;
}

/**
 * Deterministic high-contrast 25x25 QR check-in matrix SVG generated purely from qrToken (zero npm deps).
 */
export function QrTicketSvg({ token, size = 180 }: QrTicketSvgProps) {
  const modules = 25;

  const cells = useMemo(() => {
    const seed = { value: hashSeed(token || "GEARVN-ATELIER") };
    const filled: { x: number; y: number }[] = [];

    for (let r = 0; r < modules; r++) {
      for (let c = 0; c < modules; c++) {
        const finder = isFinderCell(r, c, modules);
        if (finder !== null) {
          if (finder) filled.push({ x: c, y: r });
          continue;
        }

        const align = isAlignmentCell(r, c, modules);
        if (align !== null) {
          if (align) filled.push({ x: c, y: r });
          continue;
        }

        if (r === 6 || c === 6) {
          if ((r + c) % 2 === 0) filled.push({ x: c, y: r });
          continue;
        }

        if (nextRand(seed) > 0.48) {
          filled.push({ x: c, y: r });
        }
      }
    }

    return filled;
  }, [token]);

  return (
    <div className="inline-flex flex-col items-center rounded-2xl bg-[#F4F1EB] p-3 shadow-inner">
      <svg
        width={size}
        height={size}
        viewBox={`-2 -2 ${modules + 4} ${modules + 4}`}
        role="img"
        aria-label={`Mã QR check-in ${token}`}
        className="block"
      >
        <rect x={-2} y={-2} width={modules + 4} height={modules + 4} fill="#F4F1EB" />
        {cells.map((cell, idx) => (
          <rect
            key={idx}
            x={cell.x}
            y={cell.y}
            width={1}
            height={1}
            rx={0.14}
            fill="#0A0A0C"
          />
        ))}
      </svg>
    </div>
  );
}
