"use client";
/** Steps through an assessment's editor timeline (lib/timeline.ts): the code at each edit, with pastes and time away marked. */
import { useMemo, useState } from "react";
import { replayFrames, type TimelineEvent, type TimelineFile } from "@/lib/timeline";

export interface ReplayProblem { slug: string; title: string; events: TimelineEvent[]; signals: string[] }

const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export default function TimelineReplay({ startedAt, problems }: { startedAt: number; problems: ReplayProblem[] }) {
  const [which, setWhich] = useState(0);
  const [file, setFile] = useState<TimelineFile>("d");
  const [at, setAt] = useState<number | null>(null);
  const p = problems[which];
  const frames = useMemo(() => (p ? replayFrames(p.events, file) : []), [p, file]);
  const i = at === null ? frames.length - 1 : Math.min(at, frames.length - 1);
  const marks = useMemo(() => (p?.events ?? []).filter((e) => e.k === "p" || e.k === "b" || e.k === "v"), [p]);

  if (!p) return <p className="text-[13px] text-ghost">No problems in this assessment.</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Problem">
        {problems.map((q, n) => (
          <button key={q.slug} role="tab" aria-selected={n === which} onClick={() => { setWhich(n); setAt(null); }}
                  className={`px-3 py-1 rounded-lg border text-[12px] ${n === which ? "border-phosphor/50 text-phosphor" : "border-rim text-ghost hover:text-pale"}`}>
            {q.title}
          </button>
        ))}
      </div>
      {p.signals.length > 0 && <ul className="text-[12px] text-ghost list-disc pl-5">{p.signals.map((s) => <li key={s}>{s}</li>)}</ul>}

      <div className="flex flex-wrap items-center gap-3 text-[12px]">
        <div className="flex gap-1" role="radiogroup" aria-label="File">
          {([["d", "design"], ["t", "testbench"]] as const).map(([f, label]) => (
            <button key={f} role="radio" aria-checked={file === f} onClick={() => { setFile(f); setAt(null); }}
                    className={`px-2 py-0.5 rounded border font-mono text-[11px] ${file === f ? "border-info/50 text-info" : "border-rim text-dim"}`}>{label}</button>
          ))}
        </div>
        {frames.length > 0 && (
          <>
            <input type="range" min={0} max={frames.length - 1} value={i} onChange={(e) => setAt(Number(e.target.value))}
                   aria-label="Point in the timeline" className="flex-1 min-w-[160px]" />
            <span className="font-mono text-pale">{clock(frames[i].t - startedAt)}</span>
            <span className="text-dim">edit {i + 1} of {frames.length}</span>
          </>
        )}
      </div>

      {frames.length ? (
        <pre className="max-h-[60vh] overflow-auto bg-void border border-rim rounded-lg p-3 text-[12px] font-mono text-pale whitespace-pre">{frames[i].text}</pre>
      ) : (
        <p className="text-[13px] text-ghost">Nothing was recorded for this file.</p>
      )}

      {marks.length > 0 && (
        <details className="text-[12px] text-ghost">
          <summary className="cursor-pointer hover:text-pale">Pastes and time away ({marks.length})</summary>
          <ul className="mt-2 space-y-0.5 font-mono">
            {marks.map((e, n) => (
              <li key={n}>{clock(e.t - startedAt)} {e.k === "p" ? `pasted ${e.n} characters into the ${e.f === "d" ? "design" : "testbench"}` : e.k === "b" ? "left the page" : "came back"}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
