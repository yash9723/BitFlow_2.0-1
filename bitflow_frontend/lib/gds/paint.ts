/**
 * lib/gds/paint.ts — drawing a parsed GDS on a 2D canvas: which placed copies are in view, and each cell's shapes on one
 * layer as one cached path. Shared by the viewer (components/layout/GdsViewer.tsx) and the video (lib/reveal/draw.ts).
 */
import { boxThrough, isEmpty, mul, type Box, type Cell, type Gds, type Mat } from "@/lib/gds/parse";
import type { LayerGroup, LayerInfo } from "@/lib/gds/sky130";

export const ALPHA: Record<LayerGroup, number> = { well: 0.35, device: 0.6, local: 0.55, metal: 0.5, via: 0.85, outline: 1, other: 0.5 };
export interface Copy { cell: Cell; m: Mat }

export function pathOf(cache: Map<string, Path2D>, cell: Cell, key: string): Path2D {
  const id = `${cell.name}\n${key}`;
  let p = cache.get(id);
  if (!p) {
    p = new Path2D();
    const { xy, start } = cell.layers[key];
    for (let i = 0; i < start.length; i++) {
      const a = start[i], b = i + 1 < start.length ? start[i + 1] : xy.length;
      p.moveTo(xy[a], xy[a + 1]);
      for (let j = a + 2; j < b; j += 2) p.lineTo(xy[j], xy[j + 1]);
      p.closePath();
    }
    cache.set(id, p);
  }
  return p;
}

/** The copies seen through `V` on a W×H canvas; ones smaller than `lod` pixels come back as plain boxes. */
export function copiesIn(gds: Gds, V: Mat, W: number, H: number, lod: number): { open: Copy[]; tiny: Box[] } {
  const open: Copy[] = [], tiny: Box[] = [];
  const walk = (name: string, m: Mat, depth: number) => {
    const cell = gds.cells[name];
    if (!cell) return;
    const b = boxThrough(m, cell.box);
    if (isEmpty(b) || b[2] < 0 || b[0] > W || b[3] < 0 || b[1] > H) return;
    if (depth > 0 && Math.max(b[2] - b[0], b[3] - b[1]) < lod) { tiny.push(b); return; }
    open.push({ cell, m });
    for (const r of cell.refs) walk(r.cell, mul(m, r.m), depth + 1);
  };
  walk(gds.top, V, 0);
  return { open, tiny };
}

export function paintLayer(ctx: CanvasRenderingContext2D, cache: Map<string, Path2D>, open: readonly Copy[], l: LayerInfo, alpha = 1) {
  ctx.globalAlpha = ALPHA[l.group] * alpha;
  ctx.fillStyle = l.colour; ctx.strokeStyle = l.colour;
  for (const { cell, m } of open) {
    if (!cell.layers[l.key]) continue;
    ctx.setTransform(...m);
    if (l.group === "outline") { ctx.lineWidth = 1 / Math.hypot(m[0], m[1]); ctx.stroke(pathOf(cache, cell, l.key)); }
    else ctx.fill(pathOf(cache, cell, l.key));
  }
}
