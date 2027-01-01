"use client";
/**
 * components/waveform/Bars.tsx — the two bars above the waveforms (components/WaveformPanel.tsx): what is shown with its
 * markers and downloads, and the debug bar with scope, value search, edges, another VCD and the previous run.
 */
import type { Dispatch, SetStateAction } from "react";
import { downloadVcd } from "@/lib/api";
import type { ParsedVcd, VcdSignal } from "@/lib/vcd-parser";

type Set<T> = Dispatch<SetStateAction<T>>;
export interface Markers { a: number | null; b: number | null }
export const MARKER_COLOR = { a: "#ffb547", b: "#5ab0ff" } as const;   // pinned markers A / B
const headerBtn = "whitespace-nowrap font-mono text-[9px] px-1.5 py-px rounded text-dim hover:text-ghost hover:bg-rim/50 transition-colors";

export function PanelHeader({ signals, timescale, maxTime, hoverTime, markers, setMarkers, fmtDt, isAtFit, zoomPercent, setZoom, hiddenCount, setHidden,
  decodeOpen, setDecodeOpen, xyOpen, setXyOpen, exportSvg, exportCsv, toTiming, vcdFile, isOpen, setIsOpen }: {
  signals: VcdSignal[]; timescale: string; maxTime: number; hoverTime: number | null; markers: Markers; setMarkers: Set<Markers>; fmtDt: (dt: number) => string;
  isAtFit: boolean; zoomPercent: number; setZoom: Set<number>; hiddenCount: number; setHidden: Set<string[]>;
  decodeOpen: boolean; setDecodeOpen: Set<boolean>; xyOpen: boolean; setXyOpen: Set<boolean>;
  exportSvg: () => void; exportCsv: () => void; toTiming: () => void; /** This run's VCD, base64, when there is one. */ vcdFile: string | null;
  isOpen: boolean; setIsOpen: Set<boolean>;
}) {
  return (
    <div className="flex items-center justify-between px-3 h-8 shrink-0 bg-surface border-b border-rim">

      {/* Left: icon + metadata + live cursor time */}
      <div className="flex items-center gap-2.5">
        {/* Oscilloscope icon */}
        <svg
          viewBox="0 0 14 10"
          className="w-3.5 h-2.5 text-info shrink-0"
          fill="none" stroke="currentColor" strokeWidth="1.2"
        >
          <rect x="0.5" y="0.5" width="13" height="9" rx="1" />
          <polyline points="2,5 4,2 6,8 8,3 10,6 12,5" />
        </svg>

        <span className="font-mono text-[10px] text-ghost tracking-widest uppercase">
          Waveform
        </span>

        <span className="font-mono text-[9px] text-dim">
          {signals.length} signal{signals.length !== 1 ? "s" : ""}
        </span>
        <span className="font-mono text-[9px] text-dim">· {timescale}</span>
        {maxTime > 0 && (
          <span className="font-mono text-[9px] text-dim">· 0→{maxTime}</span>
        )}

        {/* Live cursor time, readable without looking away from the rows */}
        {hoverTime !== null && (
          <span className="font-mono text-[9px] text-phosphor/80 tabular-nums">
            t&thinsp;=&thinsp;{Math.round(hoverTime)}
          </span>
        )}

        {(markers.a !== null || markers.b !== null) && (
          <span className="flex items-center gap-1.5 font-mono text-[9px] tabular-nums">
            {markers.a !== null && <span style={{ color: MARKER_COLOR.a }}>A={markers.a}</span>}
            {markers.b !== null && <span style={{ color: MARKER_COLOR.b }}>B={markers.b}</span>}
            {markers.a !== null && markers.b !== null && (
              <span className="text-pale">&Delta;={fmtDt(Math.abs(markers.b - markers.a))}</span>
            )}
            <button
              onClick={() => setMarkers({ a: null, b: null })}
              title="Clear markers"
              aria-label="Clear markers"
              className="text-dim hover:text-ghost"
            >
              ×
            </button>
          </span>
        )}
      </div>

      {/* Right: zoom indicator + download + collapse */}
      <div className="flex items-center gap-2">
        {/* Zoom indicator — only shown when not at 1× fit */}
        {!isAtFit && (
          <button
            onClick={() => setZoom(1.0)}
            title="Reset zoom to fit-to-width"
            className={[
              "font-mono text-[9px] px-1.5 py-px rounded",
              "text-dim hover:text-ghost hover:bg-rim/50 transition-colors",
            ].join(" ")}
          >
            {zoomPercent}% ↺
          </button>
        )}

        {/* Scroll-to-zoom hint — only shown at fit level */}
        {isAtFit && (
          <span className="hidden xl:block font-mono text-[8px] text-dim/40 select-none">
            scroll to zoom · click: marker A · shift-click: B
          </span>
        )}

        {hiddenCount > 0 && (
          <button
            onClick={() => setHidden([])}
            className="font-mono text-[9px] px-1.5 py-px rounded text-dim hover:text-ghost hover:bg-rim/50 transition-colors"
          >
            show {hiddenCount} hidden
          </button>
        )}

        {signals.length > 0 && (
          <>
            <button onClick={() => { setDecodeOpen((v) => !v); setXyOpen(false); }} aria-pressed={decodeOpen} title="Decode UART, SPI or I2C traffic on 1-bit signals" className={headerBtn}>Decode</button>
            <button onClick={() => { setXyOpen((v) => !v); setDecodeOpen(false); }} aria-pressed={xyOpen} title="Plot two buses against each other" className={headerBtn}>X–Y</button>
            <button onClick={exportSvg} title="Download the chart as SVG" className={headerBtn}>SVG</button>
            <button onClick={exportCsv} title="Download the visible signals as CSV" className={headerBtn}>CSV</button>
            <button onClick={toTiming} title="Open the visible signals as a timing diagram (one cycle per clock edge)" className={headerBtn}>→ Timing</button>
          </>
        )}

        {/* Download VCD */}
        {vcdFile && (
          <button
            onClick={() => downloadVcd(vcdFile, "wave.vcd")}
            className={[
              "flex items-center gap-1 px-2 py-0.5",
              "font-mono text-[9px] tracking-wider uppercase",
              "rounded border border-phosphor/30 bg-phosphor/5 text-phosphor/70",
              "hover:bg-phosphor/15 hover:border-phosphor/60 hover:text-phosphor",
              "transition-all duration-100",
            ].join(" ")}
          >
            ↓ wave.vcd
          </button>
        )}

        {/* Collapse / expand toggle */}
        <button
          onClick={() => setIsOpen((v) => !v)}
          title={isOpen ? "Collapse waveform panel" : "Expand waveform panel"}
          aria-label={isOpen ? "Collapse waveform panel" : "Expand waveform panel"}
          className="font-mono text-[10px] text-dim hover:text-ghost transition-colors px-1.5 py-0.5 rounded hover:bg-rim/50 select-none"
        >
          {isOpen ? "▲" : "▼"}
        </button>
      </div>
    </div>
  );
}

export function DebugBar({ scopes, scopeSel, setScopeSel, findText, setFindText, findStep, findRanges, findError, selectedKey, byKey, edgeStep,
  prevRun, compareOn, setCompareOn, diff, imported, setImported, openVcd }: {
  scopes: string[]; scopeSel: string | null; setScopeSel: Set<string | null>; findText: string; setFindText: Set<string>; findStep: (dir: 1 | -1) => void;
  findRanges: unknown[]; findError: string | null; selectedKey: string | null; byKey: Map<string, VcdSignal>; edgeStep: (dir: 1 | -1) => void;
  prevRun: ParsedVcd | null; compareOn: boolean; setCompareOn: Set<boolean>; diff: { signals: string[] } | null;
  imported: { name: string; vcd: ParsedVcd } | null; setImported: Set<{ name: string; vcd: ParsedVcd } | null>; openVcd: (file: File | undefined) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1 shrink-0 bg-surface/60 border-b border-rim/60 font-mono text-[9px] text-dim">
      {scopes.length > 1 && (
        <label className="flex items-center gap-1" title="Show the signals of one module instance">Scope
          <select value={scopeSel ?? ""} onChange={(e) => setScopeSel(e.target.value || null)}
                  className="h-5 bg-void border border-rim rounded text-pale">
            <option value="">all</option>
            {scopes.map((sc) => <option key={sc} value={sc}>{"\u00a0".repeat(2 * (sc.split(".").length - 1))}{sc.split(".").pop()}</option>)}
          </select>
        </label>
      )}
      <span className="flex items-center gap-1">
        <input value={findText} onChange={(e) => setFindText(e.target.value)} placeholder="find: count == 5"
               onKeyDown={(e) => { if (e.key === "Enter") findStep(e.shiftKey ? -1 : 1); }}
               aria-label="Find a value, e.g. count == 5" title="Find when a signal has a value: count == 5, state != 0x2, q == x, ready (high). Enter: next, Shift+Enter: previous"
               className="w-36 h-5 px-1 bg-void border border-rim rounded text-pale placeholder:text-dim/50" />
        <button onClick={() => findStep(-1)} disabled={!findRanges.length} className={headerBtn} aria-label="Previous match">◀</button>
        <button onClick={() => findStep(1)} disabled={!findRanges.length} className={headerBtn} aria-label="Next match">▶</button>
        {findError ? <span className="text-warn">{findError}</span>
          : findRanges.length > 0 && <span className="text-pale">{findRanges.length} match{findRanges.length === 1 ? "" : "es"}</span>}
      </span>
      <span className="flex items-center gap-1" title="Step marker A to the previous / next change of the selected signal (click a name to select it), or of any signal. Keys: [ and ]">
        edge of {selectedKey ? <span className="text-phosphor">{byKey.get(selectedKey)?.name ?? selectedKey}</span> : "any signal"}
        <button onClick={() => edgeStep(-1)} className={headerBtn} aria-label="Previous edge">◀ [</button>
        <button onClick={() => edgeStep(1)} className={headerBtn} aria-label="Next edge">] ▶</button>
      </span>
      <span className="ml-auto flex items-center gap-2">
        {prevRun && !imported && (
          <button onClick={() => setCompareOn((v) => !v)} aria-pressed={compareOn} className={headerBtn}
                  title="Shade where this run differs from the previous one, and mark the signals that changed">
            {compareOn ? (diff && diff.signals.length ? `≠ ${diff.signals.length} signal${diff.signals.length === 1 ? "" : "s"} differ` : "= same as previous run") : "Compare with previous run"}
          </button>
        )}
        {imported ? (
          <span className="flex items-center gap-1"><span className="text-info">{imported.name}</span>
            <button onClick={() => setImported(null)} className={headerBtn}>back to this run</button></span>
        ) : (
          <label className={`${headerBtn} cursor-pointer`} title="Open a .vcd file from your computer (or drop it on the waveform)">
            Open VCD<input type="file" accept=".vcd,text/plain" className="hidden" onChange={(e) => { openVcd(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        )}
      </span>
    </div>
  );
}
