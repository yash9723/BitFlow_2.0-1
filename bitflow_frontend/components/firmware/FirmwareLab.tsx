"use client";
/**
 * components/firmware/FirmwareLab.tsx — C on one side, the board it runs on on the other. The program runs in lib/firmware/worker.ts, on a software CPU or on the one the learner built
 * (hooks/useMyCpu.ts). With a `task` its answer is checked on the server; without one the page opens on ready-made programs anybody can run. Building new C needs an account.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CodeBox from "@/components/CodeBox";
import type { BoardHandle } from "@/components/lab/Board3D";
import { useMyCpu } from "@/hooks/useMyCpu";
import type { Fault } from "@/lib/core/machine";
import { CODE_BYTES, RAM_BYTES, ROM_BYTES, TICKS } from "@/lib/firmware/board";
import type { Example } from "@/lib/firmware/examples";
import type { BuildAnswer, Built, Message } from "@/lib/firmware/image";
import type { Task } from "@/lib/firmware/tasks";
import type { FromWorker, State, ToWorker } from "@/lib/firmware/worker";
import type { BoardNetlist } from "@/lib/gate-sim";

const Board3D = dynamic(() => import("@/components/lab/Board3D"), { ssr: false });
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const BUTTON = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright disabled:opacity-40 aria-pressed:border-phosphor aria-pressed:text-bright ${FOCUS}`, GO = `rounded-md bg-phosphor px-4 py-1.5 text-body font-semibold text-void transition-colors hover:bg-phosphor-glow disabled:opacity-50 ${FOCUS}`;
const KEYS = ["F1", "F2", "↑", "↓", "←", "→"], NAMES = ["Button 0, F1", "Button 1, F2", "Button 2, up", "Button 3, down", "Button 4, left", "Button 5, right"], MOST_TEXT = 6000;
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage is off: the page still works */ } } }, keyOf = (id: string) => `fw:${id}`;
const n = (v: number) => v.toLocaleString("en"), count = (name: string) => navigator.sendBeacon?.(`/api/core/event?name=${name}`);
/** What went wrong in the learner's own CPU, in a sentence. */
const faulty = (f: Fault) => `Your CPU's first mistake is in ${f.what}: it says ${n(f.got)}, and it should be ${n(f.want)}.`;

type Props = { signedIn: boolean } & ({ examples: (Example & { built: Built })[]; task?: undefined } | { examples?: undefined; task: Task & { saved: string | null; done: boolean } });
export default function FirmwareLab({ signedIn, examples, task }: Props) {
  const [pick, setPick] = useState(0), example = examples?.[pick], start = task ? task.start : example!.source, id = task ? task.id : example!.id;
  const [code, setCode] = useState(start), [built, setBuilt] = useState<Built | null>(example?.built ?? null), [of, setOf] = useState(start), [busy, setBusy] = useState<"build" | "check" | null>(null), [error, setError] = useState<string | null>(null), [messages, setMessages] = useState<Message[]>([]);
  const [live, setLive] = useState<{ /** The lit LEDs, for people who can't see them. */ on: string; state: State; time: number; speed: number; interrupts: number; lost: number; line: number; why?: string }>({ on: "", state: "paused", time: 0, speed: 1, interrupts: 0, lost: 0, line: 0 }), [text, setText] = useState(""), [held, setHeld] = useState(0), [typed, setTyped] = useState("");
  const [own, setOwn] = useState(false), [fault, setFault] = useState<{ fault: Fault; line: number } | null>(null), [verdict, setVerdict] = useState<{ right: boolean; say: string; xp: number } | null>(null), [solved, setSolved] = useState(task?.done ?? false), [hints, setHints] = useState(0);
  const worker = useRef<Worker | null>(null), board = useRef<BoardHandle | null>(null), dots = useRef<HTMLDivElement>(null), log = useRef<HTMLPreElement>(null), counted = useRef(false), cpu = useMyCpu(), send = useCallback((m: ToWorker) => worker.current?.postMessage(m), []);

  useEffect(() => {
    const w = new Worker(new URL("../../lib/firmware/worker.ts", import.meta.url), { type: "module" }); worker.current = w; let shown = 0;
    w.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
      if (m.t === "frame") {
        const bright = m.leds.map((v) => v ** 0.7); board.current?.update({ leds: bright }); bright.forEach((v, i) => { const d = dots.current?.children[7 - i]?.firstElementChild as HTMLElement | null | undefined; if (d) d.style.opacity = (0.15 + 0.85 * v).toFixed(2); }); if (m.text) setText((t) => (t + m.text).slice(-MOST_TEXT));
        const now = performance.now(); if (now - shown > 120 || m.state !== "running") { shown = now; setLive({ on: m.leds.map((v, i) => (v > 0.02 ? i : -1)).filter((i) => i >= 0).join(", "), state: m.state, time: m.time, speed: m.speed, interrupts: m.interrupts, lost: m.lost, line: m.line, why: m.why }); }
      } else if (m.t === "fault") setFault(m); else { setOwn(false); setError(`Your CPU can't run here. ${m.why}`); }
    };
    return () => { w.terminate(); worker.current = null; };
  }, []);
  const load = useCallback((b: Built) => { setText(""); setFault(null); send({ t: "load", built: b }); }, [send]);

  // What was here before, once the page is there: a visitor's or learner's own code, and for a ready-made program its own picture of itself.
  useEffect(() => { const mine = signedIn ? store.get(keyOf(id)) ?? task?.saved ?? null : null; setCode(mine ?? start); setError(null); setMessages([]); setVerdict(null); setText(""); if (example) { setBuilt(example.built); setOf(example.source); load(example.built); } }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; }, [text]);

  const change = (c: string) => { setCode(c); store.set(keyOf(id), c); setVerdict(null); if (messages.length) setMessages([]); };
  const ask = async <T,>(path: string, body: object): Promise<T | null> => { const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => null) as T | null; if (!r) setError("The compiler didn't answer. Check your connection and try again."); return r; };
  const run = async () => {
    if (busy) return; if (!counted.current) { counted.current = true; count("firmware-run"); } if (built && code === of) { load(built); return; } if (!signedIn) return;
    setBusy("build"); setError(null); const r = await ask<BuildAnswer>("/api/firmware/compile", { source: code }); setBusy(null); if (!r) return; setMessages(r.messages ?? []); if (!r.ok) { setError(r.error); return; } setBuilt(r); setOf(code); load(r);
  };
  const check = async () => {
    if (busy || !task) return; setBusy("check"); setError(null); setVerdict(null); const r = await ask<{ ok: true; right: boolean; say: string; xp: number; messages: Message[] } | { ok: false; error: string; messages?: Message[] }>("/api/firmware/check", { id: task.id, source: code }); setBusy(null); if (!r) return;
    setMessages(r.messages ?? []); if (!r.ok) { setError(r.error); return; } setVerdict(r); if (r.right) setSolved(true);
  };
  const switchCpu = async (mine: boolean) => { let net: BoardNetlist | null = null; if (mine) { net = await cpu.build(); if (!net) return; count("firmware-own-cpu"); } setOwn(mine); setFault(null); setText(""); send({ t: "cpu", net }); };
  const press = useCallback((bit: number, down: boolean) => setHeld((h) => (down ? h | (1 << bit) : h & ~(1 << bit))), []);
  useEffect(() => { send({ t: "buttons", held }); board.current?.update({ buttons: held }); }, [held, send]);
  const say = (e: React.FormEvent) => { e.preventDefault(); send({ t: "type", bytes: [...new TextEncoder().encode(`${typed}\n`)] }); setTyped(""); };

  const { state } = live, stale = !!built && code !== of, size = built?.size, firstError = messages.find((m) => m.severity === "error"), warnings = messages.filter((m) => m.severity === "warning");
  const status = !built ? "Nothing on the board yet" : state === "ended" ? "Finished, standing still" : state === "crashed" ? "Stopped" : state === "paused" ? (live.line ? `Paused at line ${live.line}` : "Paused, outside your code") : live.speed < 0.93 ? `Running at ${Math.round(live.speed * 100)}% of its speed` : "Running";
  return (
    <div className="grid gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
      {examples && <div className="-mb-2 flex flex-wrap items-center gap-x-6 gap-y-3 max-lg:order-first lg:col-span-2">
        <div role="group" aria-label="Programs" className="flex flex-wrap gap-2">{examples.map((e, i) => <button key={e.id} type="button" aria-pressed={i === pick} className={BUTTON} onClick={() => setPick(i)}>{e.name}</button>)}</div>
        <p className="min-w-[min(100%,30ch)] max-w-[90ch] flex-1 text-body text-pretty text-pale">{example!.about}</p>
      </div>}
      <section aria-label="The program" className="flex min-w-0 flex-col">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button type="button" className={GO} disabled={!!busy || (!built && !signedIn)} onClick={run}>{busy === "build" ? "Compiling…" : built && !stale ? "Run it again" : "Compile and run"}</button>
          {task && signedIn && <button type="button" className={`${GO} !bg-info`} disabled={!!busy} onClick={check}>{busy === "check" ? "Checking…" : "Check my answer"}</button>}
          {signedIn && code !== start && <button type="button" className={BUTTON} onClick={() => { change(start); }}>Start over</button>}
          {!signedIn && <p className="text-small text-ghost"><Link href={`/login?next=${encodeURIComponent(task ? `/firmware/${task.id}` : "/firmware")}`} className="text-pale underline decoration-rim underline-offset-4 hover:text-bright">Sign in</Link> to change the code and compile it.</p>}
        </div>
        <div aria-live="polite" className="space-y-2 text-body text-pretty [&:not(:empty)]:mb-4">
          {error && <p role="alert" className="whitespace-pre-line break-words text-danger">{error}</p>}
          {!firstError && warnings.slice(0, 3).map((m) => <p key={`${m.line}:${m.col}`} className="text-small text-warn">Line {m.line}: {m.message}</p>)}
          {verdict && <div className={`rounded-xl border p-5 ${verdict.right ? "border-phosphor/40" : "border-warn/40"}`}><p className="text-lead font-semibold text-bright">{verdict.right ? "That's it" : "Not yet"}</p><p className="mt-1.5 text-pale">{verdict.say}</p>{verdict.xp > 0 && <p className="mt-2 text-small text-phosphor">+{verdict.xp} XP</p>}</div>}
          {task && solved && !verdict && <p className="text-small text-phosphor">You&apos;ve solved this one.</p>}
        </div>
        <div className="h-[440px] lg:h-auto lg:min-h-[560px] lg:flex-1"><CodeBox lang="c" label="Your C" code={code} onChange={change} readOnly={!signedIn} messages={messages} line={state === "paused" && !stale && built ? live.line : 0} onRun={run} /></div>
        {task && <div className="mt-3">{task.hints.slice(0, hints).map((h, i) => <p key={i} className="mt-2 max-w-[62ch] text-body text-pretty text-pale"><span className="text-ghost">Hint {i + 1}. </span><Rich text={h} /></p>)}{hints < task.hints.length && <button type="button" onClick={() => setHints(hints + 1)} className={`mt-3 text-small text-pale underline decoration-rim underline-offset-4 hover:text-bright ${FOCUS}`}>{hints ? "Another hint" : "Give me a hint"}</button>}</div>}
      </section>

      <section aria-label="The board" className={`min-w-0 ${examples ? "max-lg:order-first" : ""}`}>
        <div className="relative overflow-hidden rounded-2xl bg-[#0a0d0c]">
          <div className="aspect-[4/3] w-full sm:aspect-[16/10]"><Board3D handle={board} view="ulx3s" send={noop} onButton={press} onSwitch={noop} /></div>
          <p role="status" className="absolute left-4 top-3.5 flex items-center gap-2 text-small text-[#c0c6d8]"><span aria-hidden className={`h-2 w-2 rounded-full ${state === "running" && built ? "bg-[#00e87a]" : state === "crashed" ? "bg-[#ff5c5c]" : "bg-[#5b6478]"}`} />{status}</p>
          <div className="flex flex-wrap items-center gap-1.5 px-4 pb-3.5 pt-3 sm:absolute sm:inset-x-0 sm:bottom-0 sm:bg-gradient-to-t sm:from-[#0a0d0c] sm:to-transparent sm:pt-8">
            {KEYS.map((k, i) => <button key={k} type="button" aria-label={NAMES[i]} aria-pressed={!!(held & (1 << i))} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); press(i, true); }} onPointerUp={() => press(i, false)} onPointerCancel={() => press(i, false)} onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); press(i, true); } }} onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") press(i, false); }} onBlur={() => press(i, false)} className="h-9 min-w-9 touch-none rounded-md border border-white/15 bg-black/40 px-2.5 text-small text-[#e8ebf5] transition-colors hover:border-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00e87a] aria-pressed:border-[#00e87a] aria-pressed:bg-[#00e87a]/20">{k}</button>)}
            <div ref={dots} role="img" aria-label={live.on ? `LEDs on: ${live.on}` : "All LEDs off"} className="flex gap-1 rounded-md border border-white/15 bg-black/40 px-2 py-1 sm:ml-auto">{[7, 6, 5, 4, 3, 2, 1, 0].map((i) => <span key={i} className="flex w-4 flex-col items-center gap-0.5"><span data-led={i} className="mt-0.5 h-2.5 w-2.5 rounded-full bg-[#ffc24a] opacity-15" /><span className="font-mono text-[11px] leading-none text-[#c0c6d8]">{i}</span></span>)}</div>
          </div>
        </div>
        {live.why && state === "crashed" && !fault && <p role="alert" className="mt-4 text-body text-pretty text-danger">{live.why}</p>}
        {fault && <p role="alert" className="mt-4 text-body text-pretty text-warn">{faulty(fault.fault)}{fault.line ? ` That was on line ${fault.line} of your C.` : ""} {state === "crashed" ? "After that the program lost its way and stopped. Your C isn't to blame." : "The program goes on, but what it does from here can't be trusted."}</p>}
        {live.lost > 0 && <p className="mt-4 text-small text-warn">{n(live.lost)} {live.lost === 1 ? "byte" : "bytes"} got lost on the serial line: sent while the last one was still going out, or not read before the next came in.</p>}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className={BUTTON} disabled={!built || state === "ended" || state === "crashed"} onClick={() => send({ t: "run", on: state !== "running" })}>{state === "running" ? "Pause" : "Go on"}</button>
          <button type="button" className={BUTTON} disabled={!built || state !== "paused"} onClick={() => send({ t: "step" })}>Next line</button>
          <button type="button" className={BUTTON} disabled={!built} onClick={() => { setText(""); setFault(null); send({ t: "reset" }); }}>Reset the board</button>
        </div>

        <div className="mt-6 overflow-hidden rounded-xl border border-rim bg-shaft">
          <h2 className="px-4 pt-3 text-small font-semibold text-bright">Serial line</h2>
          <pre ref={log} role="log" aria-label="What the board sends" tabIndex={0} className="m-0 h-[132px] overflow-auto whitespace-pre-wrap break-words px-4 py-2 font-mono text-[13px] leading-[1.6] text-pale focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-phosphor">{text || <span className="text-dim">What the program prints comes out here.</span>}</pre>
          <form onSubmit={say} className="flex gap-2 border-t border-rim px-3 py-2.5"><input aria-label="Send to the board" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={200} autoComplete="off" placeholder="Type to the board" className={`min-w-0 flex-1 rounded-md bg-pit px-3 py-1.5 font-mono text-[13px] text-bright placeholder:text-dim ${FOCUS}`} /><button type="submit" className={BUTTON} disabled={!built}>Send</button></form>
        </div>

        <div className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <div>
            <h2 className="text-small font-semibold text-bright">Which CPU runs it</h2>
            <div className="mt-2.5 flex flex-wrap gap-2"><button type="button" aria-pressed={!own} className={BUTTON} onClick={() => switchCpu(false)}>Ours, in software</button>{(cpu.state === "have" || cpu.state === "building") && <button type="button" aria-pressed={own} className={BUTTON} disabled={cpu.state === "building"} onClick={() => switchCpu(true)}>{cpu.state === "building" ? "Turning it into gates…" : "The one you built"}</button>}</div>
            <p className="mt-2.5 text-small text-pretty text-ghost">{cpu.error ? <span className="text-danger">{cpu.error}</span> : own && cpu.net ? <>Every instruction goes through the {n(cpu.net.cells.length)} gates of your CPU, and ours checks each answer.</> : cpu.state === "none" ? <>Build your own in the <Link href="/problems/rv-alu" className="text-pale underline decoration-rim underline-offset-4 hover:text-bright">RISC-V steps</Link>, and this same C will run on it.</> : cpu.state === "visitor" ? "With an account you can build your own CPU, and run this on it." : cpu.state === "have" ? "You've built one. Switch to it: nothing about the program has to change." : ""}</p>
          </div>
          <div>
            <h2 className="text-small font-semibold text-bright">What it needs</h2>
            {size ? <dl className="mt-2.5 space-y-2.5">{([["Program", size[0], CODE_BYTES], ["Constants", size[1], ROM_BYTES], ["Variables", size[2], RAM_BYTES]] as const).map(([k, v, of]) => <div key={k}><div className="flex justify-between text-small"><dt className="text-pale">{k}</dt><dd className="font-mono tabular-nums text-ghost">{n(v)} of {n(of)} bytes</dd></div><div aria-hidden className="mt-1 h-1 overflow-hidden rounded-full bg-rim/60"><div className="h-full rounded-full bg-info" style={{ width: `${Math.max(v ? 1 : 0, (v / of) * 100)}%` }} /></div></div>)}</dl> : <p className="mt-2.5 text-small text-ghost">You&apos;ll see once it&apos;s compiled.</p>}
            {built && <p className="mt-3 text-small tabular-nums text-ghost">{(live.time / TICKS).toFixed(1)} seconds on its clock{live.interrupts > 0 && `, ${n(live.interrupts)} interrupts`}</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
const noop = () => {};
/** **bold** and `code`, nothing more. */
export function Rich({ text }: { text: string }) { return <>{text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((x, i) => (x.startsWith("**") ? <strong key={i} className="font-semibold text-bright">{x.slice(2, -2)}</strong> : x.startsWith("`") ? <code key={i} className="rounded bg-pit px-1 py-0.5 font-mono text-[0.92em] text-bright">{x.slice(1, -1)}</code> : x))}</>; }
