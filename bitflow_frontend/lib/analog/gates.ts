/**
 * lib/analog/gates.ts — the static CMOS gates the transistor lab simulates, as transistor netlists: an inverter, a
 * 2-input NAND (two NMOS in series, two PMOS in parallel) and a 2-input NOR (the other way round), each driving a load.
 * Every NMOS shares one width and every PMOS another, as in a standard cell. Solved by lib/analog/solve.ts.
 */
import { drainCap, gateCap, type MosType, type Tech } from "./mos";

export type GateKind = "inv" | "nand2" | "nor2";
export interface Sizes { wn: number; wp: number; l: number }   // µm

/** Nodes: fixed rails and inputs, plus the unknowns (the output, and the middle of a series stack). */
export type Node = "vdd" | "gnd" | "a" | "b" | "out" | "x";
export interface Fet { type: MosType; d: Node; g: Node; s: Node; w: number; l: number }
export interface Circuit { kind: GateKind; fets: Fet[]; unknowns: Node[]; /** fF from each unknown node to ground */ cap: Partial<Record<Node, number>> }

export const GATE_NAMES: Record<GateKind, string> = { inv: "Inverter", nand2: "2-input NAND", nor2: "2-input NOR" };

export function buildGate(kind: GateKind, z: Sizes, t: Tech, cloadFf: number): Circuit {
  const n = (d: Node, g: Node, s: Node): Fet => ({ type: "n", d, g, s, w: z.wn, l: z.l });
  const p = (d: Node, g: Node, s: Node): Fet => ({ type: "p", d, g, s, w: z.wp, l: z.l });
  const fets = kind === "inv" ? [p("out", "a", "vdd"), n("out", "a", "gnd")]
    : kind === "nand2" ? [p("out", "a", "vdd"), p("out", "b", "vdd"), n("out", "a", "x"), n("x", "b", "gnd")]
    : [p("x", "a", "vdd"), p("out", "b", "x"), n("out", "a", "gnd"), n("out", "b", "gnd")];
  const unknowns: Node[] = kind === "inv" ? ["out"] : ["out", "x"];
  // each unknown node carries the junctions of the transistors touching it, plus the load on the output
  const cap: Partial<Record<Node, number>> = { out: cloadFf };
  for (const f of fets) for (const node of [f.d, f.s]) if (unknowns.includes(node)) cap[node] = (cap[node] ?? 0) + drainCap(f.w, t);
  return { kind, fets, unknowns, cap };
}

/** Gate capacitance one input presents to whatever drives it (fF): one NMOS and one PMOS gate. */
export const inputCap = (z: Sizes, t: Tech) => gateCap(z.wn, z.l, t) + gateCap(z.wp, z.l, t);
/** Transistor area, ΣW·L (µm²). */
export const gateArea = (kind: GateKind, z: Sizes) => (kind === "inv" ? 1 : 2) * (z.wn + z.wp) * z.l;
/** The value that lets input a decide the output: B held high for a NAND, low for a NOR. */
export const otherInput = (kind: GateKind, t: Tech) => (kind === "nor2" ? 0 : t.vdd);
