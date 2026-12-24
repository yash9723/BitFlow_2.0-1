/**
 * lib/chip/rules.ts — what may go on the Living Chip: the module's ports, the size limit, and where each tile sits.
 * Pure (server and browser): the page says no before a layout is spent on it, and the server says it again.
 */
import { compile } from "@/lib/core/compile";
import type { BoardNetlist } from "@/lib/gate-sim";
import { PORTS } from "@/lib/chip/tile";
import { FF_WEIGHT, startProblem } from "@/lib/sumo/robot";

export const TOP = "tile", MAX_CODE_CHARS = 20_000, MAX_NAME = 24;
/** Gates, with 6 for a flip-flop. Pure logic is the worst case: 967 gates of it (layout/tiles/dense.v) filled 85% of a tile, so 800 leave room. */
export const MAX_WEIGHT = 800;
/** 50 MHz: easy for anything this small, so a tile is judged on fitting, not on speed. */
export const PERIOD_NS = 20;

export const STARTER = `// Your tile: a clock, a reset, 8 inputs and 8 outputs.
// Up to ${MAX_WEIGHT.toLocaleString("en")} gates. A flip-flop counts as ${FF_WEIGHT}.
module tile (
  input clk, rst,
  input [7:0] in,
  output reg [7:0] out
);
  // A counter that steps by what you put on the inputs.
  always @(posedge clk)
    if (rst) out <= 0;
    else     out <= out + in + 1;
endmodule
`;

export const nameProblem = (name: string) => (/^[A-Za-z0-9](?:[A-Za-z0-9 .'+-]{0,22}[A-Za-z0-9.'+])?$/.test(name) ? null : `A name has 1 to ${MAX_NAME} letters, numbers and spaces.`);

/** Why code can't become a tile as it stands, or null. Before synthesis. */
export function codeProblem(code: string): string | null {
  if (!code.trim()) return "There's no design to add.";
  if (code.length > MAX_CODE_CHARS) return `The code is over ${MAX_CODE_CHARS / 1000} KB.`;
  const bare = code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, " ");
  if (!new RegExp(`\\bmodule\\s+${TOP}\\b`).test(bare)) return `The design needs a module called ${TOP}.`;
  if (/\$readmem/.test(bare)) return "$readmem isn't allowed: a tile carries no files.";
  return startProblem(code);
}

export type Checked = { ok: true; gates: number; ffs: number; weight: number } | { ok: false; error: string };
/** The same for its gates (lib/synth "gates"). */
export function checkTile(net: BoardNetlist): Checked {
  const no = (error: string): Checked => ({ ok: false, error }), want = Object.entries(PORTS);
  for (const [name, p] of want) {
    const got = net.ports[name];
    if (!got) return no(`The module needs ${p.direction === "input" ? "an input" : "an output"} called ${name}${p.width > 1 ? `, ${p.width} bits wide` : ""}.`);
    if (got.direction !== p.direction || got.bits.length !== p.width) return no(`${name} must be ${p.direction === "input" ? "an input" : "an output"} of ${p.width} bit${p.width > 1 ? "s" : ""}.`);
  }
  const extra = Object.keys(net.ports).find((n) => !PORTS[n]);
  if (extra) return no(`A tile has only clk, rst, in and out. Take away ${extra}.`);
  if (net.cells.some((c) => /LATCH|_SR_/.test(c.type))) return no("This design holds a value without a clock (a latch). Give every output a value in every case, or use always @(posedge clk).");
  if (net.cells.some((c) => c.type.startsWith("$_DFFSR"))) return no("A register can be set or cleared by rst, not both.");
  const rst = net.ports.rst.bits[0];
  if (net.cells.some((c) => c.type.startsWith("$_DFF_") && c.conn.R && c.conn.R[0] !== rst)) return no("Only rst can set or clear registers without waiting for the clock.");
  let sim; try { sim = compile(net); } catch (e) { return no(e instanceof Error ? e.message : "This design can't run on the chip."); }
  if (sim.slow) return no("Every register must run on the rising edge of clk, and clk can't be used for anything else.");
  const weight = sim.gates + FF_WEIGHT * sim.ffs;
  if (!weight) return no("There's nothing in this design to lay out.");
  if (weight > MAX_WEIGHT) return no(`This design weighs ${weight.toLocaleString("en")} gates and a tile holds ${MAX_WEIGHT.toLocaleString("en")}. A flip-flop counts as ${FF_WEIGHT}.`);
  return { ok: true, gates: sim.gates, ffs: sim.ffs, weight };
}

/** What a tile's layout is started for, kept while its owner waits for a turn, so waiting doesn't synthesise it again and again. */
export const CHECKED_MS = 60 * 60_000;

/** Slot 0 is the middle of the chip; the rest wind around it, so the chip grows evenly. */
export function spot(slot: number): { col: number; row: number } {
  let col = 0, row = 0, dx = 1, dy = 0, run = 1, left = 1, turns = 0;
  for (let i = 0; i < slot; i++) {
    col += dx; row += dy;
    if (--left === 0) { [dx, dy] = [-dy, dx]; if (++turns % 2 === 0) run++; left = run; }
  }
  return { col, row };
}
