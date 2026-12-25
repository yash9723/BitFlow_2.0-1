"use client";
/** hooks/useLiveChip.ts — code in, its chip out, a moment after the typing stops. The last good chip stays while the code is wrong. */
import { useEffect, useRef, useState } from "react";
import { liveClient, type LiveClient } from "@/lib/live/client";
import type { LiveAnswer, Shown } from "@/lib/live/worker";
import { parseYosysMessages } from "@/lib/verilog-lang";

export interface LiveProblem { text: string; line: number | null; /** The design is right but has this many cells, more than allowed. */ cells?: number }
export interface Live { chip: Shown | null; /** The chip before this one, which its cells slide from. */ old: Shown | null; /** When this chip arrived (performance.now). */ since: number; busy: boolean; /** Nothing has come back yet, so Yosys is still loading. */ loading: boolean; problem: LiveProblem | null; /** From the last key press to the chip, in ms. */ ms: number | null; /** Call it when someone is about to type: the download starts. */ warm: () => void }

const PAUSE_MS = 180;

/** `first` is a chip that's already laid out, and `firstCode` the code it came from. Nothing is downloaded until the code differs from that. */
export function useLiveChip(code: string, { most, on = true, first = null, firstCode }: { most: number; on?: boolean; first?: Shown | null; firstCode?: string }): Live {
  const [live, setLive] = useState<Omit<Live, "warm">>({ chip: first, old: null, since: 0, busy: false, loading: false, problem: null, ms: null });
  const client = useRef<LiveClient | null>(null), asked = useRef<string | undefined>(firstCode), size = useRef(most), typed = useRef(0), heard = useRef(false);
  const hear = useRef((a: LiveAnswer, newest: boolean) => {
    const first = !heard.current; heard.current = true;
    if (a.ok) { const now = performance.now(); setLive((l) => ({ chip: a.chip, old: l.chip, since: now, busy: !newest, loading: false, problem: null, ms: first ? null : newest ? now - typed.current : l.ms })); return; }      // the first one waited for a download
    if (!newest) return;      // what was wrong a moment ago may be right by now
    const at = parseYosysMessages(a.error).find((m) => m.severity === "error"), plain = a.error.split("\n").filter((l) => l.trim()).pop() ?? a.error;
    setLive((l) => ({ ...l, busy: false, loading: false, problem: { text: at ? `${at.message[0].toUpperCase()}${at.message.slice(1)}` : plain.replace(/^ERROR: /, ""), line: at?.line ?? null, cells: a.cells } }));
  });
  const start = useRef(firstCode), ready = useRef(() => (client.current ??= liveClient(hear.current, start.current))), warm = useRef(() => { ready.current().warm(); });
  useEffect(() => () => { client.current?.stop(); client.current = null; }, []);
  useEffect(() => {
    if (!on || (code === asked.current && most === size.current)) return;
    typed.current = performance.now();
    const go = setTimeout(() => { asked.current = code; size.current = most; ready.current().ask(code, most); setLive((l) => ({ ...l, busy: true, loading: !heard.current })); }, PAUSE_MS);
    return () => clearTimeout(go);
  }, [code, most, on]);
  return { ...live, warm: warm.current };
}
