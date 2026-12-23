/**
 * lib/lab/chip.ts — what the chip view draws (components/lab/ChipView.tsx): the design placed on an iCE40, as a runnable netlist
 * whose every net can be watched, and as geometry: each logic cell in its tile, each pad, and every wire along the tracks and
 * through the switches nextpnr really chose. Pure; runs in the place-and-route worker. Self-check: scripts/lab-placed.check.ts.
 *
 * Drawing units: a tile is TILE × TILE. Its eight logic cells are on the left, lc0 at the bottom; vertical tracks run on the
 * right, horizontal ones along the top. y grows downwards, so row 0 of the chip is at the bottom.
 */
import type { Bit, BoardNetlist } from "../gate-sim";
import { minimizeSop, sopText, type Cell } from "../studio/logic-min";
import { placedDesign, type ChipCell } from "./placed";

export const TILE = 64;
export const CELL = { x: 3, w: 31, y: 13, h: 5.5, pitch: 6.2 };
export interface ChipKind { id: "hx1k" | "hx8k"; name: string; width: number; height: number; cells: number; ramColumns: number[] }
export const CHIPS: Record<ChipKind["id"], ChipKind> = {
  hx1k: { id: "hx1k", name: "iCE40 HX1K", width: 14, height: 18, cells: 1280, ramColumns: [3, 10] },
  hx8k: { id: "hx8k", name: "iCE40 HX8K", width: 34, height: 34, cells: 7680, ramColumns: [8, 25] },
};
/** `net`: which of the design's nets (an index into the watched values) the thing shows; -1: always 0, -2: always 1. */
export interface ViewCell { name: string; signal: string; line: number | null; x: number; y: number; z: number; table: number; ff: boolean; carry: boolean; inputs: number[]; net: number;
  /** What drives its net: its table (or flip-flop), or only its carry gate, up the column. */
  by: "table" | "carry" }
export interface ViewPad { name: string; dir: "in" | "out"; x: number; y: number; net: number }
/** One net's way through the chip. `lines`: x0, y0, x1, y1 of each piece; `tiles`: how many tiles its tracks cross. */
export interface ViewNet { signal: string; line: number | null; lines: number[]; from: number; to: number[] }
export interface SlowPath { ns: number; from: string; to: string; cells: number[]; lines: number[]; steps: { signal: string; ns: number; kind: "logic" | "routing" }[] }
export interface ChipDesign {
  chip: ChipKind;
  /** Runs on the lab's engine; its extra outputs watch0, watch1… carry every net's value, 32 to a port. */
  net: BoardNetlist; watch: string[];
  cells: ViewCell[]; pads: ViewPad[]; nets: ViewNet[];
  mhz: number | null; path: SlowPath | null;
  ffs: number;
}

/** A truth table (row = inputs, the first one the highest bit) the way a person would write it: one input at a time taken out of it. */
function express(truth: number[], names: string[]): string {
  const n = names.length, wrap = (s: string) => (/^~?\w+$|^~?\([^()]*\)$/.test(s) ? s : `(${s})`);
  if (truth.every((v) => v === truth[0])) return truth[0] ? "1" : "0";
  const found: string[] = [sopText(minimizeSop(n, truth as Cell[]), names)];
  for (let v = 0; v < n; v++) {
    const bit = 1 << (n - 1 - v), rest = names.filter((_, k) => k !== v), lo = truth.filter((_, r) => !(r & bit)), hi = truth.filter((_, r) => r & bit), name = names[v];
    const zero = (f: number[]) => f.every((x) => !x), one = (f: number[]) => f.every((x) => x), sub = (f: number[]) => express(f, rest);
    if (one(hi) && zero(lo)) return name;
    if (zero(hi) && one(lo)) return `~${name}`;
    if (zero(lo)) found.push(`${name} & ${wrap(sub(hi))}`); else if (one(lo)) found.push(`~${name} | ${wrap(sub(hi))}`);
    else if (zero(hi)) found.push(`~${name} & ${wrap(sub(lo))}`); else if (one(hi)) found.push(`${name} | ${wrap(sub(lo))}`);
    else if (hi.every((x, r) => x !== lo[r])) found.push(`${name} ^ ${wrap(sub(lo))}`);
    else if (n < 4 || found[0].length > 24) found.push(`${name} ? ${wrap(sub(hi))} : ${wrap(sub(lo))}`);
  }
  const tidy = (s: string) => { let was = ""; while (was !== s) { was = s; s = s.replace(/^((?:~?\w+ ([&|^]) )+)\(((?:~?\w+ \2 )+~?\w+)\)$/, "$1$3"); } return s; };          // a & (b & c) is a & b & c
  return found.map(tidy).sort((a, b) => a.length - b.length || Number(/\?/.test(a)) - Number(/\?/.test(b)) || a.localeCompare(b))[0];
}
/** What a cell's table works out, with its inputs as letters: "a ^ b", "c ? a : b", "(a ^ b) & ~c". `used`: which inputs matter, lettered in order. */
export function tableText(table: number, inputs: number[]): { text: string; used: number[] } {
  const wired = [0, 1, 2, 3].filter((i) => inputs[i] >= 0), fixed = [0, 1, 2, 3].reduce((s, i) => s | (inputs[i] === -2 ? 1 << i : 0), 0), out = (k: number) => (table >> (k | fixed)) & 1;
  const rows = Array.from({ length: 1 << wired.length }, (_, r) => wired.reduce((s, i, j) => s | (((r >> j) & 1) << i), 0)), used = wired.filter((i) => rows.some((k) => out(k) !== out(k ^ (1 << i)))), n = used.length;
  const truth = Array.from({ length: 1 << n }, (_, r) => out(used.reduce((s, i, j) => s | (((r >> (n - 1 - j)) & 1) << i), 0)));
  return { text: n ? express(truth, "abcd".slice(0, n).split("")) : truth[0] ? "always 1" : "always 0", used };
}

/** Nothing in it depends on anything: every output is a fixed 0 or 1 (most lessons' starting code, for one). */
export const isFixed = (d: Pick<ChipDesign, "cells">) => d.cells.every((c) => !c.ff && c.by === "table" && !tableText(c.table, c.inputs).used.length);

/** The line that gives a signal its value, or the one that declares it. */
export function lineOf(code: string, signal: string, declared: number | null): number | null {
  const base = signal.replace(/\[.*/, "").split(".").pop()!;
  if (!/^[A-Za-z_]\w*$/.test(base)) return declared;
  const lines = code.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).split("\n").map((l) => l.replace(/\/\/.*/, ""));
  const set = new RegExp(`(?:^|[^\\w.])${base}\\s*(?:\\[[^\\]]*\\]\\s*)*<?=(?!=)`), start = /\b(?:reg|logic|integer|parameter|localparam)\b|\b(?:initial)\b/;
  const at = lines.findIndex((l) => set.test(l) && !start.test(l));
  return at >= 0 ? at + 1 : declared;
}

/** Where a cell's pins are, all on its right edge: inputs 0 to 3, or its output (-1). */
export const pinOf = (chip: ChipKind, c: { x: number; y: number; z: number }, input: number) => {
  const row = (chip.height - 1 - c.y) * TILE + CELL.y + (7 - c.z) * CELL.pitch;
  return { x: c.x * TILE + CELL.x + CELL.w, y: input < 0 ? row + CELL.h - 0.7 : row + 0.6 + input * 0.95 };
};

interface Node { kind: "v" | "h" | "pin"; x: number; y: number }
const WIRE = /^X(\d+)\/Y(\d+)\/(.+)$/, PIP = /^X(\d+)\/Y(\d+)\/(\d+)\.(\d+)\.(.+)\.->\.(\d+)\.(\d+)\.(.+)$/;

export function chipDesign(json: any, report: any, ports: Record<string, { direction: string; width: number }>, chip: ChipKind, code: string): ChipDesign {
  const p = placedDesign(json, ports);
  if (p.unknown.length) throw new Error(`This design uses ${p.unknown.join(" and ")}, which the chip view can't run.`);
  const mods = Object.values<any>(json.modules), mod = mods.find((m) => m.attributes?.top) ?? mods[0];
  const left = (x: number) => x * TILE, top = (y: number) => (chip.height - 1 - y) * TILE;

  // ── Nets: one number each, in the order they're met ──
  const index = new Map<Bit, number>(), bits: Bit[] = [];
  const netOf = (b: Bit | null) => { if (typeof b !== "number") return b === "1" ? -2 : -1; let i = index.get(b); if (i === undefined) { i = bits.length; index.set(b, i); bits.push(b); } return i; };
  /** The best name the source has for a net: declared there, whole, and short. */
  const names = new Map<Bit, { name: string; line: number | null }>();
  for (const [name, n] of Object.entries<any>(mod.netnames ?? {})) {
    const src = /:(\d+)\./.exec(n.attributes?.src ?? ""), b = n.bits?.[0];
    if (!src || n.hide_name || /_SB_|\$/.test(name) || typeof b !== "number") continue;
    const at = p.wire(b), had = names.get(at), clean = name.replace(/^\\/, "");
    if (!had || clean.length < had.name.length) names.set(at, { name: clean, line: Number(src[1]) });
  }
  const signalAt = (cell: string, out: Bit | null) => {
    const own = out !== null ? names.get(out) : undefined;
    if (own) return { signal: own.name, line: lineOf(code, own.name, own.line) };
    const from = cell.startsWith("$") ? "" : cell.replace(/^\\/, "").split(/_SB_|\$/)[0];
    return from ? { signal: `part of ${from}`, line: lineOf(code, from, null) } : { signal: "made by the tools", line: null };
  };
  const cells: ViewCell[] = p.cells.map((c: ChipCell) => ({ name: c.name, ...signalAt(c.name, c.out), x: c.x, y: c.y, z: c.z, table: c.table, ff: c.ff, carry: c.carry, inputs: c.inputs.map(netOf), net: netOf(c.out), by: c.by }));

  const pads: ViewPad[] = [];
  for (const [name, c] of Object.entries<any>(mod.cells)) {
    const m = /^(.*)\$sb_io$/.exec(name), at = /X(\d+)\/Y(\d+)\/io(\d)/.exec(c.attributes?.NEXTPNR_BEL ?? "");
    if (!m || !at) continue;
    const port = /^(.*?)(?:\[(\d+)\])?$/.exec(m[1])!, dir = ports[port[1]]?.direction === "input" ? "in" as const : "out" as const;
    const [x, y, z] = [+at[1], +at[2], +at[3]], side = x === 0 || x === chip.width - 1;
    pads.push({ name: m[1], dir, x: left(x) + (side ? TILE / 2 : TILE * (0.28 + 0.44 * z)), y: top(y) + (side ? TILE * (0.72 - 0.44 * z) : TILE / 2), net: netOf(p.net.ports[port[1]]?.bits[Number(port[2] ?? 0)] ?? null) });
  }

  // ── Wires ──
  /** Where a wire of the chip lies: a track has one coordinate, a pin both. */
  const place = (wire: string): Node => {
    const [, wx, wy, name] = WIRE.exec(wire)!, x = left(+wx), y = top(+wy), n = Number(/(\d+)$/.exec(name)?.[1] ?? 0);
    if (/^(sp4|sp12)_v|^span\d+_vert/.test(name)) return { kind: "v", x: x + 38 + ((n * 7) % 48) * 0.5, y };
    if (/^(sp4|sp12)_h|^span\d+_horz/.test(name)) return { kind: "h", x, y: y + 1.5 + ((n * 7) % 48) * 0.2 };
    const lc = /^lutff_(\d):(\w+)/.exec(name);
    if (lc) {
      if (lc[2] === "cout") return { kind: "pin", x: x + CELL.x - 1.2, y: y + CELL.y + (7 - +lc[1]) * CELL.pitch + CELL.h / 2 };
      return { kind: "pin", ...pinOf(chip, { x: +wx, y: +wy, z: +lc[1] }, Number(/^in_(\d)/.exec(lc[2])?.[1] ?? -1)) };
    }
    const io = /^io_(\d)/.exec(name);
    if (io) return { kind: "pin", x: x + TILE / 2, y: y + TILE * (0.72 - 0.44 * +io[1]) };
    return { kind: "pin", x: x + 36 + (n % 8) * 0.22, y: y + CELL.y + ((n * 5) % 47) };                     // local wires, between the tracks and the cells
  };
  const nets = bits.map((b): ViewNet => { const n = names.get(b); return { signal: n?.name ?? "", line: n ? lineOf(code, n.name, n.line) : null, lines: [], from: -1, to: [] }; });
  /** For the slowest path: a pin's own way back to where its net starts. */
  const back = new Map<string, number[]>();
  for (const n of Object.values<any>(mod.netnames ?? {})) {
    const text: string | undefined = n.attributes?.ROUTING, bit = n.bits?.[0];
    if (!text || typeof bit !== "number") continue;
    const i = netOf(p.wire(bit)), t = text.split(";"), parent = new Map<string, { from: string; x: number; y: number }>(), wires: string[] = [];
    if (i < 0) continue;                                                       // a constant after all
    if (i === nets.length) nets.push({ signal: names.get(bits[i])?.name ?? "", line: null, lines: [], from: -1, to: [] });
    for (let k = 0; k + 1 < t.length; k += 3) {
      const wire = t[k].trim(), pip = PIP.exec(t[k + 1]);
      wires.push(wire);
      if (pip) parent.set(wire, { from: `X${pip[3]}/Y${pip[4]}/${pip[5]}`, x: +pip[1], y: +pip[2] });
    }
    /** Where the signal enters each wire, and the pieces drawn to get there from the wire before. */
    const entry = new Map<string, { x: number; y: number; lines: number[] }>();
    const enter = (wire: string): { x: number; y: number; lines: number[] } => {
      const had = entry.get(wire); if (had) return had;
      const b2 = place(wire), via = parent.get(wire);
      let e: { x: number; y: number; lines: number[] };
      if (!via || !WIRE.test(via.from)) e = { x: b2.x, y: b2.y, lines: [] };
      else if (/glb_netwk|_global:/.test(via.from + wire)) { enter(via.from); e = { x: b2.x, y: b2.y, lines: [] }; }   // chip-wide wires reach every tile: drawn as a tint, not a line
      else {
        const a = place(via.from), s = enter(via.from), cx = left(via.x) + 50, cy = top(via.y) + CELL.y + 24;
        if (/:cout$|carry_in_mux/.test(via.from)) e = { x: b2.x, y: b2.y, lines: [s.x, s.y, s.x, b2.y] };              // the carry goes straight up the column
        else if (a.kind === "v") { const y = b2.kind === "v" ? cy : b2.y; e = { x: b2.kind === "h" ? a.x : b2.x, y, lines: [a.x, s.y, a.x, y, a.x, y, b2.kind === "h" ? a.x : b2.x, y] }; }
        else if (a.kind === "h") { const x = b2.kind === "h" ? cx : b2.x; e = { x, y: b2.kind === "v" ? a.y : b2.y, lines: [s.x, a.y, x, a.y, x, a.y, x, b2.kind === "v" ? a.y : b2.y] }; }
        else if (b2.kind === "v") e = { x: b2.x, y: a.y, lines: [a.x, a.y, b2.x, a.y] };
        else if (b2.kind === "h") e = { x: a.x + 3.5, y: b2.y, lines: [a.x, a.y, a.x + 3.5, a.y, a.x + 3.5, a.y, a.x + 3.5, b2.y] };
        else { const x = Math.max(a.x, b2.x) + 1.4; e = { x: b2.x, y: b2.y, lines: [a.x, a.y, x, a.y, x, a.y, x, b2.y, x, b2.y, b2.x, b2.y] }; }
      }
      entry.set(wire, e);
      return e;
    };
    const seen = new Set<string>();
    for (const w of wires) {
      const { lines } = enter(w);
      for (let k = 0; k < lines.length; k += 4) { const l = lines.slice(k, k + 4), key = l.map((v) => v.toFixed(1)).join(); if ((l[0] !== l[2] || l[1] !== l[3]) && !seen.has(key)) { seen.add(key); nets[i].lines.push(...l); } }
      const pin = /^X(\d+)\/Y(\d+)\/lutff_(\d):in_(\d)$/.exec(w);
      if (pin) { const all: number[] = []; for (let at: string | undefined = w; at; at = parent.get(at)?.from) all.unshift(...(entry.get(at)?.lines ?? [])); back.set(`${pin[1]},${pin[2]},${pin[3]},${pin[4]}`, all); }
    }
  }
  // A cell that only passes a carry on has the same net as the carry: the wires start at the one with an output pin.
  for (const by of ["carry", "table"]) cells.forEach((c, i) => { if (c.by === by && c.net >= 0 && nets[c.net]) nets[c.net].from = i; });
  cells.forEach((c, i) => { for (const n of new Set(c.inputs)) if (n >= 0 && nets[n]) nets[n].to.push(i); });
  nets.forEach((n) => { if (!n.signal && n.from >= 0) { n.signal = cells[n.from].signal; n.line = cells[n.from].line; } });

  // ── The slowest path ──
  const paths: any[] = (report?.critical_paths ?? []).filter((q: any) => q.path?.length), length = (q: any) => q.path.reduce((s: number, h: any) => s + (h.delay ?? 0), 0);
  const inside = paths.filter((q) => /posedge|negedge/.test(q.from) && /posedge|negedge/.test(q.to)), worst = (inside.length ? inside : paths).sort((a, b) => length(b) - length(a))[0];
  let path: SlowPath | null = null;
  if (worst) {
    const byName = new Map(cells.map((c, i) => [c.name, i])), on: number[] = [], lines: number[] = [], steps: SlowPath["steps"] = [];
    for (const h of worst.path) {
      const to = byName.get(h.to?.cell), from = byName.get(h.from?.cell);
      for (const c of [from, to]) if (c !== undefined && !on.includes(c)) on.push(c);
      if (h.type === "routing" && to !== undefined) lines.push(...(back.get(`${cells[to].x},${cells[to].y},${cells[to].z},${/^I(\d)$/.exec(h.to.port ?? "")?.[1]}`) ?? []));
      const c = h.type === "routing" ? from : to;
      steps.push({ signal: c === undefined ? String(h.net ?? "") : cells[c].signal, ns: Math.round((h.delay ?? 0) * 100) / 100, kind: h.type === "routing" ? "routing" : "logic" });
    }
    path = { ns: Math.round(length(worst) * 100) / 100, from: on.length ? cells[on[0]].signal : "", to: on.length ? cells[on[on.length - 1]].signal : "", cells: on, lines, steps };
  }
  const mhz = Object.values<any>(report?.fmax ?? {}).map((f) => f?.achieved).filter((v) => typeof v === "number" && v > 0).sort((a, b) => a - b)[0] ?? null;

  const watch: string[] = [];
  for (let i = 0; i < bits.length; i += 32) { const name = `watch${i / 32}`; watch.push(name); p.net.ports[name] = { direction: "output", bits: bits.slice(i, i + 32) }; }
  return { chip, net: p.net, watch, cells, pads, nets, mhz: mhz && Math.round(mhz * 10) / 10, path, ffs: cells.filter((c) => c.ff).length };
}
