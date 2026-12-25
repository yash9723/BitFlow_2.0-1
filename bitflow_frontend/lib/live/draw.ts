/** lib/live/draw.ts — a live chip on a flat canvas: cells that slide from the last chip to this one, four layers of wire, and a flash where an output changes. */
import { FLOOR, GLOW, ROW_UM, paintOf } from "@/lib/chip/paint";
import { widthOf } from "@/lib/chip/tile";
import type { Shown } from "./worker";

/** The colours of the layout viewer (lib/gds/sky130.ts): met1 to met4. */
export const METAL = ["#4db8ff", "#e879f9", "#f5a524", "#34d399"] as const, CONTACT = 4;
/** How the chip sits on the canvas: pixels per µm, and the size it's drawn at while it grows or shrinks to a new one. */
export interface LiveView { scale: number; w: number; h: number }
export const fit = (chip: Shown, w: number, h: number, edge: number): LiveView => ({ scale: Math.min((w - edge * 2) / chip.tile.w, (h - edge * 2) / chip.tile.h), w: chip.tile.w, h: chip.tile.h });
export const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 4;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface LiveMoment { chip: Shown; old: Shown | null; /** 0 to 1: how far the cells are on their way here. */ moved: number; /** 0 to 1: the old wires leaving. */ gone: number; /** 0 to 1 for each layer. */ grown: readonly number[]; /** 0 to 1 for each cell. */ lit: Float32Array | null; /** The outline of a new cell, 1 to 0. */ news: number; /** Only this many of the cells, for the film. */ count?: number }

export function drawLive(g: CanvasRenderingContext2D, W: number, H: number, v: LiveView, m: LiveMoment) {
  const { chip, old } = m, s = v.scale, X = (x: number) => W / 2 + (x - v.w / 2) * s, Y = (y: number) => H / 2 - (y - v.h / 2) * s, line = Math.max(0.8, 0.14 * s), gap = Math.min(1, s * 0.12);
  g.fillStyle = FLOOR; g.fillRect(X(0), Y(v.h), v.w * s, v.h * s); g.strokeStyle = "#1f3b2e"; g.lineWidth = 1; g.strokeRect(X(0), Y(v.h), v.w * s, v.h * s);
  const wires = (w: Float32Array, grown: readonly number[], dx = 0, dy = 0) => {
    g.lineWidth = line; g.lineCap = "round";
    for (let l = 0; l < 4; l++) { const k = grown[l]; if (k <= 0) continue; g.strokeStyle = METAL[l]; g.beginPath(); for (let i = 0; i < w.length; i += 6) if (w[i + 1] === l) { const x = w[i + 2] + dx, y = w[i + 3] + dy; g.moveTo(X(x), Y(y)); g.lineTo(X(mix(x, w[i + 4] + dx, k)), Y(mix(y, w[i + 5] + dy, k))); } g.stroke(); }
    if (grown[3] >= 1) { const c = Math.max(1.4, 0.26 * s); g.fillStyle = "rgba(255,255,255,.2)"; for (let i = 0; i < w.length; i += 6) if (w[i + 1] === CONTACT) g.fillRect(X(w[i + 2] + dx) - c / 2, Y(w[i + 3] + dy) - c / 2, c, c); }
  };
  const dx = old ? (chip.tile.w - old.tile.w) / 2 : 0, dy = old ? (chip.tile.h - old.tile.h) / 2 : 0;
  if (old && m.gone < 1) { g.globalAlpha = (1 - m.gone) * 0.5; wires(old.wires, [1, 1, 1, 1], dx, dy); }
  chip.tile.cells.forEach(([kind, drive, x, y], i) => {
    if (m.count !== undefined && i >= m.count) return;
    const o = old && chip.from[i] >= 0 ? old.tile.cells[chip.from[i]] : null, at = o ? [mix(o[2] + dx, x, m.moved), mix(o[3] + dy, y, m.moved)] : [x, y], box = [X(at[0]) + gap, Y(at[1] + ROW_UM) + gap, Math.max(1, widthOf(kind, drive) * s - gap * 2), Math.max(1, ROW_UM * s - gap * 2)] as const;
    g.globalAlpha = o || !old ? 1 : m.moved; g.fillStyle = paintOf(kind, false); g.fillRect(...box);
    const l = m.lit?.[i] ?? 0; if (l > 0.02) { g.fillStyle = `rgba(${GLOW},${l})`; g.fillRect(...box); }
    if (!o && old && m.news > 0) { g.globalAlpha = m.news * m.moved; g.strokeStyle = "#d7ffe8"; g.lineWidth = 1.5; g.strokeRect(...box); }
  });
  g.globalAlpha = 0.86; wires(chip.wires, m.grown); g.globalAlpha = 1;
}
