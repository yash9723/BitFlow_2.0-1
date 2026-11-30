"use client";
/**
 * components/EquivalencePanel.tsx — the sandbox's equivalence checker: is the design in the editor
 * still equivalent to a reference (a saved version of this project, or pasted code)? The server builds
 * a miter of the two and searches, from reset, for the shortest input sequence where their outputs
 * differ (POST /api/equivalence); if there's none, k-induction tries to prove it for every length.
 * A difference comes with its waveform: the inputs, and both designs' outputs side by side.
 */
import { useEffect, useMemo, useState } from "react";
import WaveformPanel from "@/components/WaveformPanel";
import { parseVcd } from "@/lib/vcd-parser";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** The design in the editor: the revision being checked. */
  design: string;
  /** The open project, if any, to compare against one of its saved versions. */
  projectId: string | null;
}

type Result =
  | { status: "differs"; cycles: number; vcd_base64: string }
  | { status: "no_difference"; cycles: number; proven?: boolean }
  | { status: "unknown"; reason?: string };

interface Version { id: string; createdAt: string; message: string | null }

export default function EquivalencePanel({ isOpen, onClose, design, projectId }: Props) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [pick, setPick] = useState<string>("paste");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !projectId) return;
    fetch(`/api/projects/${projectId}/versions`).then((r) => (r.ok ? r.json() : { versions: [] }))
      .then((d) => setVersions(d.versions ?? [])).catch(() => setVersions([]));
  }, [isOpen, projectId]);

  async function choose(id: string) {
    setPick(id); setResult(null);
    if (id === "paste" || !projectId) return;
    const r = await fetch(`/api/projects/${projectId}/versions?v=${encodeURIComponent(id)}`);
    const d = await r.json().catch(() => ({}));
    setReference(d.version?.designCode ?? "");
  }

  async function check() {
    setBusy(true); setError(null); setResult(null);
    try {
      const r = await fetch("/api/equivalence", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goldCode: reference, gateCode: design, cycles: 16 }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setError(d.error ?? `The check failed (${r.status}).`);
      else setResult(d);
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  const trace = useMemo(() => {
    if (result?.status !== "differs") return null;
    try { return parseVcd(new TextDecoder().decode(Uint8Array.from(atob(result.vcd_base64), (c) => c.charCodeAt(0)))); } catch { return null; }
  }, [result]);

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 bg-void/80 flex items-center justify-center p-2 sm:p-4" onClick={onClose}
         role="dialog" aria-modal="true" aria-label="Equivalence check">
      <div className="w-full max-w-5xl h-[88vh] flex flex-col bg-pit border border-rim rounded" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-rim">
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] text-bright uppercase tracking-widest">Equivalence check</span>
            <span className="font-mono text-[9px] text-dim">Yosys miter · SAT · k-induction</span>
          </div>
          <button className="font-mono text-[10px] text-bright hover:underline" onClick={onClose}>Close</button>
        </div>

        <div className="flex-1 overflow-auto p-3 space-y-3 text-[13px]">
          <p className="text-ghost max-w-prose">Did your change keep the behaviour the same? Pick the reference design: the design in the editor is checked against it, same ports, from reset.</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-pale">Reference
              <select className="rounded border border-rim/60 bg-void px-2 py-1 text-[13px] text-bright" value={pick} onChange={(e) => choose(e.target.value)} aria-label="Reference design">
                <option value="paste">Paste a design</option>
                {versions.map((v) => <option key={v.id} value={v.id}>{v.message || "Saved version"} · {new Date(v.createdAt).toLocaleString()}</option>)}
              </select>
            </label>
            <button type="button" className="px-3 py-1 rounded border border-phosphor/60 bg-phosphor/10 text-phosphor hover:bg-phosphor/20 disabled:opacity-50" disabled={busy || !reference.trim()} onClick={check}>
              {busy ? "Checking…" : "Check equivalence"}
            </button>
          </div>
          <textarea className="w-full h-40 rounded border border-rim/60 bg-void p-2 font-mono text-[12px] text-pale" spellCheck={false} placeholder="module ... endmodule  (the reference design)"
                    aria-label="Reference design code" value={reference} onChange={(e) => { setReference(e.target.value); setPick("paste"); setResult(null); }} />

          {error && <p role="alert" className="text-danger">{error}</p>}
          {result && (
            <div role="status" className={`rounded-lg border p-2.5 ${result.status === "differs" ? "border-danger/50 text-danger" : result.status === "no_difference" && result.proven ? "border-phosphor/50 text-phosphor" : "border-warn/50 text-warn"}`}>
              {result.status === "differs" ? <>Not equivalent: the outputs differ {result.cycles} clock cycle{result.cycles === 1 ? "" : "s"} after reset. The waveform shows the shortest input sequence that shows it: <span className="font-mono">in_</span> inputs, the reference&apos;s <span className="font-mono">gold_</span> outputs and yours as <span className="font-mono">gate_</span>.</>
                : result.status === "no_difference" && result.proven ? <>Proven equivalent: for every input sequence from reset, the outputs always match (proved by k-induction, for any length).</>
                : result.status === "no_difference" ? <>No difference in the first {result.cycles} cycles after reset, but not proven for longer. The designs may store their state differently (a different state encoding, say), which the proof can&apos;t line up.</>
                : <>Couldn&apos;t decide: {result.reason ?? "the check didn't finish"}.</>}
            </div>
          )}
          {trace && <div className="h-[300px] border border-rim/50 rounded"><WaveformPanel parsedVcd={trace} /></div>}
        </div>
      </div>
    </div>
  );
}
