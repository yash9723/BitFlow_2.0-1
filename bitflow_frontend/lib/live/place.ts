/**
 * lib/live/place.ts — finds every cell a place in a row, so that the wires come out short. Simulated annealing on the real sites: at first
 * cells jump far and bad moves are often kept, later they only shuffle nearby and almost none are. How far and how often follow the
 * share of moves kept, as in the VPR placer (Betz and Rose, 1997).
 * Pure. Self-check: scripts/live-chip.check.ts, against the layouts the real tools made of the same cells.
 */
import { PER_ROW, SHAPES, SITE, TRACK, dice, type Job, type Places } from "./grid";

export interface PlaceOptions { /** Moves per cell at each temperature. */ effort?: number; seed?: number; /** Start here and only tidy up: for a design that changed a little. */ from?: Places; /** With `from`: how much of the design is new, 0 to 1. */ loose?: number; /** With `from`: which cells were there before. Moving one of those has to save wire for every µm it goes. */ held?: Uint8Array; pull?: number }

/** Half the way round the box that holds each net, added up, in µm. The usual quick measure of a placement. */
export function boxLength(job: Job, at: Places): number { return new Nets(job, at).total(); }

class Nets {
  /** For each net: cell and pin position, flattened. */
  start: Int32Array; cell: Int32Array; dx: Float64Array; dy: Float64Array; box: Float64Array; of: Int32Array[];
  fixed: Float64Array;
  constructor(readonly job: Job, readonly at: Places) {
    const n = job.nets, count = new Int32Array(n + 1), seen: [number, number, number, number][] = [];
    job.cells.forEach((c, i) => c.pins.forEach(([pin, net]) => { if (net < 2) return; const p = SHAPES[c.shape].p[pin]; const m = p[p.length >> 1]; seen.push([net, i, m >> 3, m & 7]); count[net + 1]++; }));
    for (let i = 0; i < n; i++) count[i + 1] += count[i];
    this.start = count; const fill = count.slice(); this.cell = new Int32Array(seen.length); this.dx = new Float64Array(seen.length); this.dy = new Float64Array(seen.length);
    for (const [net, c, s, t] of seen) { const k = fill[net]++; this.cell[k] = c; this.dx[k] = s; this.dy[k] = t; }
    this.of = job.cells.map((c) => Int32Array.from(new Set(c.pins.map(([, net]) => net).filter((x) => x >= 2 && this.start[x + 1] - this.start[x] > 0))));
    this.fixed = new Float64Array(n * 4).map((_, i) => (i % 4 < 2 ? Infinity : -Infinity));
    for (const p of job.ports) { const f = p.net * 4, x = p.x - job.core.x, y = p.y - job.core.y; this.fixed[f] = Math.min(this.fixed[f], x); this.fixed[f + 1] = Math.min(this.fixed[f + 1], y); this.fixed[f + 2] = Math.max(this.fixed[f + 2], x); this.fixed[f + 3] = Math.max(this.fixed[f + 3], y); }
    this.box = new Float64Array(n); for (let i = 0; i < n; i++) this.box[i] = this.length(i);
  }
  length(net: number): number {
    const f = net * 4; let x0 = this.fixed[f], y0 = this.fixed[f + 1], x1 = this.fixed[f + 2], y1 = this.fixed[f + 3];
    for (let k = this.start[net]; k < this.start[net + 1]; k++) {
      const c = this.cell[k], row = this.at.row[c], x = this.at.x[c] + this.dx[k], y = row * PER_ROW + (row & 1 ? 7 - this.dy[k] : this.dy[k]);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return x1 >= x0 ? (x1 - x0) * SITE + (y1 - y0) * TRACK : 0;
  }
  total() { let s = 0; for (const b of this.box) s += b; return s; }
}

/** Fills the rows from the middle out, evenly spread: anywhere legal will do to start from. */
function anywhere(job: Job): Places {
  const { rows, sites } = job.core, n = job.cells.length, at = { x: new Int32Array(n), row: new Int32Array(n) }, need = job.cells.reduce((s, c) => s + c.w, 0), use = Math.min(1, (need / (rows * sites)) * 1.25 + 0.02);
  const each = Math.floor(sites * Math.min(1, Math.max(use, 0.2))), order = job.cells.map((_, i) => i).sort((a, b) => job.cells[b].w - job.cells[a].w), end = new Int32Array(rows);
  for (const i of order) {
    let best = -1; for (let r = 0; r < rows; r++) { const k = (Math.floor(rows / 2) + (r & 1 ? -((r + 1) >> 1) : r >> 1) + rows) % rows; if (end[k] + job.cells[i].w <= each && (best < 0 || end[k] < end[best])) best = k; }
    if (best < 0) for (let r = 0; r < rows; r++) if (end[r] + job.cells[i].w <= sites && (best < 0 || end[r] < end[best])) best = r;
    if (best < 0) throw new Error("This design doesn't fit on the chip.");
    at.row[i] = best; at.x[i] = end[best]; end[best] += job.cells[i].w;
  }
  const shift = end.map((e) => (sites - e) >> 1); for (let i = 0; i < n; i++) at.x[i] += shift[at.row[i]];
  return at;
}

export function place(job: Job, { effort = 1, seed = 1, from, loose = 0, held: stay, pull = 1 }: PlaceOptions = {}): Places {
  const { rows, sites } = job.core, n = job.cells.length, at = from ? { x: from.x.slice(), row: from.row.slice() } : anywhere(job); if (n < 2) return at;
  const roll = dice(seed), nets = new Nets(job, at), w = Int32Array.from(job.cells, (c) => c.w), held = new Int32Array(rows * sites).fill(-1);
  const put = (i: number, v: number) => { const k = at.row[i] * sites + at.x[i]; held.fill(v, k, k + w[i]); };
  for (let i = 0; i < n; i++) put(i, i);
  const touched: number[] = [], mark = new Uint8Array(job.nets), before: number[] = [];
  /** The change in wire if these cells are where `at` now says. Leaves the new lengths in `box`; undo() puts the old ones back. */
  const change = (a: number, b: number) => {
    touched.length = before.length = 0;
    for (const i of b >= 0 ? [a, b] : [a]) for (const net of nets.of[i]) if (!mark[net]) { mark[net] = 1; touched.push(net); }
    let d = 0; for (const net of touched) { mark[net] = 0; const old = nets.box[net], now = nets.length(net); before.push(old); nets.box[net] = now; d += now - old; }
    return d;
  };
  const undo = () => { for (let k = 0; k < touched.length; k++) nets.box[touched[k]] = before[k]; };
  /** What it costs to have a cell away from where the reader last saw it. */
  const away = (i: number) => (stay?.[i] ? pull * (Math.abs(at.x[i] - from!.x[i]) * SITE + Math.abs(at.row[i] - from!.row[i]) * PER_ROW * TRACK) : 0);
  /** A move that changes nothing isn't worth making when the reader is watching the cells. */
  const keep = (d: number, t: number) => d < 0 || (d > 0 || !from) && roll() < Math.exp(-d / t);
  let reachX = from ? 24 : sites, reachR = from ? 4 : rows;
  /** One try: a cell to another spot within reach, changing places with the cell that's there if they both fit. */
  const tryMove = (t: number): boolean | null => {
    const i = Math.floor(roll() * n), r = Math.min(rows - 1, Math.max(0, at.row[i] + Math.round((roll() * 2 - 1) * reachR))), x = Math.min(sites - w[i], Math.max(0, at.x[i] + Math.round((roll() * 2 - 1) * reachX))), or = at.row[i], ox = at.x[i];
    if (r === or && x === ox) return null;
    let other = -1; for (let k = r * sites + x, e = k + w[i]; k < e; k++) { const h = held[k]; if (h >= 0 && h !== i && h !== other) { if (other >= 0) return null; other = h; } }
    put(i, -1); const was = away(i);
    if (other >= 0) {      // the other one goes where this one was
      const br = at.row[other], bx = at.x[other], both = was + away(other); put(other, -1); at.row[i] = r; at.x[i] = r === br ? bx : Math.min(x, sites - w[i]); if (r === br) at.x[i] = Math.min(bx, sites - w[i]);
      at.row[other] = or; at.x[other] = Math.min(ox, sites - w[other]);
      const free = (c: number) => { for (let k = at.row[c] * sites + at.x[c], e = k + w[c]; k < e; k++) if (held[k] >= 0) return false; return true; };
      let ok = free(i); if (ok) { put(i, i); ok = free(other); if (!ok) put(i, -1); }
      if (ok) { put(other, other); const d = change(i, other) + away(i) + away(other) - both; if (keep(d, t)) return true; undo(); put(i, -1); put(other, -1); }
      at.row[i] = or; at.x[i] = ox; at.row[other] = br; at.x[other] = bx; put(i, i); put(other, other); return false;
    }
    at.row[i] = r; at.x[i] = x; const d = change(i, -1) + away(i) - was;
    if (keep(d, t)) { put(i, i); return true; }
    undo(); at.row[i] = or; at.x[i] = ox; put(i, i); return false;
  };
  // Start hot enough that nearly anything goes, unless this is a tidy-up.
  let t = from ? 0.4 + loose * 6 : 1e9, tries = Math.max(60, Math.round(effort * 10 * n ** (4 / 3)));
  if (!from) { let sum = 0, sq = 0, k = 0; for (let j = 0; j < Math.max(200, n * 2); j++) { const a = nets.total(); if (tryMove(1e9)) { const d = nets.total() - a; sum += d; sq += d * d; k++; } } t = 6 * Math.sqrt(Math.max(1, sq / Math.max(1, k) - (sum / Math.max(1, k)) ** 2)); }
  for (let step = 0; step < 300; step++) {
    let kept = 0, real = 0; for (let j = 0; j < tries; j++) { const r = tryMove(t); if (r !== null) { real++; if (r) kept++; } }
    const share = kept / Math.max(1, real), f = 1 - 0.44 + share;
    reachX = Math.min(sites, Math.max(4, reachX * f)); reachR = Math.min(rows, Math.max(1.4, reachR * f));
    t *= share > 0.96 ? 0.5 : share > 0.8 ? 0.9 : share > 0.15 ? 0.95 : 0.8;
    if (t < (0.005 * nets.total()) / Math.max(1, job.nets)) break;
  }
  for (let j = 0; j < tries * 4; j++) tryMove(1e-9);      // and only downhill to finish
  return at;
}
