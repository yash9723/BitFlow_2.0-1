"use client";
/** hooks/usePython.ts — Python in this browser (lib/scripts/py-worker.ts): starts it once it's wanted, runs one script at a time, and ends one that doesn't. */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Files, FromPython, Ran, ToPython } from "@/lib/scripts/py-worker";

export const MOST_SECONDS = 20;
export type PythonState = "asleep" | "starting" | "ready" | "running" | "failed";
export function usePython() {
  const [state, setState] = useState<PythonState>("asleep"), worker = useRef<Worker | null>(null), waiting = useRef<{ id: number; done: (r: Ran) => void } | null>(null), ids = useRef(0), failed = useRef(false), awake = useRef<{ promise: Promise<boolean>; settle: (ok: boolean) => void } | null>(null);
  const wake = useCallback(() => {
    if (awake.current) return awake.current.promise; let settle!: (ok: boolean) => void; const promise = new Promise<boolean>((ok) => { settle = ok; }); awake.current = { promise, settle }; failed.current = false; setState("starting");
    const w = new Worker(new URL("../lib/scripts/py-worker.ts", import.meta.url), { type: "module" }); worker.current = w;
    w.onmessage = ({ data: m }: MessageEvent<FromPython>) => { if (m.t === "ready") { setState((s) => (s === "starting" ? "ready" : s)); settle(true); } else if (m.t === "failed") { w.terminate(); worker.current = null; awake.current = null; failed.current = true; setState("failed"); settle(false); waiting.current?.done({ out: "", error: "Python couldn't be loaded. Check your connection, and run it again.", line: 0, ms: 0 }); waiting.current = null; } else if (waiting.current?.id === m.id) { waiting.current.done(m); waiting.current = null; } };
    w.postMessage({ t: "ready" } satisfies ToPython); return promise;
  }, []);
  /** Ends Python. Whoever waits for it, or for a script, is told: nobody may be left waiting. */
  const stop = useCallback((why = "Stopped.") => { worker.current?.terminate(); worker.current = null; const a = awake.current, w = waiting.current; awake.current = null; waiting.current = null; setState("asleep"); a?.settle(false); w?.done({ out: "", error: why, line: 0, ms: 0 }); }, []);
  useEffect(() => () => stop(), [stop]);
  const run = useCallback(async (source: string, files: Files | string): Promise<Ran> => {
    if (!(await wake()) || !worker.current) return { out: "", error: failed.current ? "Python couldn't be loaded. Check your connection, and run it again." : "Stopped.", line: 0, ms: 0 };
    setState("running"); const id = ++ids.current, r = await new Promise<Ran>((done) => { waiting.current = { id, done }; worker.current!.postMessage({ t: "run", id, source, files } satisfies ToPython); setTimeout(() => { if (waiting.current?.id === id) stop(`It was still running after ${MOST_SECONDS} seconds, so it was stopped. Is there a loop that never ends?`); }, MOST_SECONDS * 1000); });
    setState((s) => (s === "running" ? "ready" : s)); return r;
  }, [stop, wake]);
  return { state, wake, run, stop };
}
