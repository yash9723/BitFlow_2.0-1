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

export interface Pixel { x: number; y: number }
interface Line {
  /** What's in the box, right or wrong. */
  text: string; setText(s: string): void;
  /** The visitor has changed it. */
  touched: boolean;
  /** The last line that made sense: the one being painted. */
  line: string;
  problem: string | null;
  /** The tap this line is, if it is one. */
  tap: Tap | null;
  playing: boolean; setPlaying(on: boolean): void;
  /** The pixel the sections below look at. */
  pick: Pixel; setPick(p: Pixel): void;
  onPicture(f: (p: FromPainter) => void): () => void;
  /** A section that shows the picture says when it's on screen. Nobody watching: nothing is painted. */
  watch(on: boolean): void;
}
const Context = createContext<Line | null>(null);
export const useLine = () => useContext(Context)!;

/** The picture as it was a moment ago: a few times a second while it moves, so numbers read from it can be followed. */
export function useStill(): FromPainter | null {
  const { onPicture } = useLine(), [still, setStill] = useState<FromPainter | null>(null), was = useRef({ at: 0, line: "" });
  useEffect(() => {
    let late = 0; const off = onPicture((p) => {
      clearTimeout(late); const take = () => { was.current = { at: performance.now(), line: p.line }; setStill(p); }, wait = p.line === was.current.line ? 500 - (performance.now() - was.current.at) : 0;
      if (wait <= 0) take(); else late = window.setTimeout(take, wait);
    });
    return () => { clearTimeout(late); off(); };
  }, [onPicture]);
  return still;
}

export function LineProvider({ children }: { children: ReactNode }) {
  const [text, write] = useState(FIRST), [touched, setTouched] = useState(false), setText = useCallback((s: string) => { write(s); setTouched(true); }, []);
  const [playing, setPlaying] = useState(true), [watchers, setWatchers] = useState(0), [awake, setAwake] = useState(true), [pick, setPick] = useState<Pixel>({ x: 101, y: 37 });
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
  const value = useMemo(() => ({ text, setText, touched, line, problem: read.ok ? null : read.error, tap, playing, setPlaying, pick, setPick, onPicture, watch }), [text, setText, touched, line, read, tap, playing, pick, onPicture, watch]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
