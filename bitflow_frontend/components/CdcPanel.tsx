"use client";
/**
 * components/CdcPanel.tsx — the sandbox's clock-domain-crossing check (lib/cdc.ts): Yosys flattens the
 * design in the browser (lib/synth/client.ts rtlNetlist), and every place data moves from one clock to
 * another is listed with what's wrong and how to fix it. A `// cdc: <reason>` comment waives one.
 */
import { useEffect, useState } from "react";
import { checkCdc, type CdcReport } from "@/lib/cdc";
import { rtlNetlist } from "@/lib/synth/client";
import type { SourceFile } from "@/lib/verilog-lang";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** The whole design as Yosys reads it, and its files (for lines and waivers). */
  design: string;
  files: SourceFile[];
  reveal: (file: string, line: number) => void;
}

const TONE = { error: "border-danger/50 text-danger", warning: "border-warn/50 text-warn", ok: "border-phosphor/40 text-phosphor" } as const;
const KIND = { unsynchronised: "Unsynchronised", logic: "Logic before synchroniser", bus: "Multi-bit crossing", reset: "Async reset release", synchronised: "Synchronised" } as const;

export default function CdcPanel({ isOpen, onClose, design, files, reveal }: Props) {
  const [report, setReport] = useState<CdcReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let gone = false;
    setBusy(true); setError(null); setReport(null);
    rtlNetlist(design).then((r) => {
      if (gone) return;
      if (!r.ok) setError(r.error);
      else setReport(checkCdc(r.netlist, files));
      setBusy(false);
    });
    return () => { gone = true; };
  }, [isOpen, design]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null;
  const live = report?.issues.filter((i) => !i.waived) ?? [];
  const count = (s: string) => live.filter((i) => i.severity === s).length;

  return (
    <div className="fixed inset-0 z-50 bg-void/80 flex items-center justify-center p-2 sm:p-4" onClick={onClose}
         role="dialog" aria-modal="true" aria-label="Clock-domain crossings">
      <div className="w-full max-w-4xl h-[88vh] flex flex-col bg-pit border border-rim rounded" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-rim">
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] text-bright uppercase tracking-widest">Clock-domain crossings</span>
            <span className="font-mono text-[9px] text-dim">Yosys · flattened RTL · in your browser</span>
          </div>
          <button className="font-mono text-[10px] text-bright hover:underline" onClick={onClose}>Close</button>
        </div>

        <div className="flex-1 overflow-auto p-3 space-y-3 text-[13px]">
          {busy && <p className="text-ghost">Reading your design with Yosys… (the first time downloads it, about 6 MB)</p>}
          {error && <p role="alert" className="text-danger">{error}</p>}
          {report && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {report.domains.map((d) => (
                  <span key={d.name} className="rounded border border-rim/60 px-2 py-0.5 font-mono text-[12px] text-pale">{d.name} · {d.flops} flip-flop{d.flops === 1 ? "" : "s"}</span>
                ))}
              </div>
              {!report.domains.length ? <p className="text-ghost">No flip-flops, so there&apos;s nothing to check.</p>
                : report.domains.length === 1 ? <p className="text-ghost">One clock ({report.domains[0].name}), so nothing crosses between clocks.</p>
                : <p role="status" className="text-pale">{count("error")} error{count("error") === 1 ? "" : "s"}, {count("warning")} warning{count("warning") === 1 ? "" : "s"}, {count("ok")} synchronised correctly{report.issues.length > live.length ? `, ${report.issues.length - live.length} waived` : ""}.</p>}
              <ul className="space-y-2">
                {report.issues.map((i, k) => (
                  <li key={k} className={`rounded-lg border bg-void/40 p-2.5 space-y-1 ${i.waived ? "border-rim/40 opacity-70" : TONE[i.severity]}`}>
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-semibold">{KIND[i.kind]}</span>
                      <span className="font-mono text-[12px] text-pale">{i.from} ({i.fromDomain}) → {i.to} ({i.toDomain}){i.bits > 1 ? ` · ${i.bits} bits` : ""}</span>
                      {i.file && i.line && (
                        <button type="button" className="font-mono text-[12px] text-info hover:underline" onClick={() => reveal(i.file!, i.line!)}>{i.file}:{i.line}</button>
                      )}
                      {i.waived && <span className="rounded bg-rim/40 px-1.5 text-[11px] text-ghost">Waived: {i.waived}</span>}
                    </div>
                    <p className="text-pale">{i.message}</p>
                  </li>
                ))}
              </ul>
              {report.domains.length > 1 && (
                <p className="text-[12px] text-dim">To waive a crossing you have handled another way (Gray code, a handshake), add <span className="font-mono text-ghost">{"// cdc: <reason>"}</span> to the end of its line.</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
