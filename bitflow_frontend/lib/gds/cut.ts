/**
 * lib/gds/cut.ts — a cross-section of a parsed GDS along a horizontal or vertical line: for each layer with a height
 * in the stack (lib/gds/sky130.ts), the stretches of the line it covers. The GDS viewer draws these as a side view.
 * Walks the hierarchy from the top cell and only opens instances whose box the line crosses.
 */
import { IDENTITY, apply, boxThrough, isEmpty, mul, type Box, type Gds, type Mat } from "@/lib/gds/parse";
import { layerInfo } from "@/lib/gds/sky130";

export interface Cut { axis: "h" | "v"; at: number; from: number; to: number }
export interface CutLayer { key: string; name: string; colour: string; z: number; t: number; spans: [number, number][] }

/** Merge overlapping or touching spans. */
export function mergeSpans(spans: [number, number][]): [number, number][] {
  const s = [...spans].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [a, b] of s) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + 1e-6) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** Where one polygon (world coordinates) crosses the line: pairs of crossings, even-odd. */
export function polygonSpans(pts: number[], axis: "h" | "v", at: number): [number, number][] {
  const n = pts.length / 2, xs: number[] = [];
  // a horizontal cut y = at reads x; a vertical cut x = at reads y
  const [u, w] = axis === "h" ? [0, 1] : [1, 0];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = pts[2 * i + w], b = pts[2 * j + w];
    if ((a <= at) === (b <= at)) continue;
    const k = (at - a) / (b - a);
    xs.push(pts[2 * i + u] + k * (pts[2 * j + u] - pts[2 * i + u]));
  }
  xs.sort((p, q) => p - q);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
  return out;
}

/** What each layer covers along the line, for the layers asked for. */
export function spansAlong(g: Gds, cut: Cut, wants: (key: string) => boolean): Map<string, [number, number][]> {
  const found = new Map<string, [number, number][]>();
  const crosses = (b: Box) => cut.axis === "h"
    ? b[1] <= cut.at && b[3] >= cut.at && b[2] >= cut.from && b[0] <= cut.to
    : b[0] <= cut.at && b[2] >= cut.at && b[3] >= cut.from && b[1] <= cut.to;

  const walk = (name: string, m: Mat) => {
    const c = g.cells[name];
    if (!c) return;
    const wb = boxThrough(m, c.box);
    if (isEmpty(wb) || !crosses(wb)) return;
    for (const [key, s] of Object.entries(c.layers)) {
      if (!wants(key)) continue;
      const pts: number[] = [];
      for (let p = 0; p < s.start.length; p++) {
        const a = s.start[p], b = p + 1 < s.start.length ? s.start[p + 1] : s.xy.length;
        pts.length = 0;
        for (let i = a; i < b; i += 2) pts.push(...apply(m, s.xy[i], s.xy[i + 1]));
        for (const [x0, x1] of polygonSpans(pts, cut.axis, cut.at)) {
          const lo = Math.max(x0, cut.from), hi = Math.min(x1, cut.to);
          if (hi > lo) { const list = found.get(key) ?? []; list.push([lo, hi]); found.set(key, list); }
        }
      }
    }
    for (const r of c.refs) walk(r.cell, mul(m, r.m));
  };
  walk(g.top, IDENTITY);
  for (const [key, spans] of found) found.set(key, mergeSpans(spans));
  return found;
}

export function crossSection(g: Gds, cut: Cut): CutLayer[] {
  return [...spansAlong(g, cut, (key) => layerInfo(key).z !== null)]
    .map(([key, spans]) => { const l = layerInfo(key); return { key, name: l.name, colour: l.colour, z: l.z!, t: l.t, spans }; })
    .sort((a, b) => a.z - b.z);
}
