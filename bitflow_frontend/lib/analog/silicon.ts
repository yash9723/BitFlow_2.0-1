/**
 * lib/analog/silicon.ts — the circuits of /analog as pieces of silicon: every transistor with its true width and length, folded into fingers as a layout designer would, and the wires
 * between them. Out come the blocks that lib/fab/scene.ts draws, where each transistor is (to pull at it), and the ways the current takes. Pure.
 * Widths and lengths are to scale; heights aren't, and the wires are only as wide as they need to be to look right.
 */
import { kindOf } from "@/lib/fab/scene";
import { FLOOR, SURFACE } from "@/lib/fab/grow";

type V2 = [number, number]; export type V3 = [number, number, number];
export interface Fet { id: string; kind: "n" | "p"; w: number; l: number; /** How many of it side by side. */ m?: number }
export interface Spot { id: string; kind: "n" | "p"; fingers: number; /** Its active area: u from, d from, u to, d to. */ box: [number, number, number, number]; }
export interface Way { /** Whose current it is. */ key: string; pts: V3[] }
/** A wire that carries a signal, for the light on it. */
export interface Trace { net: string; pts: V3[] }
export interface Silicon { blocks: Float32Array; w: number; h: number; /** Units of the picture per µm. */ k: number; spots: Spot[]; ways: Way[]; traces: Trace[]; ends: { name: string; at: V3 }[] }

/** Where light on a wire is drawn: just above it. */
const LIFT = 0.02;
const SD = 0.62, EXT = 0.2, BAR = 0.3, GAP = 1.0, BUS = 0.44, STRAP = 0.3, EDGE = 0.8, MOST = 13.2;      // µm: a source or drain, how far a gate sticks out, its bar, from the active area to the wire, and the size everything is drawn at
const Z = { poly: 0.52, m1: [0.98, 1.34], m2: [1.7, 2.12] } as const, TOP = 2.12, M1 = Z.m1[1] + LIFT, M2 = Z.m2[1] + LIFT;

/** As many fingers as keep it from getting far longer than wide. */
export const fingersOf = (w: number, l: number) => { let n = 1; while (w / n > 2.3 * (n * l + (n + 1) * SD) && w / (n + 1) >= 0.7) n++; return n; };
interface Placed extends Fet { nf: number; wf: number; long: number; }
const plan = (f: Fet): Placed => { const m = f.m ?? 1, nf = fingersOf(f.w, f.l) * m, wf = (f.w * m) / nf; return { ...f, nf, wf, long: nf * f.l + (nf + 1) * SD }; };

class Sheet {
  out: number[] = []; spots: Spot[] = []; ways: Way[] = []; traces: Trace[] = []; ends: Silicon["ends"] = [];
  box(kind: Parameters<typeof kindOf>[0], u0: number, d0: number, z0: number, u1: number, d1: number, z1: number) { this.out.push(u0, d0, z0, u1, d1, z1, kindOf(kind)); }
  /** A wire along u or along d, by its middle. */
  wire(a: V2, b: V2, wide = BUS, layer: "m1" | "m2" = "m1", kind: "metal" | "rail" = "metal") { const e = wide / 2; this.box(kind, Math.min(a[0], b[0]) - e, Math.min(a[1], b[1]) - e, Z[layer][0], Math.max(a[0], b[0]) + e, Math.max(a[1], b[1]) + e, Z[layer][1]); }
  /** The supply, which everything is hung on: a bit thicker than the wires that end in it. */
  rail(kind: "tin" | "rail", d: number, w: number) { this.box(kind, 0.35, d - 0.36, Z.m1[0] - 0.05, w - 0.35, d + 0.36, Z.m1[1] + 0.07); }
  via(u: number, d: number) { this.box("tungsten", u - 0.13, d - 0.13, Z.m1[1], u + 0.13, d + 0.13, Z.m2[0]); }
  /** From a gate's bar up to the wire. */
  pick(u: number, d: number) { this.box("tungsten", u - 0.12, d - 0.12, Z.poly, u + 0.12, d + 0.12, Z.m1[0]); }
  /**
   * A transistor around `u`, its active area starting at `d`. `up`: its drain is at the back, else at the front. The gate's bar is on the side of the source, or of the `near` drain.
   * Gives the places to connect to: the middle of the drain's wire, of the source's wire and of the bar.
   */
  fet(f: Placed, u: number, d: number, up: boolean, near = false) {
    const u0 = u - f.long / 2, d1 = d + f.wf, src = up ? d - GAP : d1 + GAP, drn = up ? d1 + GAP : d - GAP, back = up === near, bar = back ? d1 + EXT + BAR / 2 : d - EXT - BAR / 2, cols: number[][] = [[], []];
    this.box(f.kind === "n" ? "n+" : "p+", u0, d, SURFACE - 0.2, u0 + f.long, d1, SURFACE);
    for (let i = 0; i <= f.nf; i++) { const c = u0 + SD / 2 + i * (SD + f.l), s = i % 2 === 0; cols[s ? 0 : 1].push(c); const n = Math.max(1, Math.min(12, Math.floor((f.wf - 0.1) / 0.42))); for (let k = 0; k < n; k++) { const y = d + ((k + 0.5) / n) * f.wf; this.box("tungsten", c - 0.09, y - 0.09, SURFACE, c + 0.09, y + 0.09, Z.m1[0]); }
      this.wire([c, s ? src : drn], [c, s === up ? d1 - STRAP / 2 : d + STRAP / 2], STRAP); }
    for (let i = 0; i < f.nf; i++) { const g = u0 + SD + i * (SD + f.l), a = back ? d - EXT : bar, b = back ? bar : d1 + EXT; this.box(f.kind === "n" ? "pwell" : "nwell", g, d, SURFACE - 0.2, g + f.l, d1, SURFACE + 0.001); this.box("gate", g, d, SURFACE + 0.001, g + f.l, d1, SURFACE + 0.014); this.box("poly", g, a, SURFACE + 0.014, g + f.l, b, Z.poly); }
    this.box("poly", u0 + SD, bar - BAR / 2, SURFACE + 0.014, u0 + f.long - SD, bar + BAR / 2, Z.poly);
    for (const [c, y] of [[cols[0], src], [cols[1], drn]] as const) if (c.length > 1) this.wire([c[0], y], [c[c.length - 1], y]);
    this.spots.push({ id: f.id, kind: f.kind, fingers: f.nf, box: [u0, d, u0 + f.long, d1] });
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
    const ds = [...new Set([0, h, ...this.spots.flatMap((s) => [s.box[1], s.box[3]])])].sort((a, b) => a - b); for (let i = 1; i < ds.length; i++) { const m = (ds[i] + ds[i - 1]) / 2, here = this.spots.filter((s) => s.box[1] < m && s.box[3] > m).sort((a, b) => a.box[0] - b.box[0]); let u = 0; for (const s of here) { if (s.box[0] > u) put("field", u, ds[i - 1], SURFACE - 0.2, s.box[0], ds[i], SURFACE); u = s.box[2]; } if (w > u) put("field", u, ds[i - 1], SURFACE - 0.2, w, ds[i], SURFACE); }
    put("glass", 0, 0, SURFACE, w, h, high + 0.2); this.out = [...base, ...this.out];
  }
  done(w: number, h: number): Silicon {
    const k = MOST / Math.max(w, h * 1.12), n = this.out.length / 7, blocks = new Float32Array(n * 9), big = (p: V3): V3 => [p[0] * k, p[1] * k, p[2]];
    for (let i = 0; i < n; i++) { const o = this.out; for (let j = 0; j < 7; j++) blocks[i * 9 + j] = o[i * 7 + j] * (j === 0 || j === 1 || j === 3 || j === 4 ? k : 1); blocks[i * 9 + 7] = 0; blocks[i * 9 + 8] = 99; }
    return { blocks, w: w * k, h: h * k, k, spots: this.spots.map((s) => ({ ...s, box: s.box.map((v) => v * k) as Spot["box"] })), ways: this.ways.map((x) => ({ ...x, pts: x.pts.map(big) })), traces: this.traces.map((x) => ({ ...x, pts: x.pts.map(big) })), ends: this.ends.map((e) => ({ ...e, at: big(e.at) })) };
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
  s.ways.push({ key: "in", pts: [up3([p.d[0], back]), ...p.through("d"), up3([p.s[0], rail])] }, { key: "out", pts: [up3([q.d[0], back]), ...q.through("d"), up3([q.s[0], rail])] });
  s.traces.push({ net: "g", pts: [up3(p.d), up3([side, p.d[1]]), up3([side, p.g[1]]), up3([q.gr, p.g[1]], Z.poly)] }); s.ends.push({ name: "10 µA in", at: up3([p.d[0], back]) }, { name: "copy out", at: up3([q.d[0], back]) }, { name: "ground", at: up3([w - 0.7, rail]) }); s.ground(w, h, []); return s.done(w, h);
}

/** Five inverters in a ring. */
export function ringSilicon(n: Fet, p: Fet, stages = 5): Silicon {
  const s = new Sheet(), N = plan(n), P = plan(p), col = Math.max(N.long, P.long), pitch = col + 1.55, d0 = EDGE + 0.3 + GAP, dx = d0 + N.wf + GAP, dp = dx + GAP, h = dp + P.wf + GAP + EDGE + 0.3, w = 2 * EDGE + stages * pitch + 0.3, first = EDGE + 0.95 + col / 2; const at: { left: number; out: V2 }[] = [];
  for (let i = 0; i < stages; i++) {
    const u = first + i * pitch, a = s.fet({ ...N, id: `${n.id}${i + 1}` }, u, d0, true, true), b = s.fet({ ...P, id: `${p.id}${i + 1}` }, u, dp, false, true), link = Math.min(a.left, b.left) - 0.42;
    s.box("poly", link - 0.15, a.g[1] - BAR / 2, SURFACE + 0.014, link + 0.15, b.g[1] + BAR / 2, Z.poly); s.box("poly", link, a.g[1] - BAR / 2, SURFACE + 0.014, a.gl, a.g[1] + BAR / 2, Z.poly); s.box("poly", link, b.g[1] - BAR / 2, SURFACE + 0.014, b.gl, b.g[1] + BAR / 2, Z.poly); s.pick(link, dx); at.push({ left: link, out: a.d });
    s.ways.push({ key: `p${i}`, pts: [up3([b.s[0], h - EDGE - 0.3]), ...b.through("s")] }, { key: `n${i}`, pts: [...a.through("d"), up3([a.s[0], EDGE + 0.3])] });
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
  s.ways.push({ key: "bias", pts: [up3([0.35, A.d[1]]), ...A.through("d"), up3([A.s[0], rail])] }, { key: "left", pts: [up3([P.s[0], top]), ...P.through("s"), up3([I.d[0], dx]), ...I.through("d"), up3([I.s[0], meet]), up3([T.d[0], meet])] }, { key: "right", pts: [up3([Q.s[0], top]), ...Q.through("s"), up3([J.d[0], dx]), ...J.through("d"), up3([T.d[0], meet])] }, { key: "tail", pts: tail });
  s.traces.push({ net: "x", pts: [up3([I.d[0], dx]), up3([link, dx]), up3([link, P.g[1]]), up3([Q.gr, P.g[1]], Z.poly)] }, { net: "o", pts: [up3([Q.d[0], dx]), up3([w - 0.35, dx])] }, { net: "ip", pts: [up3([0.35, I.g[1]]), up3([1.05, I.g[1]]), up3([I.gr, I.g[1]], Z.poly)] });
  s.ends.push({ name: "in", at: up3([0.35, I.g[1]]) }, { name: "out", at: up3([w - 0.35, dx]) }, { name: "1.8 V", at: up3([w - 0.7, top]) }, { name: "ground", at: up3([w - 0.7, rail]) }, { name: "bias", at: up3([0.35, A.d[1]]) }); s.ground(w, h, [[dx + 0.12, h]]); return s.done(w, h);
}

const n = (id: string, w: number, l: number, m = 1): Fet => ({ id, kind: "n", w, l, m }), p = (id: string, w: number, l: number): Fet => ({ id, kind: "p", w, l });
/** A circuit of lib/analog/circuits.ts with these sizes. */
export function siliconOf(circuit: string, k: Record<string, number>): Silicon {
  if (circuit === "mirror") return mirrorSilicon(n("M1", k.w, k.l), n("M2", k.w, k.l)); if (circuit === "clock") return ringSilicon(n("N", k.wn, k.l), p("P", k.wp, k.l));
  return otaSilicon({ in1: n("M1", k.w1, k.l1), in2: n("M2", k.w1, k.l1), top1: p("M3", k.w3, k.l3), top2: p("M4", k.w3, k.l3), tail: n("M5", k.w5, 1, 2), bias: n("M6", k.w5, 1) });
}
/** Where a transistor's first gate lies on its active area, as shares of its length. */
export const gateIn = (s: Spot, l: number): [number, number] => { const all = s.fingers * l + (s.fingers + 1) * SD; return [SD / all, (SD + l) / all]; };
