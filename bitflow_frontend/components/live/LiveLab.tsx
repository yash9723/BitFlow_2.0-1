"use client";
/**
 * components/live/LiveLab.tsx — /live: Verilog on one side, its chip on the other, laid out again after every change (hooks/useLiveChip.ts).
 * A visitor without an account can change the code for five minutes and make chips of up to 250 cells; the code then goes with them into
 * the Sandbox. The clock, the code and the share link all stay in the browser.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import LiveChip from "@/components/live/LiveChip";
import LiveCode from "@/components/live/LiveCode";
import { useLiveChip } from "@/hooks/useLiveChip";
import { FROM_LIVE, designOf } from "@/lib/fab/carry";
import { CODE_KEY, EXAMPLES, FREE_CELLS, FREE_MS, FROM_KEY, MOST_CELLS, START, TO_SANDBOX, fromHash, toHash } from "@/lib/live/code";
import { liveFilm } from "@/lib/live/film";
import first from "@/lib/live/start.json";
import type { Shown } from "@/lib/live/worker";
import { H, W, type Film } from "@/lib/reveal/draw";
import { record, videoKind } from "@/lib/reveal/record";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const BUTTON = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright disabled:opacity-50 ${FOCUS}`;
const LINK = `text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor ${FOCUS}`;
const JOIN = `/login?mode=register&next=${encodeURIComponent(TO_SANDBOX)}`;
const FIRST: Shown = { tile: first.tile, io: first.io, wires: Float32Array.from(first.wires), from: new Int32Array(first.tile.cells.length).fill(-1), name: "fibonacci" } as unknown as Shown;
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage is off: the page still works */ } } };

function Video({ chip, code, ready }: { chip: Shown; code: string; /** The chip on screen is this code's. */ ready: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), stop = useRef<AbortController | null>(null), [t, setT] = useState<number | null>(null), [file, setFile] = useState<{ url: string; ext: string } | null>(null), [error, setError] = useState<string | null>(null), film = useRef<Film | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  const make = async () => {
    const ac = new AbortController(); stop.current?.abort(); stop.current = ac; setError(null); setFile(null); setT(0);
    try {
      if (!videoKind()) throw new Error("This browser can't save video. Chrome, Edge, Firefox and Safari can.");
      const css = getComputedStyle(document.body); await document.fonts?.ready;
      film.current = liveFilm({ chip, code, fonts: { sans: css.getPropertyValue("--font-inter").trim() || "Inter, sans-serif", mono: "ui-monospace, Consolas, monospace" } });
      const { blob, ext } = await record(canvas.current!, film.current, setT, ac.signal); setFile({ url: URL.createObjectURL(blob), ext });
    } catch (e) { if (!ac.signal.aborted) setError(e instanceof Error ? e.message : String(e)); } finally { if (!ac.signal.aborted) setT(null); }
  };
  return (
    <>
      <button type="button" className={BUTTON} disabled={t !== null || !ready} onClick={make}>{t !== null ? "Recording…" : "Make a video"}</button>
      {file && <a href={file.url} download={`${chip.name}-live-chip.${file.ext}`} className={`text-small ${LINK}`}>Download the video</a>}
      {error && <p role="alert" className="basis-full text-small text-danger">{error}</p>}
      <div className={t === null ? "hidden" : "basis-full"}>
        <canvas ref={canvas} width={W} height={H} role="img" aria-label="The video being recorded" className="aspect-video w-full max-w-[640px] rounded-lg border border-rim" />
        <progress aria-label="Recording" value={t ?? 0} max={film.current?.seconds ?? 12} className="mt-2 block h-1 w-full max-w-[640px] accent-[rgb(var(--bf-phosphor))]" />
        <p className="mt-2 text-small text-ghost">Twelve seconds. Keep this tab in view.</p>
      </div>
    </>
  );
}

export default function LiveLab({ member }: { member: boolean }) {
  const [code, setCode] = useState(START), [from, setFrom] = useState<number | null>(null), [now, setNow] = useState(0), [copied, setCopied] = useState<string | null>(null), counted = useRef(false);
  const left = member || from === null ? null : Math.max(0, FREE_MS - (now - from)), over = left === 0;
  const live = useLiveChip(code, { most: member ? MOST_CELLS : FREE_CELLS, first: FIRST, firstCode: START }), sample = EXAMPLES.findIndex((e) => e.code === code);

  // What was here before: a link's code first, then the visitor's own.
  useEffect(() => {
    const f = Number(store.get(FROM_KEY)); if (!member && f > 0 && f <= Date.now()) { setNow(Date.now()); setFrom(f); }
    const { hash } = window.location; let here = true;
    void fromHash(hash).then((c) => { if (!here) return; if (c) setCode(c); else { const mine = store.get(CODE_KEY); if (mine) setCode(mine); } if (hash) history.replaceState(null, "", window.location.pathname + window.location.search); });
    return () => { here = false; };
  }, [member]);
  useEffect(() => { if (left === null || over) return; const go = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(go); }, [left === null, over]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (next: string) => {
    if (over) return; setCode(next); store.set(CODE_KEY, next); setCopied(null);
    if (!counted.current) { counted.current = true; navigator.sendBeacon?.("/api/core/event?name=live-play"); }
    if (!member && from === null) { const t = Date.now(); setNow(t); setFrom(t); store.set(FROM_KEY, String(t)); }
  };
  const share = async () => { const url = `${window.location.origin}/live${await toHash(code)}`; try { await navigator.clipboard.writeText(url); setCopied(""); } catch { setCopied(url); } };
  const clock = left === null ? null : `${Math.floor(left / 60_000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`;

  return (
    <div className="grid gap-x-8 gap-y-8 lg:h-[max(500px,calc(100svh-232px))] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-label="Your Verilog" className="flex min-h-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-small text-ghost">Start from
            <select value={sample} disabled={over} onChange={(e) => { const x = EXAMPLES[Number(e.target.value)]; if (x) change(x.code); }} className={`rounded-md border border-rim bg-pit px-2 py-1.5 text-small text-bright ${FOCUS}`}>
              {sample < 0 && <option value={-1}>your own code</option>}{EXAMPLES.map((e, i) => <option key={e.name} value={i}>{e.name}</option>)}
            </select>
          </label>
          {member ? <Link href={TO_SANDBOX} className={`text-small ${LINK}`}>Open it in the Sandbox</Link> : clock && !over && <p className="text-small text-ghost"><span className="font-mono tabular-nums text-pale">{clock}</span> left without an account</p>}
        </div>
        <div className="min-h-0 flex-1 max-lg:h-[340px] max-lg:flex-none"><LiveCode code={code} onChange={change} onFocus={over ? () => {} : live.warm} readOnly={over} wrong={live.problem?.line ?? null} /></div>
        {over ? (
          <div role="status" className="rounded-lg border border-phosphor/50 bg-pit p-4">
            <p className="text-body text-bright">That&apos;s your five minutes. The chip keeps running.</p>
            <p className="mt-1 text-body text-pale">With a free account there&apos;s no clock, chips can have 1,000 cells, and your code comes with you.</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3"><Link href={JOIN} className={`rounded-md bg-phosphor px-5 py-2.5 text-body font-semibold text-void transition-colors hover:bg-phosphor-glow ${FOCUS}`}>Create a free account</Link><Link href={`/login?next=${encodeURIComponent(TO_SANDBOX)}`} className={`text-body ${LINK}`}>I have one, sign in</Link></div>
          </div>
        ) : (
          <p role="status" className={`min-h-[3em] text-small ${live.problem ? "text-danger" : "text-ghost"}`}>
            {live.problem ? <>{live.problem.line && `Line ${live.problem.line}: `}{live.problem.text}{live.problem.cells && live.problem.cells <= MOST_CELLS && !member && <> <Link href={JOIN} className="underline underline-offset-4 hover:text-bright">A free account goes up to 1,000.</Link></>}</>
              : live.loading ? "Loading Yosys, about 6 MB. That happens once." : live.busy ? "Laying it out…" : from === null && !member ? "Change anything. You have five minutes before you need an account." : "Change anything. The chip follows."}
          </p>
        )}
      </section>
      <section aria-label="Its chip" className="flex min-h-0 flex-col gap-3">
        <div className="min-h-0 flex-1 max-lg:h-[min(130vw,620px)] max-lg:flex-none"><LiveChip live={live} /></div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={BUTTON} onClick={share}>{copied === "" ? "Link copied" : "Copy a link to this"}</button>
          {live.chip && <Video chip={live.chip} code={code} ready={!live.busy && !live.problem} />}
          {live.chip && <Link href="/fab#wafer" className={BUTTON} onClick={() => { try { sessionStorage.setItem(FROM_LIVE, JSON.stringify(designOf(live.chip!))); } catch { /* the fab shows its own chip */ } }}>Make a wafer of it</Link>}
          {copied && <input aria-label="The link" readOnly value={copied} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-md border border-rim bg-pit px-2 py-1.5 font-mono text-small text-pale" />}
        </div>
      </section>
    </div>
  );
}
