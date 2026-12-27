/**
 * lib/fab/run.ts — a wafer from start to end: the chip laid out (lib/live/chip.ts, always the same way), dust on a wafer of them (lib/fab/wafer.ts), and every chip that got hurt
 * run through a test (lib/fab/dust.ts). Pure. The page has it done in lib/fab/worker.ts.
 */
import { layOut, type LiveChip } from "@/lib/live/chip";
import type { Mapped } from "@/lib/live/map";
import { dice } from "@/lib/live/grid";
import { harmOf, type Floor, type Speck, type Tester } from "./dust";
import { LARGE, SMALL, bake } from "./wafer";

/** A chip as the page hands it over: its cells and what they're wired to. */
export interface Design { name: string; cells: (string | number)[][]; ports: Mapped["ports"]; nets: number; clock: number | null }
export interface Picture { name: string; w: number; h: number; cells: number; /** For each metal: net, x0, y0, x1, y1 of every strip. */ metal: number[][]; /** Every contact between two metals: net, the lower metal (0 to 2), x, y. */ vias: number[]; /** The share of specks that hurt it. */ share: number }
/** What one speck did. `cycle`: the first wrong answer, or -1 if the test saw nothing. */
export interface Wound extends Speck { nets: number[]; cycle: number; why?: "clock" | "power" | "swings" }
export interface Chip { x: number; y: number; specks: number; wounds: Wound[] }
export interface Order { dust: number; area: number; clumps: number; cycles: number; seed: number }
export type Ask = { id: number; design: Design } | { id: number; order: Order };
export type Answer = { id: number; picture: Picture } | { id: number; chips: Chip[] } | { id: number; error: string };

/** How much of the dust does harm: every size, weighted by how common it is, in many places. */
export function shareOf(f: Floor): number {
  const roll = dice(77), span = Math.log(LARGE / SMALL); let bad = 0, all = 0;
  for (let i = 0; i < 36; i++) { const r = SMALL * Math.exp(((i + 0.5) / 36) * span), often = 1 / (r * r); for (let k = 0; k < 8; k++) for (let a = 0; a < 20; a++) for (let b = 0; b < 20; b++) { all += often; if (harmOf(f, { layer: k >> 1, kind: k & 1 ? "extra" : "missing", r, x: ((a + roll()) / 20) * f.w, y: ((b + roll()) / 20) * f.h })) bad += often; } }
  return bad / all;
}
export function chipOf(d: Design): LiveChip {
  return layOut({ cells: d.cells.map((c, i) => ({ kind: String(c[0]), drive: String(c[1]), nets: c.slice(2) as number[], name: `c${i}` })), ports: d.ports, nets: d.nets, clock: d.clock, top: d.name } as Mapped);
}
export function run(f: Floor, o: Order, test: Tester): Chip[] {
  const roll = dice(o.seed + 1);
  return bake(f, o).map((d) => ({ x: d.x, y: d.y, specks: d.specks, wounds: d.harms.map(({ speck, harm }) => ({ ...speck, nets: "joins" in harm ? harm.joins : harm.cuts.map((c) => c.net), ...test(harm, roll() < 0.5 ? 0 : 1) })) }));
}
