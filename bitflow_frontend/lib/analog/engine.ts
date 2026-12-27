/**
 * lib/analog/engine.ts — ngspice 44.2 behind a few calls, with SkyWater's transistors. The same for the page (lib/analog/worker.ts) and for our server, which checks answers with it
 * (app/api/analog/check). The program and the models are public/analog/*.bin, made by tools/spice. A netlist holds plain numbers only: .param and {formulas} were left out of the program.
 */
import start from "./spice.mjs";

export type Curve = Float64Array;
export interface Spice { /** Reads a circuit, runs what's asked, and hands over what's wanted. */ solve<T>(net: string[], runs: string[], read: (get: Get, run: number) => T): T[] }
export interface Get { (vector: string): Curve; /** Real and imaginary parts in turn. */ both(vector: string): Curve; /** The first value, for what has only one. */ one(vector: string): number }

/** Only the sizes a circuit needs: SkyWater's models are cut into 288 ranges of width and length, and reading them all takes most of the time. */
export function library(text: string): (net: string[]) => string {
  const E = 1e-6, all = text.split(/\n(?=\.model )/).slice(1).map((t) => { const n = (k: string) => Number(new RegExp(`${k}=(\\S+)`).exec(t)![1]) * 1e6; return { kind: t[7], t: t.trimEnd(), l0: n("lmin") - E, l1: n("lmax") + E, w0: n("wmin") - E, w1: n("wmax") + E }; });
  return (net) => { const out = new Set<string>(); for (const line of net) { const m = /^m\S+ \S+ \S+ \S+ \S+ ([np]) w=([\d.e+-]+)u l=([\d.e+-]+)u/.exec(line); if (m) for (const b of all) if (b.kind === m[1] && +m[2] >= b.w0 && +m[2] <= b.w1 && +m[3] >= b.l0 && +m[3] <= b.l1) out.add(b.t); } return [...out].join("\n"); };
}

export async function simulator(program: ArrayBuffer | Uint8Array, models: string): Promise<Spice> {
  const m = await start({ wasmBinary: program, print: () => {}, printErr: () => {} }), need = library(models), str = (f: string, s: string) => m.ccall(f, "number", ["string"], [s]);
  if (m.ccall("spice_start", "number", [], []) !== 0) throw new Error("The simulator didn't start");
  const said = () => { const t = m.ccall("spice_said", "string", [], []); m.ccall("spice_hush", null, [], []); return t; };
  const curve = (v: string, complex: boolean): Curve => {
    const n = str("spice_length", v); if (n < 1) throw new Error(`The simulator has no ${v}: ${said().slice(-300)}`); const p = str("spice_real", v), q = p ? 0 : str("spice_complex", v), at = (p || q) / 8;
    if (p) return complex ? Float64Array.from({ length: 2 * n }, (_, i) => (i % 2 ? 0 : m.HEAPF64[at + i / 2])) : m.HEAPF64.slice(at, at + n); return complex ? m.HEAPF64.slice(at, at + 2 * n) : Float64Array.from({ length: n }, (_, i) => m.HEAPF64[at + 2 * i]); };
  const get = Object.assign((v: string) => curve(v, false), { both: (v: string) => curve(v, true), one: (v: string) => curve(v, false)[0] }) as Get;
  return { solve(net, runs, read) {
    said(); if (str("spice_load", ["circuit", need(net), ...net, ".end"].join("\n")) !== 0) throw new Error(`The simulator can't read this circuit: ${said().slice(-300)}`);
    try { return runs.map((r, i) => { str("spice_do", r); return read(get, i); }); } finally { str("spice_do", "destroy all"); str("spice_do", "remcirc"); said(); if (m.ccall("spice_dead", "number", [], [])) throw new Error("The simulator has stopped"); }
  } };
}
