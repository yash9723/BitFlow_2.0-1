/**
 * lib/catch/game.ts — Catch the AI (/catch): the rules. Pure (server and browser), and holds no answers: those stay on the server
 * (lib/catch/list.ts). An AI model was asked for a module, word for word as it's shown, and this is what it wrote. It builds, and it passes the
 * obvious test, but it's wrong. You set the inputs of up to MOST cycles, see what the AI's design does with them, and point at an output that isn't
 * what was asked for. The AI's design runs here, from its gates; whether you're right is worked out on the server, by a design that is right.
 *
 * Every run starts from a reset. An output is read in its cycle after the inputs have settled and before the clock's rising edge at the end of it.
 */
import type { Sim } from "@/lib/core/compile";

export const MOST = 24, TRIES = 5, XP = 40;
export type Port = [name: string, width: number];
export type Rows = number[][];                    // a row for each cycle, a value for each input
/** What everyone may see. */
export interface Catch { n: number; title: string; model: string; asked: string; clocked: boolean; inputs: Port[]; outputs: Port[]; /** What it was asked, and its answer, word for word. */ ask: string; code: string; /** The AI's design as gates (lib/sumo/robot.ts packNet). */ net: string; /** The obvious test, which it passes. */ test: Rows; /** The fewest cycles that show the mistake, as far as we know. */ par: number }
/** One output in one cycle, pointed at. */
export interface Claim { cycle: number; output: number }

export function play(sim: Sim, c: Pick<Catch, "clocked" | "inputs" | "outputs">, rows: Rows): number[][] {
  sim.reset();
  if (c.clocked) { sim.set.rst(1); for (const [name] of c.inputs) sim.set[name](0); for (let k = 0; k < 2; k++) { sim.settle(0); sim.clock(); } sim.set.rst(0); }
  return rows.map((row) => {
    c.inputs.forEach(([name], i) => sim.set[name](row[i])); sim.settle(0);
    const out = c.outputs.map(([name]) => sim.get[name]());
    if (c.clocked) sim.clock();
    return out;
  });
}

/** Rows somebody sent, or null. Values are cut to nothing: they have to fit. */
export function readRows(v: unknown, inputs: Port[]): Rows | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > MOST) return null;
  return v.every((r) => Array.isArray(r) && r.length === inputs.length && r.every((x, i) => Number.isInteger(x) && x >= 0 && x < 2 ** inputs[i][1])) ? (v as Rows) : null;
}
export const readClaim = (v: any, cycles: number, outputs: Port[]): Claim | null => (Number.isInteger(v?.cycle) && v.cycle >= 0 && v.cycle < cycles && Number.isInteger(v?.output) && v.output >= 0 && v.output < outputs.length ? { cycle: v.cycle, output: v.output } : null);
/** A signed number's other face, for people: 251 is −5 in 8 bits. */
export const signed = (v: number, width: number) => (v >= 2 ** (width - 1) ? v - 2 ** width : v);
