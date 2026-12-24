/**
 * lib/reveal/draw.ts — the Chip Reveal: a design's own files as a short film. Its code, the standard cells it became, those
 * cells moving to where the layout put them, the metal going down layer by layer, its last run, and its measured numbers.
 * Nothing in it is made up: positions and shapes come from the GDS, the waves from the learner's recording. Each frame is a
 * function of time alone, so a preview, a recording and a still agree.
 */
import { copiesIn, paintLayer } from "@/lib/gds/paint";
import { boxThrough, type Box, type Gds, type Mat } from "@/lib/gds/parse";
import { layerInfo } from "@/lib/gds/sky130";
import type { ParsedVcd, VcdSignal } from "@/lib/vcd-parser";

export const W = 1280, H = 720;
const BG = "#05080b", INK = "#e8eaf6", SOFT = "#959ab0", DIM = "#3a4152", GREEN = "#00e87a";
const PALETTE = ["#4db8ff", "#e879f9", "#f5a524", "#34d399", "#a78bfa", "#f4a3a5", "#a9dcff", "#fbd38d"];

export interface RevealInput {
  name: string; code: string; gds: Gds; wave: ParsedVcd | null;
  facts: { area: number | null; slack: number | null; /** null: the design has no clock. */ periodNs: number | null };
  fonts: { sans: string; mono: string };
}
export interface Placed { type: string; box: Box }
export type SceneId = "code" | "cells" | "place" | "metal" | "wave" | "end";
export interface Scene { id: SceneId; from: number; to: number }

/** Cells that carry no logic: taps, fillers, decoupling. */
const SUPPORT = /^(tap|fill|decap|diode|conb)/;
const kindOf = (cell: string) => /sky130_fd_sc_\w+?__([a-z0-9]+)/.exec(cell)?.[1];
/** The design's own standard cells, by kind ("nand2"), and the support cells around them. */
export function placedCells(gds: Gds): { logic: Placed[]; support: Box[] } {
  const logic: Placed[] = [], support: Box[] = [];
  for (const r of gds.cells[gds.top].refs) {
    const kind = kindOf(r.cell), cell = gds.cells[r.cell];
    if (!kind || !cell) continue;
    const box = boxThrough(r.m, cell.box);
    if (SUPPORT.test(kind)) support.push(box); else logic.push({ type: kind, box });
  }
  return { logic, support };
}
export const kindsOf = (logic: readonly Placed[]) => {
  const n = new Map<string, number>();
  for (const c of logic) n.set(c.type, (n.get(c.type) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};
/** Where the camera goes in: the middle of the busiest part, `reach` µm around a cell. */
export function busiest(logic: readonly Placed[], reach: number): [number, number] | null {
  const mid = logic.map(({ box: b }) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] as [number, number]), step = Math.max(1, Math.floor(mid.length / 400));
  let best: [number, number][] = [];
  for (let i = 0; i < mid.length; i += step) { const near = mid.filter((p) => Math.abs(p[0] - mid[i][0]) < reach && Math.abs(p[1] - mid[i][1]) < reach); if (near.length > best.length) best = near; }
  return best.length ? [best.reduce((n, p) => n + p[0], 0) / best.length, best.reduce((n, p) => n + p[1], 0) / best.length] : null;
}
export function scenes(hasWave: boolean): Scene[] {
  let at = 0;
  return ([["code", 3.6], ["cells", 3], ["place", 3.4], ["metal", 5.4], ...(hasWave ? [["wave", 3.4]] : []), ["end", 3.2]] as [SceneId, number][])
    .map(([id, s]) => ({ id, from: at, to: (at = Math.round((at + s) * 10) / 10) }));
}
/** Signals worth showing: ones that change, clocks and narrow ones first, no duplicates. */
export function wavesOf(v: ParsedVcd | null, most = 6): VcdSignal[] {
  const seen = new Set<string>();
  return (v?.signals ?? []).filter((s) => s.changes.length > 2 && !seen.has(s.name) && seen.add(s.name))
    .sort((a, b) => Number(/clk|clock/i.test(b.name)) - Number(/clk|clock/i.test(a.name)) || a.width - b.width).slice(0, most);
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const out = (x: number) => 1 - (1 - clamp(x)) ** 3;

export interface Film { seconds: number; list: Scene[]; /** Draws the moment `t` (seconds) on a W×H canvas. */ draw(ctx: CanvasRenderingContext2D, t: number): void }

export function makeFilm(d: RevealInput): Film {
  const { logic, support } = placedCells(d.gds), kinds = kindsOf(logic), colour = new Map(kinds.map(([k], i) => [k, PALETTE[i % PALETTE.length]]));
  const waves = wavesOf(d.wave), list = scenes(waves.length > 0), seconds = list[list.length - 1].to;
  const [x0, y0, x1, y1] = d.gds.cells[d.gds.top].box, S = 600 / Math.max(x1 - x0, y1 - y0), chipW = (x1 - x0) * S, chipH = (y1 - y0) * S;
  const left = (W - chipW) / 2, top = (H - chipH) / 2 + 8;
  const onScreen = (b: Box) => ({ x: left + (b[0] - x0) * S, y: top + (y1 - b[3]) * S, w: (b[2] - b[0]) * S, h: (b[3] - b[1]) * S });

  // The layout, once per step of the metal scene, at the size of the closest zoom.
  const ZOOM = 2.4, cache = new Map<string, Path2D>(), cw = Math.ceil(chipW * ZOOM), ch = Math.ceil(chipH * ZOOM);
  const V: Mat = [S * ZOOM, 0, 0, -S * ZOOM, -x0 * S * ZOOM, y1 * S * ZOOM], { open } = copiesIn(d.gds, V, cw, ch, 0);
  const isQuiet = (name: string) => SUPPORT.test(kindOf(name) ?? ""), quiet = open.filter((c) => isQuiet(c.cell.name)), own = open.filter((c) => !isQuiet(c.cell.name));
  const spot = busiest(logic, Math.min(W / S / ZOOM / 2, H / S / ZOOM / 2)) ?? [(x0 + x1) / 2, (y0 + y1) / 2], aim = { x: left + (spot[0] - x0) * S, y: top + (y1 - spot[1]) * S };
  const keys = new Set<string>(); for (const c of Object.values(d.gds.cells)) for (const k of Object.keys(c.layers)) keys.add(k);
  const shown = [...keys].map(layerInfo).filter((l) => l.on && l.group !== "outline" && l.group !== "other").sort((a, b) => a.order - b.order);
  const steps: { label: string; about: string; image: HTMLCanvasElement }[] = [];
  const isMetal = (n: string) => /^met\d$/.test(n);
  const step = (label: string, about: string, layers: typeof shown) => {
    if (!layers.length) return;
    const image = Object.assign(document.createElement("canvas"), { width: cw, height: ch }), g = image.getContext("2d")!;
    // the fillers between the design's own cells stay in the background
    for (const [copies, a] of [[quiet, 0.3], [own, 1]] as const) for (const l of layers) paintLayer(g, cache, copies, l, a);
    g.getImageData(0, 0, 1, 1);      // paint it now: browsers put that off until it is shown, and it would stall the film there
    steps.push({ label, about, image });
  };
  const firstMetal = shown.findIndex((l) => isMetal(l.name)), base = firstMetal < 0 ? shown : shown.slice(0, firstMetal);
  step("Silicon", "transistors and the wiring inside each cell", base);
  for (let i = firstMetal; i >= 0 && i < shown.length;) {
    let j = i + 1; while (j < shown.length && !isMetal(shown[j].name)) j++;
    step(shown[i].name.replace("met", "Metal "), i === firstMetal ? "power rails and the shortest wires" : j === shown.length ? "the top of the stack" : "longer wires, one way each layer", shown.slice(i, j));
    i = j;
  }

  const sans = (px: number, weight = 600) => `${weight} ${px}px ${d.fonts.sans}, sans-serif`, mono = (px: number) => `${px}px ${d.fonts.mono}, monospace`;
  const lines = d.code.replace(/\t/g, "  ").split("\n").slice(0, 400);
  const first = Math.max(0, lines.findIndex((l) => /^\s*module\b/.test(l))), code = lines.slice(first, first + 20), letters = code.reduce((n, l) => n + l.length + 1, 0);
  const KEY = /\b(module|endmodule|input|output|inout|wire|reg|logic|assign|always(?:_ff|_comb)?|begin|end|if|else|case|endcase|posedge|negedge|parameter|localparam|signed|default)\b/g;

  const title = (g: CanvasRenderingContext2D, big: string, small: string, a: number) => {
    g.globalAlpha = a; g.textAlign = "left"; g.fillStyle = INK; g.font = sans(30); g.fillText(big, 56, 64); g.fillStyle = SOFT; g.font = sans(18, 400); g.fillText(small, 56, 94); g.globalAlpha = 1;
  };
  const drawCells = (g: CanvasRenderingContext2D, k: number) => {
    // from rows sorted by kind to the places the layout gave them
    const cols = Math.ceil(Math.sqrt(logic.length * 2.6)), pitch = Math.min(30, 1100 / cols), sorted = kinds.flatMap(([type]) => logic.filter((c) => c.type === type));
    const rows = Math.ceil(sorted.length / cols), gx = (W - cols * pitch) / 2, gy = Math.max(300, 470 - (rows * pitch) / 2);
    if (k > 0) { g.globalAlpha = ease(k * 1.5 - 0.5) * 0.8; g.strokeStyle = DIM; g.lineWidth = 1.5; g.strokeRect(left, top, chipW, chipH); g.fillStyle = "#131a22"; for (const b of support) { const r = onScreen(b); g.fillRect(r.x, r.y, r.w, r.h); } }
    sorted.forEach((c, i) => {
      const r = onScreen(c.box), e = ease(k * 1.6 - (i / sorted.length) * 0.6), side = pitch * 0.72, sx = gx + (i % cols) * pitch, sy = gy + Math.floor(i / cols) * pitch;
      g.globalAlpha = 0.9; g.fillStyle = colour.get(c.type)!;
      g.fillRect(sx + (r.x - sx) * e, sy + (r.y - sy) * e, side + (Math.max(1, r.w - 0.8) - side) * e, side + (Math.max(1, r.h - 0.8) - side) * e);
    });
    g.globalAlpha = 1;
  };

  const paint: Record<SceneId, (g: CanvasRenderingContext2D, p: number) => void> = {
    code(g, p) {
      title(g, d.name, "written in Verilog", out(p * 5));
      let left_ = Math.floor(letters * clamp(p / 0.82));
      g.font = mono(20); g.textAlign = "left";
      code.forEach((l, i) => {
        if (left_ <= 0) return;
        const text = l.slice(0, Math.min(left_, 92)), y = 146 + i * 27; left_ -= l.length + 1;
        const note = text.indexOf("//"), body = note < 0 ? text : text.slice(0, note), unit = g.measureText("0").width;
        g.fillStyle = INK; g.fillText(body, 56, y);
        g.fillStyle = GREEN; for (const m of body.matchAll(KEY)) { g.fillText(m[0], 56 + m.index! * unit, y); }
        if (note >= 0) { g.fillStyle = SOFT; g.fillText(text.slice(note), 56 + note * unit, y); }
      });
    },
    cells(g, p) {
      title(g, `${logic.length.toLocaleString("en-US")} standard cells`, "what your code became", out(p * 5));
      kinds.slice(0, 8).forEach(([k, n], i) => {
        const a = out(p * 6 - i * 0.25), x = 56 + (i % 4) * 292, y = 150 + Math.floor(i / 4) * 62;
        g.globalAlpha = a; g.fillStyle = colour.get(k)!; g.fillRect(x, y - 18, 22, 22); g.fillStyle = INK; g.font = mono(20); g.fillText(k, x + 34, y); g.fillStyle = SOFT; g.fillText(`× ${n}`, x + 34 + g.measureText(k).width + 12, y);
      });
      g.globalAlpha = 1; g.save(); g.globalAlpha = out(p * 3); drawCells(g, 0); g.restore();
    },
    place(g, p) { drawCells(g, clamp((p - 0.06) / 0.8)); title(g, "Placed", "every cell where the layout put it", out(p * 5)); },
    metal(g, p) {
      const n = steps.length, at = p * n, z = 1 + (ZOOM - 1) * ease(Math.sin(clamp((p - 0.12) / 0.86) * Math.PI)) * 0.92, now = Math.min(n - 1, Math.floor(at));
      const f = (z - 1) / (ZOOM - 1);
      g.save(); g.translate(W / 2, H / 2 + 30 * f); g.scale(z, z); g.rotate(0.03 * Math.sin(p * Math.PI)); g.translate(-(W / 2 + (aim.x - W / 2) * f), -(H / 2 + (aim.y - H / 2) * f));
      steps.forEach((s, i) => { const a = ease((at - i) * 2.2); if (a > 0) { g.globalAlpha = a; g.drawImage(s.image, left, top - (1 - a) * 26, chipW, chipH); } });
      g.restore(); g.globalAlpha = 1;
      const shade = g.createLinearGradient(0, 0, 0, 165); shade.addColorStop(0, BG); shade.addColorStop(0.68, "rgba(5,8,11,.94)"); shade.addColorStop(1, "rgba(5,8,11,0)"); g.fillStyle = shade; g.fillRect(0, 0, W, 165);
      if (steps[now]) title(g, steps[now].label, steps[now].about, 1);
    },
    wave(g, p) {
      title(g, "And it runs", "from your last simulation", out(p * 5));
      const end = d.wave!.maxTime || 1, span = end * Math.min(1, 40 / Math.max(1, ...waves.map((s) => s.changes.length))) || end, X = 230, wide = W - X - 56, head = span * clamp(p / 0.85), row = 470 / waves.length;
      waves.forEach((s, i) => {
        const y = 170 + i * row, hi = y, lo = y + Math.min(44, row * 0.6), px = (t: number) => X + (t / span) * wide, c = PALETTE[i % PALETTE.length];
        g.fillStyle = SOFT; g.font = mono(20); g.textAlign = "right"; g.fillText(s.name.slice(-14), X - 22, lo - 8); g.textAlign = "left"; g.strokeStyle = c; g.lineWidth = 2.5; g.beginPath();
        const ch = s.changes.filter((e) => e.time <= head);
        ch.forEach((e, j) => {
          const a = px(e.time), b = px(Math.min(ch[j + 1]?.time ?? head, head));
          if (s.width === 1) { const v = e.value === "1" ? hi : e.value === "0" ? lo : (hi + lo) / 2; if (j) g.lineTo(a, v); else g.moveTo(a, v); g.lineTo(b, v); }
          else { g.moveTo(a, (hi + lo) / 2); g.lineTo(Math.min(a + 5, b), hi); g.lineTo(Math.max(b - 5, a), hi); g.lineTo(b, (hi + lo) / 2); g.lineTo(Math.max(b - 5, a), lo); g.lineTo(Math.min(a + 5, b), lo); g.closePath(); }
        });
        g.stroke();
        if (s.width > 1) { g.fillStyle = INK; g.font = mono(17); g.textAlign = "center"; ch.forEach((e, j) => { const a = px(e.time), b = px(Math.min(ch[j + 1]?.time ?? head, head)), v = /^[01]+$/.test(e.value) ? BigInt(`0b${e.value}`).toString() : "x"; if (b - a > v.length * 11 + 8) g.fillText(v, (a + b) / 2, (hi + lo) / 2 + 6); }); g.textAlign = "left"; }
      });
    },
    end(g, p) {
      g.globalAlpha = 0.16 * out(p * 3); for (const s of steps) g.drawImage(s.image, W / 2 - chipW * 0.75, H / 2 - chipH * 0.75, chipW * 1.5, chipH * 1.5);
      const f = d.facts, say: [string, string][] = [[f.area == null ? "—" : `${Math.round(f.area).toLocaleString("en-US")} µm²`, "of standard cells"], [logic.length.toLocaleString("en-US"), "cells"],
        ...(f.periodNs && f.slack != null && f.slack >= 0 ? [[`${Math.round(1000 / f.periodNs).toLocaleString("en-US")} MHz`, "met after routing"] as [string, string]] : [])];
      g.textAlign = "center"; g.globalAlpha = out(p * 4); g.fillStyle = INK; g.font = sans(Math.min(84, 1500 / Math.max(8, d.name.length)), 700); g.fillText(d.name, W / 2, 270);
      say.forEach(([big, small], i) => { const x = W / 2 + (i - (say.length - 1) / 2) * 300; g.globalAlpha = out(p * 5 - 0.5 - i * 0.3); g.fillStyle = GREEN; g.font = sans(38); g.fillText(big, x, 392); g.fillStyle = SOFT; g.font = sans(19, 400); g.fillText(small, x, 424); });
      g.globalAlpha = out(p * 4 - 1.2); g.fillStyle = SOFT; g.font = sans(20, 400); g.fillText("Laid out on SkyWater 130 nm with open tools", W / 2, 540); g.fillStyle = INK; g.font = sans(26); g.fillText("bitflowvlsi.com", W / 2, 584); g.textAlign = "left"; g.globalAlpha = 1;
    },
  };

  return {
    seconds, list,
    draw(ctx, t) {
      const s = list.find((x) => t < x.to) ?? list[list.length - 1], p = clamp((t - s.from) / (s.to - s.from));
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
      paint[s.id](ctx, p);
      // Scenes dip to the background between them; cells to places is one movement, so it doesn't.
      const fade = Math.max(s.from === 0 || s.id === "place" ? 0 : 1 - (t - s.from) / 0.25, s.id === "cells" || s.id === "end" ? 0 : 1 - (s.to - t) / 0.25);
      ctx.setTransform(1, 0, 0, 1, 0, 0); if (fade > 0) { ctx.globalAlpha = clamp(fade); ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H); } ctx.globalAlpha = 1;
    },
  };
}
