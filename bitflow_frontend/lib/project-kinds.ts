/** lib/project-kinds.ts — projects and shares whose design code is JSON rather than source: drawn circuits and Board Lab benches. */
import { parseBench } from "./lab/bench";
import { parseCircuit } from "./studio/circuit-json";

export type Kind = "sandbox" | "circuit" | "bench";
export const kindOf = (v: unknown): Kind => (v === "circuit" || v === "bench" ? v : "sandbox");
/** What a JSON kind is called when nobody named it, or what's wrong with its JSON. */
export function checkJson(kind: string, json: string): { title: string } | { error: string } | null {
  if (kind === "circuit") { const c = parseCircuit(json); return typeof c === "string" ? { error: c } : { title: c.module }; }
  if (kind === "bench") { const b = parseBench(json); return typeof b === "string" ? { error: b } : { title: b.name }; }
  return null;
}
