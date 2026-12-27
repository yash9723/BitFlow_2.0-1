/**
 * lib/analog/circuits.ts — the circuits of /analog: what they're made of, which sizes one can choose, what's measured, and the goals. The page and the server (app/api/analog/check) work
 * them out in the same way, with the same simulator (lib/analog/engine.ts). Sizes are in µm. How they look as silicon is lib/analog/silicon.ts.
 */
import type { Curve, Get, Spice } from "./engine";

export type Sizes = Record<string, number>;
export interface Knob { key: string; /** What's sized: transistors, by their names in the drawing. */ of: string[]; what: "w" | "l" | "i"; lo: number; hi: number; start: number }
export interface Goal { key: string; name: string; unit: string; how: "<" | ">" | "~"; at: number; /** How far off is fine, for "~". */ by?: number; /** The ends of its scale. */ lo: number; hi: number; log?: boolean; digits: number }
/** What an engineer reads off a transistor at rest: its current, how far it's open, and how it answers. */
export interface Fet { id: number; vgs: number; vds: number; vth: number; vdsat: number; gm: number; gds: number }
export interface Result { values: Record<string, number>; x: Curve; y: Curve; /** The phase of an amplifier, in degrees. */ phase?: Curve; fets: Record<string, Fet>; /** Voltages at rest, or a ring's over one turn. */ volts: Record<string, number>; swing?: { t: Curve; v: Curve[]; from: number; period: number } }
export interface Circuit { id: string; n: number; title: string; xp: number; say: string[]; hints: string[]; knobs: Knob[]; goals: Goal[]; net(k: Sizes): string[]; runs: string[]; read(get: Get, run: number, k: Sizes, soFar: Partial<Result>): Partial<Result> }

const SUPPLY = 1.8;
const fet = (name: string, d: string, g: string, s: string, b: string, kind: "n" | "p", w: number, l: number, m = 1) => { const a = +(w * 0.29).toPrecision(4), p = +(2 * (w + 0.29)).toPrecision(4); return `m${name} ${d} ${g} ${s} ${b} ${kind} w=${w}u l=${l}u ad=${a}p as=${a}p pd=${p}u ps=${p}u m=${m}`; };
const rest = (get: Get, names: string[]) => Object.fromEntries(names.map((n) => { const q = (x: string) => Math.abs(get.one(`@m${n}[${x}]`)); return [`M${n}`, { id: q("id"), vgs: q("vgs"), vds: q("vds"), vth: q("vth"), vdsat: q("vdsat"), gm: q("gm"), gds: q("gds") }]; }));
/** Where a curve passes a value, between its points. */
const cross = (x: ArrayLike<number>, y: ArrayLike<number>, v: number, up: boolean, from = 1) => { for (let i = from; i < y.length; i++) if (up ? y[i - 1] < v && y[i] >= v : y[i - 1] > v && y[i] <= v) return x[i - 1] + ((v - y[i - 1]) / (y[i] - y[i - 1])) * (x[i] - x[i - 1]); return NaN; };

/** Where the copy has to be right, in volts. */
export const REACH = [0.3, 1.6] as const; export const COPY = 10;
const STAGES = 5;

export const CIRCUITS: Circuit[] = [
  {
    id: "mirror", n: 1, title: "Copy a current", xp: 25,
    say: ["Every analog chip needs the same small current in many places. So one is made with care, and copied. The left transistor gets exactly 10 µA. The right one has the same shape and shares its gate, so it should let through the same.", "It doesn't, yet: the copy grows with the voltage at its output. Make it stay within 4% of 10 µA from 0.3 V to 1.6 V, with less than 30 µm² of silicon."],
    hints: ["A short transistor feels the voltage at its output. Make both longer, and the curve gets flatter.", "Too long and narrow, and it needs too much voltage before it copies at all: watch the left end of the curve. Then it has to be wider."],
    knobs: [{ key: "w", of: ["M1", "M2"], what: "w", lo: 0.42, hi: 20, start: 2 }, { key: "l", of: ["M1", "M2"], what: "l", lo: 0.15, hi: 8, start: 0.15 }],
    goals: [{ key: "error", name: "Worst error of the copy", unit: "%", how: "<", at: 4, lo: 1, hi: 100, log: true, digits: 1 }, { key: "area", name: "Silicon", unit: "µm²", how: "<", at: 30, lo: 0.3, hi: 100, log: true, digits: 1 }],
    net: ({ w, l }) => ["vdd vdd 0 1.8", `iref vdd g ${COPY}u`, fet("1", "g", "g", "0", "0", "n", w, l), fet("2", "o", "g", "0", "0", "n", w, l), "vo o 0 0.9"], runs: ["op", "dc vo 0 1.8 0.02"],
    read(get, run, { w, l }) {
      if (run === 0) return { fets: rest(get, ["1", "2"]), volts: { g: get.one("g"), o: 0.9 } };
      const x = get("o"), y = get("vo#branch").map((i) => -i * 1e6); let error = 0; for (let i = 0; i < x.length; i++) if (x[i] > REACH[0] - 1e-9 && x[i] < REACH[1] + 1e-9) error = Math.max(error, Math.abs(y[i] / COPY - 1) * 100); return { x, y, values: { error, area: 2 * w * l } };
    },
  },
  {
    id: "clock", n: 2, title: "Make a clock", xp: 35,
    say: ["Five inverters in a ring can never agree. When one goes up, the next goes down, and after five of them the first has to change its mind again. So the ring swings for ever, as fast as its transistors allow. Many chips make their clock this way.", "Tune it to 800 MHz, 16 more or less, with less than 110 µW. It should be high for half of the time, 2% more or less."],
    hints: ["Longer transistors let less through and have bigger gates to fill, so the ring slows down. Wider ones let more through, but the next gate gets bigger as well.", "Holes are slower than electrons: the upper transistors, which pull up, have to be wider than the lower ones for equal halves. Every µm of width costs power."],
    knobs: [{ key: "wp", of: ["P"], what: "w", lo: 0.42, hi: 16, start: 0.42 }, { key: "wn", of: ["N"], what: "w", lo: 0.42, hi: 8, start: 0.42 }, { key: "l", of: ["P", "N"], what: "l", lo: 0.15, hi: 1, start: 0.15 }],
    goals: [{ key: "mhz", name: "Clock", unit: "MHz", how: "~", at: 800, by: 16, lo: 100, hi: 3200, log: true, digits: 0 }, { key: "power", name: "Power", unit: "µW", how: "<", at: 110, lo: 20, hi: 2000, log: true, digits: 0 }, { key: "high", name: "High for", unit: "%", how: "~", at: 50, by: 2, lo: 40, hi: 60, digits: 1 }],
    net: ({ wn, wp, l }) => ["vdd vdd 0 1.8", ...Array.from({ length: STAGES }, (_, i) => { const a = `n${i}`, b = `n${(i + 1) % STAGES}`; return [fet(`n${i}`, b, a, "0", "0", "n", wn, l), fet(`p${i}`, b, a, "vdd", "vdd", "p", wp, l), `c${i} ${b} 0 5f`]; }).flat(), ".ic v(n0)=0"], runs: ["tran 10p 12n"],
    read(get, _, { wn, wp, l }) {
      const t = get("time"), v = Array.from({ length: STAGES }, (_, i) => get(`n${i}`)), i = get("vdd#branch"), a = v[0], ups: number[] = []; for (let k = 1; k < t.length; k++) if (a[k - 1] < SUPPLY / 2 && a[k] >= SUPPLY / 2) ups.push(t[k - 1] + ((SUPPLY / 2 - a[k - 1]) / (a[k] - a[k - 1])) * (t[k] - t[k - 1]));
      const x = t.map((s) => s * 1e9), area = STAGES * (wn + wp) * l; if (ups.length < 4) return { x, y: a, values: { mhz: 0, power: 0, high: 0, area }, fets: {}, volts: {} };
      const from = ups[1], to = ups[ups.length - 1], period = (to - from) / (ups.length - 2); let q = 0; for (let k = 1; k < t.length; k++) if (t[k - 1] >= from && t[k] <= to) q -= ((i[k] + i[k - 1]) / 2) * (t[k] - t[k - 1]);
      const start = t.findIndex((s) => s >= from), fall = cross(t, a, SUPPLY / 2, false, Math.max(1, start)); return { x, y: a, values: { mhz: 1e-6 / period, power: ((SUPPLY * q) / (to - from)) * 1e6, high: (100 * (fall - from)) / period, area }, fets: {}, volts: {}, swing: { t, v, from, period } };
    },
  },
  {
    id: "amplifier", n: 3, title: "Make it louder", xp: 60,
    say: ["A microphone or an antenna gives a few thousandths of a volt. This is the amplifier that nearly every course starts with. M1 and M2 share one current. When one input rises, it takes a bigger part, and M3 and M4 turn the difference into a big swing at the output.", "Make a signal at least 125 times bigger, which is 42 dB. It should still amplify at 20 MHz, stay stable with 60° to spare, and use less than 60 µW."],
    hints: ["Short transistors leak in the direction of the output, and that eats the gain. Make M1 and M3 longer.", "Wide input transistors answer more strongly to the same current. But every µm² also has to be charged and slows it down.", "Speed costs current: raise the bias step by step, and look at the power."],
    knobs: [{ key: "w1", of: ["M1", "M2"], what: "w", lo: 0.5, hi: 60, start: 2 }, { key: "l1", of: ["M1", "M2"], what: "l", lo: 0.15, hi: 4, start: 0.15 }, { key: "w3", of: ["M3", "M4"], what: "w", lo: 0.5, hi: 60, start: 2 }, { key: "l3", of: ["M3", "M4"], what: "l", lo: 0.15, hi: 4, start: 0.15 }, { key: "w5", of: ["M5", "M6"], what: "w", lo: 0.5, hi: 40, start: 2 }, { key: "ib", of: ["M6"], what: "i", lo: 1, hi: 40, start: 5 }],
    goals: [{ key: "gain", name: "Gain", unit: "dB", how: ">", at: 42, lo: 0, hi: 60, digits: 1 }, { key: "mhz", name: "Amplifies up to", unit: "MHz", how: ">", at: 20, lo: 1, hi: 400, log: true, digits: 1 }, { key: "margin", name: "Phase to spare", unit: "°", how: ">", at: 60, lo: 0, hi: 100, digits: 0 }, { key: "power", name: "Power", unit: "µW", how: "<", at: 60, lo: 5, hi: 250, log: true, digits: 1 }],
    // The output holds itself at the right level through a coil so large that no signal gets through it: so the gain shows as it is.
    net: ({ w1, l1, w3, l3, w5, ib }) => ["vdd vdd 0 1.8", "vcm ip 0 dc 0.9 ac 1", "lfb o im 1e6", "cfb im 0 1e6", `ib vdd bn ${ib}u`, fet("6", "bn", "bn", "0", "0", "n", w5, 1), fet("5", "t", "bn", "0", "0", "n", w5, 1, 2), fet("1", "x", "ip", "t", "0", "n", w1, l1), fet("2", "o", "im", "t", "0", "n", w1, l1), fet("3", "x", "x", "vdd", "vdd", "p", w3, l3), fet("4", "o", "x", "vdd", "vdd", "p", w3, l3), "cl o 0 1p"], runs: ["op", "ac dec 12 1k 10g"],
    read(get, run, { w1, l1, w3, l3, w5 }, soFar): Partial<Result> {
      if (run === 0) return { fets: rest(get, ["1", "2", "3", "4", "5", "6"]), volts: Object.fromEntries(["ip", "o", "x", "t", "bn"].map((n) => [n, get.one(n)])), values: { power: -get.one("vdd#branch") * SUPPLY * 1e6 } };
      const x = get("frequency").map(Math.log10), h = get.both("o"), y = new Float64Array(x.length), phase = new Float64Array(x.length); let turn = 0;
      for (let i = 0; i < x.length; i++) { const a = h[2 * i], b = h[2 * i + 1]; y[i] = 20 * Math.log10(Math.hypot(a, b)); let p = (Math.atan2(b, a) * 180) / Math.PI + turn; if (i) while (p - phase[i - 1] > 180) { p -= 360; turn -= 360; } if (i) while (p - phase[i - 1] < -180) { p += 360; turn += 360; } phase[i] = p; } const zero = phase[0] > 90 ? 180 : phase[0] < -90 ? -180 : 0; for (let i = 0; i < x.length; i++) phase[i] -= zero;
      const at = y[0] > 0 ? cross(x, y, 0, false) : NaN; let k = 1; while (k < x.length - 1 && x[k] < at) k++; const margin = Number.isNaN(at) ? 0 : 180 + phase[k - 1] + ((at - x[k - 1]) / (x[k] - x[k - 1])) * (phase[k] - phase[k - 1]);
      return { x, y, phase, values: { ...soFar.values, gain: y[0], mhz: Number.isNaN(at) ? 0 : 10 ** (at - 6), margin, area: 2 * w1 * l1 + 2 * w3 * l3 + 3 * w5 } };
    },
  },
];
export const circuitById = (id: unknown) => CIRCUITS.find((c) => c.id === id);
export const startOf = (c: Circuit): Sizes => Object.fromEntries(c.knobs.map((k) => [k.key, k.start]));
/** Sizes as they can be drawn on a mask: within the knob's ends, in steps of 10 nm. Null if something's missing or isn't a number. */
export function sizesOf(c: Circuit, given: unknown): Sizes | null { if (typeof given !== "object" || !given) return null; const out: Sizes = {}; for (const k of c.knobs) { const v = (given as Record<string, unknown>)[k.key]; if (typeof v !== "number" || !Number.isFinite(v)) return null; out[k.key] = Math.round(Math.min(k.hi, Math.max(k.lo, v)) * 100) / 100; } return out; }
export const met = (g: Goal, v: number) => (g.how === "<" ? v < g.at : g.how === ">" ? v > g.at : Math.abs(v - g.at) <= g.by!);
export function measure(s: Spice, c: Circuit, k: Sizes): Result { let all: Partial<Result> = {}; s.solve(c.net(k), c.runs, (get, i) => { all = { ...all, ...c.read(get, i, k, all) }; }); return all as Result; }
