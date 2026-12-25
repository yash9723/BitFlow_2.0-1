/**
 * lib/live/chip.ts — cells to a chip: how big it is, where its ports sit, then placing (place.ts) and wiring (route.ts). The result is an
 * ordinary Tile (lib/chip/tile.ts) with its wires, so what already runs and draws our chips can use it.
 */
import { CELLS, pinsOf, widthOf, type Tile, type TileCell } from "@/lib/chip/tile";
import { PER_ROW, SITE, TRACK, type Job, type Places } from "./grid";
import type { Mapped } from "./map";
import { place } from "./place";
import { route } from "./route";

export const CONTACT = 4;
export interface LiveChip { tile: Tile; /** The design's own ports, for toNet. */ io: Mapped["ports"]; /** Straight pieces of wire, six numbers each: net, layer (0 to 3, or CONTACT for one between two layers), then both ends in µm. */ wires: Float32Array; /** For each cell, the cell of the last chip it took over from, or -1. */ from: Int32Array; at: Places; job: Job; names: string[]; failed: number[]; raw: Map<number, number[]> }
/** The share of the rows that cells fill. The rest is room for wires. */
const USE = 0.6, SIDE = 6, /** Free sites beside every cell, or its wires can't get out. */ GAP = 1, /** µm of wire a move has to save for every µm it takes a cell away from its place. */ PULL = 1;

export function jobOf(m: Mapped, use = USE, before?: Job): Job {
  const cells = m.cells.map((c) => ({ shape: `${c.kind}_${c.drive}`, w: Math.round(widthOf(c.kind, c.drive) / SITE) + GAP, pins: pinsOf(c.kind).map((p, i): [string, number] => [p, c.nets[i]]) }));
  const need = cells.reduce((s, c) => s + c.w, 0) / use, widest = Math.max(4, ...cells.map((c) => c.w)), rows = Math.max(2, Math.round(Math.sqrt((need * SITE) / 2.72))), old = before?.core, io = Object.values(m.ports), left = io.filter((p) => p.direction === "input").flatMap((p) => p.bits), right = io.filter((p) => p.direction === "output").flatMap((p) => p.bits);
  // a chip that's still about the right size keeps its size, so nothing has to move for that
  const fits = old && old.sites * old.rows >= need * 0.85 && old.sites * old.rows <= need * 1.35 && old.rows * PER_ROW >= Math.max(left.length, right.length) * 2 + 2;
  const tall = fits ? old.rows : Math.max(rows, Math.ceil((Math.max(left.length, right.length) * 2 + 2) / PER_ROW)), sites = fits ? old.sites : Math.max(widest + 4, Math.ceil(need / tall)), w = sites + SIDE * 2, h = tall * PER_ROW + SIDE * 2;
  const side = (bits: number[], x: number) => bits.map((net, i) => ({ net, x, y: 2 * Math.round(((i + 1) * h) / (bits.length + 1) / 2) })).filter((p) => p.net > 1);
  return { w, h, core: { x: SIDE, y: SIDE, sites, rows: tall }, cells, ports: [...side(left, 0), ...side(right, w - 1)], nets: m.nets };
}

/** Which old cell each cell takes over from, or -1: the one with the same name, and then, walking back from those pin by pin, the one that feeds the same place. */
function heirs(m: Mapped, before: LiveChip): { of: Int32Array; same: boolean } {
  const of = new Int32Array(m.cells.length).fill(-1), old = before.tile.cells, spots = new Map<string, number[]>(), used = new Set<number>(), drives = (cells: { kind: string; nets: number[] }[]) => { const d = new Map<number, number>(); cells.forEach((c, i) => c.nets.slice(CELLS[c.kind].i.length).forEach((n) => d.set(n, i))); return d; };
  before.names.forEach((name, i) => { const l = spots.get(name); if (l) l.push(i); else spots.set(name, [i]); });
  const was = old.map((c) => ({ kind: c[0], nets: c.slice(4) as number[] })), now = drives(m.cells), then = drives(was), queue: number[] = [], take = (i: number, o: number) => { of[i] = o; used.add(o); queue.push(i); };
  m.cells.forEach((c, i) => { const o = spots.get(c.name)?.shift(); if (o !== undefined) take(i, o); });
  const same = queue.length === m.cells.length && queue.length === old.length;
  const pair = (a: number, b: number, strict: boolean) => { const i = now.get(a), o = then.get(b); if (i !== undefined && o !== undefined && of[i] < 0 && !used.has(o) && (!strict || m.cells[i].kind === was[o].kind)) take(i, o); };
  const outs = Object.entries(m.ports).filter(([n, p]) => p.direction === "output" && before.io[n]);
  for (const strict of [true, false]) {      // first where the kind of cell is the same too
    for (const [n, p] of outs) p.bits.forEach((b, k) => { if (before.io[n].bits[k] !== undefined) pair(b, before.io[n].bits[k], strict); });
    for (let k = 0; k < queue.length; k++) { const i = queue[k], a = m.cells[i], b = was[of[i]]; for (let p = 0, e = Math.min(CELLS[a.kind].i.length, CELLS[b.kind].i.length); p < e; p++) pair(a.nets[p], b.nets[p], strict); }
  }
  return { of, same };
}

/** The old places of the cells that take over from one; then the new ones, each as near as possible to the cells it's wired to. */
function carry(m: Mapped, job: Job, before: LiveChip, of: Int32Array): Places {
  const { sites, rows } = job.core, n = m.cells.length, at = { x: new Int32Array(n).fill(-1), row: new Int32Array(n) }, held = new Uint8Array(sites * rows), dx = (sites - before.job.core.sites) >> 1, dr = (rows - before.job.core.rows) >> 1;
  const free = (r: number, x: number, w: number) => { if (r < 0 || r >= rows || x < 0 || x + w > sites) return false; for (let k = r * sites + x, e = k + w; k < e; k++) if (held[k]) return false; return true; };
  const put = (i: number, x: number, r: number) => {      // here, or the nearest free sites
    const w = job.cells[i].w; let best = Infinity, bx = -1, br = -1;
    for (let d = 0; d < rows && d * 5.9 < best; d++) for (const y of d ? [r - d, r + d] : [r]) for (let k = 0; k < sites && k + d * 5.9 < best; k++) for (const c of k ? [x - k, x + k] : [x]) if (free(y, c, w)) { best = k + d * 5.9; bx = c; br = y; break; }
    if (bx < 0) throw new Error("no room"); at.x[i] = bx; at.row[i] = br; held.fill(1, br * sites + bx, br * sites + bx + w);
  };
  const rest: number[] = []; of.forEach((old, i) => { if (old < 0) rest.push(i); else put(i, before.at.x[old] + dx, before.at.row[old] + dr); });
  const users = new Map<number, number[]>(); m.cells.forEach((c, i) => c.nets.forEach((net) => { if (net > 1 && net !== m.clock) users.set(net, [...(users.get(net) ?? []), i]); }));
  for (let todo = rest; todo.length;) {      // those next to a cell that has a place first
    const near = (i: number) => m.cells[i].nets.flatMap((net) => users.get(net) ?? []).filter((c) => at.x[c] >= 0); let some = todo.filter((i) => near(i).length); if (!some.length) some = [todo[0]];
    for (const i of some) { const l = near(i), mid = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]; put(i, l.length ? mid(l.map((c) => at.x[c])) : sites >> 1, l.length ? mid(l.map((c) => at.row[c])) : rows >> 1); }
    const placed = new Set(some); todo = todo.filter((i) => !placed.has(i));
  }
  return at;
}

/** Lays the cells out: from the last chip, if there is one. If some wire doesn't fit, tries again with more room. */
export function layOut(m: Mapped, effort = 0.3, before?: LiveChip): LiveChip {
  const was = before && heirs(m, before), took = was ? was.of.filter((o) => o >= 0).length : 0, kept = took / Math.max(1, m.cells.length), stay = !!before && took >= 0.4 * before.names.length && kept >= 0.3;      // a design that doubled is still the same design; one that began as a single gate isn't
  let job = jobOf(m, USE, stay ? before!.job : undefined), from: Places | undefined; if (stay) try { from = carry(m, job, before!, was!.of); } catch { job = jobOf(m); }
  // the same cells in the same places: nothing to tidy
  let at = from && was!.same ? from : place(job, { effort, from, loose: 1 - kept, held: from && Uint8Array.from(was!.of, (o) => (o >= 0 ? 1 : 0)), pull: PULL }), r = route(job, at);
  for (const use of [0.5, 0.4]) { if (!r.failed.length) break; job = jobOf(m, use); at = place(job, { effort }); r = route(job, at); }
  const size = job.w * job.h, X = (n: number) => ((n % size) % job.w + 0.5) * SITE, Y = (n: number) => (Math.floor((n % size) / job.w) + 0.5) * TRACK, wires: number[] = [];
  for (const [net, p] of r.wires) {      // steps on one track, one after the other, make one piece
    const steps = Array.from({ length: p.length / 2 }, (_, i) => [Math.min(p[i * 2], p[i * 2 + 1]), Math.max(p[i * 2], p[i * 2 + 1])]).sort((a, b) => a[0] - b[0]), next = new Map(steps.filter(([a, b]) => b - a < size).map(([a, b]) => [a, b])), inner = new Set([...next].filter(([a, b]) => next.has(b) && next.get(b)! - b === b - a).map(([, b]) => b));
    for (const [a, b] of steps) { const l = Math.floor(a / size); if (b - a >= size) wires.push(net, CONTACT, X(a), Y(a), X(b), Y(b)); else if (!inner.has(a)) { let e = b; while (inner.has(e)) e = next.get(e)!; wires.push(net, l, X(a), Y(a), X(e), Y(e)); } }
  }
  const cells = m.cells.map((c, i): TileCell => [c.kind, c.drive, (job.core.x + at.x[i]) * SITE, (job.core.y + at.row[i] * PER_ROW) * TRACK, ...c.nets]);
  return { tile: { v: 1, w: job.w * SITE, h: job.h * TRACK, ports: { clk: [m.clock ?? m.nets], rst: m.ports.rst?.bits ?? [m.nets + 1] }, cells, nets: m.nets + 2 }, io: m.ports, wires: Float32Array.from(wires), from: was?.of ?? new Int32Array(cells.length).fill(-1), at, job, names: m.cells.map((c) => c.name), failed: r.failed, raw: r.wires };
}
