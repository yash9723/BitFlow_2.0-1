/**
 * scripts/analog-wires.ts — is a circuit of /analog drawn as it's simulated? What chip makers call LVS: every piece of metal, contact and gate in the drawing (lib/analog/silicon.ts) that
 * touches another belongs to the same wire, and so two ends share a wire in the drawing exactly when they do in the netlist. For spice.check.ts.
 */
import type { Circuit, Sizes } from "@/lib/analog/circuits";
import { siliconOf, type Pin } from "@/lib/analog/silicon";
import { kindOf } from "@/lib/fab/scene";

const WIRES = new Set((["metal", "rail", "tin", "tungsten", "poly", "n+", "p+"] as const).map(kindOf)), EPS = 1e-4;
const nameIn: Record<string, (of: string) => string> = { clock: (of) => `m${of[0].toLowerCase()}${Number(of[1]) - 1}`, converter: (of) => `m${of.toLowerCase()}`, other: (of) => (of[0] === "R" ? of.toLowerCase() : `m${of.slice(1)}`) };
/** What the netlist calls a transistor or resistor of the drawing. */
export const nameOf = (circuit: string, of: string) => (nameIn[circuit] ?? nameIn.other)(of);
export function wrongWires(c: Circuit, k: Sizes): string[] {
  const d = siliconOf(c.id, k), b = d.blocks, at: number[] = []; for (let i = 0; i < b.length; i += 9) if (WIRES.has(b[i + 6])) at.push(i); const up = at.map((_, i) => i), root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])));
  at.sort((p, q) => b[p] - b[q]); for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length && b[at[j]] < b[at[i] + 3] + EPS; j++) { const p = at[i], q = at[j]; if (b[p + 1] < b[q + 4] + EPS && b[q + 1] < b[p + 4] + EPS && b[p + 2] < b[q + 5] + 0.005 && b[q + 2] < b[p + 5] + 0.005) up[root(i)] = root(j); }
  const net = new Map(c.net(k).map((l) => l.split(" ")).map((l) => [l[0], l])), wire = (p: Pin) => { const l = net.get(nameOf(c.id, p.of)); if (!l) throw new Error(`${c.id}: no ${p.of} in the netlist`); return l[{ d: 1, g: 2, s: 3, a: 1, b: 2 }[p.end]]; };
  const seen = d.pins.map((p) => { const i = at.findIndex((q) => p.at[0] >= b[q] - EPS && p.at[0] <= b[q + 3] + EPS && p.at[1] >= b[q + 1] - EPS && p.at[1] <= b[q + 4] + EPS && p.at[2] >= b[q + 2] - EPS && p.at[2] <= b[q + 5] + EPS); return { name: `${p.of}.${p.end}`, net: wire(p), on: i < 0 ? -1 : root(i) }; });
  const bad = new Set<string>(); for (const x of seen) { if (x.on < 0) bad.add(`${x.name} is nowhere`); for (const y of seen) { if (x.net === y.net && x.on !== y.on) bad.add(`${x.name} and ${y.name} should both be on ${x.net}`); if (x.net !== y.net && x.on === y.on) bad.add(`${x.name} (${x.net}) touches ${y.name} (${y.net})`); } } return [...bad];
}
