/** scripts/wave-solver.ts — two opponents for Wave of the Day's puzzles: one that finds the cheapest line there is, and one that doesn't think. */
import { CYCLES, type Puzzle } from "../lib/wave/game";

const ALL = 0xffff;
export const bits = (v: readonly number[]) => v.reduce((n, b, i) => n | (b << i), 0);
/**
 * The fewest gates that make `target` out of one-bit signals, by working out every wave there is, cheapest first. A wave is 16
 * bits, one a cycle; `care` marks the cycles that count. Prices as in lib/wave/game.ts: ~ & | ^ == cost 1, ?: costs 3.
 */
export function cheapest(signals: readonly number[], target: number, care = ALL, most = 9): number | null {
  const cost = new Map<number, number>(), at: number[][] = [[]], add = (v: number, c: number) => { v &= care; if (!cost.has(v)) { cost.set(v, c); (at[c] ??= []).push(v); } };
  for (const s of [0, ALL, ...signals]) add(s, 0);
  for (let c = 1; !cost.has(target & care) && c <= most; c++) {
    at[c] ??= [];
    for (const x of at[c - 1]) add(~x, c);
    for (let i = 0; i <= c - 1 - i; i++) for (const x of at[i]) for (const y of at[c - 1 - i]) { add(x & y, c); add(x | y, c); add(x ^ y, c); add(~(x ^ y), c); }
    for (let i = 0; i <= c - 3; i++) for (let j = 0; i + j <= c - 3; j++) for (const s of at[i]) for (const x of at[j]) for (const y of at[c - 3 - i - j]) add((s & x) | (~s & y), c);
  }
  return cost.get(target & care) ?? null;
}

/** Someone who only fills in a truth table from what's been shown, with `rest` for cases not seen yet: how many tries they need. */
export function blind(p: Puzzle, y: readonly number[], rest: number): number {
  const off = p.kind === "reg" ? 1 : 0, at = (t: number) => p.inputs.map((i) => i.wave[t]).join() + (off ? `|${y[t]}` : ""), know = new Map<string, number>();
  for (let t = 0; t + off < p.shown.length; t++) know.set(at(t), y[t + off]);
  for (let tries = 1; ; tries++) {
    let miss = -1;
    for (let t = 0; t + off < CYCLES && miss < 0; t++) if ((know.get(at(t)) ?? rest) !== y[t + off]) miss = t;
    if (miss < 0) return tries;
    know.set(at(miss), y[miss + off]);
  }
}
