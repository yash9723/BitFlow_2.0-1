/**
 * lib/figures/dram.ts — the truth behind the Academy's DRAM cell figure: one capacitor behind one access transistor
 * on a bit line ten times its size. Charge is kept as a share of full (0 to 1, times VDD for volts), exactly as the
 * chapter's 2D refresh animation keeps it (dramLeak / dramRefresh in lib/academy/anim.ts): it leaks 4% every 4 ms,
 * a refresh comes every 64 ms, and a read decides 1 or 0 at half charge. The new part is how a read sees the cell at
 * all: opening the access transistor shares the cell's small charge with the big bit line, held at half, so the bit
 * line moves only a few millivolts, and a sense amplifier (ideal here: no offset) pushes it to a full 1 or 0, which
 * flows back into the cell through the still-open transistor. A read empties the cell, so it must write back.
 */
import { dramLeak, dramRefresh } from "@/lib/academy/anim";

export const VDD = 1.2;
/** Cell and bit-line capacitance, fF: the bit line is ten times the cell. */
export const CS_FF = 25, CBL_FF = 250;
/** The 2D animation's leak: 4% of what is left, every 4 ms. */
export const LEAK = 0.04, LEAK_MS = 4;
export const REFRESH_MS = 64;

/** The cell's charge after `ms` of leaking. */
export const leakOver = (q: number, ms: number) => dramLeak([q], 1 - (1 - LEAK) ** (ms / LEAK_MS))[0];
/** How long a full 1 lasts before it reads as 0 (charge below half). */
export const holdMs = (LEAK_MS * Math.log(0.5)) / Math.log(1 - LEAK);
/** Charge sharing: the cell and the bit line settle at one level, the capacitance-weighted mean of the two. */
export const shared = (cell: number, line: number) => (CS_FF * cell + CBL_FF * line) / (CS_FF + CBL_FF);
/** The sense amplifier's decision, the same rule as a refresh. */
export const sense = (line: number) => dramRefresh([line])[0];
/** A whole read from a cell at charge q: the bit line's swing in mV, and the bit it settles to. */
export function read(q: number) {
  const line = shared(q, 0.5);
  return { line, swingMv: (line - 0.5) * VDD * 1000, bit: sense(line) };
}
