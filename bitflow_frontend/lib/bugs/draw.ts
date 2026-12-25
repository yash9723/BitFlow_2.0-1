/** lib/bugs/draw.ts — the two drawings of the famous bugs, for the pages (components/bugs) and for the pictures of posted links (lib/share-pictures.tsx). */
import { BOTTOM, COLUMNS, TOP, cell, type Digit } from "@/lib/bugs/srt";

export interface Run { D: number; /** Rows, in eighths, from..to inclusive. */ from: number; to: number; q: Digit }
/** The table as blocks: each column's neighbouring cells that hold the same digit. */
export const RUNS: Run[] = COLUMNS.flatMap((D) => {
  const runs: Run[] = [];
  for (let P = BOTTOM; P <= TOP; P++) { const q = cell(P, D), last = runs[runs.length - 1]; if (last?.q === q) last.to = P; else runs.push({ D, from: P, to: P, q }); }
  return runs;
});
export const columnOf = (D: number) => RUNS.filter((r) => r.D === D);
export const ROWS = TOP - BOTTOM + 1;
/** How far down a row's top edge is, as a share of the whole table. */
export const down = (P: number) => (TOP + 1 - P) / ROWS;
/** The line no remainder gets past, as an SVG path over 16 columns of width w and a height of h. */
export const edge = (w: number, h: number, sign: 1 | -1) => `M${COLUMNS.map((D, i) => `${(i * w).toFixed(1)} ${(down((sign * 8 * D) / 6) * h).toFixed(1)}`).join("L")}L${16 * w} ${(down((sign * 8 * 32) / 6) * h).toFixed(1)}`;
