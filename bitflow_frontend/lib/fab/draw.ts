/**
 * lib/fab/draw.ts — pictures of a slice being made and of the piece from above, on a 2D canvas. Heights and widths have the same scale, always. Pure drawing: the
 * page (components/fab/MakeIt.tsx) and the video (lib/fab/film.ts) use the same.
 */
import { FLOOR, SURFACE, type Matter, type Slab } from "./grow";
import type { Piece } from "./piece";

export const MATTER: Record<Matter, { colour: string; name: string }> = {
  si: { colour: "#454d57", name: "Silicon" }, pwell: { colour: "#384c6c", name: "P-well" }, nwell: { colour: "#4d4468", name: "N-well" }, ntip: { colour: "#1fae72", name: "N-type tip" }, ptip: { colour: "#c96f2c", name: "P-type tip" },
  "n+": { colour: "#1fd687", name: "N+ source or drain" }, "p+": { colour: "#ff8f3f", name: "P+ source or drain" }, pad: { colour: "#bfe3f0", name: "Thin oxide" }, stop: { colour: "#7f9a8e", name: "Nitride" }, field: { colour: "#2a5a6c", name: "Oxide in a trench" }, gate: { colour: "#ffffff", name: "Gate oxide" },
  poly: { colour: "#d22f3f", name: "Polysilicon" }, spacer: { colour: "#8fa5a3", name: "Spacer" }, glass: { colour: "#15303a", name: "Glass" }, tin: { colour: "#f4bd74", name: "Titanium nitride" }, tungsten: { colour: "#8b929b", name: "Tungsten" }, metal: { colour: "#d3dbe4", name: "Aluminium" }, seal: { colour: "#5d8f9a", name: "Seal" }, resist: { colour: "#a03f70", name: "Resist" },
};
export const STAGE = "#070b0e";
export interface Frame { x: number[]; cols: Slab[][]; /** How high it stands, µm. */ top: number }
/** What part of the slice to show: its middle, how much of its width, and the lowest height. */
export interface View { mid: number; wide: number; low: number }
export interface Box { x: number; y: number; w: number; h: number }

export const frameOf = (x: number[], cols: Slab[][]): Frame => ({ x, cols, top: Math.max(...cols.map((p) => p[p.length - 1]?.hi ?? 0)) });
/** Close in while there's little to see, and further out as the chip grows. The whole width of `all` µm at the end. */
export function viewFor(top: number, all: number, box: Box, mid = all / 2): View {
  const need = Math.max(2.6, top + 0.75), ratio = box.w / box.h, wide = Math.min(all, need * ratio); return { mid: Math.min(all - wide / 2, Math.max(wide / 2, mid)), wide, low: Math.max(FLOOR, -0.42 * (wide / all) ** 0.5 - 0.12) };
}
export const place = (v: View, b: Box) => { const k = b.w / v.wide; return { k, X: (u: number) => b.x + (u - v.mid + v.wide / 2) * k, Y: (z: number) => b.y + b.h - (z - v.low) * k }; };

export function drawSlice(ctx: CanvasRenderingContext2D, f: Frame, v: View, b: Box, alpha = 1) {
  const { X, Y, k } = place(v, b); ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip(); ctx.globalAlpha = alpha;
  // neighbours of the same material are drawn as one, or hairlines show between the columns
  for (let i = 0; i < f.cols.length; i++) for (const s of f.cols[i]) {
    const same = (p?: Slab[]) => p?.some((q) => q.m === s.m && Math.abs(q.lo - s.lo) < 1e-7 && Math.abs(q.hi - s.hi) < 1e-7); if (i && same(f.cols[i - 1])) continue;
    let e = i; while (e + 1 < f.cols.length && same(f.cols[e + 1])) e++; const x0 = Math.round(X(f.x[i])), x1 = Math.round(X(f.x[e + 1])), y1 = Y(s.hi), y0 = Y(Math.max(s.lo, v.low - 0.1)); if (y1 > b.y + b.h) continue;
    ctx.fillStyle = MATTER[s.m].colour; ctx.fillRect(x0, y1, x1 - x0, Math.max(y0 - y1, s.m === "gate" ? Math.max(1.2, 0.004 * k) : 0.6));
  }
  ctx.restore();
}
/** What's at a point of the picture. */
export function matterAt(f: Frame, v: View, b: Box, px: number, py: number): Slab | null {
  const { k } = place(v, b), u = v.mid - v.wide / 2 + (px - b.x) / k, z = v.low + (b.y + b.h - py) / k, i = f.x.findIndex((x, n) => n + 1 < f.x.length && u >= x && u < f.x[n + 1]); if (i < 0) return null;
  const pile = f.cols[i], hit = pile.find((s) => z >= s.lo && z < s.hi); return hit ?? (Math.abs(z - SURFACE) < 0.02 ? pile.find((s) => s.m === "gate") ?? null : null);
}

const ABOVE: [layer: string, colour: string, alpha: number][] = [["64/20", "#4d5442", 0.45], ["65/20", "#2bd47e", 0.55], ["66/20", "#e5484d", 0.8], ["67/20", "#a78bfa", 0.16], ["68/20", "#4db8ff", 0.3], ["69/20", "#e879f9", 0.42], ["70/20", "#f5a524", 0.35], ["71/20", "#34d399", 0.16], ["72/20", "#cbd5e1", 0.1]];
/** The piece from above, every layer see-through. */
export function drawAbove(ctx: CanvasRenderingContext2D, p: Piece, b: Box) {
  const k = b.w / p.w; ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip(); ctx.fillStyle = STAGE; ctx.fillRect(b.x, b.y, b.w, b.h);
  for (const [layer, colour, a] of ABOVE) { ctx.beginPath(); for (const s of p.layers[layer] ?? []) { for (let i = 0; i < s.length; i += 2) { const x = b.x + (s[i] / 1000) * k, y = b.y + b.h - (s[i + 1] / 1000) * k; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.closePath(); } ctx.globalAlpha = a; ctx.fillStyle = colour; ctx.fill(); }
  ctx.restore();
}
