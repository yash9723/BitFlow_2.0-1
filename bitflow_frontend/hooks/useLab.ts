"use client";
/** hooks/useLab.ts — one Board Lab engine (lib/lab/worker.ts) for a component: load a netlist, send it input, get what the parts show. */
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { FromLab, ToLab } from "@/lib/lab/worker";

export type LabView = Extract<FromLab, { t: "view" }>;
export type LabTrace = Extract<FromLab, { t: "trace" }>;
export interface LabEvents { onView: (v: LabView) => void; onTrace?: (t: LabTrace) => void; onLoaded?: (l: Extract<FromLab, { t: "loaded" }>) => void; onError: (text: string) => void }

export function useLab(events: LabEvents) {
  const worker = useRef<Worker | null>(null), on = useRef(events);
  on.current = events;
  const post = useCallback((m: ToLab) => {
    if (!worker.current) {
      const w = new Worker(new URL("../lib/lab/worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<FromLab>) => {
        const d = e.data;
        if (d.t === "view") on.current.onView(d);
        else if (d.t === "trace") on.current.onTrace?.(d);
        else if (d.t === "loaded") on.current.onLoaded?.(d);
        else on.current.onError(d.text);
      };
      w.onerror = (e) => on.current.onError(e.message || "The simulation stopped.");
      worker.current = w;
    }
    worker.current.postMessage(m);
  }, []);
  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);
  return useMemo(() => ({
    post,
    /** Only once something is loaded: a switch flipped before that is remembered by the caller. */
    send: (part: string, message: unknown) => { if (worker.current) post({ t: "send", part, message }); },
  }), [post]);
}
