"use client";
/** components/studio/CircuitProjects.tsx — the circuit editor's saves on the account (components/SavedProjects.tsx). */
import type { Circuit } from "@/lib/studio/circuit";
import { parseCircuit } from "@/lib/studio/circuit-json";
import SavedProjects, { type OpenProject } from "@/components/SavedProjects";

export type { OpenProject };

export default function CircuitProjects({ circuit, current, setCurrent, onOpen }: {
  circuit: Circuit; current: OpenProject | null; setCurrent: (p: OpenProject | null) => void; onOpen: (c: Circuit) => void;
}) {
  const open = (json: string) => { const c = parseCircuit(json); if (typeof c === "string") return c; onOpen(c); return null; };
  return <SavedProjects kind="circuit" noun="circuit" name={circuit.module} json={() => JSON.stringify(circuit)} current={current} setCurrent={setCurrent} open={open} undo="Ctrl+Z goes back;" />;
}
