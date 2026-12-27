/**
 * lib/scripts/chip3d.ts — a finished chip and its timing report, for the picture on /scripts: the cells and wires of a real layout as blocks for lib/fab/scene.ts, and each path of the report
 * as the way its signal really takes, along the wires the router drew. Pure.
 */
import { FLOOR, SURFACE } from "@/lib/fab/grow";
import { kindOf } from "@/lib/fab/scene";

export type V3 = [number, number, number];
/** A layout as public/scripts/chips/*.json has it, in steps of 10 nm. Layer 0 is the cells' own wiring, 1 to 5 are the metals; a net below 0 is the supply. */
export interface Layout { w: number; h: number; cells: [name: string, type: string, x: number, y: number, w: number][]; nets: string[]; wires: [net: number, layer: number, x0: number, y0: number, x1: number, y1: number, wide?: number][]; vias: [net: number, layer: number, x: number, y: number][]; pins: [name: string, x: number, y: number][] }
/** One cell or input that a path goes through: when the signal arrives at it, when it leaves it, and by which net it goes on. */
export interface Stop { cell: string; type: string; in: number; out: number; net: string }
export interface Path { from: string; to: string; slack: number; stops: Stop[]; /** The first line of the report it's on, and the last. */ lines: [number, number] }

/** The tasks whose reports are about a chip we can show, and which one it is. scripts/scripts.check.ts makes sure that they belong together. */
export const CHIPS: Record<string, "uart" | "fifo"> = { failing: "uart", blame: "uart", where: "fifo", corners: "fifo" };
/** How many steps of 10 nm make one unit of the picture, and how high things are in it. Heights aren't to scale. */
export const UNIT = 650; const ROW = 272, Z: [number, number][] = [[SURFACE, 0.44], [0.62, 0.7], [0.88, 0.97], [1.16, 1.26], [1.46, 1.6], [1.8, 1.96]], WIDE = [0, 0.036, 0.036, 0.056, 0.1, 0.1];
export type Role = "flop" | "clock" | "delay" | "filler" | "logic";
export const roleOf = (type: string): Role => /^(df|sdf|edf|dl[xr])/.test(type) ? "flop" : /^(fill|decap|tap)/.test(type) ? "filler" : /^(dlymetal|dlygate|clkdlybuf)/.test(type) ? "delay" : /^(clkbuf|clkinv)/.test(type) ? "clock" : "logic";
const KIND: Record<Role, Parameters<typeof kindOf>[0]> = { flop: "resist", clock: "pad", delay: "spacer", filler: "field", logic: "poly" };

export function blocksOf(c: Layout): { blocks: Float32Array; w: number; h: number } {
  const out: number[] = [], put = (k: Parameters<typeof kindOf>[0], u0: number, d0: number, z0: number, u1: number, d1: number, z1: number) => out.push(u0, d0, z0, u1, d1, z1, kindOf(k), 0, 99), w = c.w / UNIT, h = c.h / UNIT;
  put("si", 0, 0, FLOOR, w, h, SURFACE - 0.12); put("pwell", 0, 0, SURFACE - 0.12, w, h, SURFACE);
  for (const [, type, x, y, wide] of c.cells) { const r = roleOf(type), g = 9; put(KIND[r], (x + g) / UNIT, (y + g) / UNIT, SURFACE, (x + wide - g) / UNIT, (y + ROW - g) / UNIT, r === "filler" ? SURFACE + 0.02 : r === "flop" ? 0.5 : 0.44); }
  for (const [net, l, x0, y0, x1, y1, wide] of c.wires) { if (l < 1 || (net < 0 && l > 1)) continue; const e = (wide ? Math.min(wide, 40) / UNIT : WIDE[l]) / 2; put(net < 0 ? "rail" : "metal", Math.min(x0, x1) / UNIT - e, Math.min(y0, y1) / UNIT - e, Z[l][0], Math.max(x0, x1) / UNIT + e, Math.max(y0, y1) / UNIT + e, Z[l][1]); }
  for (const [, l, x, y] of c.vias) if (l < 5) put("tungsten", x / UNIT - 0.022, y / UNIT - 0.022, l ? Z[l][1] : 0.4, x / UNIT + 0.022, y / UNIT + 0.022, Z[l + 1][0]);
  put("glass", 0, 0, SURFACE, w, h, 1.34); return { blocks: new Float32Array(out), w, h };
}

/** The paths of a report by OpenSTA, as `report_checks` writes it with its fields for fanout, cap, slew and nets. */
export function pathsOf(report: string): Path[] {
  const all: Path[] = []; let p: Path | null = null, data = true;
  report.split("\n").forEach((line, i) => {
    let m = /^Startpoint: (\S+)/.exec(line); if (m) { p = { from: m[1], to: "", slack: NaN, stops: [], lines: [i, i] }; data = true; all.push(p); return; } if (!p) return;
    if ((m = /^Endpoint: (\S+)/.exec(line))) { p.to = m[1]; return; } if (/data arrival time/.test(line)) { data = false; return; } if ((m = /^\s+(-?[\d.]+)\s+slack \(/.exec(line))) { p.slack = Number(m[1]); p.lines[1] = i; return; } if (!data) return;
    const s = p.stops[p.stops.length - 1]; if ((m = /^\s+(\S+) \(net\)/.exec(line))) { if (s) s.net = m[1]; return; }
    if (!(m = /(-?[\d.]+)\s+(-?[\d.]+) [\^v] (\S+?)(?:\/(\S+))? \((\S+)\)\s*$/.exec(line))) return; const at = Number(m[2]), type = m[5].replace("sky130_fd_sc_hd__", "");
    if (!m[4]) { if (type === "in") p.stops.push({ cell: m[3], type: "in", in: at, out: at, net: "" }); else p.stops.push({ cell: m[3], type: "out", in: at, out: at, net: "" }); } else if (s && s.cell === m[3] && !s.net) s.out = at; else p.stops.push({ cell: m[3], type, in: at, out: at, net: "" });
  }); return all.filter((x) => Number.isFinite(x.slack) && x.stops.length > 1);
}

/** For each stop but the last, the way from it to the next along the wires of its net. Null where the layout doesn't have it. */
export function waysOf(c: Layout, p: Path): (V3[] | null)[] {
  const cells = new Map(c.cells.map((x) => [x[0], x])), pins = new Map(c.pins.map((x) => [x[0], x])), nets = new Map(c.nets.map((n, i) => [n, i]));
  return p.stops.slice(0, -1).map((s, i) => {
    const k = nets.get(s.net); if (k === undefined) return null; const w = c.wires.filter((x) => x[0] === k), v = c.vias.filter((x) => x[0] === k), key = (l: number, x: number, y: number) => `${l} ${x} ${y}`, at = new Map<string, V3>(), next = new Map<string, [string, number][]>();
    const add = (l: number, x: number, y: number) => { const q = key(l, x, y); if (!at.has(q)) { at.set(q, [l, x, y]); next.set(q, []); } return q; }, join = (a: string, b: string, d: number) => { next.get(a)!.push([b, d]); next.get(b)!.push([a, d]); };
    for (const [, l, x0, y0, x1, y1] of w) { add(l, x0, y0); add(l, x1, y1); } for (const [, l, x, y] of v) join(add(l, x, y), add(l + 1, x, y), 1);
    for (const [, l, x0, y0, x1, y1] of w) { const on = [...at.values()].filter(([m, x, y]) => m === l && x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && y >= Math.min(y0, y1) && y <= Math.max(y0, y1)).sort((a, b) => a[1] - b[1] || a[2] - b[2]); for (let j = 1; j < on.length; j++) join(key(...on[j - 1]), key(...on[j]), Math.abs(on[j][1] - on[j - 1][1]) + Math.abs(on[j][2] - on[j - 1][2])); }
    // two wires can also meet on a cell's own pin, one coming in on each side; some pins are a piece of the first metal, where a wire just ends
    const ends = [...at].filter(([q, [l]]) => l === 0 || (l === 1 && next.get(q)!.length < 2)), pads = new Map<string, string[]>(); for (const [q, [, x, y]] of ends) { const b = c.cells.find((z) => x >= z[2] && x <= z[2] + z[4] && y >= z[3] && y <= z[3] + ROW); if (b) pads.set(b[0], [...(pads.get(b[0]) ?? []), q]); } for (const l of pads.values()) for (let j = 1; j < l.length; j++) join(l[0], l[j], 60);
    const inside = (name: string, type: string): string[] => { const b = cells.get(name); if (type !== "in" && type !== "out" && b) return ends.filter(([, [, x, y]]) => x >= b[2] && x <= b[2] + b[4] && y >= b[3] && y <= b[3] + ROW).map(([q]) => q); const q = pins.get(name); return q ? [...at].sort(([, a], [, z]) => Math.hypot(a[1] - q[1], a[2] - q[2]) - Math.hypot(z[1] - q[1], z[2] - q[2])).slice(0, 1).map(([x]) => x) : []; };
    const goal = new Set(inside(p.stops[i + 1].cell, p.stops[i + 1].type)), far = new Map(inside(s.cell, s.type).map((q) => [q, 0])), from = new Map<string, string>(), open = new Set(far.keys()); let end = "";
    while (open.size) { let a = ""; for (const q of open) if (!a || far.get(q)! < far.get(a)!) a = q; open.delete(a); if (goal.has(a)) { end = a; break; } for (const [b, d] of next.get(a)!) { const f = far.get(a)! + d; if (f < (far.get(b) ?? Infinity)) { far.set(b, f); from.set(b, a); open.add(b); } } }
    if (!end) return null; const way: V3[] = []; for (let q: string | undefined = end; q; q = from.get(q)) { const [l, x, y] = at.get(q)!; way.unshift([x / UNIT, y / UNIT, l ? Z[l][1] + 0.01 : 0.52]); } return way;
  });
}
