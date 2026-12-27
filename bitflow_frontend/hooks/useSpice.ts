"use client";
/** hooks/useSpice.ts — a circuit's results for the sizes it has now (lib/analog/worker.ts). While one is worked out only the newest sizes wait, so a dragged slider never leaves a queue behind. */
import { useEffect, useRef, useState } from "react";
import type { Answer, Ask } from "@/lib/analog/worker";
import type { Result } from "@/lib/analog/circuits";

export interface Solved { ask: Ask; result: Result; ms: number }
export function useSpice(ask: Ask): { solved: Solved | null; failed: string | null } {
  const [solved, setSolved] = useState<Solved | null>(null), [failed, setFailed] = useState<string | null>(null), worker = useRef<Worker | null>(null), busy = useRef(true), next = useRef<Ask | null>(null);
  useEffect(() => {
    const w = new Worker(new URL("../lib/analog/worker.ts", import.meta.url), { type: "module" }); worker.current = w; const on = () => { if (next.current) { const a = next.current; next.current = null; busy.current = true; w.postMessage(a); } else busy.current = false; };
    w.onmessage = (e: MessageEvent<Answer>) => { if (e.data.t === "failed") { setFailed(e.data.why); return; } if (e.data.t === "result") { const { ask, result, ms } = e.data; setSolved({ ask, result, ms }); } on(); }; w.onerror = () => setFailed("The simulator couldn't start in this browser.");
    return () => { w.terminate(); worker.current = null; busy.current = true; };
  }, []);
  useEffect(() => { if (busy.current || !worker.current) next.current = ask; else { busy.current = true; worker.current.postMessage(ask); } }, [ask]);
  return { solved, failed };
}
