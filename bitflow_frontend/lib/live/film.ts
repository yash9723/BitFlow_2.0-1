/** lib/live/film.ts — a live chip as a twelve-second film: its code, its cells, each layer of wire, and then it runs. Recorded in the browser (lib/reveal/record.ts). */
import { H, W, type Film } from "@/lib/reveal/draw";
import { METAL, drawLive, ease, fit } from "./draw";
import { runLive } from "./run";
import type { Shown } from "./worker";

const SECONDS = 12, CELLS_AT = 1, WIRES_AT = 3.4, LAYER = 0.8, RUN_AT = WIRES_AT + LAYER * 4 + 0.2, LEFT = 500, LINES = 19;

export function liveFilm({ chip, code, fonts }: { chip: Shown; code: string; fonts: { sans: string; mono: string } }): Film {
  const run = runLive(chip), lit = new Float32Array(chip.tile.cells.length), all = code.trim().split("\n"), lines = all.slice(0, LINES), size = Math.max(12, Math.min(18, (LEFT - 50) / (0.602 * Math.max(...lines.map((l) => Math.min(54, l.length)))))); let ticks = 0, last = 0;
  for (const p of run.inputs) if (!p.reset) run.set(p.name, p.bits === 1 ? 1 : 5); run.changed(() => {});
  const view = fit(chip, W - LEFT, H - 90, 26);
  return { seconds: SECONDS, list: [], draw(g, t) {
    g.fillStyle = "#05080b"; g.fillRect(0, 0, W, H);
    if (t < last) last = 0; const dt = t - last; last = t; for (let i = 0; i < lit.length; i++) lit[i] *= Math.exp(-dt / 0.13);
    if (t > RUN_AT) for (const due = Math.floor((t - RUN_AT) * 8); ticks < due; ticks++) { if (ticks % 6 === 0) for (const p of run.inputs) if (p.bits > 1) run.set(p.name, (ticks * 37 + 11) % 2 ** Math.min(p.bits, 30)); run.step(); run.changed((i) => { lit[i] = 1; }); }
    g.globalAlpha = ease(t * 1.6); g.textBaseline = "alphabetic"; g.font = `${size}px ${fonts.mono}`; g.fillStyle = "#c9cfe4"; lines.forEach((l, i) => g.fillText(l.length > 54 ? `${l.slice(0, 53)}…` : l, 36, 70 + i * 24)); if (all.length > LINES) { g.fillStyle = "#959ab0"; g.fillText(`and ${all.length - LINES} more lines`, 36, 70 + LINES * 24); } g.globalAlpha = 1;
    g.save(); g.translate(LEFT, 20); drawLive(g, W - LEFT, H - 90, view, { chip, old: null, moved: 1, gone: 1, grown: METAL.map((_, l) => ease((t - WIRES_AT - l * LAYER) / LAYER)), lit, news: 0, count: Math.floor(ease((t - CELLS_AT) / 2.6) * lit.length) }); g.restore();
    const what = t < CELLS_AT ? "Verilog" : t < WIRES_AT ? `${lit.length} real SkyWater cells` : t < RUN_AT ? "Four layers of wire" : `Running: ${run.outputs.slice(0, 3).map((p) => `${p.name} = ${run.get(p.name)}`).join("   ")}`;
    g.font = `600 24px ${fonts.sans}`; g.fillStyle = "#e8eaf6"; g.fillText(what, LEFT + 26, H - 34); g.font = `18px ${fonts.sans}`; g.fillStyle = "#00e87a"; g.textAlign = "right"; g.fillText("bitflowvlsi.com/live", W - 30, H - 34); g.textAlign = "left";
  } };
}
