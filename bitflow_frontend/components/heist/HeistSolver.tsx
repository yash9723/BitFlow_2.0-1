"use client";
/**
 * components/heist/HeistSolver.tsx — the answer side of a Silicon Heist challenge (app/heist/[id]/page.tsx) or of a famous bug's step (app/famous-bugs/[slug]/page.tsx): write the
 * answer, take hints, submit to /api/heist/[id] for formal grading, read the writeup once solved. Drafts stay in this
 * browser (localStorage); the server stores only attempts, hints and the solve.
 */
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Readme from "@/components/Readme";
import PixelLoader from "@/components/pixel/PixelLoader";
import type { HeistKind } from "@/lib/heist/types";

const Editor = dynamic(() => import("@/components/Editor"), {
  ssr: false,
  loading: () => <div className="h-full grid place-items-center bg-pit"><PixelLoader label="Loading the editor…" /></div>,
});

interface Props {
  id: string; kind: HeistKind; signedIn: boolean;
  starter: string; answerHelp: string; inputs: string[]; maxCycles: number;
  hintCosts: number[]; hints: string[]; worth: number; points: number;
  solved: boolean; earned: number; writeup: string | null;
  /** The answer is assertions, not a whole design. */ property?: boolean;
  /** Where signing in comes back to, when the challenge isn't shown under /heist. */ back?: string;
}

type Verdict = { tone: "ok" | "miss" | "error"; text: string } | null;

export default function HeistSolver(p: Props) {
  const draftKey = `heist:${p.id}`;
  const [answer, setAnswer] = useState(p.starter);
  const [hints, setHints] = useState(p.hints);
  const [worth, setWorth] = useState(p.worth);
  const [solved, setSolved] = useState(p.solved);
  const [earned, setEarned] = useState(p.earned);
  const [writeup, setWriteup] = useState(p.writeup);
  const [busy, setBusy] = useState<"" | "hint" | "submit">("");
  const [verdict, setVerdict] = useState<Verdict>(null);

  useEffect(() => {
    const saved = localStorage.getItem(draftKey);
    if (saved) setAnswer(saved);
  }, [draftKey]);
  useEffect(() => {
    if (answer === p.starter) localStorage.removeItem(draftKey);
    else localStorage.setItem(draftKey, answer);
  }, [answer, draftKey, p.starter]);

  async function post(body: object) {
    const res = await fetch(`/api/heist/${p.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return { ok: res.ok, data: await res.json().catch(() => ({ error: "The server didn't answer." })) };
  }

  async function takeHint() {
    const nextCost = p.hintCosts[hints.length];
    if (!confirm(`This hint costs ${nextCost} points off this challenge. Take it?`)) return;
    setBusy("hint");
    const { ok, data } = await post({ action: "hint" });
    setBusy("");
    if (!ok) return setVerdict({ tone: "error", text: data.error ?? "Couldn't get the hint." });
    setHints(data.hints); setWorth(data.worth);
  }

  async function submit() {
    setBusy("submit"); setVerdict(null);
    const { ok, data } = await post({ answer });
    setBusy("");
    if (!ok) return setVerdict({ tone: "error", text: data.error ?? "Something went wrong." });
    if (!data.solved) return setVerdict({ tone: "miss", text: data.message });
    setSolved(true); setEarned(data.points); setWriteup(data.writeup);
    setVerdict({ tone: "ok", text: data.firstSolve ? `Solved. +${data.points} points.` : "Solved again. Your points are already counted." });
  }

  const code = p.kind !== "trigger" && p.kind !== "division";
  const nextCost = p.hintCosts[hints.length];

  return (
    <section aria-labelledby="answer" className="min-w-0 space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="answer" className="font-term text-[12px] uppercase tracking-[0.16em] text-pale">Your answer</h2>
        <span className="font-term text-[12px] text-ghost">
          {solved ? <span className="text-phosphor">Solved · {earned} pts</span> : <>Worth <span className="text-phosphor">{worth}</span> of {p.points}</>}
        </span>
      </div>
      <p className="text-[13px] text-ghost">{p.answerHelp}</p>
      {p.kind === "trigger" && (
        <p className="font-term text-[11px] text-dim">Columns: {p.inputs.join(", ")} · up to {p.maxCycles} lines · e.g. <code>1 7f</code></p>
      )}

      {code ? (
        <div className="h-[420px] overflow-hidden rounded-xl border border-rim">
          <Editor value={answer} onChange={setAnswer} language="verilog" lint={p.kind !== "detect" && !p.property} />
        </div>
      ) : p.kind === "division" ? (
        <input value={answer} onChange={(e) => setAnswer(e.target.value)} spellCheck={false} autoComplete="off" aria-label="A division, like 22 / 7" placeholder="22 / 7"
               className="w-full rounded-xl border border-rim bg-black/30 p-4 font-term text-[15px] text-bright focus:outline-none focus:ring-2 focus:ring-phosphor" />
      ) : (
        <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={10} spellCheck={false}
                  aria-label="Trigger sequence, one line per clock cycle"
                  placeholder={p.inputs.map(() => "0").join(" ")}
                  className="w-full rounded-xl border border-rim bg-black/30 p-4 font-term text-[13px] text-bright focus:outline-none focus:ring-2 focus:ring-phosphor" />
      )}

      <div className="flex flex-wrap items-center gap-3">
        {p.signedIn ? (
          <button onClick={submit} disabled={!!busy || !answer.trim()}
                  className="rounded-lg bg-phosphor px-4 py-2 font-term text-[13px] text-void disabled:opacity-50">
            {busy === "submit" ? "Checking with the solver…" : "Submit for grading"}
          </button>
        ) : (
          <Link href={`/login?next=${encodeURIComponent(p.back ?? `/heist/${p.id}`)}`} className="rounded-lg bg-phosphor px-4 py-2 font-term text-[13px] text-void">Sign in to submit</Link>
        )}
        {code && answer !== p.starter && (
          <button onClick={() => setAnswer(p.starter)} className="font-term text-[12px] text-dim hover:text-pale">Start over</button>
        )}
      </div>

      {verdict && (
        <p role="status" className={`rounded-lg border px-4 py-3 text-[13px] ${verdict.tone === "ok" ? "border-phosphor/50 text-phosphor" : verdict.tone === "miss" ? "border-warn/50 text-warn" : "border-rim text-pale"}`}>
          {verdict.text}
        </p>
      )}

      {(hints.length > 0 || (!solved && nextCost !== undefined && p.signedIn)) && (
        <div className="space-y-2">
          <h3 className="font-term text-[11px] uppercase tracking-[0.16em] text-dim">Hints</h3>
          {hints.map((h, i) => (
            <div key={i} className="rounded-lg border border-rim px-4 py-3 text-[13px]"><Readme prose md={h} /></div>
          ))}
          {!solved && nextCost !== undefined && p.signedIn && (
            <button onClick={takeHint} disabled={!!busy} className="font-term text-[12px] text-info hover:underline disabled:opacity-50">
              {busy === "hint" ? "Opening…" : `Take hint ${hints.length + 1} (−${nextCost} points)`}
            </button>
          )}
        </div>
      )}

      {writeup && (
        <div className="rounded-xl border border-phosphor/30 p-5">
          <h3 className="font-term text-[11px] uppercase tracking-[0.16em] text-phosphor">Writeup</h3>
          <div className="mt-2"><Readme prose md={writeup} /></div>
        </div>
      )}
    </section>
  );
}
