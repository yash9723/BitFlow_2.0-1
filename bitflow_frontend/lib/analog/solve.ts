/**
 * lib/analog/solve.ts — solve a gate from lib/analog/gates.ts: Kirchhoff's current law at each unknown node, by
 * Newton's method (a numerical Jacobian; there are at most two unknowns). DC gives the transfer curve; the transient
 * integrates C·dV/dt = ΣI with backward Euler for a ramped input. measure() turns both into the numbers the lab shows
 * and the challenges grade: switching threshold, noise margins, delays, edge times, energy per cycle, area.
 */
import { mosCurrent, type Tech } from "./mos";
import { buildGate, gateArea, inputCap, otherInput, type Circuit, type GateKind, type Node, type Sizes } from "./gates";

const GMIN = 1e-12;   // S to ground at every node, so an isolated stack node still has a defined voltage

type Volts = Partial<Record<Node, number>>;

/** Net current into each unknown node (A) for node voltages v. */
function kcl(c: Circuit, v: Volts, t: Tech): number[] {
  const into: Partial<Record<Node, number>> = {};
  for (const f of c.fets) {
    const { i } = mosCurrent(f.type, f.w, f.l, v[f.d]!, v[f.g]!, v[f.s]!, t);   // d → s
    into[f.d] = (into[f.d] ?? 0) - i;
    into[f.s] = (into[f.s] ?? 0) + i;
  }
  return c.unknowns.map((n) => (into[n] ?? 0) - GMIN * v[n]!);
}

/** Gaussian elimination with partial pivoting; null if singular. */
function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-30) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const k = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Solve f(x) = 0 for small systems: Newton with a finite-difference Jacobian and a capped step. */
function newton(f: (x: number[]) => number[], x0: number[], maxStep: number): { x: number[]; ok: boolean } {
  const x = [...x0], n = x.length;
  for (let it = 0; it < 200; it++) {
    const r = f(x);
    const J = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let j = 0; j < n; j++) {
      const h = 1e-7, xp = [...x]; xp[j] += h;
      const rp = f(xp);
      for (let i = 0; i < n; i++) J[i][j] = (rp[i] - r[i]) / h;
    }
    const dx = solveLinear(J, r.map((q) => -q));
    if (!dx) return { x, ok: false };
    let big = 0;
    for (let i = 0; i < n; i++) big = Math.max(big, Math.abs(dx[i]));
    const k = big > maxStep ? maxStep / big : 1;
    for (let i = 0; i < n; i++) x[i] += k * dx[i];
    if (big * k < 1e-9) return { x, ok: true };
  }
  return { x, ok: false };
}

const fixed = (t: Tech, a: number, b: number): Volts => ({ vdd: t.vdd, gnd: 0, a, b });
const withUnknowns = (c: Circuit, base: Volts, x: number[]): Volts => {
  const v = { ...base };
  c.unknowns.forEach((n, i) => { v[n] = x[i]; });
  return v;
};

/**
 * DC output for input a = vin, with the other input at its non-controlling value, or (both) driven with a too.
 * guess: the last solution, for sweeps.
 */
export function dcPoint(c: Circuit, t: Tech, vin: number, guess?: number[], both = false): { v: number[]; ok: boolean } {
  const base = fixed(t, vin, both ? vin : otherInput(c.kind, t));
  const r = newton((x) => kcl(c, withUnknowns(c, base, x), t), guess ?? c.unknowns.map(() => t.vdd / 2), 0.2 * t.vdd);
  return { v: r.x, ok: r.ok };
}

export interface Transfer { vin: number[]; vout: number[]; converged: boolean }
/** The voltage transfer curve: output against input a, from 0 to VDD. */
export function transfer(kind: GateKind, z: Sizes, t: Tech, points = 181, both = false): Transfer {
  const c = buildGate(kind, z, t, 0);
  const vin: number[] = [], vout: number[] = [];
  let guess: number[] | undefined = c.unknowns.map(() => t.vdd);
  let converged = true;
  for (let i = 0; i < points; i++) {
    const x = (t.vdd * i) / (points - 1);
    const r = dcPoint(c, t, x, guess, both);
    converged &&= r.ok;
    guess = r.v;
    vin.push(x); vout.push(r.v[0]);
  }
  return { vin, vout, converged };
}

/** Where the output equals the input (the switching threshold), by bisection on the DC solution. */
export function switchingThreshold(kind: GateKind, z: Sizes, t: Tech, both = false): number {
  const c = buildGate(kind, z, t, 0);
  let lo = 0, hi = t.vdd, guess: number[] | undefined;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2, r = dcPoint(c, t, mid, guess, both);
    guess = r.v;
    if (r.v[0] > mid) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface Wave { t: number[]; vin: number[]; vout: number[]; ivdd: number[] }
/**
 * The output while input a ramps up (rise time trPs) and, half way through, back down. Times in ps, currents in A.
 * The output starts settled high (input low).
 */
export function transient(kind: GateKind, z: Sizes, t: Tech, cloadFf: number, trPs = 20, halfPs?: number, steps = 2000): Wave {
  const c = buildGate(kind, z, t, cloadFf);
  // a half period long enough to settle: several times C·VDD / I_sat of the weaker side
  const isat = (k: number, w: number, vt: number) => (k / 2) * (w / z.l) * (t.vdd - vt) ** 2;
  const slow = ((c.cap.out ?? 0) * 1e-15 * t.vdd) / Math.min(isat(t.kn, z.wn, t.vtn), isat(t.kp, z.wp, t.vtp)) * (kind === "inv" ? 1 : 2);
  const half = halfPs ?? Math.max(5 * trPs, Math.ceil((6 * slow) / 1e-12) + 2 * trPs);
  const total = 2 * half, dt = (total / steps) * 1e-12;
  const ramp = (s: number) => Math.min(1, Math.max(0, s / trPs));
  const vinAt = (ps: number) => t.vdd * (ps < half ? ramp(ps - trPs) : 1 - ramp(ps - half - trPs));
  const caps = c.unknowns.map((n) => (c.cap[n] ?? 0) * 1e-15);
  let v = dcPoint(c, t, 0, c.unknowns.map(() => t.vdd)).v;   // settled with the input low
  const out: Wave = { t: [], vin: [], vout: [], ivdd: [] };
  for (let s = 0; s <= steps; s++) {
    const ps = (s * total) / steps, base = fixed(t, vinAt(ps), otherInput(kind, t));
    if (s > 0) {
      const prev = v;
      // backward Euler: C·(x − prev)/dt = I(x)
      v = newton((x) => kcl(c, withUnknowns(c, base, x), t).map((q, k) => q - (caps[k] * (x[k] - prev[k])) / dt), prev, 0.2 * t.vdd).x;
    }
    // current drawn from VDD: what flows out of the VDD rail through the transistors touching it
    const all = withUnknowns(c, base, v);
    let ivdd = 0;
    for (const f of c.fets) {
      if (f.s === "vdd") ivdd -= mosCurrent(f.type, f.w, f.l, all[f.d]!, all[f.g]!, all.vdd!, t).i;   // d → s is into VDD
      else if (f.d === "vdd") ivdd += mosCurrent(f.type, f.w, f.l, all.vdd!, all[f.g]!, all[f.s]!, t).i;
    }
    out.t.push(ps); out.vin.push(base.a!); out.vout.push(v[0]); out.ivdd.push(ivdd);
  }
  return out;
}

/** First time after `from` (ps) that the series crosses level, going up or down; null if it never does. */
export function crossing(ts: number[], ys: number[], level: number, dir: "up" | "down", from = -Infinity): number | null {
  for (let i = 1; i < ts.length; i++) {
    if (ts[i] < from) continue;
    const a = ys[i - 1], b = ys[i];
    if (dir === "up" ? a < level && b >= level : a > level && b <= level) return ts[i - 1] + ((level - a) / (b - a)) * (ts[i] - ts[i - 1]);
  }
  return null;
}

export interface Measures {
  vm: number; vil: number; vih: number; vol: number; voh: number; nml: number; nmh: number;
  tpHL: number; tpLH: number; tpd: number; tFall: number; tRise: number;   // ps
  energyFj: number; areaUm2: number; cinFf: number; coutFf: number;
}

/** Energy drawn from VDD over a wave (fJ). */
export function energy(w: Wave, t: Tech): number {
  let e = 0;
  for (let i = 1; i < w.t.length; i++) e += t.vdd * ((w.ivdd[i] + w.ivdd[i - 1]) / 2) * (w.t[i] - w.t[i - 1]) * 1e-12;
  return e * 1e15;
}

export function measure(kind: GateKind, z: Sizes, t: Tech, cloadFf: number, trPs = 20): Measures {
  const vtc = transfer(kind, z, t);
  // the unity-gain points: where the curve's slope passes −1, first on the way down and last
  const slope = vtc.vout.map((v, i) => (i === 0 ? 0 : (v - vtc.vout[i - 1]) / (vtc.vin[i] - vtc.vin[i - 1])));
  const steep = slope.map((s) => s <= -1);
  const iL = Math.max(1, steep.indexOf(true)), iH = Math.max(iL, steep.lastIndexOf(true));
  const vil = vtc.vin[iL - 1], vih = vtc.vin[iH], voh = vtc.vout[iL - 1], vol = vtc.vout[iH];
  const w = transient(kind, z, t, cloadFf, trPs);
  const half = w.t[w.t.length - 1] / 2, mid = t.vdd / 2;
  const inUp = crossing(w.t, w.vin, mid, "up")!, inDown = crossing(w.t, w.vin, mid, "down", half)!;
  const outDown = crossing(w.t, w.vout, mid, "down"), outUp = crossing(w.t, w.vout, mid, "up", half);
  const tpHL = outDown === null ? Infinity : outDown - inUp, tpLH = outUp === null ? Infinity : outUp - inDown;
  const edge = (dir: "up" | "down", from: number) => {
    const lo = 0.1 * t.vdd, hi = 0.9 * t.vdd;
    const a = crossing(w.t, w.vout, dir === "up" ? lo : hi, dir, from), b = crossing(w.t, w.vout, dir === "up" ? hi : lo, dir, from);
    return a === null || b === null ? Infinity : b - a;
  };
  const c = buildGate(kind, z, t, cloadFf);
  return {
    vm: switchingThreshold(kind, z, t), vil, vih, vol, voh, nml: vil - vol, nmh: voh - vih,
    tpHL, tpLH, tpd: (tpHL + tpLH) / 2, tFall: edge("down", 0), tRise: edge("up", half),
    energyFj: energy(w, t), areaUm2: gateArea(kind, z), cinFf: inputCap(z, t), coutFf: c.cap.out ?? 0,
  };
}
