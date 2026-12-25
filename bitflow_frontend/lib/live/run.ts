/**
 * lib/live/run.ts — a live chip running on its own cells, with whatever ports its design has. lib/chip/run.ts does this for the Living Chip's
 * tiles, which all have the same ports; both use the same simulator (lib/core/compile.ts).
 */
import { CELLS, toNet } from "@/lib/chip/tile";
import { compile } from "@/lib/core/compile";
import type { Shown } from "./worker";

export interface LivePort { name: string; bits: number; /** Looks like a reset, and is on when it's 0. */ reset: null | "high" | "low" }
export interface LiveRun {
  inputs: LivePort[]; outputs: LivePort[]; /** Has registers, so a clock. */ clocked: boolean;
  set(name: string, value: number): void; get(name: string): number;
  /** One clock tick, or only new inputs if there's no clock. */ step(): void; /** New inputs and no tick: only plain logic can change. */ look(): void;
  /** Calls back with every cell whose output changed since the last call. */ changed(each: (cell: number) => void): void;
}
const RESET = /^i?_?(a?rst|a?reset|areset|clear|clr)(_?[a-z]*)$/i;

export function runLive(chip: Shown): LiveRun {
  const { tile, io } = chip, net = toNet(tile, io), n = tile.cells.length, words = Math.ceil(n / 32), clock = tile.ports.clk[0];
  // one wire per cell, its first output, read 32 at a time
  const bits = tile.cells.map(([kind, , , , ...nets]) => nets[CELLS[kind].i.length] ?? 0);
  for (let w = 0; w < words; w++) net.ports[`$${w}`] = { direction: "output", bits: bits.slice(w * 32, w * 32 + 32).map((b) => (b < 2 ? (String(b) as "0" | "1") : b)) };
  const sim = compile(net), read = Array.from({ length: words }, (_, w) => sim.get[`$${w}`]), last = new Uint32Array(words), clocked = tile.cells.some((c) => CELLS[c[0]].ff);
  const port = ([name, p]: [string, { bits: number[] }]): LivePort => ({ name, bits: p.bits.length, reset: p.bits.length === 1 && RESET.test(name) ? (/_?(n|b|ni)$/i.test(name.replace(/^i?_?(a?rst|a?reset|areset|clear|clr)/i, "")) ? "low" : "high") : null });
  const all = Object.entries(io), run: LiveRun = {
    clocked, inputs: all.filter(([, p]) => p.direction === "input" && !(clocked && p.bits[0] === clock)).map(port), outputs: all.filter(([, p]) => p.direction === "output").map(port),
    set: (name, value) => sim.set[name](value), get: (name) => sim.get[name](),
    step() { sim.settle(0); if (clocked) { sim.clock(); sim.settle(0); } },
    look() { sim.settle(0); },
    changed(each) { read.forEach((r, w) => { const now = r(); for (let d = (now ^ last[w]) >>> 0; d; d &= d - 1) each(w * 32 + 31 - Math.clz32(d & -d)); last[w] = now; }); },
  };
  // start from a reset, if there is one
  for (const p of run.inputs) if (p.reset) run.set(p.name, p.reset === "high" ? 1 : 0); run.step(); run.step();
  for (const p of run.inputs) if (p.reset) run.set(p.name, p.reset === "high" ? 0 : 1);
  return run;
}
