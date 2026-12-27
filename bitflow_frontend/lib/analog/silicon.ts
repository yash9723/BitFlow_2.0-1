/**
 * lib/analog/silicon.ts — the circuits of /analog as pieces of silicon: every transistor with its true width and length, folded into fingers as a layout designer would, and the wires
 * between them. Out come the blocks that lib/fab/scene.ts draws, where each transistor is (to pull at it), and the ways the current takes. Pure.
 * Widths and lengths are to scale; heights aren't, and the wires are only as wide as they need to be to look right.
 */
import { kindOf } from "@/lib/fab/scene";
import { FLOOR, SURFACE } from "@/lib/fab/grow";
import { SHEET, STRIPE } from "./circuits";

type V2 = [number, number]; export type V3 = [number, number, number];
export interface Fet { id: string; kind: "n" | "p"; w: number; l: number; /** How many of it side by side. */ m?: number }
export interface Spot { id: string; /** A resistor is an "r". */ kind: "n" | "p" | "r"; fingers: number; /** How long each gate is, in µm. */ l: number; /** Its active area, or all of a resistor: u from, d from, u to, d to. */ box: [number, number, number, number]; }
/** The way of a current: of this transistor's, so many times; or, where there's none at rest, of what charges a net (up) or empties it. */
export interface Way { key: string; pts: V3[]; of?: string; times?: number; net?: string; up?: boolean }
/** Where a transistor's or resistor's end is, for the check that the drawing is wired as the circuit is. */
export interface Pin { of: string; end: "d" | "g" | "s" | "a" | "b"; at: V3 }
/** A wire that carries a signal, for the light on it. */
export interface Trace { net: string; pts: V3[] }
export interface Silicon { blocks: Float32Array; w: number; h: number; /** Units of the picture per µm. */ k: number; spots: Spot[]; ways: Way[]; traces: Trace[]; ends: { name: string; at: V3 }[]; pins: Pin[] }

/** Where light on a wire is drawn: just above it. */
const LIFT = 0.02;
const SD = 0.62, EXT = 0.2, BAR = 0.3, GAP = 1.0, BUS = 0.44, STRAP = 0.3, EDGE = 0.8, MOST = 13.2, COIL = 0.85;      // µm: a source or drain, how far a gate sticks out, its bar, from the active area to the wire, and the size everything is drawn at, and from one row of a resistor to the next
const Z = { poly: 0.52, m1: [0.98, 1.34], m2: [1.7, 2.12] } as const, TOP = 2.12, M1 = Z.m1[1] + LIFT, M2 = Z.m2[1] + LIFT;

/** As many fingers as keep it from getting far longer than wide. */
export const fingersOf = (w: number, l: number) => { let n = 1; while (w / n > 2.3 * (n * l + (n + 1) * SD) && w / (n + 1) >= 0.7) n++; return n; };
interface Placed extends Fet { nf: number; wf: number; long: number; }
const plan = (f: Fet): Placed => { const m = f.m ?? 1, nf = fingersOf(f.w, f.l) * m, wf = (f.w * m) / nf; return { ...f, nf, wf, long: nf * f.l + (nf + 1) * SD }; };

class Sheet {
  out: number[] = []; spots: Spot[] = []; ways: Way[] = []; traces: Trace[] = []; ends: Silicon["ends"] = []; pins: Pin[] = [];
  box(kind: Parameters<typeof kindOf>[0], u0: number, d0: number, z0: number, u1: number, d1: number, z1: number) { this.out.push(u0, d0, z0, u1, d1, z1, kindOf(kind)); }
  /** A wire along u or along d, by its middle. */
  wire(a: V2, b: V2, wide = BUS, layer: "m1" | "m2" = "m1", kind: "metal" | "rail" = "metal") { const e = wide / 2; this.box(kind, Math.min(a[0], b[0]) - e, Math.min(a[1], b[1]) - e, Z[layer][0], Math.max(a[0], b[0]) + e, Math.max(a[1], b[1]) + e, Z[layer][1]); }
  /** The supply, which everything is hung on: a bit thicker than the wires that end in it. */
  rail(kind: "tin" | "rail", d: number, w: number) { this.box(kind, 0.35, d - 0.36, Z.m1[0] - 0.05, w - 0.35, d + 0.36, Z.m1[1] + 0.07); }
  via(u: number, d: number) { this.box("tungsten", u - 0.13, d - 0.13, Z.m1[1], u + 0.13, d + 0.13, Z.m2[0]); }
  poly(u0: number, d0: number, u1: number, d1: number) { this.box("poly", Math.min(u0, u1), Math.min(d0, d1), SURFACE + 0.014, Math.max(u0, u1), Math.max(d0, d1), Z.poly); }
  /** From the second metal all the way down to a gate's bar. */
  drop(u: number, d: number) { this.via(u, d); this.wire([u, d], [u, d]); this.pick(u, d); }
  /** A resistor of poly, folded into an even number of rows, so that both ends come out on the left. Its body isn't a wire: only its two heads are. */
  coil(id: string, u: number, d: number, rows: number, run: number): { a: V2; b: V2; pts: V3[]; back: number } {
    const e = STRIPE / 2, head = 0.55, pts: V3[] = [], put = (kind: "poly" | "resist", u0: number, d0: number, u1: number, d1: number) => this.box(kind, u0, d0, SURFACE + 0.014, u1, d1, Z.poly), y = (i: number) => d + i * COIL; for (let i = 0; i < rows; i++) { const end = i === 0 || i === rows - 1; if (end) put("poly", u - e, y(i) - e, u + head, y(i) + e); put("resist", end ? u + head : u - e, y(i) - e, u + run + e, y(i) + e); if (i < rows - 1) { const v = i % 2 ? u : u + run; put("resist", v - e, y(i) + e, v + e, y(i + 1) - e); } pts.push(...([[i % 2 ? u + run : u, y(i), Z.poly + LIFT], [i % 2 ? u : u + run, y(i), Z.poly + LIFT]] as V3[])); }
    const back = y(rows - 1); this.spots.push({ id, kind: "r", fingers: rows, l: 0, box: [u - e, d - e, u + run + e, back + e] }); this.pins.push({ of: id, end: "a", at: [u + 0.1, d, Z.poly - 0.01] }, { of: id, end: "b", at: [u + 0.1, back, Z.poly - 0.01] }); return { a: [u + 0.12, d], b: [u + 0.12, back], pts, back };
  }
  /** From a gate's bar up to the wire. */
  pick(u: number, d: number) { this.box("tungsten", u - 0.12, d - 0.12, Z.poly, u + 0.12, d + 0.12, Z.m1[0]); }
  /**
   * A transistor around `u`, its active area starting at `d`. `up`: its drain is at the back, else at the front. The gate's bar is on the side of the source, or of the `near` drain.
   * Gives the places to connect to: the middle of the drain's wire, of the source's wire and of the bar.
   */
  fet(f: Placed, u: number, d: number, up: boolean, near = false) {
    const u0 = u - f.long / 2, d1 = d + f.wf, src = up ? d - GAP : d1 + GAP, drn = up ? d1 + GAP : d - GAP, back = up === near, bar = back ? d1 + EXT + BAR / 2 : d - EXT - BAR / 2, cols: number[][] = [[], []];
    for (let i = 0; i <= f.nf; i++) { const c = u0 + SD / 2 + i * (SD + f.l), s = i % 2 === 0; cols[s ? 0 : 1].push(c); this.box(f.kind === "n" ? "n+" : "p+", c - SD / 2, d, SURFACE - 0.2, c + SD / 2, d1, SURFACE); const n = Math.max(1, Math.min(12, Math.floor((f.wf - 0.1) / 0.42))); for (let k = 0; k < n; k++) { const y = d + ((k + 0.5) / n) * f.wf; this.box("tungsten", c - 0.09, y - 0.09, SURFACE, c + 0.09, y + 0.09, Z.m1[0]); }
      this.wire([c, s ? src : drn], [c, s === up ? d1 - STRAP / 2 : d + STRAP / 2], STRAP); }
    for (let i = 0; i < f.nf; i++) { const g = u0 + SD + i * (SD + f.l), a = back ? d - EXT : bar, b = back ? bar : d1 + EXT; this.box(f.kind === "n" ? "pwell" : "nwell", g, d, SURFACE - 0.2, g + f.l, d1, SURFACE); this.box("gate", g, d, SURFACE, g + f.l, d1, SURFACE + 0.014); this.box("poly", g, a, SURFACE + 0.014, g + f.l, b, Z.poly); }
    this.box("poly", u0 + SD, bar - BAR / 2, SURFACE + 0.014, u0 + f.long - SD, bar + BAR / 2, Z.poly);
    for (const [c, y] of [[cols[0], src], [cols[1], drn]] as const) if (c.length > 1) this.wire([c[0], y], [c[c.length - 1], y]);
    this.spots.push({ id: f.id, kind: f.kind, fingers: f.nf, l: f.l, box: [u0, d, u0 + f.long, d1] }); cols.forEach((l, i) => l.forEach((c) => this.pins.push({ of: f.id, end: i ? "d" : "s", at: [c, d + f.wf / 2, SURFACE - 0.05] }))); this.pins.push({ of: f.id, end: "g", at: [u0 + SD + f.l / 2, bar, Z.poly - 0.01] });
    const mid = (l: number[]) => l[l.length >> 1], y = d + f.wf / 2, zc = SURFACE + 0.02, zm = M1; let cs = mid(cols[0]); const cd = cols[1].reduce((a, b) => (Math.abs(b - cs) < Math.abs(a - cs) ? b : a)); cs = cols[0].reduce((a, b) => (Math.abs(b - cd) < Math.abs(a - cd) ? b : a));
    /** From the wire of one end, through the channel, to the wire of the other. */
    const through = (from: "s" | "d"): V3[] => { const p: V3[] = [[cs, src, zm], [cs, y, zm], [cs, y, zc], [cd, y, zc], [cd, y, zm], [cd, drn, zm]]; return from === "s" ? p : p.reverse(); };
    return { s: [cs, src] as V2, d: [cd, drn] as V2, g: [u, bar] as V2, left: u0, right: u0 + f.long, gl: u0 + SD, gr: u0 + f.long - SD, through, cols };
  }
  /** The ground under it all: wells, the oxide between the transistors, and the glass over them. */
  ground(w: number, h: number, wells: [d0: number, d1: number][], high: number = Z.m1[1] + 0.07) {
    const base: number[] = [], put = (kind: Parameters<typeof kindOf>[0], u0: number, d0: number, z0: number, u1: number, d1: number, z1: number) => base.push(u0, d0, z0, u1, d1, z1, kindOf(kind)), deep = SURFACE - 0.62;
    put("si", 0, 0, FLOOR, w, h, deep); let at = 0; for (const [a, b] of [...wells, [h, h] as [number, number]]) { if (a > at) put("pwell", 0, at, deep, w, a, SURFACE - 0.2); if (b > a) put("nwell", 0, a, deep, w, b, SURFACE - 0.2); at = b; }
    // the oxide fills what the active areas leave free, cut into strips at their edges
    const ds = [...new Set([0, h, ...this.spots.filter((s) => s.kind !== "r").flatMap((s) => [s.box[1], s.box[3]])])].sort((a, b) => a - b); for (let i = 1; i < ds.length; i++) { const m = (ds[i] + ds[i - 1]) / 2, here = this.spots.filter((s) => s.kind !== "r" && s.box[1] < m && s.box[3] > m).sort((a, b) => a.box[0] - b.box[0]); let u = 0; for (const s of here) { if (s.box[0] > u) put("field", u, ds[i - 1], SURFACE - 0.2, s.box[0], ds[i], SURFACE); u = s.box[2]; } if (w > u) put("field", u, ds[i - 1], SURFACE - 0.2, w, ds[i], SURFACE); }
    put("glass", 0, 0, SURFACE, w, h, high + 0.2); this.out = [...base, ...this.out];
  }
  done(w: number, h: number): Silicon {
    const k = MOST / Math.max(w, h * 1.12), n = this.out.length / 7, blocks = new Float32Array(n * 9), big = (p: V3): V3 => [p[0] * k, p[1] * k, p[2]];
    for (let i = 0; i < n; i++) { const o = this.out; for (let j = 0; j < 7; j++) blocks[i * 9 + j] = o[i * 7 + j] * (j === 0 || j === 1 || j === 3 || j === 4 ? k : 1); blocks[i * 9 + 7] = 0; blocks[i * 9 + 8] = 99; }
    return { blocks, w: w * k, h: h * k, k, spots: this.spots.map((s) => ({ ...s, box: s.box.map((v) => v * k) as Spot["box"] })), ways: this.ways.map((x) => ({ ...x, pts: x.pts.map(big) })), traces: this.traces.map((x) => ({ ...x, pts: x.pts.map(big) })), ends: this.ends.map((e) => ({ ...e, at: big(e.at) })), pins: this.pins.map((x) => ({ ...x, at: big(x.at) })) };
  }
}
const up3 = (p: V2, z: number = M1): V3 => [p[0], p[1], z];

/** Two transistors that share a gate: the left one is told its current, and the right one copies it. */
export function mirrorSilicon(a: Fet, b: Fet): Silicon {
  const s = new Sheet(), A = plan(a), B = plan(b), col = Math.max(A.long, B.long), uA = EDGE + 0.9 + col / 2, uB = uA + col + 1.5, w = uB + col / 2 + EDGE + 0.4, d = EDGE + 0.3 + GAP, deep = Math.max(A.wf, B.wf), h = d + deep + GAP + 1.5;
  const p = s.fet(A, uA, d, true), q = s.fet(B, uB, d, true), rail = d - GAP, side = p.left - 0.62;
  s.rail("rail", rail, w); s.box("poly", p.gl, p.g[1] - BAR / 2, SURFACE + 0.014, q.gr, p.g[1] + BAR / 2, Z.poly);
  // the left one's drain also feeds both gates
  s.box("poly", side - 0.17, p.g[1] - BAR / 2, SURFACE + 0.014, p.gl, p.g[1] + BAR / 2, Z.poly); s.pick(side, p.g[1]); s.wire([side, p.g[1]], [side, p.d[1]], STRAP); s.wire([side, p.d[1]], [p.d[0], p.d[1]]);
  const back = h - 0.35; s.wire(p.d, [p.d[0], back]); s.wire(q.d, [q.d[0], back]);
  s.ways.push({ key: "in", of: "M1", pts: [up3([p.d[0], back]), ...p.through("d"), up3([p.s[0], rail])] }, { key: "out", of: "M2", pts: [up3([q.d[0], back]), ...q.through("d"), up3([q.s[0], rail])] });
  s.traces.push({ net: "g", pts: [up3(p.d), up3([side, p.d[1]]), up3([side, p.g[1]]), up3([q.gr, p.g[1]], Z.poly)] }); s.ends.push({ name: "10 µA in", at: up3([p.d[0], back]) }, { name: "copy out", at: up3([q.d[0], back]) }, { name: "ground", at: up3([w - 0.7, rail]) }); s.ground(w, h, []); return s.done(w, h);
}

/** Five inverters in a ring. */
export function ringSilicon(n: Fet, p: Fet, stages = 5): Silicon {
  const s = new Sheet(), N = plan(n), P = plan(p), col = Math.max(N.long, P.long), pitch = col + 1.55, d0 = EDGE + 0.3 + GAP, dx = d0 + N.wf + GAP, dp = dx + GAP, h = dp + P.wf + GAP + EDGE + 0.3, w = 2 * EDGE + stages * pitch + 0.3, first = EDGE + 0.95 + col / 2; const at: { left: number; out: V2 }[] = [];
  for (let i = 0; i < stages; i++) {
    const u = first + i * pitch, a = s.fet({ ...N, id: `${n.id}${i + 1}` }, u, d0, true, true), b = s.fet({ ...P, id: `${p.id}${i + 1}` }, u, dp, false, true), link = Math.min(a.left, b.left) - 0.42;
    s.box("poly", link - 0.15, a.g[1] - BAR / 2, SURFACE + 0.014, link + 0.15, b.g[1] + BAR / 2, Z.poly); s.box("poly", link, a.g[1] - BAR / 2, SURFACE + 0.014, a.gl, a.g[1] + BAR / 2, Z.poly); s.box("poly", link, b.g[1] - BAR / 2, SURFACE + 0.014, b.gl, b.g[1] + BAR / 2, Z.poly); s.pick(link, dx); s.wire([a.d[0], dx], [b.d[0], dx]); at.push({ left: link, out: a.d });
    s.ways.push({ key: `p${i}`, net: `n${(i + 1) % stages}`, up: true, pts: [up3([b.s[0], h - EDGE - 0.3]), ...b.through("s")] }, { key: `n${i}`, net: `n${(i + 1) % stages}`, pts: [...a.through("d"), up3([a.s[0], EDGE + 0.3])] });
  }
  at.forEach((x, i) => { const to = at[(i + 1) % stages]; if (i < stages - 1) { s.wire([x.out[0], dx], [to.left, dx]); s.traces.push({ net: `n${i + 1}`, pts: [up3([x.out[0], dx]), up3([to.left, dx])] }); } else { const e = x.out[0] + col / 2 + 0.55; s.wire([x.out[0], dx], [e, dx]); s.via(e, dx); s.wire([e, dx], [to.left, dx], BUS, "m2"); s.via(to.left, dx); s.wire([to.left - 0.05, dx], [to.left + 0.05, dx]); s.traces.push({ net: "n0", pts: [up3([x.out[0], dx]), up3([e, dx]), up3([e, dx], M2), up3([to.left, dx], M2)] }); } });
  s.rail("rail", EDGE + 0.3, w); s.rail("tin", h - EDGE - 0.3, w); s.ends.push({ name: "ground", at: up3([w - 0.7, EDGE + 0.3]) }, { name: "1.8 V", at: up3([w - 0.7, h - EDGE - 0.3]) }); s.ground(w, h, [[dx, h]], TOP); return s.done(w, h);
}

/** The amplifier: a pair of inputs, a mirror behind them and a tail in front. */
export function otaSilicon(f: { bias: Fet; tail: Fet; in1: Fet; in2: Fet; top1: Fet; top2: Fet }): Silicon {
  const s = new Sheet(), a = plan(f.bias), t = plan(f.tail), i1 = plan(f.in1), i2 = plan(f.in2), p1 = plan(f.top1), p2 = plan(f.top2), col = Math.max(a.long, t.long, i1.long, p1.long), uL = EDGE + 1.1 + col / 2, uR = uL + col + 1.7, w = uR + col / 2 + EDGE + 1.1;
  const rail = EDGE + 0.3, d5 = rail + GAP, dt = d5 + Math.max(a.wf, t.wf) + GAP + 0.85, d1 = dt + GAP, dx = d1 + i1.wf + GAP, d3 = dx + GAP, top = d3 + p1.wf + GAP, h = top + EDGE + 0.3;
  const A = s.fet(a, uL, d5, true), T = s.fet(t, uR, d5, true), I = s.fet(i1, uL, d1, true), J = s.fet(i2, uR, d1, true), P = s.fet(p1, uL, d3, false, true), Q = s.fet(p2, uR, d3, false, true);
  s.rail("rail", rail, w); s.rail("tin", top, w);
  // the bias: one transistor tells the tail how much
  const side = A.left - 0.62; s.box("poly", side - 0.17, A.g[1] - BAR / 2, SURFACE + 0.014, T.gr, A.g[1] + BAR / 2, Z.poly); s.pick(side, A.g[1]); s.wire([side, A.g[1]], [side, A.d[1]], STRAP); s.wire([0.35, A.d[1]], [A.d[0], A.d[1]]); s.wire(T.d, [T.d[0], dt]);
  // the pair's sources meet above the tail
  const meet = dt; s.wire([I.s[0], meet], [Math.max(J.s[0], T.d[0]), meet]);
  s.wire(I.d, [P.d[0], dx]); s.wire(J.d, [Q.d[0], dx]); const link = (uL + uR) / 2; s.wire([Math.min(I.d[0], P.d[0]), dx], [link, dx]); s.wire([link, dx], [link, P.g[1]], STRAP); s.pick(link, P.g[1]); s.box("poly", P.gl, P.g[1] - BAR / 2, SURFACE + 0.014, Q.gr, P.g[1] + BAR / 2, Z.poly);
  s.wire([Q.d[0], dx], [w - 0.35, dx]); s.box("poly", 0.9, I.g[1] - BAR / 2, SURFACE + 0.014, I.gl, I.g[1] + BAR / 2, Z.poly); s.pick(1.05, I.g[1]); s.wire([0.35, I.g[1]], [1.05, I.g[1]], STRAP); s.box("poly", J.gr, J.g[1] - BAR / 2, SURFACE + 0.014, w - 0.9, J.g[1] + BAR / 2, Z.poly); s.pick(w - 1.05, J.g[1]); s.wire([w - 1.05, J.g[1]], [w - 0.35, J.g[1]], STRAP);
  const tail: V3[] = [up3([T.d[0], meet]), ...T.through("d"), up3([T.s[0], rail])];
  s.ways.push({ key: "bias", of: "M6", pts: [up3([0.35, A.d[1]]), ...A.through("d"), up3([A.s[0], rail])] }, { key: "left", of: "M1", pts: [up3([P.s[0], top]), ...P.through("s"), up3([I.d[0], dx]), ...I.through("d"), up3([I.s[0], meet]), up3([T.d[0], meet])] }, { key: "right", of: "M2", pts: [up3([Q.s[0], top]), ...Q.through("s"), up3([J.d[0], dx]), ...J.through("d"), up3([T.d[0], meet])] }, { key: "tail", of: "M5", times: 2, pts: tail });
  s.traces.push({ net: "x", pts: [up3([I.d[0], dx]), up3([link, dx]), up3([link, P.g[1]]), up3([Q.gr, P.g[1]], Z.poly)] }, { net: "o", pts: [up3([Q.d[0], dx]), up3([w - 0.35, dx])] }, { net: "ip", pts: [up3([0.35, I.g[1]]), up3([1.05, I.g[1]]), up3([I.gr, I.g[1]], Z.poly)] });
  s.ends.push({ name: "in", at: up3([0.35, I.g[1]]) }, { name: "out", at: up3([w - 0.35, dx]) }, { name: "1.8 V", at: up3([w - 0.7, top]) }, { name: "ground", at: up3([w - 0.7, rail]) }, { name: "bias", at: up3([0.35, A.d[1]]) }); s.ground(w, h, [[dx + 0.12, h]]); return s.done(w, h);
}

/** Inverters side by side that listen to the same input, each with sizes of its own. */
export function converterSilicon(cells: [Fet, Fet][]): Silicon {
  const s = new Sheet(), all = cells.map(([a, b]) => [plan(a), plan(b)] as const), rail = EDGE + 0.3, dx = rail + 2 * GAP + Math.max(...all.map(([a]) => a.wf)), top = dx + 2 * GAP + Math.max(...all.map(([, b]) => b.wf)), h = top + EDGE + 0.3; let u = EDGE + 0.2, last = 0;
  all.forEach(([A, B], i) => {
    const long = Math.max(A.long, B.long), mid = u + 0.95 + long / 2, a = s.fet(A, mid, dx - GAP - A.wf, true, true), b = s.fet(B, mid, dx + GAP, false, true), link = mid - long / 2 - 0.5, o: V2 = [b.d[0], dx + 0.62], k = i + 1;
    s.poly(link - 0.15, a.g[1] - BAR / 2, link + 0.15, b.g[1] + BAR / 2); s.poly(link, a.g[1] - BAR / 2, a.gl, a.g[1] + BAR / 2); s.poly(link, b.g[1] - BAR / 2, b.gl, b.g[1] + BAR / 2); s.drop(link, dx); s.wire(a.s, [a.s[0], rail]); s.wire(b.s, [b.s[0], top]); s.wire([a.d[0], dx], [b.d[0], dx]); s.via(...o); s.wire(o, [o[0], h - 0.35], BUS, "m2");
    s.ways.push({ key: `p${k}`, net: `o${k}`, up: true, pts: [up3([b.s[0], top]), ...b.through("s")] }, { key: `n${k}`, net: `o${k}`, pts: [...a.through("d"), up3([a.s[0], rail])] }); s.traces.push({ net: `o${k}`, pts: [up3([a.d[0], dx]), up3([o[0], dx]), up3(o, M2), up3([o[0], h - 0.35], M2)] }); s.ends.push({ name: `out ${k}`, at: up3([o[0], h - 0.35], M2) }); last = link; u = mid + long / 2 + 0.55;
  });
  const w = u + EDGE + 0.2; s.wire([0.35, dx], [last, dx], BUS, "m2"); s.traces.push({ net: "i", pts: [up3([0.35, dx], M2), up3([last, dx], M2)] }); s.rail("rail", rail, w); s.rail("tin", top, w); s.ends.push({ name: "in", at: up3([0.35, dx], M2) }, { name: "ground", at: up3([w - 0.7, rail]) }, { name: "1.8 V", at: up3([w - 0.7, top]) }); s.ground(w, h, [[dx, h]], TOP); return s.done(w, h);
}

/** The comparator: a tail in front, the inputs above it, and two inverters that hold each other's gate. On either side one transistor that pulls the output up again between two decisions. */
export function comparatorSilicon(f: { tail: Fet; in1: Fet; in2: Fet; n1: Fet; n2: Fet; p1: Fet; p2: Fet; r1: Fet; r2: Fet }): Silicon {
  const s = new Sheet(), t = plan(f.tail), I = plan(f.in1), N = plan(f.n1), P = plan(f.p1), R = plan(f.r1), col = Math.max(I.long, N.long, P.long), out = EDGE + 1.4 + R.long / 2, uL = out + R.long / 2 + 1.7 + col / 2, uR = uL + col + 2.8, far = uR + col / 2 + 1.7 + R.long / 2, w = far + out, mid = (uL + uR) / 2, edge = 0.95;
  const rail = EDGE + 0.3, d9 = rail + GAP, dt = d9 + t.wf + GAP, d1 = dt + GAP, dm = d1 + I.wf + GAP, d3 = dm + GAP, dO = d3 + N.wf + GAP, d5 = dO + GAP, top = d5 + Math.max(P.wf, R.wf) + GAP, h = top + EDGE + 0.3, cross = dO + 0.62;
  const T = s.fet(t, mid, d9, true), A = s.fet(I, uL, d1, true), B = s.fet({ ...I, id: f.in2.id }, uR, d1, true), C = s.fet(N, uL, d3, true), D = s.fet({ ...N, id: f.n2.id }, uR, d3, true), E = s.fet(P, uL, d5, false), F = s.fet({ ...P, id: f.p2.id }, uR, d5, false), G = s.fet(R, out, d5, false), H = s.fet({ ...R, id: f.r2.id }, far, d5, false);
  s.rail("rail", rail, w); s.rail("tin", top, w); for (const x of [E, F, G, H]) s.wire(x.s, [x.s[0], top]);
  s.wire([Math.min(A.s[0], T.d[0]), dt], [Math.max(B.s[0], T.d[0]), dt]); s.wire(A.d, C.s); s.wire(B.d, D.s); s.wire(G.d, [Math.max(C.d[0], E.d[0]), dO]); s.wire([Math.min(D.d[0], F.d[0]), dO], H.d);
  // each side's two gates hang on the other side's output: one wire in the first metal, the other over it in the second
  const kL = uL + col / 2 + 0.62, kR = uR - col / 2 - 0.62; for (const [x, y, k] of [[C, E, kL], [D, F, kR]] as const) { const inner = k === kL; s.poly(k - 0.15, x.g[1] - BAR / 2, k + 0.15, y.g[1] + BAR / 2); s.poly(inner ? x.gr : k, x.g[1] - BAR / 2, inner ? k : x.gl, x.g[1] + BAR / 2); s.poly(inner ? y.gr : k, y.g[1] - BAR / 2, inner ? k : y.gl, y.g[1] + BAR / 2); }
  s.pick(kL, dO); s.wire([kL, dO], [Math.min(D.d[0], F.d[0]), dO]); s.via(E.d[0], cross); s.wire([E.d[0], cross], [kR, cross], BUS, "m2"); s.drop(kR, cross);
  // the inputs come in from the sides, and the clock runs around it all to the three gates it switches
  const pL = uL - col / 2 - 0.7, pR = uR + col / 2 + 0.7; s.poly(pL - 0.15, A.g[1] - BAR / 2, A.gl, A.g[1] + BAR / 2); s.pick(pL, A.g[1]); s.wire([0.35, A.g[1]], [pL, A.g[1]], STRAP); s.poly(B.gr, B.g[1] - BAR / 2, pR + 0.15, B.g[1] + BAR / 2); s.pick(pR, B.g[1]); s.wire([pR, B.g[1]], [w - 0.35, B.g[1]], STRAP);
  s.poly(edge - 0.15, T.g[1] - BAR / 2, w - edge + 0.15, T.g[1] + BAR / 2); for (const [x, g] of [[edge, G], [w - edge, H]] as const) { s.drop(x, T.g[1]); s.drop(x, g.g[1]); s.poly(Math.min(x, g.gl) - (x === edge ? 0.15 : 0), g.g[1] - BAR / 2, Math.max(x, g.gr) + (x === edge ? 0 : 0.15), g.g[1] + BAR / 2); s.wire([x, T.g[1]], [x, g.g[1]], BUS, "m2"); }
  const down: V3[] = [...T.through("d"), up3([T.s[0], rail])]; s.ways.push({ key: "p5", net: "on", up: true, pts: [up3([E.s[0], top]), ...E.through("s")] }, { key: "p6", net: "op", up: true, pts: [up3([F.s[0], top]), ...F.through("s")] }, { key: "n3", net: "on", pts: [...C.through("d"), ...A.through("d"), up3([A.s[0], dt]), up3([T.d[0], dt]), ...down] }, { key: "n4", net: "op", pts: [...D.through("d"), ...B.through("d"), up3([B.s[0], dt]), up3([T.d[0], dt]), ...down] });
  s.traces.push({ net: "on", pts: [up3(G.d), up3([E.d[0], dO]), up3([E.d[0], cross]), up3([E.d[0], cross], M2), up3([kR, cross], M2)] }, { net: "op", pts: [up3([kL, dO]), up3(H.d)] }, { net: "ck", pts: [up3([edge, G.g[1]], M2), up3([edge, T.g[1]], M2)] }, { net: "ck", pts: [up3([w - edge, H.g[1]], M2), up3([w - edge, T.g[1]], M2)] });
  s.ends.push({ name: "in +", at: up3([0.35, A.g[1]]) }, { name: "in −", at: up3([w - 0.35, B.g[1]]) }, { name: "clock", at: up3([edge, T.g[1]], M2) }, { name: "ground", at: up3([w - 0.7, rail]) }, { name: "1.8 V", at: up3([w - 0.7, top]) }); s.ground(w, h, [[dO + 0.12, h]], TOP); return s.done(w, h);
}

/** The voltage reference: three upper transistors that share a gate, three lower ones, and two resistors, which take more room than all of them. */
export function referenceSilicon(f: { n1: Fet; n2: Fet; n6: Fet; p3: Fet; p4: Fet; p5: Fet; r1: number; r2: number }): Silicon {
  const s = new Sheet(), a = plan(f.n1), b = plan(f.n2), c = plan(f.n6), P = plan(f.p3), side = 0.62, wide = (x: Placed) => Math.max(x.long, P.long), uA = EDGE + 1.1 + wide(a) / 2, uB = uA + wide(a) / 2 + 1.8 + wide(b) / 2, uC = uB + wide(b) / 2 + 1.8 + wide(c) / 2, cols = uC + wide(c) / 2 + 1.3;
  const rail = EDGE + 0.3, dn = rail + 2 * GAP + 0.35, src = dn - GAP, dx = dn + Math.max(Math.max(a.wf, c.wf) + 0.95, b.wf) + GAP, dp = dx + GAP, top = dp + P.wf + GAP, squares = (r: number) => ((r * 1e3) / SHEET) * STRIPE, L1 = squares(f.r1), L2 = squares(f.r2), run = Math.min(24, Math.max(3, Math.sqrt((L1 + L2) * COIL))), rows = (l: number) => 2 * Math.max(1, Math.round(l / run / 2)), r0 = cols + 1.5, n1 = rows(L1), n2 = rows(L2);
  const A = s.fet(a, uA, dn, true), B = s.fet(b, uB, dn, true), C = s.fet(c, uC, dn, true), D = s.fet(P, uA, dp, false), E = s.fet({ ...P, id: f.p4.id }, uB, dp, false), F = s.fet({ ...P, id: f.p5.id }, uC, dp, false), R1 = s.coil("R1", r0, src + 0.3, n1, L1 / n1), R2 = s.coil("R2", r0, Math.max(R1.back + 1.5, C.d[1] + 0.9), n2, L2 / n2), w = r0 + Math.max(L1 / n1, L2 / n2) + EDGE + 0.4, h = Math.max(top + EDGE + 0.3, R2.back + EDGE + 0.2);
  s.rail("rail", rail, w); s.box("tin", 0.35, top - 0.36, Z.m1[0] - 0.05, cols - 0.3, top + 0.36, Z.m1[1] + 0.07); for (const x of [A, C]) s.wire(x.s, [x.s[0], rail]); for (const [x, y] of [[A, D], [B, E]] as const) { s.wire(x.d, [x.d[0], dx]); s.wire([x.d[0], dx], [y.d[0], dx]); }
  // M1 and M4 are told their current: each one's gate hangs on its own drain, and the others listen
  const la = A.left - side, lb = Math.min(E.left, B.left) - side, lc = C.right + side; s.poly(la - 0.15, A.g[1] - BAR / 2, B.gr, A.g[1] + BAR / 2); s.pick(la, A.g[1]); s.wire([la, A.g[1]], [la, A.d[1]], STRAP); s.wire([la, A.d[1]], A.d); s.poly(D.gl, E.g[1] - BAR / 2, F.gr, E.g[1] + BAR / 2); s.pick(lb, E.g[1]); s.wire([lb, E.g[1]], [lb, dx], STRAP); s.wire([lb, dx], [B.d[0], dx]);
  s.poly(C.gl, C.g[1] - BAR / 2, lc + 0.15, C.g[1] + BAR / 2); s.pick(lc, C.g[1]); s.wire([lc, C.g[1]], [lc, C.d[1]], STRAP); s.wire(C.d, [lc, C.d[1]]);
  // through the resistors: M2's source to R1 and on to the ground; the output to R2 and on to M6
  const v1 = r0 - 0.95, v2 = r0 - 1.65, v3 = r0 - 0.35; s.pick(...R1.a); s.wire(R1.a, [R1.a[0], rail]); s.via(B.s[0], src); s.wire([B.s[0], src], [v1, src], BUS, "m2"); s.wire([v1, src], [v1, R1.b[1]], BUS, "m2"); s.wire([v1, R1.b[1]], R1.b, BUS, "m2"); s.drop(...R1.b);
  s.wire([lc, C.d[1]], [v3 - 1.1, C.d[1]]); s.wire([v3 - 1.1, C.d[1]], [v3 - 1.1, R2.a[1]]); s.wire([v3 - 1.1, R2.a[1]], R2.a); s.pick(...R2.a); s.via(F.d[0], dx); s.wire([F.d[0], dx], [v2 - 0.1, dx], BUS, "m2"); s.wire([v2 - 0.1, dx], [v2 - 0.1, R2.b[1]], BUS, "m2"); s.wire([v2 - 0.1, R2.b[1]], R2.b, BUS, "m2"); s.drop(...R2.b);
  const o: V3[] = [up3([F.d[0], dx], M2), up3([v2 - 0.1, dx], M2), up3([v2 - 0.1, R2.b[1]], M2), up3(R2.b, M2)], e: V3[] = [up3([B.s[0], src], M2), up3([v1, src], M2), up3([v1, R1.b[1]], M2), up3(R1.b, M2)], back2 = [...R2.pts].reverse(), back1 = [...R1.pts].reverse();
  s.ways.push({ key: "left", of: "M1", pts: [up3([D.s[0], top]), ...D.through("s"), up3([A.d[0], dx]), ...A.through("d"), up3([A.s[0], rail])] }, { key: "middle", of: "M2", pts: [up3([E.s[0], top]), ...E.through("s"), up3([B.d[0], dx]), ...B.through("d"), ...e, ...back1, up3([R1.a[0], rail])] }, { key: "right", of: "M5", pts: [up3([F.s[0], top]), ...F.through("s"), ...o, ...back2, up3([v3 - 1.1, R2.a[1]]), up3([v3 - 1.1, C.d[1]]), ...C.through("d"), up3([C.s[0], rail])] });
  s.traces.push({ net: "o", pts: o }, { net: "e", pts: e }); s.ends.push({ name: "out", at: o[1] }, { name: "ground", at: up3([w - 0.7, rail]) }, { name: "1.8 V", at: up3([0.7, top]) }); s.ground(w, h, [[dx + 0.12, h]], TOP); return s.done(w, h);
}

const n = (id: string, w: number, l: number, m = 1): Fet => ({ id, kind: "n", w, l, m }), p = (id: string, w: number, l: number): Fet => ({ id, kind: "p", w, l });
/** A circuit of lib/analog/circuits.ts with these sizes. */
export function siliconOf(circuit: string, k: Record<string, number>): Silicon {
  if (circuit === "mirror") return mirrorSilicon(n("M1", k.w, k.l), n("M2", k.w, k.l)); if (circuit === "clock") return ringSilicon(n("N", k.wn, k.l), p("P", k.wp, k.l));
  if (circuit === "converter") return converterSilicon([1, 2, 3].map((i) => [n(`N${i}`, k[`n${i}`], 0.15), p(`P${i}`, k[`p${i}`], 0.15)]));
  if (circuit === "comparator") return comparatorSilicon({ tail: n("M9", k.wt, 0.15), in1: n("M1", k.wi, 0.15), in2: n("M2", k.wi, 0.15), n1: n("M3", k.wn, 0.15), n2: n("M4", k.wn, 0.15), p1: p("M5", k.wp, 0.15), p2: p("M6", k.wp, 0.15), r1: p("M7", 0.84, 0.15), r2: p("M8", 0.84, 0.15) });
  if (circuit === "reference") return referenceSilicon({ n1: n("M1", 4, 1), n2: n("M2", k.w2, 1), n6: n("M6", 4, 1), p3: p("M3", 4, k.lp), p4: p("M4", 4, k.lp), p5: p("M5", 4, k.lp), r1: k.r1, r2: k.r2 });
  return otaSilicon({ in1: n("M1", k.w1, k.l1), in2: n("M2", k.w1, k.l1), top1: p("M3", k.w3, k.l3), top2: p("M4", k.w3, k.l3), tail: n("M5", k.w5, 1, 2), bias: n("M6", k.w5, 1) });
}
/** Where a transistor's first gate lies on its active area, as shares of its length. */
export const gateIn = (s: Spot): [number, number] => { const all = s.fingers * s.l + (s.fingers + 1) * SD; return [SD / all, (SD + s.l) / all]; };
