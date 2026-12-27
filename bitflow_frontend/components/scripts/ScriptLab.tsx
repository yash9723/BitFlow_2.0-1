"use client";
/**
 * components/scripts/ScriptLab.tsx — Python on one side, real chip reports and what the script prints on the other. The script runs in this browser (hooks/usePython.ts). For a task it's then run on
 * files that nobody has seen, which the server draws and signs, and the server compares what it printed (lib/scripts/judge.ts).
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import CodeBox, { type Mark } from "@/components/CodeBox";
import { Rich } from "@/components/firmware/FirmwareLab";
import { usePython } from "@/hooks/usePython";
import ChipStage from "@/components/scripts/ChipStage";
import type { Files, Ran } from "@/lib/scripts/py-worker";
import type { Task } from "@/lib/scripts/tasks";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const BUTTON = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright disabled:opacity-40 aria-pressed:border-phosphor aria-pressed:text-bright ${FOCUS}`, GO = `rounded-md bg-phosphor px-4 py-1.5 text-body font-semibold text-void transition-colors hover:bg-phosphor-glow disabled:opacity-50 ${FOCUS}`;
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage is off: the page still works */ } } };
/** Lines of a file that are drawn at once: a real report can have ten thousand, and a browser would choke on them. */
const LINES = 1500, count = (name: string) => navigator.sendBeacon?.(`/api/core/event?name=${name}`), n = (v: number) => v.toLocaleString("en");

/** The tasks whose reports are about a chip we can show, and which one it is. scripts.check.ts makes sure that they belong together. */
export const CHIPS: Record<string, "uart" | "fifo"> = { failing: "uart", blame: "uart", where: "fifo", corners: "fifo" };

type Props = { signedIn: boolean; /** Whose sample files: a task's id. */ files: string } & ({ task: Task & { saved: string | null; done: boolean }; source?: undefined } | { task?: undefined; source: string });
export default function ScriptLab({ signedIn, files: which, task, source }: Props) {
  const start = task?.start ?? source!, key = `py:${task?.id ?? "example"}`;
  const [code, setCode] = useState(start), [files, setFiles] = useState<Files | null>(null), [prints, setPrints] = useState(""), [open, setOpen] = useState(""), [all, setAll] = useState(false), [ran, setRan] = useState<Ran | null>(null), [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<{ right: boolean; say: string; xp: number } | null>(null), [solved, setSolved] = useState(task?.done ?? false), [hints, setHints] = useState(0), [shown, setShown] = useState(false), [mark, setMark] = useState<{ file: string; lines: [number, number] } | null>(null);
  const { state, wake, run: python, stop } = usePython(), counted = useRef(false), view = useRef<HTMLPreElement>(null);

  useEffect(() => { let here = true; void fetch(`/scripts/${which}.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error()))).then((d: { files: Files; prints: string }) => { if (!here) return; setFiles(d.files); setPrints(d.prints); setOpen(Object.keys(d.files)[0]); }).catch(() => here && setError("The files couldn't be loaded. Reload the page to try again.")); return () => { here = false; }; }, [which]);
  useEffect(() => { const mine = store.get(key) ?? task?.saved ?? null; if (mine) setCode(mine); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (task) void wake(); }, [task, wake]);      // it takes a while the first time: that's while the task is being read
  useEffect(() => { const v = view.current; if (!v) return; if (mark?.file !== open) { v.scrollTo(0, 0); return; } const m = v.querySelector("mark"); if (m) v.scrollTo(0, Math.max(0, m.offsetTop - v.offsetTop - 60)); v.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [open, mark]);

  const change = (c: string) => { setCode(c); store.set(key, c); setVerdict(null); };
  const run = async () => { if (busy || !files) return; if (!counted.current) { counted.current = true; count("scripts-run"); } setBusy("run"); setError(null); setVerdict(null); setRan(await python(code, files)); setBusy(null); };
  const post = async <T,>(path: string, body: object): Promise<T | null> => { const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => null) as T | null; if (!r) setError("The server didn't answer. Check your connection and try again."); return r; };
  const check = async () => {
    if (busy || !task || !files) return; setBusy("check"); setError(null); setVerdict(null);
    try {
      const first = await python(code, files); setRan(first); if (first.error) return;
      const d = await post<{ ok: true; ticket: string; sets: string[] } | { ok: false; error: string }>("/api/scripts/draw", { id: task.id }); if (!d) return; if (!d.ok) { setError(d.error); return; }
      const outputs: string[] = []; for (const z of d.sets) { const r = await python(code, z); if (r.error) { setVerdict({ right: false, say: `It works on these files${outputs.length ? ` and ${outputs.length} others` : ""}, but on another chip it stopped${r.line ? ` at line ${r.line}` : ""}: ${r.error}`, xp: 0 }); return; } outputs.push(r.out.slice(0, 20_000)); }
      const v = await post<{ ok: true; right: boolean; say: string; xp: number } | { ok: false; error: string }>("/api/scripts/check", { id: task.id, ticket: d.ticket, outputs, source: code }); if (!v) return; if (!v.ok) { setError(v.error); return; } setVerdict(v); if (v.right) setSolved(true);
    } finally { setBusy(null); }
  };

  const names = files ? Object.keys(files) : [], text = files?.[open] ?? "", lines = useMemo(() => text.replace(/\n$/, "").split("\n"), [text]), marks: Mark[] = ran?.error && ran.line ? [{ line: ran.line, severity: "error" }] : [], trimmed = (s: string) => s.replace(/[ \t\r]+$/gm, "").trimEnd(), same = !!ran && !ran.error && !!prints && trimmed(ran.out) === prints;
  const waiting = state === "starting" ? "Getting Python ready. The first time that's 5.6 MB." : null;
  const chip = CHIPS[which], setups = chip ? names.filter((x) => /(setup|path)\.rpt$/.test(x)) : [], about = setups.includes(open) ? open : setups[0], cut = mark?.file === open ? mark.lines : null, show = all || (cut && cut[1] >= LINES) ? lines : lines.slice(0, LINES);
  const stage = chip && (files && about ? <ChipStage chip={chip} report={files[about]} onShow={(l) => { setOpen(about); setMark({ file: about, lines: l }); }} /> : <div aria-hidden className="aspect-[3/2] rounded-2xl bg-[#080c11] lg:aspect-[5/2]" />);
  return (
    <>
    {!task && stage && <div className="mb-10">{stage}</div>}
    <div className="grid gap-x-8 gap-y-8 lg:grid-cols-2" onPointerEnter={() => void wake()} onFocus={() => void wake()}>
      <section aria-label="Your script" className="flex min-w-0 flex-col">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button type="button" className={GO} disabled={!!busy || !files} onClick={run}>{busy === "run" ? "Running…" : "Run"}</button>
          {task && signedIn && <button type="button" className={`${GO} !bg-info`} disabled={!!busy || !files} onClick={check}>{busy === "check" ? "Checking…" : "Check my answer"}</button>}
          {busy && <button type="button" className={BUTTON} onClick={() => stop()}>Stop</button>}
          {!busy && code !== start && <button type="button" className={BUTTON} onClick={() => change(start)}>Start over</button>}
          {task && !signedIn && <p className="text-small text-ghost"><Link href={`/login?next=${encodeURIComponent(`/scripts/${task.id}`)}`} className="text-pale underline decoration-rim underline-offset-4 hover:text-bright">Sign in</Link> to have your answer checked.</p>}
        </div>
        <div aria-live="polite" className="space-y-2 text-body text-pretty [&:not(:empty)]:mb-4">
          {waiting && <p className="text-small text-ghost">{waiting}</p>}
          {error && <p role="alert" className="text-danger">{error}</p>}
          {verdict && <div className={`rounded-xl border p-5 ${verdict.right ? "border-phosphor/40" : "border-warn/40"}`}><p className="text-lead font-semibold text-bright">{verdict.right ? "That's it" : "Not yet"}</p><p className="mt-1.5 whitespace-pre-wrap break-words text-pale">{verdict.say}</p>{verdict.xp > 0 && <p className="mt-2 text-small text-phosphor">+{verdict.xp} XP</p>}</div>}
          {task && solved && !verdict && <p className="text-small text-phosphor">You&apos;ve solved this one.</p>}
        </div>
        <div className="h-[380px] lg:h-auto lg:min-h-[560px] lg:flex-1"><CodeBox lang="python" label="Your Python" code={code} onChange={change} readOnly={false} messages={marks} line={0} onRun={run} /></div>
        {task && <div className="mt-3">{task.hints.slice(0, hints).map((h, i) => <p key={i} className="mt-2 max-w-[62ch] text-body text-pretty text-pale"><span className="text-ghost">Hint {i + 1}. </span><Rich text={h} /></p>)}{hints < task.hints.length && <button type="button" onClick={() => setHints(hints + 1)} className={`mt-3 text-small text-pale underline decoration-rim underline-offset-4 hover:text-bright ${FOCUS}`}>{hints ? "Another hint" : "Give me a hint"}</button>}</div>}
      </section>

      <div className="flex min-w-0 flex-col gap-6">
        <section aria-label="What it prints" className="overflow-hidden rounded-xl border border-rim bg-shaft">
          <div className="flex items-baseline justify-between gap-4 px-4 pb-1.5 pt-3"><h2 className="text-small font-semibold text-bright">What it prints</h2>{ran && !ran.error && <p className="text-small tabular-nums text-ghost">{ran.ms < 1 ? "under 1 ms" : `${n(Math.round(ran.ms))} ms`}</p>}</div>
          <pre role="log" aria-label="Output" tabIndex={0} className="m-0 max-h-[340px] min-h-[132px] overflow-auto whitespace-pre-wrap break-words px-4 pb-3 pt-1.5 font-mono text-[13px] leading-[1.6] text-pale focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-phosphor">{ran ? <>{ran.out}{ran.error && <span role="alert" className="text-danger">{ran.line ? `Line ${ran.line}: ` : ""}{ran.error}</span>}{!ran.out && !ran.error && <span className="text-dim">Nothing. Use print() to see something here.</span>}</> : <span className="text-dim">Press Run, or Ctrl+Enter in the code.</span>}</pre>
          {task && prints && <div className="border-t border-rim px-4 py-3 text-small text-pretty">{same ? <p className="text-phosphor">Right for these files.{!solved && (signedIn ? " Now have it checked on other chips." : "")}</p> : <><button type="button" aria-expanded={shown} onClick={() => setShown(!shown)} className={`text-pale underline decoration-rim underline-offset-4 hover:text-bright ${FOCUS}`}>What it should print for these files</button>{shown && <pre className="mt-2 overflow-x-auto font-mono text-[13px] leading-[1.6] text-pale">{prints}</pre>}</>}</div>}
        </section>

        <section aria-label="Files" className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-rim bg-shaft">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rim px-4 py-2.5">
            {names.length > 4 ? <label className="flex min-w-0 flex-1 items-center gap-3 text-small text-ghost"><span className="shrink-0">{names.length} files</span><select value={open} onChange={(e) => { setOpen(e.target.value); setAll(false); }} className={`min-w-0 flex-1 rounded-md border border-rim bg-pit px-2 py-1.5 font-mono text-[13px] text-bright ${FOCUS}`}>{names.map((x) => <option key={x}>{x}</option>)}</select></label>
              : <div role="group" aria-label="Files" className="flex flex-wrap gap-2">{names.map((x) => <button key={x} type="button" aria-pressed={x === open} onClick={() => { setOpen(x); setAll(false); }} className={`${BUTTON} font-mono`}>{x}</button>)}</div>}
            {files && <p className="ml-auto text-small tabular-nums text-ghost">{n(lines.length)} {lines.length === 1 ? "line" : "lines"}</p>}
          </div>
          <pre ref={view} tabIndex={0} aria-label={open ? `The file ${open}` : "File"} className="m-0 h-[340px] overflow-auto px-4 py-3 font-mono text-[12px] leading-[1.55] text-pale focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-phosphor lg:h-auto lg:min-h-[340px] lg:max-h-[620px] lg:flex-1">{files ? (cut ? <>{show.slice(0, cut[0]).join("\n")}{cut[0] ? "\n" : ""}<mark className="block bg-phosphor/10 text-bright shadow-[inset_2px_0_0_rgb(var(--c-phosphor))]">{show.slice(cut[0], cut[1] + 1).join("\n")}</mark>{show.slice(cut[1] + 1).join("\n")}</> : show.join("\n")) : <span className="text-dim">Loading the files…</span>}</pre>
          {lines.length > show.length && <button type="button" onClick={() => setAll(true)} className={`border-t border-rim px-4 py-2 text-left text-small text-pale hover:text-bright ${FOCUS}`}>These are the first {n(LINES)} lines. Show all {n(lines.length)}</button>}
        </section>
      </div>
    </div>
    {task && stage && <div className="mt-10">{stage}</div>}
    </>
  );
}
