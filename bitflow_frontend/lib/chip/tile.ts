/**
 * lib/chip/tile.ts — a finished tile of the Living Chip: its real cells, where each one sits, and what it's wired to, read from
 * the layout's final netlist and DEF. toNet() turns those same cells into gates the site's simulator runs, so what flashes on
 * the chip is what was laid out. Pure (server and browser). What each cell does: cells.json, from the SkyWater library.
 */
import type { Bit, BoardNetlist } from "@/lib/gate-sim";
import table from "./cells.json";

interface CellInfo { i: string[]; o: Record<string, string>; ff?: { q: string[]; clocked_on: string; next_state: string; clear?: string; preset?: string }; latch?: unknown; gate?: string; w: Record<string, number> }
export const CELLS = table as unknown as Record<string, CellInfo>;
export const PORTS: Record<string, { direction: "input" | "output"; width: number }> = { clk: { direction: "input", width: 1 }, rst: { direction: "input", width: 1 }, in: { direction: "input", width: 8 }, out: { direction: "output", width: 8 } };
/** Every tile is this square, in µm: the outline its layout is given. */
export const TILE_UM = 120;
/** Cells that carry no logic: they hold the chip together, and fill every gap between the others. Not kept. */
const SUPPORT = /^(tap|fill|decap|diode)/;

/** One cell: kind, drive, x and y in µm (its lower left corner), and a net for each pin in the order of pinsOf(). */
export type TileCell = [kind: string, drive: string, x: number, y: number, ...nets: number[]];
export interface Tile { v: 1; w: number; h: number; ports: Record<string, number[]>; cells: TileCell[]; nets: number }
export const pinsOf = (kind: string) => [...CELLS[kind].i, ...Object.keys(CELLS[kind].o)];
export const widthOf = (kind: string, drive: string) => CELLS[kind]?.w[drive] ?? 0;

const ID = String.raw`(?:\\\S+\s|[A-Za-z_][\w$]*)`;
/** Reads LibreLane's final netlist (final/nl) and DEF (final/def). Throws with a reason when something isn't what a tile may hold. */
export function readTile(nl: string, def: string): Tile {
  const number = new Map<string, number>([["0", 0], ["1", 1]]), net = (raw: string) => {
    const n = raw.trim().replace(/^\\/, "").replace(/\s+(?=\[|$)/g, ""), c = /^1'b([01])$/.exec(n), key = c ? c[1] : n;
    if (!number.has(key)) number.set(key, number.size);
    return number.get(key)!;
  };
  const units = Number(/UNITS DISTANCE MICRONS (\d+)/.exec(def)?.[1] ?? 1000), die = /DIEAREA \( (\d+) (\d+) \) \( (\d+) (\d+) \)/.exec(def);
  if (!die) throw new Error("The layout has no die area.");
  const w = (Number(die[3]) - Number(die[1])) / units, h = (Number(die[4]) - Number(die[2])) / units;
  if (w !== TILE_UM || h !== TILE_UM) throw new Error(`A tile is ${TILE_UM} µm square; this layout is ${w} × ${h}.`);
  const at = new Map<string, [number, number]>();
  for (const m of def.slice(def.indexOf("\nCOMPONENTS"), def.indexOf("\nEND COMPONENTS")).matchAll(/^\s*- (\S+) \S+ .*?\+ (?:PLACED|FIXED) \( (-?\d+) (-?\d+) \)/gm)) at.set(m[1].replace(/\\/g, ""), [Number(m[2]) / units, Number(m[3]) / units]);
  // two names for one net
  const same = new Map<number, number>(), root = (n: number): number => (same.has(n) ? root(same.get(n)!) : n);
  for (const m of nl.matchAll(/^\s*assign\s+(.+?)\s*=\s*(.+?)\s*;/gm)) same.set(net(m[1]), root(net(m[2])));
  const cells: TileCell[] = []; let seen = 0;
  for (const m of nl.matchAll(new RegExp(String.raw`^\s*sky130_fd_sc_hd__(\w+?)(?:_(\d+))?\s+(${ID})\s*\(([\s\S]*?)\);`, "gm"))) {
    const [, kind, drive = "", name, pins] = m, p = at.get(name.trim().replace(/\\/g, ""));
    if (!p) throw new Error(`The layout has no place for ${name.trim()}.`);
    const c = CELLS[kind];
    seen++;
    if (SUPPORT.test(kind)) continue;
    if (!c) throw new Error(`Unknown cell ${kind}.`);
    if (c.latch || c.gate) throw new Error("A tile can't hold latches or gated clocks: use registers on the rising edge of clk.");
    const wired = new Map([...pins.matchAll(/\.(\w+)\s*\(([^()]*)\)/g)].map((x) => [x[1], x[2]]));
    cells.push([kind, drive, p[0], p[1], ...pinsOf(kind).map((pin) => (wired.get(pin)?.trim() ? net(wired.get(pin)!) : c.o[pin] !== undefined ? net(`${name.trim()}.${pin}`) : 0))]);
  }
  if (seen !== at.size) throw new Error(`The layout places ${at.size} cells and its netlist names ${seen}.`);      // nothing skipped
  const ports = Object.fromEntries(Object.entries(PORTS).map(([name, { width }]) => [name, Array.from({ length: width }, (_, i) => root(net(width === 1 ? name : `${name}[${i}]`)))]));
  return { v: 1, w, h, ports, nets: number.size, cells: cells.map((c) => [c[0], c[1], c[2], c[3], ...(c.slice(4) as number[]).map(root)]) };
}

type Fn = { op: "var"; v: string } | { op: "!"; a: Fn } | { op: "&" | "|" | "^"; a: Fn; b: Fn } | { op: "const"; v: 0 | 1 };
/** Liberty's boolean functions: ! or ' for not, & or * or a space for and, | or + for or, ^ for xor. */
export function parseFn(src: string): Fn {
  const t = src.match(/[A-Za-z_]\w*|[01]|[!&|^()'*+]/g) ?? []; let i = 0;
  const atom = (): Fn => {
    const x = t[i++]; let f: Fn;
    if (x === "!") return { op: "!", a: atom() };
    if (x === "(") { f = or(); if (t[i++] !== ")") throw new Error(`Bad function ${src}`); } else if (x === "0" || x === "1") f = { op: "const", v: Number(x) as 0 | 1 }; else if (x && /\w/.test(x)) f = { op: "var", v: x }; else throw new Error(`Bad function ${src}`);
    while (t[i] === "'") { i++; f = { op: "!", a: f }; }
    return f;
  };
  const xor = (): Fn => { let a = atom(); while (t[i] === "^") { i++; a = { op: "^", a, b: atom() }; } return a; };
  const and = (): Fn => { let a = xor(); while (i < t.length && !/^[|+)]$/.test(t[i])) { if (/^[&*]$/.test(t[i])) i++; a = { op: "&", a, b: xor() }; } return a; };
  const or = (): Fn => { let a = and(); while (/^[|+]$/.test(t[i] ?? "")) { i++; a = { op: "|", a, b: and() }; } return a; };
  const f = or(); if (i !== t.length) throw new Error(`Bad function ${src}`); return f;
}

/** The buffers and inverters a pin's signal passes through on its way (for clk, the clock tree), and for each of their nets whether it's the pin's value (0) or its opposite (1). */
export function treeOf(tile: Tile, pin: "clk" | "rst"): { cells: Set<number>; nets: Map<number, 0 | 1> } {
  const nets = new Map<number, 0 | 1>([[tile.ports[pin][0], 0]]), cells = new Set<number>();
  for (let grew = true; grew;) {
    grew = false;
    tile.cells.forEach(([kind, , , , ...n], i) => {
      const c = CELLS[kind], [out, ...more] = Object.values(c.o);
      if (cells.has(i) || c.ff || c.i.length !== 1 || more.length || !nets.has(n[0])) return;
      const f = parseFn(out), flip = f.op === "!" && f.a.op === "var" ? 1 : f.op === "var" ? 0 : null;
      if (flip === null) return;
      cells.add(i); nets.set(n[1], (nets.get(n[0])! ^ flip) as 0 | 1); grew = true;
    });
  }
  return { cells, nets };
}

/** The tile as gates, without its clock tree (every register runs on clk itself): every cell output keeps its own net number, so a changed net is a flashing cell. `io` is for a live chip, which has its design's own ports (lib/live/chip.ts). */
export function toNet(tile: Tile, io: Record<string, { direction: "input" | "output"; bits?: number[] }> = PORTS): BoardNetlist {
  const clock = treeOf(tile, "clk"), reset = treeOf(tile, "rst").nets, clk = tile.ports.clk[0], rst = tile.ports.rst[0];
  let next = tile.nets + 2; const cells: BoardNetlist["cells"] = [], bit = (n: number): Bit => (n === 0 ? "0" : n === 1 ? "1" : n);
  const build = (f: Fn, pin: (v: string) => Bit, y?: number): Bit => {
    if (f.op === "const") return y === undefined ? (String(f.v) as Bit) : (cells.push({ type: "$_BUF_", conn: { A: [String(f.v)], Y: [y] } }), y);
    if (f.op === "var") return y === undefined ? pin(f.v) : (cells.push({ type: "$_BUF_", conn: { A: [pin(f.v)], Y: [y] } }), y);
    const a = build(f.a, pin), to = y ?? next++;
    cells.push(f.op === "!" ? { type: "$_NOT_", conn: { A: [a], Y: [to] } } : { type: { "&": "$_AND_", "|": "$_OR_", "^": "$_XOR_" }[f.op], conn: { A: [a], B: [build(f.b, pin)], Y: [to] } });
    return to;
  };
  tile.cells.forEach(([kind, , , , ...nets], at) => {
    if (clock.cells.has(at)) return;
    const c = CELLS[kind], clockPin = c.ff && /[A-Za-z_]\w*/.exec(c.ff.clocked_on)![0];
    if (c.i.some((p, i) => p !== clockPin && clock.nets.has(nets[i]))) throw new Error("A tile can only use clk to clock its registers.");
    const pins = pinsOf(kind), pin = new Map(pins.map((p, i) => [p, bit(nets[i])]));
    if (c.ff) {
      const q = next++, get = (v: string) => (v === c.ff!.q[0] ? q : pin.get(v)!), low = (s?: string) => /^\(?\s*!/.test(s ?? "") || /'$/.test(s ?? ""), name = (s: string) => /[A-Za-z_]\w*/.exec(s)![0];
      const d = build(parseFn(c.ff.next_state), get), on = clock.nets.get(nets[pins.indexOf(clockPin!)]), r = c.ff.clear, s = c.ff.preset;
      if (on === undefined) throw new Error("Every register on a tile must be clocked by clk.");
      if ((on === 1) !== low(c.ff.clocked_on)) throw new Error("A tile's registers use the rising edge of clk.");
      if (r && s) throw new Error("A register with both a set and a reset can't be on a tile.");
      // A set or clear that is rst through buffers runs on rst itself: the same value, and the fast simulator can use it.
      const by = r ?? s, net = by && nets[pins.indexOf(name(by))], turned = net === undefined || net === "" ? undefined : reset.get(net), active = by ? (low(by) ? 0 : 1) ^ (turned ?? 0) : 0;
      cells.push(by ? { type: `$_DFF_P${active ? "P" : "N"}${s ? 1 : 0}_`, conn: { D: [d], C: [clk], R: [turned === undefined ? pin.get(name(by))! : rst], Q: [q] } } : { type: "$_DFF_P_", conn: { D: [d], C: [clk], Q: [q] } });
      for (const [o, f] of Object.entries(c.o)) build(parseFn(f), (v) => (v === c.ff!.q[1] ? build({ op: "!", a: { op: "var", v: "q" } }, () => q) : get(v)), nets[pins.indexOf(o)]);
    } else for (const [o, f] of Object.entries(c.o)) build(parseFn(f), (v) => pin.get(v)!, nets[pins.indexOf(o)]);
  });
  return { ports: Object.fromEntries(Object.entries(io).map(([n, p]) => [n, { direction: p.direction, bits: (p.bits ?? tile.ports[n]).map(bit) }])), cells } as BoardNetlist;
}
