/**
 * lib/analog/circuits.ts — the circuits of /analog: what they're made of, which sizes one can choose, what's measured, and the goals. The page and the server (app/api/analog/check) work
 * them out in the same way, with the same simulator (lib/analog/engine.ts). Sizes are in µm. How they look as silicon is lib/analog/silicon.ts.
 */
import type { Curve, Get, Spice } from "./engine";

export type Sizes = Record<string, number>;
export interface Knob { key: string; /** What's sized: transistors and resistors, by their names in the drawing. */ of: string[]; what: "w" | "l" | "i" | "r"; lo: number; hi: number; start: number }
export interface Goal { key: string; name: string; unit: string; how: "<" | ">" | "~"; at: number; /** How far off is fine, for "~". */ by?: number; /** The ends of its scale. */ lo: number; hi: number; log?: boolean; digits: number }
/** What an engineer reads off a transistor at rest: its current, how far it's open, and how it answers. */
export interface Fet { id: number; vgs: number; vds: number; vth: number; vdsat: number; gm: number; gds: number }
export interface Result { values: Record<string, number>; x: Curve; y: Curve; /** The phase of an amplifier, in degrees. */ phase?: Curve; fets: Record<string, Fet>; /** Voltages at rest. */ volts: Record<string, number>; /** For a circuit that's never at rest: its voltages over time, or over what comes in, and the stretch that the page plays over and over, in `turn` ms. */ swing?: { t: Curve; v: Record<string, Curve>; from: number; period: number; turn: number } }
export interface Circuit { id: string; n: number; title: string; xp: number; say: string[]; hints: string[]; knobs: Knob[]; goals: Goal[]; net(k: Sizes): string[]; runs: string[]; read(get: Get, run: number, k: Sizes, soFar: Partial<Result>): Partial<Result> }

const SUPPLY = 1.8;
const fet = (name: string, d: string, g: string, s: string, b: string, kind: "n" | "p", w: number, l: number, m = 1) => { const a = +(w * 0.29).toPrecision(4), p = +(2 * (w + 0.29)).toPrecision(4); return `m${name} ${d} ${g} ${s} ${b} ${kind} w=${w}u l=${l}u ad=${a}p as=${a}p pd=${p}u ps=${p}u m=${m}`; };
const rest = (get: Get, names: string[]) => Object.fromEntries(names.map((n) => { const q = (x: string) => Math.abs(get.one(`@m${n}[${x}]`)); return [`M${n}`, { id: q("id"), vgs: q("vgs"), vds: q("vds"), vth: q("vth"), vdsat: q("vdsat"), gm: q("gm"), gds: q("gds") }]; }));
/** Where a curve passes a value, between its points. */
const cross = (x: ArrayLike<number>, y: ArrayLike<number>, v: number, up: boolean, from = 1) => { for (let i = from; i < y.length; i++) if (up ? y[i - 1] < v && y[i] >= v : y[i - 1] > v && y[i] <= v) return x[i - 1] + ((v - y[i - 1]) / (y[i] - y[i - 1])) * (x[i] - x[i - 1]); return NaN; };

/** Where the copy has to be right, in volts. */
export const REACH = [0.3, 1.6] as const; export const COPY = 10;
const STAGES = 5;
/** Where the converter's three inverters should tip, in volts. */
export const STEPS = [0.7, 0.85, 1] as const;
/** How far apart the comparator's inputs are, in volts, and when its clock tells it to decide (ns, halfway up the edge). */
const APART = 0.005; export const TICK = 0.515;
/** SkyWater's spread of the threshold voltage from one transistor to the next: mV for 1 µm², less for bigger ones. Two inputs are off by √2 as much. */
const SPREAD = 3.356 * Math.SQRT2;
/** A resistor of SkyWater's poly (res_high_po): ohms a square, how it changes with heat, and the width it's drawn with, in µm. */
export const SHEET = 317.3885, STRIPE = 0.35; const POLY = ".model poly r tc1=0.514e-3 tc2=0.122e-5 tnom=30";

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
      const start = t.findIndex((s) => s >= from), fall = cross(t, a, SUPPLY / 2, false, Math.max(1, start)); return { x, y: a, values: { mhz: 1e-6 / period, power: ((SUPPLY * q) / (to - from)) * 1e6, high: (100 * (fall - from)) / period, area }, fets: {}, volts: {}, swing: { t, v: Object.fromEntries(v.map((c, n) => [`n${n}`, c])), from, period, turn: 3600 } };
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
  {
    id: "converter", n: 4, title: "Turn a voltage into a number", xp: 40,
    say: ["A sensor gives a voltage, and a computer wants a number. This is the smallest converter there is: three inverters that listen to the same input. Each tips over at a voltage of its own, and counting those that have tipped gives a number from 0 to 3.", "Where an inverter tips depends on which of its two transistors is stronger. Make them tip at 0.70 V, 0.85 V and 1.00 V, each within 10 mV, and use less than 75 µW at the worst moment."],
    hints: ["The upper transistor pulls up, the lower one down. Make the lower one wider, and the inverter tips at a lower voltage.", "Between two steps, both transistors of an inverter let current through. Narrow ones waste less: leave the weaker one of each pair as narrow as it gets."],
    knobs: [1, 2, 3].flatMap((i): Knob[] => [{ key: `p${i}`, of: [`P${i}`], what: "w", lo: 0.42, hi: 20, start: 1 }, { key: `n${i}`, of: [`N${i}`], what: "w", lo: 0.42, hi: 20, start: 1 }]),
    goals: [...STEPS.map((at, i): Goal => ({ key: `at${i + 1}`, name: `Step ${i + 1}`, unit: "V", how: "~", at, by: 0.01, lo: 0.5, hi: 1.2, digits: 3 })), { key: "power", name: "Power at worst", unit: "µW", how: "<", at: 75, lo: 10, hi: 1000, log: true, digits: 0 }],
    net: (k) => ["vdd vdd 0 1.8", "vi i 0 0", ...[1, 2, 3].flatMap((i) => [fet(`n${i}`, `o${i}`, "i", "0", "0", "n", k[`n${i}`], 0.15), fet(`p${i}`, `o${i}`, "i", "vdd", "vdd", "p", k[`p${i}`], 0.15)])], runs: ["dc vi 0 1.8 0.005"],
    read(get, _, k) {
      const x = get("i"), o = [1, 2, 3].map((i) => get(`o${i}`)), y = x.map((_v, j) => o.reduce((a, v) => a + 1 - v[j] / SUPPLY, 0)), at = o.map((v) => cross(x, v, SUPPLY / 2, false)).map((v) => (Number.isNaN(v) ? 0 : v)); let power = 0; for (const i of get("vdd#branch")) power = Math.max(power, -i * SUPPLY * 1e6);
      return { x, y, fets: {}, volts: {}, swing: { t: x, v: { i: x, o1: o[0], o2: o[1], o3: o[2] }, from: 0.45, period: 0.8, turn: 6400 }, values: { at1: at[0], at2: at[1], at3: at[2], power, area: 0.15 * Object.values(k).reduce((a, v) => a + v, 0) } };
    },
  },
  {
    id: "comparator", n: 5, title: "Which one is higher?", xp: 60,
    say: ["Every memory, every radio and every converter asks this question millions of times a second. The two inputs here are only 5 mV apart. When the clock rises, both sides start to fall. The one with the higher input falls a little faster, and from then on M3 to M6 make a small lead bigger and bigger, until one side is at the top and the other at the bottom.", "Let it decide within 210 ps, with less than 100 fJ. And no two transistors come out of the factory quite alike: make the inputs so big that chance adds less than 5 mV."],
    hints: ["Chance shrinks with the area of M1 and M2. That's the only thing it cares about here.", "M3 and M4 make the lead bigger, but they also have to be charged. Wider isn't always faster: try both ways.", "M9 sets how much current there is for all of it. Every µm of width that gets charged and emptied costs energy at each decision."],
    knobs: [{ key: "wi", of: ["M1", "M2"], what: "w", lo: 0.42, hi: 40, start: 1 }, { key: "wn", of: ["M3", "M4"], what: "w", lo: 0.42, hi: 20, start: 1 }, { key: "wp", of: ["M5", "M6"], what: "w", lo: 0.42, hi: 20, start: 1 }, { key: "wt", of: ["M9"], what: "w", lo: 0.42, hi: 40, start: 1 }],
    goals: [{ key: "ps", name: "Decides in", unit: "ps", how: "<", at: 210, lo: 80, hi: 2000, log: true, digits: 0 }, { key: "fj", name: "Energy for a decision", unit: "fJ", how: "<", at: 100, lo: 20, hi: 1000, log: true, digits: 0 }, { key: "chance", name: "Chance adds", unit: "mV", how: "<", at: 5, lo: 1, hi: 30, log: true, digits: 1 }],
    net: ({ wi, wn, wp, wt }) => ["vdd vdd 0 1.8", `vip ip 0 ${0.9 + APART / 2}`, `vin in 0 ${0.9 - APART / 2}`, "vck ck 0 pulse(0 1.8 0.5n 30p 30p 2n 5n)", fet("9", "t", "ck", "0", "0", "n", wt, 0.15), fet("1", "x", "ip", "t", "0", "n", wi, 0.15), fet("2", "y", "in", "t", "0", "n", wi, 0.15), fet("3", "on", "op", "x", "0", "n", wn, 0.15), fet("4", "op", "on", "y", "0", "n", wn, 0.15), fet("5", "on", "op", "vdd", "vdd", "p", wp, 0.15), fet("6", "op", "on", "vdd", "vdd", "p", wp, 0.15), fet("7", "on", "ck", "vdd", "vdd", "p", 0.84, 0.15), fet("8", "op", "ck", "vdd", "vdd", "p", 0.84, 0.15), "con on 0 5f", "cop op 0 5f"], runs: ["tran 4p 5.5n"],
    read(get, _, { wi, wn, wp, wt }) {
      const t = get("time"), a = get("op"), b = get("on"), i = get("vdd#branch"), x = t.map((s) => s * 1e9 - TICK), y = a.map((v, k) => v - b[k]); let k = 1, q = 0; while (k < t.length && !(x[k] > 0 && y[k] > 0.9)) k++; const ps = k < t.length && x[k] < 2 ? (x[k - 1] + ((0.9 - y[k - 1]) / (y[k] - y[k - 1])) * (x[k] - x[k - 1])) * 1e3 : 9999;
      for (let j = 1; j < t.length; j++) if (t[j] > 0.4e-9 && t[j] < 5.4e-9) q -= ((i[j] + i[j - 1]) / 2) * (t[j] - t[j - 1]); return { x, y, fets: {}, volts: {}, swing: { t, v: { on: b, op: a, ck: get("ck") }, from: 0.46e-9, period: Math.min(1.9, Math.max(0.6, (ps * 2.4) / 1e3)) * 1e-9, turn: 4200 }, values: { ps, fj: q * SUPPLY * 1e15, chance: SPREAD / Math.sqrt(wi * 0.15), area: 0.15 * (2 * wi + 2 * wn + 2 * wp + wt + 1.68) } };
    },
  },
  {
    id: "reference", n: 6, title: "A voltage that heat can't move", xp: 75,
    say: ["A chip works in the snow, and next to a hot engine in summer. Transistors change with every degree, but somewhere on the chip there has to be one voltage that stays. The trick: the voltage across M6 falls when it gets warm, and the current that M1 and M2 make rises. Send that current through R2, add the two, and they cancel out.", "Find the sizes where they do. From −40 to 125 °C the output should move less than 1%, and less than 1.5% when the supply goes from 1.6 to 2.0 V. All that with less than 8 µW."],
    hints: ["If the curve falls to the right, there's too little of what rises: make R2 bigger. If it climbs, make it smaller.", "R1 and the width of M2 set the current for everything. More ohms in R1 mean less current, and then R2 needs more ohms too.", "The supply leaks through short transistors. Make M3, M4 and M5 longer."],
    knobs: [{ key: "w2", of: ["M2"], what: "w", lo: 5, hi: 60, start: 12 }, { key: "r1", of: ["R1"], what: "r", lo: 5, hi: 150, start: 20 }, { key: "r2", of: ["R2"], what: "r", lo: 5, hi: 600, start: 20 }, { key: "lp", of: ["M3", "M4", "M5"], what: "l", lo: 0.15, hi: 6, start: 0.15 }],
    goals: [{ key: "drift", name: "Moves with heat", unit: "%", how: "<", at: 1, lo: 0.3, hi: 40, log: true, digits: 2 }, { key: "line", name: "Moves with the supply", unit: "%", how: "<", at: 1.5, lo: 0.3, hi: 60, log: true, digits: 2 }, { key: "power", name: "Power", unit: "µW", how: "<", at: 8, lo: 1, hi: 200, log: true, digits: 1 }],
    // It has a second way to be at rest, with no current at all. A tiny leak keeps it out of there, as the start-up circuit does on a real chip.
    net: ({ w2, r1, r2, lp }) => ["vdd vdd 0 1.8", POLY, fet("1", "a", "a", "0", "0", "n", 4, 1), fet("2", "b", "a", "e", "0", "n", w2, 1), `r1 0 e poly r=${r1}k`, fet("3", "a", "b", "vdd", "vdd", "p", 4, lp), fet("4", "b", "b", "vdd", "vdd", "p", 4, lp), fet("5", "o", "b", "vdd", "vdd", "p", 4, lp), `r2 f o poly r=${r2}k`, fet("6", "f", "f", "0", "0", "n", 4, 1), "rs vdd a 200meg", ".nodeset v(a)=0.5 v(b)=1.1 v(o)=0.8"], runs: ["op", "dc vdd 1.6 2 0.05", "dc temp -40 125 5"],
    read(get, run, { w2, r1, r2, lp }, soFar): Partial<Result> {
      if (run === 0) return { fets: rest(get, ["1", "2", "3", "4", "5", "6"]), volts: Object.fromEntries(["a", "b", "e", "f", "o"].map((n) => [n, get.one(n)])), values: { power: -get.one("vdd#branch") * SUPPLY * 1e6 } };
      const v = get("o"), top = Math.max(...v), low = Math.min(...v); if (run === 1) return { values: { ...soFar.values, line: ((top - low) / v[4]) * 100 } };
      const mid = v[13]; return { x: get("temp-sweep"), y: v.map((u) => ((u - (top + low) / 2) / mid) * 100), values: { ...soFar.values, drift: ((top - low) / mid) * 100, area: 4 + w2 + 4 + 12 * lp + ((r1 + r2) * 1e3 * STRIPE * STRIPE) / SHEET } };
    },
  },
];
export const circuitById = (id: unknown) => CIRCUITS.find((c) => c.id === id);
export const startOf = (c: Circuit): Sizes => Object.fromEntries(c.knobs.map((k) => [k.key, k.start]));
/** Sizes as they can be drawn on a mask: within the knob's ends, in steps of 10 nm. Null if something's missing or isn't a number. */
export function sizesOf(c: Circuit, given: unknown): Sizes | null { if (typeof given !== "object" || !given) return null; const out: Sizes = {}; for (const k of c.knobs) { const v = (given as Record<string, unknown>)[k.key]; if (typeof v !== "number" || !Number.isFinite(v)) return null; out[k.key] = Math.round(Math.min(k.hi, Math.max(k.lo, v)) * 100) / 100; } return out; }
export const met = (g: Goal, v: number) => (g.how === "<" ? v < g.at : g.how === ">" ? v > g.at : Math.abs(v - g.at) <= g.by!);
export function measure(s: Spice, c: Circuit, k: Sizes): Result { let all: Partial<Result> = {}; s.solve(c.net(k), c.runs, (get, i) => { all = { ...all, ...c.read(get, i, k, all) }; }); return all as Result; }
