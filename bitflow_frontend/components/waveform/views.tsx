"use client";
/**
 * components/waveform/views.tsx — the waveform viewer with something to say above it: a failing test beside the
 * expected one, and a counterexample from formal verification.
 */
import React, { useState } from "react";
import WaveformPanel from "@/components/WaveformPanel";
import { type TraceStep, REVEAL_LINE } from "@/lib/trace";
import type { ParsedVcd } from "@/lib/vcd-parser";

/** The learner's own signals on the first failing hidden test (from the submit response). */
export function FailingWaveformView({ data }: {
  data: { testcaseId: string | null; waveform: ParsedVcd; mismatches?: { from: number; to: number; }[]; trace?: TraceStep[]; };
}) {
  const test = data.testcaseId ? `failing test ${data.testcaseId}` : "the failing test";
  const diff = data.mismatches;
  const [markAt, setMarkAt] = useState<{ time: number; } | undefined>();
  const [active, setActive] = useState<number | null>(null);
  const goStep = (i: number, step: TraceStep) => {
    setActive(i);
    setMarkAt({ time: step.time });
    if (step.line) window.dispatchEvent(new CustomEvent(REVEAL_LINE, { detail: step.line }));
  };
  return (
    <div className="space-y-1">
      {data.trace && data.trace.length > 0 && (
        <div className="rounded border border-danger/40 bg-danger/5 p-2 space-y-1.5" aria-label="Trace the bug">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-danger">Trace the bug</span>
            <span className="font-mono text-[9px] text-dim">Click a step: the line lights up in your code and the waveform jumps there.</span>
          </div>
          <ol className="space-y-1">
            {data.trace.map((step, i) => (
              <li key={i}>
                <button type="button" onClick={() => goStep(i, step)}
                  className={`w-full text-left rounded px-2 py-1.5 font-mono text-[11px] border transition-colors ${active === i ? "border-danger/60 bg-danger/10" : "border-transparent hover:border-rim hover:bg-void/40"}`}>
                  <span className="text-danger font-bold mr-1.5">{i + 1}.</span>
                  <span className="text-pale">{step.title}</span>
                  {step.detail && <span className="block whitespace-pre-wrap text-ghost mt-0.5 pl-4">{step.detail}</span>}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="font-mono text-[9px] text-dim">
        {diff
          ? <>Your design on {test}. Each output is shown twice: &ldquo;yours&rdquo; and &ldquo;expected&rdquo; (a correct design on the same test).{" "}
            {diff.length
              ? <span className="text-danger">Red bands mark where they differ; the first difference is at t={diff[0].from}.</span>
              : "They match on this test, so the failure comes from the test's own checks (such as timing or printed output)."}</>
          : <>Your design on {test}: only signals inside your module are shown.</>}
      </p>
      <div className={`h-64 border rounded overflow-hidden ${diff?.length ? "border-danger/40" : "border-rim/60"}`}>
        <WaveformPanel parsedVcd={data.waveform} highlights={diff} markAt={markAt} />
      </div>
    </div>
  );
}
/** Shortest input sequence (from reset) where the learner's outputs differ from a correct design. */
export function CounterexampleView({ data }: { data: { cycles: number; waveform: ParsedVcd; }; }) {
  return (
    <div className="space-y-1">
      <p className="font-mono text-[9px] text-dim">
        Where your design goes wrong: starting from reset, these inputs make your outputs (&ldquo;yours&rdquo;) differ
        from a correct design (&ldquo;expected&rdquo;) after {data.cycles} clock step{data.cycles === 1 ? "" : "s"}.
        It is the shortest such sequence.
      </p>
      <div className="h-64 border border-warn/40 rounded overflow-hidden">
        <WaveformPanel parsedVcd={data.waveform} />
      </div>
    </div>
  );
}
