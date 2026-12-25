"use client";
/**
 * components/home/line.tsx — the landing page's one line of Verilog, shared by every section: what it says, the picture its gates
 * paint now (lib/home/painter.worker.ts), and which pixel is picked. Pictures don't go through React: a section that draws them
 * asks for each one with `onPicture`.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { START } from "@/lib/home/first";
import { FIRST, TAPS, lineOf, readLine, type Tap } from "@/lib/home/line";
import type { FromPainter, ToPainter } from "@/lib/home/painter.worker";

interface Line {
  /** What's in the box, right or wrong. */
  text: string; setText(s: string): void;
  /** The last line that made sense: the one being painted. */
  line: string;
  problem: string | null;
  /** The tap this line is, if it is one. */
  tap: Tap | null;
  playing: boolean; setPlaying(on: boolean): void;
  onPicture(f: (p: FromPainter) => void): () => void;
  /** A section that shows the picture says when it's on screen. Nobody watching: nothing is painted. */
  watch(on: boolean): void;
}
const Context = createContext<Line | null>(null);
export const useLine = () => useContext(Context)!;

export function LineProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState(FIRST), [playing, setPlaying] = useState(true), [watchers, setWatchers] = useState(0), [awake, setAwake] = useState(true);
  const read = useMemo(() => readLine(text), [text]), good = useRef(FIRST); if (read.ok) good.current = read.line; const line = good.current;
  const worker = useRef<Worker | null>(null), hear = useRef(new Set<(p: FromPainter) => void>()), last = useRef<FromPainter | null>(null), moving = playing && watchers > 0 && awake;

  useEffect(() => { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false); const see = () => setAwake(!document.hidden); document.addEventListener("visibilitychange", see); return () => document.removeEventListener("visibilitychange", see); }, []);
  useEffect(() => {
    const w = worker.current = new Worker(new URL("../../lib/home/painter.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<FromPainter>) => { last.current = e.data; hear.current.forEach((f) => f(e.data)); };
    return () => { w.terminate(); worker.current = null; };
  }, []);
  const send = (m: ToPainter) => worker.current?.postMessage(m), tap = TAPS.find((op) => lineOf(op) === line) ?? null;
  // A new line picks up t where the last one was, so the picture changes and nothing else jumps.
  useEffect(() => { send({ line, t: last.current?.t ?? START, calm: tap !== null }); }, [line, tap]);
  useEffect(() => { send({ run: moving }); }, [moving]);

  const onPicture = useCallback((f: (p: FromPainter) => void) => { hear.current.add(f); if (last.current) f(last.current); return () => { hear.current.delete(f); }; }, []);
  const watch = useCallback((on: boolean) => setWatchers((n) => n + (on ? 1 : -1)), []);
  const value = useMemo(() => ({ text, setText, line, problem: read.ok ? null : read.error, tap, playing, setPlaying, onPicture, watch }), [text, line, read, tap, playing, onPicture, watch]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
