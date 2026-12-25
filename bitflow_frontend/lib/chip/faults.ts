/**
 * lib/chip/faults.ts — is a finished tile the same circuit as its design, and would we notice if it weren't? Both run on the same
 * inputs and every output is compared (lib/chip/server.ts, before a tile goes on). To test the test, each output of each cell is
 * stuck at 0 and then at 1, as a flaw in a real chip would leave it, and the comparison has to notice. /chip/how lets you try it.
 * Pure (server and browser). Self-check: scripts/chip-faults.check.ts, which also holds the numbers on that page to what's true.
 */
import { CELLS, pinsOf, treeOf, type Tile } from "@/lib/chip/tile";
import { compile } from "@/lib/core/compile";
import type { BoardNetlist } from "@/lib/gate-sim";

/** Clock cycles a tile is compared over. */
export const CYCLES = 20_000;
/** The cell the film on /chip/how follows. Held at 1, a counter that should say 8 says 0. */
export const FILM = { cell: 18, value: 1 } as const;
/** What the comparison notices on BitFlow's 12 tiles and the counter of /chip/how. `clock`: the cells it never breaks, all in the clock tree. */
export const FACTS = { tiles: 13, clock: 73, faults: 4058, noticed: 4015, half: 9 };

/**
 * The inputs of every cycle, the same each time: `in`, and rst in bit 8. rst comes back at random in the first quarter, to see the
 * tile start from many places, and then stays off: with resets all the way through, a slow design (a prime finder) never gets far
 * enough for all of it to matter.
 */
export function inputs(cycles = CYCLES): Uint16Array {
  const given = new Uint16Array(cycles); let seed = 7;
  for (let i = 0; i < cycles; i++) { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; given[i] = (seed >> 8 & 255) | (i < 3 || (i < cycles / 4 && seed % 211 === 0) ? 256 : 0); }
  return given;
}
/** The output in every cycle, before its clock edge. */
export function outputs(net: BoardNetlist, given: Uint16Array): Uint8Array {
  const sim = compile(net), out = new Uint8Array(given.length);
  given.forEach((g, i) => { sim.set.rst(g >> 8); sim.set.in(g & 255); sim.settle(0); out[i] = sim.get.out(); sim.clock(); });
  return out;
}
/** The first cycle whose output isn't `want`, or null. The first two don't count: registers may hold anything until a reset has been clocked in. */
export function firstWrong(net: BoardNetlist, given: Uint16Array, want: Uint8Array): { cycle: number; got: number } | null {
  const sim = compile(net);
  for (let i = 0; i < given.length; i++) {
    sim.set.rst(given[i] >> 8); sim.set.in(given[i] & 255); sim.settle(0);
    const got = sim.get.out(); if (i > 1 && got !== want[i]) return { cycle: i, got };
    sim.clock();
  }
  return null;
}

export interface Fault { cell: number; net: number; value: 0 | 1 }
/** Every output that something reads, stuck at 0 and at 1. The clock tree isn't in it: the simulator runs registers on clk itself. */
export function faultsOf(tile: Tile): Fault[] {
  const clock = treeOf(tile, "clk").cells, read = new Set(tile.ports.out);
  tile.cells.forEach((c, i) => { if (!clock.has(i)) (c.slice(4, 4 + CELLS[c[0]].i.length) as number[]).forEach((n) => read.add(n)); });
  return tile.cells.flatMap((c, cell) => (clock.has(cell) ? [] : (c.slice(4 + CELLS[c[0]].i.length, 4 + pinsOf(c[0]).length) as number[]).filter((n) => n > 1 && read.has(n)).flatMap((net) => [{ cell, net, value: 0 as const }, { cell, net, value: 1 as const }])));
}
/** The gates of a tile (toNet) with one net held at a value. */
export const stuck = (net: BoardNetlist, f: Fault): BoardNetlist => ({ ...net, cells: net.cells.map((c) => (c.conn.Y?.[0] === f.net ? { type: "$_BUF_", conn: { A: [String(f.value) as "0" | "1"], Y: [f.net] } } : c)) });
