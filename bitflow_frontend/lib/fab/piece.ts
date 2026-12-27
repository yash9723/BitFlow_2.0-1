/**
 * lib/fab/piece.ts — a small piece of a finished layout, cut out so that a page can slice it anywhere without holding the whole chip: every shape
 * of every layer that reaches into it, in whole nanometres. piece.json is one of a real 4-bit processor (scripts/make-fab.ts); a learner's own
 * chip is cut the same way in the browser. Pure.
 */
import { polygonSpans } from "@/lib/gds/cut";
import { IDENTITY, apply, boxThrough, isEmpty, mul, type Gds, type Mat } from "@/lib/gds/parse";
import type { Masks, Span } from "./grow";
import { RECIPE } from "./recipe";

/** `at`: its lower left corner on the chip, µm. Shapes: corner after corner, nm from there. */
export interface Piece { name: string; at: [number, number]; w: number; h: number; layers: Record<string, number[][]> }
export const WIDE = 14, TALL = 13;
/** The layers some step reads. */
export const LAYERS = [...new Set(["65/44", ...RECIPE.flatMap((s) => (s.layer ? [s.layer] : [])), "93/44", "94/20"])];

export function cutOut(g: Gds, name: string, x: number, y: number, w = WIDE, h = TALL): Piece {
  const layers: Piece["layers"] = {}, walk = (cell: string, m: Mat) => {
    const c = g.cells[cell]; if (!c) return; const b = boxThrough(m, c.box); if (isEmpty(b) || b[0] >= x + w || b[2] <= x || b[1] >= y + h || b[3] <= y) return;
    for (const key of LAYERS) { const s = c.layers[key]; if (!s) continue; for (let p = 0; p < s.start.length; p++) {
      const pts: number[] = []; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = s.start[p], e = p + 1 < s.start.length ? s.start[p + 1] : s.xy.length; i < e; i += 2) { const [u, v] = apply(m, s.xy[i], s.xy[i + 1]); pts.push(Math.round((u - x) * 1000), Math.round((v - y) * 1000)); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
      if (x0 < x + w && x1 > x && y0 < y + h && y1 > y) (layers[key] ??= []).push(pts);
    } }
    for (const r of c.refs) walk(r.cell, mul(m, r.m));
  };
  walk(g.top, IDENTITY); return { name, at: [x, y], w, h, layers };
}

/** What each mask covers along a line through the piece. The line runs half a nanometre beside the given one, so that no edge lies on it. */
export function masksAlong(p: Piece, axis: "h" | "v", at: number): Masks {
  const out: Masks = {}, line = Math.round(at * 1000) + 0.5, end = axis === "h" ? p.w : p.h;
  for (const [key, shapes] of Object.entries(p.layers)) {
    const spans: Span[] = []; for (const s of shapes) for (const [a, b] of polygonSpans(s, axis, line)) { const lo = Math.max(0, a / 1000), hi = Math.min(end, b / 1000); if (hi > lo) spans.push([lo, hi]); }
    const joined: Span[] = []; for (const s of spans.sort((a, b) => a[0] - b[0])) { const l = joined[joined.length - 1]; if (l && s[0] <= l[1] + 1e-6) l[1] = Math.max(l[1], s[1]); else joined.push([...s]); }
    if (joined.length) out[key] = joined;
  }
  return out;
}
/** A place on a chip worth looking at: one where the line through its middle meets as many layers as possible. */
export function goodSpot(g: Gds, tries = 60): [number, number] {
  const b = g.cells[g.top].box, m = 12, roll = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }; let best: [number, number] = [Math.max(b[0], (b[0] + b[2] - WIDE) / 2), Math.max(b[1], (b[1] + b[3] - TALL) / 2)], most = -1;
  for (let i = 0; i < tries; i++) { const x = b[0] + m + roll(i, 1) * Math.max(0, b[2] - b[0] - WIDE - 2 * m), y = b[1] + m + roll(i, 2) * Math.max(0, b[3] - b[1] - TALL - 2 * m), k = masksAlong(cutOut(g, "", x, y), "h", TALL / 2), n = Object.keys(k).length * 10 + Math.min(9, k["66/20"]?.length ?? 0); if (n > most) { most = n; best = [x, y]; } }
  return best;
}
