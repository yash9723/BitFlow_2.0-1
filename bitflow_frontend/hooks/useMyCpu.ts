"use client";
/** hooks/useMyCpu.ts — the CPU a learner built in the RISC-V steps, as gates: their accepted Verilog (GET /api/core/parts), synthesised in the browser once and then kept. */
import { useCallback, useEffect, useState } from "react";
import { CPU_SLUG } from "@/lib/core/machine";
import { cached, keep } from "@/lib/core/netcache";
import type { BoardNetlist } from "@/lib/gate-sim";
import { synthesizeDesign } from "@/lib/synth/client";

export type MyCpu = { state: "asking" | "visitor" | "none" | "have" | "building"; net: BoardNetlist | null; error: string | null; build(): Promise<BoardNetlist | null> };
export function useMyCpu(): MyCpu {
  const [state, setState] = useState<MyCpu["state"]>("asking"), [code, setCode] = useState<string | null>(null), [net, setNet] = useState<BoardNetlist | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => { let here = true; void (async () => {
    const r = await fetch("/api/core/parts").then((x) => (x.ok ? x.json() : null)).catch(() => null) as { signedIn: boolean; parts: Record<string, string> } | null, mine = r?.parts?.[CPU_SLUG] ?? null, ready = mine ? await cached(mine) : null;
    if (!here) return; setCode(mine); setNet(ready); setState(!r?.signedIn ? "visitor" : mine ? "have" : "none");
  })(); return () => { here = false; }; }, []);
  const build = useCallback(async () => {
    if (net) return net; if (!code) return null; setState("building"); setError(null); const r = await synthesizeDesign("board", code); setState("have");
    if (!r?.ok) { setError(`Your CPU couldn't be turned into gates. ${r?.error ?? ""}`); return null; } const made: BoardNetlist = { ports: r.ports, cells: r.cells }; setNet(made); void keep(code, made); return made;
  }, [code, net]);
  return { state, net, error, build };
}
