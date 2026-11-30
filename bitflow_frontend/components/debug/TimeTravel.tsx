"use client";
/**
 * components/debug/TimeTravel.tsx — the time-travel debugger (lib/debug.ts). Runs the learner's design
 * again with the testbench's failure messages time-stamped, then lets them step it one clock cycle at
 * a time, jump to the first failure or the first X, and ask why any signal has its value: each answer
 * names the line that set it and the values it read, and following one of those goes back in time.
 * Nothing is graded or saved; only the learner's own code and the public testbench are used.
 */
import { type KeyboardEvent, useMemo, useState } from "react";
import type { SimulateResponse } from "@/lib/types";
import { parseVcd, type ParsedVcd } from "@/lib/vcd-parser";
import { failTimes, firstX, frameAt, frames, instrumentFails, shown, snapshot, why, type Failure, type Frame, type WhyStep } from "@/lib/debug";

import { dutScope, timeText } from "@/lib/trace";
import type { SourceFile } from "@/lib/verilog-lang";

interface Props {
  /** The design files and the testbench (named "tb.v"), for finding the lines that drive a signal. */
  files: SourceFile[];
  /** The whole design and the testbench, as they are simulated. */
  design: string;
  testbench: string;
  /** Simulate the design with this testbench (the page's usual run, nothing saved). */
  run: (testbench: string) => Promise<SimulateResponse>;
  /** Highlight a line in the editor. */
  reveal: (file: string, line: number) => void;
}

interface Loaded { vcd: ParsedVcd; list: Frame[]; fails: Failure[]; x: { index: number; names: string[] } | null }

const btn = "px-2.5 py-1 rounded border border-rim/60 text-[13px] text-ghost hover:text-bright hover:border-rim disabled:opacity-40 disabled:hover:text-ghost transition-colors";

function decode(b64: string): string {
  try { return new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); } catch { return ""; }
}

export default function TimeTravel({ files, design, testbench, run, reveal }: Props) {
  const [state, setState] = useState<"idle" | "running" | "ready" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Loaded | null>(null);
  const [idx, setIdx] = useState(0);
  const [chain, setChain] = useState<WhyStep[]>([]);

  async function start() {
    setState("running"); setError(null); setChain([]);
    try {
      const res = await run(instrumentFails(testbench));
      const b64 = res.waveform?.vcd_base64;
      if (!b64) {
        const tail = res.stdout.split("\n").filter((l) => /error|warn/i.test(l)).slice(-3).join("\n");
        throw new Error(tail || "This run made no waveform. The testbench needs $dumpfile and $dumpvars.");
      }
      const vcd = parseVcd(decode(b64), dutScope(design, testbench) ?? undefined);
      const list = frames(vcd);
      if (!list.length) throw new Error("The waveform is empty: nothing changed during the run.");
      const fails = failTimes(res.stdout);
      setData({ vcd, list, fails, x: firstX(vcd, list) });
      setIdx(fails.length ? frameAt(list, fails[0].time) : 0);
      setState("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  }

  const rows = useMemo(() => (data ? snapshot(data.vcd, data.list, idx) : []), [data, idx]);
  const go = (i: number) => data && setIdx(Math.max(0, Math.min(data.list.length - 1, i)));
  const ask = (name: string, t: number, keep: number) => {
    if (!data) return;
    const step = why(files, data.vcd, name, t);
    setChain([...chain.slice(0, keep), step]);
    if (step.file && step.line) reveal(step.file, step.line);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); go(idx - 1); }
    if (e.key === "ArrowRight") { e.preventDefault(); go(idx + 1); }
  };

  if (state !== "ready" || !data) {
    return (
      <div className="h-full overflow-auto p-4 space-y-3 text-[14px] text-pale">
        <h3 className="text-[15px] font-semibold text-bright">Time-travel debugger</h3>
        <p className="max-w-prose text-ghost">Step through your run one clock cycle at a time, jump straight to the first failing check, and ask why any signal has its value. Each answer shows the line that set it and the values it read; follow one to go back in time.</p>
        <button type="button" className="px-3 py-1.5 rounded border border-phosphor/60 bg-phosphor/10 text-phosphor text-[14px] hover:bg-phosphor/20 disabled:opacity-50" disabled={state === "running"} onClick={start}>
          {state === "running" ? "Running your design…" : "Start debugging"}
        </button>
        <p className="text-[12px] text-dim">Runs your design again with the testbench&apos;s failure messages time-stamped. Nothing is graded or saved.</p>
        {error && <pre role="alert" className="whitespace-pre-wrap rounded border border-danger/40 bg-danger/10 p-2 text-[13px] text-danger">{error}</pre>}
      </div>
    );
  }

  const { vcd, list, fails, x } = data, f = list[idx];
  const here = fails.filter((fl) => frameAt(list, fl.time) === idx);
  const at = (t: number) => timeText(t, vcd.timescale);
  const label = f.edge === null && list.length > 1 && list[1].edge !== null ? "Before the first clock edge" : f.edge !== null ? `Cycle ${idx}` : `Step ${idx + 1}`;

  return (
    <div className="h-full overflow-auto p-3 space-y-3 outline-none" tabIndex={0} onKeyDown={onKey} aria-label="Time-travel debugger">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={() => go(idx - 1)} disabled={idx === 0} aria-label="Previous cycle">◀</button>
        <input type="range" min={0} max={list.length - 1} value={idx} onChange={(e) => go(+e.target.value)} className="w-40 accent-[#00e87a]" aria-label="Cycle" />
        <button type="button" className={btn} onClick={() => go(idx + 1)} disabled={idx === list.length - 1} aria-label="Next cycle">▶</button>
        <span className="text-[13px] text-pale tabular-nums">{label} · {at(f.time)}</span>
        <span className="flex-1" />
        <button type="button" className={btn} disabled={!fails.length} onClick={() => go(frameAt(list, fails[0].time))}>
          {fails.length ? `First failure (${fails.length})` : "No failures"}
        </button>
        <button type="button" className={btn} disabled={!x} onClick={() => x && go(x.index)}>{x ? "First X" : "No X"}</button>
        <button type="button" className={btn} onClick={start}>Run again</button>
      </div>

      {here.length > 0 && (
        <div role="status" className="rounded border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-[13px] text-danger">
          {here.map((fl, i) => <div key={i}>{at(fl.time)}: {fl.text}</div>)}
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <table className="w-full font-mono text-[13px]">
          <thead><tr className="text-left text-[11px] text-dim"><th className="font-normal py-1">Signal</th><th className="font-normal py-1">Value</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className={`border-t border-rim/30 hover:bg-white/5 ${chain[0]?.name === r.name ? "bg-info/10" : ""}`}>
                <td className="py-1 pr-2 text-pale">
                  <button type="button" className="text-left hover:text-bright" onClick={() => ask(r.name, f.time, 0)} aria-label={`Why is ${r.name} ${shown(r.value)}?`}>{r.name}</button>
                </td>
                <td className={`py-1 tabular-nums ${r.unknown ? "text-warn" : r.changed ? "text-phosphor font-bold" : "text-ghost"}`}>{shown(r.value)}{r.changed ? " •" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="space-y-2">
          {!chain.length && <p className="text-[13px] text-dim">Click a signal to ask why it has that value. Values marked • changed this cycle.</p>}
          {chain.map((s, k) => (
            <div key={k} className="rounded-lg border border-rim/50 bg-pit/60 p-2.5 space-y-1.5 text-[13px]">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-mono text-bright">{s.name} = {shown(s.value)}</span>
                <button type="button" className="text-[12px] text-info hover:underline" onClick={() => go(frameAt(list, s.setAt))}>go to {at(s.setAt)}</button>
              </div>
              <p className="text-pale">
                {s.kind === "clocked" ? `A register: it took this value at the clock edge at ${at(s.setAt)}, from what line ${s.line} read just before that edge.`
                  : s.kind === "comb" ? `Combinational: line ${s.line} works it out from these values at the same moment.`
                  : s.kind === "input" ? `An input: the testbench sets it (line ${s.line} of ${s.file}).`
                  : "No line in your design drives it by this name."}
              </p>
              {s.source && s.line && (
                <button type="button" className="block w-full text-left rounded bg-void px-2 py-1 font-mono text-[12px] text-pale hover:text-bright" onClick={() => s.file && reveal(s.file, s.line!)}>
                  <span className="text-dim">{s.line}</span>  {s.source}
                </button>
              )}
              {s.inputs.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {s.inputs.map((inp) => (
                    <button key={inp.name} type="button" className="rounded border border-rim/60 px-2 py-0.5 font-mono text-[12px] text-ghost hover:text-bright hover:border-info"
                            onClick={() => { ask(inp.name, s.sampledAt, k + 1); go(frameAt(list, s.sampledAt)); }} aria-label={`Why was ${inp.name} ${shown(inp.value)}?`}>
                      {inp.name} = {shown(inp.value)} ←
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
