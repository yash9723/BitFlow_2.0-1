/**
 * components/lab/chip-paint.ts — draws the inside of the chip (lib/lab/chip.ts) on a 2D canvas: the grid of tiles, the logic
 * cells in use, the pads and every wire along its real route, each lit by its net's value. Used by ChipView and, once, for
 * the die that shows under the lifted lid (components/lab/scene).
 */
import { CELL, TILE, type ChipDesign } from "@/lib/lab/chip";

export interface Camera { k: number; x: number; y: number }     // canvas = (chip - x, y) * k
export interface Look {
  /** 0 to 1 for every net: how much of the time it is 1, and how freshly it moved. */
  level: Float32Array; heat: Float32Array;
  /** Nets and cells to show alone, the rest dimmed; null: everything. */
  only: { nets: Set<number>; cells: Set<number> } | null;
  wires: boolean;
  path: { lines: number[]; cells: number[]; phase: number } | null;
  hover: number;
}
export interface Box { x0: number; y0: number; x1: number; y1: number }

const NET = [[52, 118, 92], [43, 255, 136], [232, 255, 242]], CELLS = [[33, 78, 61], [36, 214, 118], [206, 255, 226]];
/** From dark (0) to lit (1), and towards white while it moves. */
const mix = (c: number[][], level: number, heat: number) => { const v = c[0].map((d, i) => { const lit = d + (c[1][i] - d) * level; return Math.round(lit + (c[2][i] - lit) * heat * 0.65); }); return `rgb(${v.join()})`; };
const STEPS = 5, clamp = (v: number) => Math.max(0, Math.min(1, v));

export const chipBox = (d: ChipDesign): Box => ({ x0: 0, y0: 0, x1: d.chip.width * TILE, y1: d.chip.height * TILE });
/** The part of the chip this design uses, out to the pins where it comes near them. */
export function usedBox(d: ChipDesign): Box {
  const xs = d.cells.map((c) => c.x), ys = d.cells.map((c) => d.chip.height - 1 - c.y);
  if (!xs.length) return chipBox(d);
  const whole = chipBox(d), lo = (v: number) => (v < 4 ? 0 : (v - 0.7) * TILE), hi = (v: number, end: number) => (end - (v + 1) * TILE < 4 * TILE ? end : (v + 1.7) * TILE);
  return { x0: lo(Math.min(...xs)), x1: hi(Math.max(...xs), whole.x1), y0: lo(Math.min(...ys)), y1: hi(Math.max(...ys), whole.y1) };
}
/** A camera that shows a box whole, in what the canvas has left after `margin` (what lies over it): top, right, bottom, left. */
export function fitCamera(b: Box, w: number, h: number, [t, r, u, l] = [0, 0, 0, 0]): Camera {
  const fw = Math.max(80, w - l - r), fh = Math.max(80, h - t - u), k = Math.min(fw / (b.x1 - b.x0), fh / (b.y1 - b.y0));
  return { k, x: (b.x0 + b.x1) / 2 - (l + fw / 2) / k, y: (b.y0 + b.y1) / 2 - (t + fh / 2) / k };
}
export const cellBox = (d: ChipDesign, i: number): Box => { const c = d.cells[i], x0 = c.x * TILE + CELL.x, y0 = (d.chip.height - 1 - c.y) * TILE + CELL.y + (7 - c.z) * CELL.pitch; return { x0, y0, x1: x0 + CELL.w, y1: y0 + CELL.h }; };

export function paintChip(g: CanvasRenderingContext2D, w: number, h: number, d: ChipDesign, cam: Camera, look: Look) {
  const { k } = cam, X = (x: number) => (x - cam.x) * k, Y = (y: number) => (y - cam.y) * k, { width, height, ramColumns } = d.chip;
  const ram = new Set(ramColumns), dim = look.only ? 0.16 : 1, back = look.path && !look.only ? 0.22 : 1;
  g.globalAlpha = 1; g.fillStyle = "#050807"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#0a100e"; g.fillRect(X(0), Y(0), width * TILE * k, height * TILE * k);

  // Tiles in view
  const tx0 = Math.max(0, Math.floor(cam.x / TILE)), tx1 = Math.min(width - 1, Math.floor((cam.x + w / k) / TILE)), ty0 = Math.max(0, Math.floor(cam.y / TILE)), ty1 = Math.min(height - 1, Math.floor((cam.y + h / k) / TILE));
  const gap = Math.max(0.6, TILE * k * 0.012), empty = new Path2D(), slots = k > 0.42;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const edge = tx === 0 || ty === 0 || tx === width - 1 || ty === height - 1;
    if ((tx === 0 || tx === width - 1) && (ty === 0 || ty === height - 1)) continue;
    g.fillStyle = edge ? "#14130c" : ram.has(tx) ? "#0d131c" : "#0c1512";
    g.fillRect(X(tx * TILE) + gap, Y(ty * TILE) + gap, TILE * k - 2 * gap, TILE * k - 2 * gap);
    if (slots && !edge && !ram.has(tx)) for (let z = 0; z < 8; z++) empty.rect(X(tx * TILE + CELL.x), Y(ty * TILE + CELL.y + z * CELL.pitch), CELL.w * k, CELL.h * k);
    if (k > 0.8 && ram.has(tx) && !edge) { g.fillStyle = "rgba(120,160,220,.28)"; g.font = `${Math.min(16, 9 * k)}px ui-monospace, monospace`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("RAM", X((tx + 0.5) * TILE), Y((ty + 0.5) * TILE)); }
  }
  if (slots) { g.strokeStyle = "rgba(90,150,125,.11)"; g.lineWidth = 1; g.stroke(empty); }

  // Wires, sorted into a few shades so each is one stroke
  if (look.wires) {
    const shades = new Map<number, Path2D>(), at = (n: number) => Math.round(clamp(look.level[n]) * STEPS) * (STEPS + 1) + Math.round(clamp(look.heat[n]) * STEPS);
    const box = { x0: cam.x, y0: cam.y, x1: cam.x + w / k, y1: cam.y + h / k }, off = new Path2D();
    d.nets.forEach((net, n) => {
      const l = net.lines; if (!l.length) return;
      let p: Path2D;
      if (look.only && !look.only.nets.has(n)) p = off; else { const key = at(n); p = shades.get(key) ?? new Path2D(); shades.set(key, p); }
      for (let i = 0; i < l.length; i += 4) { if (Math.max(l[i], l[i + 2]) < box.x0 || Math.min(l[i], l[i + 2]) > box.x1 || Math.max(l[i + 1], l[i + 3]) < box.y0 || Math.min(l[i + 1], l[i + 3]) > box.y1) continue; p.moveTo(X(l[i]), Y(l[i + 1])); p.lineTo(X(l[i + 2]), Y(l[i + 3])); }
    });
    const thin = Math.max(0.5, Math.min(2.2, 0.42 * k));
    g.lineCap = "round"; g.lineWidth = thin; g.globalAlpha = dim * 0.8; g.strokeStyle = "#1b4a37"; g.stroke(off); g.globalAlpha = 1;
    for (const [key, p] of [...shades].sort((a, b) => a[0] - b[0])) { const level = Math.floor(key / (STEPS + 1)) / STEPS, heat = (key % (STEPS + 1)) / STEPS; g.globalAlpha = look.only ? 1 : (0.55 + 0.45 * Math.max(level, heat)) * back; g.lineWidth = look.only ? thin * 1.9 : thin * (1 + 0.35 * heat); g.strokeStyle = mix(NET, level, heat); g.stroke(p); }
    g.globalAlpha = 1;
  }

  // Cells
  const names = k > 2.3, pathCells = look.path ? new Set(look.path.cells) : null;
  g.textBaseline = "middle"; g.textAlign = "left"; g.font = `600 ${Math.min(13, 3 * k)}px ui-monospace, monospace`;
  d.cells.forEach((c, i) => {
    const b = cellBox(d, i), x = X(b.x0), y = Y(b.y0), cw = CELL.w * k, ch = CELL.h * k;
    if (x > w || y > h || x + cw < 0 || y + ch < 0) return;
    const level = c.net >= 0 ? look.level[c.net] : 0, heat = c.net >= 0 ? look.heat[c.net] : 0, faded = (look.only && !look.only.cells.has(i)) || (pathCells && !pathCells.has(i));
    g.globalAlpha = faded ? 0.28 : 1;
    if (heat > 0.05 && !faded && k > 0.3) { g.globalAlpha = heat * 0.3; g.fillStyle = "#2bff88"; g.fillRect(x - 1.6 * k, y - 0.9 * k, cw + 3.2 * k, ch + 1.8 * k); g.globalAlpha = 1; }
    g.fillStyle = mix(CELLS, level, heat); g.fillRect(x, y, cw, ch);
    if (k > 0.5) {
      if (c.ff) { g.fillStyle = "rgba(4,10,8,.55)"; g.fillRect(x + cw - 5.4 * k, y + 0.9 * k, 4.2 * k, ch - 1.8 * k); g.fillStyle = mix([[40, 90, 70], [235, 255, 243], [255, 255, 255]], level, heat); g.fillRect(x + cw - 4.7 * k, y + 1.6 * k, 2.8 * k, ch - 3.2 * k); }
      if (c.carry) { g.fillStyle = "#f5a524"; g.fillRect(x - 1.5 * k, y, 0.8 * k, CELL.pitch * k); }
    }
    if (names && !c.signal.startsWith("made")) { g.fillStyle = level > 0.55 ? "#04150c" : "#cdeedd"; g.fillText(c.signal.replace(/^part of (.*)/, "($1)"), x + 1.2 * k, y + ch / 2 + 0.2 * k, cw - (c.ff ? 7.4 : 2.4) * k); }
    if (i === look.hover) { g.strokeStyle = "#f2fff8"; g.lineWidth = 1.2; g.strokeRect(x - 1, y - 1, cw + 2, ch + 2); }
  });
  g.globalAlpha = 1;

  // Pads, with the ports' names
  d.pads.forEach((p) => {
    const x = X(p.x), y = Y(p.y), r = 9 * k; if (x < -80 || y < -20 || x > w + 80 || y > h + 20) return;
    const level = p.net >= 0 ? look.level[p.net] : 0, heat = p.net >= 0 ? look.heat[p.net] : 0;
    g.globalAlpha = look.only && !look.only.nets.has(p.net) ? 0.3 : 1;
    g.fillStyle = "#8f7434"; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.fillStyle = mix([[58, 47, 22], [255, 214, 92], [255, 250, 230]], level, heat); g.fillRect(x - r * 0.72, y - r * 0.72, 1.44 * r, 1.44 * r);
    if (k > 0.38) { const left = p.x < TILE, right = p.x > (width - 1) * TILE; g.font = `600 ${Math.max(9, Math.min(13, 8 * k))}px ui-monospace, monospace`; g.fillStyle = "#e8d9a8"; g.textAlign = left ? "right" : "left";
      if (left || right) g.fillText(p.name, left ? x - r - 4 : x + r + 4, y);
      else { g.save(); g.translate(x, p.y < TILE ? y - r - 5 : y + r + 5); g.rotate(p.y < TILE ? -Math.PI / 2 : Math.PI / 2); g.fillText(p.name, 0, 0); g.restore(); } }
  });
  g.globalAlpha = 1;

  // The slowest path, travelling from its flip-flop to the next
  if (look.path) {
    const l = look.path.lines, p = new Path2D(); for (let i = 0; i < l.length; i += 4) { p.moveTo(X(l[i]), Y(l[i + 1])); p.lineTo(X(l[i + 2]), Y(l[i + 3])); }
    g.lineCap = "round"; g.strokeStyle = "rgba(255,120,60,.35)"; g.lineWidth = Math.max(3, 1.7 * k); g.stroke(p); g.strokeStyle = "#ff7a3c"; g.lineWidth = Math.max(1.2, 0.7 * k); g.stroke(p);
    look.path.cells.forEach((c) => { const b = cellBox(d, c); g.strokeStyle = "#ff7a3c"; g.lineWidth = Math.max(1.2, 0.5 * k); g.strokeRect(X(b.x0), Y(b.y0), CELL.w * k, CELL.h * k); });
    let total = 0; for (let i = 0; i < l.length; i += 4) total += Math.abs(l[i + 2] - l[i]) + Math.abs(l[i + 3] - l[i + 1]);
    let left = look.path.phase * total;
    for (let i = 0; i < l.length; i += 4) { const len = Math.abs(l[i + 2] - l[i]) + Math.abs(l[i + 3] - l[i + 1]); if (left <= len) { const t = len ? left / len : 0; g.fillStyle = "#fff1e6"; g.beginPath(); g.arc(X(l[i] + (l[i + 2] - l[i]) * t), Y(l[i + 1] + (l[i + 3] - l[i + 1]) * t), Math.max(2.4, 1.3 * k), 0, 7); g.fill(); break; } left -= len; }
  }
}
