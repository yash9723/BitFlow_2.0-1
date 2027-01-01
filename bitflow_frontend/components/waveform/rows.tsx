"use client";
/**
 * components/waveform/rows.tsx — what one row of the waveform viewer (components/WaveformPanel.tsx) is drawn with: the
 * traces, the signal names beside them, the X/Y plot and the protocol decoder.
 */
import React, { useMemo, useState } from "react";
import PixelSprite from "@/components/pixel/PixelSprite";
import { series, xyPoints } from "@/lib/plot";
import { type DecoderSpec, type DecoderKind, ROLES, guessDecoder, Frame } from "@/lib/protocol-decode";
import { RADIX_LABEL, type Radix, formatWithRadix, nextRadix } from "@/lib/radix";
import type { VcdSignal } from "@/lib/vcd-parser";

export const ROW_H = 40; // px — height per signal row (labels + SVG must match)
export const PLOT_H = 3 * ROW_H; // px — a bus drawn as a line plot
export const SIG_PAD = 8; // px — top/bottom inset for waveform within row
export const CROSS_W = 5; // px — half-width of bus transition chevrons
export const DENSE_PX = 4; // px — bus segments narrower than this merge into one shaded "busy" band
// ─────────────────────────────────────────────────────────────────────────────
// Pure helpers
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// SVG waveform renderers
// Pure functions — receive pxPerUnit as a primitive so useMemo can key on it.
// ─────────────────────────────────────────────────────────────────────────────
/**
 * 1-bit signal: phosphor-green step function with subtle high-area fill.
 *
 * Algorithm: walk changes[], emit H (horizontal) to each change time then
 * V (vertical) to the new level.  A closing path provides the faint fill.
 */
export function render1bit(
  sig: VcdSignal,
  top: number, // y of the row's top edge
  pxPerUnit: number,
  chartW: number): React.ReactElement {
  const xOf = (t: number) => t * pxPerUnit;

  const yH = top + SIG_PAD; // y when HIGH
  const yL = top + ROW_H - SIG_PAD; // y when LOW
  const yX = (yH + yL) / 2; // y when X/Z

  const toY = (v: string): number => v === "1" ? yH : v === "0" ? yL : yX;

  const { changes } = sig;

  if (changes.length === 0) {
    return (
      <line
        key={sig.id}
        x1={0} y1={yX} x2={chartW} y2={yX}
        stroke="#4a4d60" strokeWidth={1} strokeDasharray="4 3" />
    );
  }

  // Build the step-function path. Changes that land in the same pixel column become one
  // vertical stroke, so a clock over thousands of cycles stays a short path.
  const startY = changes[0].time === 0 ? toY(changes[0].value) : yX;
  let d = `M 0 ${startY}`;
  let col = -1, lo = startY, hi = startY, last = startY;
  const flush = () => { if (col >= 0) d += lo === hi ? ` H ${col} V ${last}` : ` H ${col} V ${lo} V ${hi} V ${last}`; };

  for (let j = 0; j < changes.length; j++) {
    const { time, value } = changes[j];
    if (j === 0 && time === 0) continue; // already at correct y
    const x = Math.round(xOf(time)), y = toY(value);
    if (x !== col) { flush(); col = x; lo = hi = last; } // the column starts at the previous level
    if (y < lo) lo = y;
    if (y > hi) hi = y;
    last = y;
  }
  flush();
  d += ` H ${chartW}`;

  return (
    <g key={sig.id}>
      <path
        d={d}
        style={{ stroke: "var(--bf-wave, #00e87a)" }}
        fill="none"
        strokeWidth={1.5}
        strokeLinejoin="round" />
      {/* Faint green fill under the HIGH segments */}
      <path
        d={`${d} V ${yL} H 0 Z`}
        style={{ fill: "var(--bf-wave, #00e87a)" }}
        fillOpacity={0.04}
        stroke="none" />
    </g>
  );
}
/**
 * Multi-bit bus: blue hexagonal segments with centred hex value labels.
 *
 * Each stable region becomes a parallelogram:
 *   left-apex → top-left → top-right → right-apex → bottom-right → bottom-left
 * Transitions overlap by CROSS_W px on each side, giving the classic
 * "crossing wires" look between consecutive values.
 */
export function renderBus(
  sig: VcdSignal,
  top: number, // y of the row's top edge
  pxPerUnit: number,
  chartW: number,
  radix: Radix): React.ReactElement {
  const xOf = (t: number) => t * pxPerUnit;

  const yH = top + SIG_PAD;
  const yL = top + ROW_H - SIG_PAD;
  const yM = (yH + yL) / 2;

  if (sig.changes.length === 0) {
    return (
      <g key={sig.id}>
        <line x1={0} y1={yH} x2={chartW} y2={yH} stroke="#4a4d60" strokeWidth={1} strokeDasharray="4 3" />
        <line x1={0} y1={yL} x2={chartW} y2={yL} stroke="#4a4d60" strokeWidth={1} strokeDasharray="4 3" />
        <text x={chartW / 2} y={yM + 4} textAnchor="middle" fontSize={10} fill="#4a4d60" fontFamily="monospace">x</text>
      </g>
    );
  }

  // Segments narrower than DENSE_PX merge into a shaded "busy" band; the others are drawn as
  // one path per colour, with labels only where they fit. Thousands of value changes stay a
  // handful of SVG nodes (one <polygon> per change froze the page on long simulations).
  let shapes = "", unknown = "", dense = "";
  let runStart = -1, runEnd = -1;
  const labels: React.ReactElement[] = [];
  const flushRun = () => {
    if (runStart >= 0) dense += ` M ${runStart} ${yH} H ${runEnd} V ${yL} H ${runStart} Z`;
    runStart = -1;
  };
  const ch = sig.changes;
  for (let idx = 0; idx < ch.length; idx++) {
    const x1 = xOf(ch[idx].time);
    const x2 = idx + 1 < ch.length ? xOf(ch[idx + 1].time) : chartW;
    if (x2 - x1 < DENSE_PX) {
      if (runStart < 0) runStart = x1;
      runEnd = x2;
      continue;
    }
    flushRun();
    const label = formatWithRadix(ch[idx].value, sig.width, radix);
    const isUnknown = label === "x" || label === "z" || label === "X";
    // First/last regions have flat ends; middle regions have chevrons
    const lx = x1 === 0 ? 0 : x1 + CROSS_W;
    const rx = x2 === chartW ? chartW : x2 - CROSS_W;
    const poly = ` M ${x1} ${yM} L ${lx} ${yH} L ${rx} ${yH} L ${x2} ${yM} L ${rx} ${yL} L ${lx} ${yL} Z`;
    if (isUnknown) unknown += poly; else shapes += poly;
    const w = rx - lx;
    if (w > 16) {
      labels.push(
        <text
          key={idx}
          x={(lx + rx) / 2} y={yM + 4}
          textAnchor="middle"
          fontSize={w > 32 ? 10 : 8}
          fill={isUnknown ? "#4a4d60" : "#4db8ff"}
          fontFamily="monospace"
          style={{ userSelect: "none" }}
        >
          {label}
        </text>
      );
    }
  }
  flushRun();

  return (
    <g key={sig.id}>
      {dense && <path d={dense} fill="rgba(77,184,255,0.28)" stroke="#4db8ff" strokeWidth={1} />}
      {shapes && <path d={shapes} fill="rgba(77,184,255,0.08)" stroke="#4db8ff" strokeWidth={1} />}
      {unknown && <path d={unknown} fill="rgba(74,77,96,0.15)" stroke="#4a4d60" strokeWidth={1} />}
      {labels}
    </g>
  );
}
/**
 * Bus as a line plot (a PLOT_H row): a step line from the signal's minimum
 * (bottom) to its maximum (top), both labelled at the left. x/z leave a gap.
 */
export function renderLine(
  sig: VcdSignal,
  top: number,
  pxPerUnit: number,
  chartW: number,
  signed: boolean): React.ReactElement {
  const { points, min, max } = series(sig, signed);
  const yTop = top + SIG_PAD + 6;
  const yBot = top + PLOT_H - SIG_PAD;
  const yOf = (v: number) => (max === min ? (yTop + yBot) / 2 : yBot - ((v - min) / (max - min)) * (yBot - yTop));

  // Points in the same pixel column become one vertical span (min to max), so the path stays
  // short however many changes there are; x/z values leave a gap.
  let d = "", penDown = false;
  for (let i = 0; i < points.length;) {
    const x = Math.round(points[i].t * pxPerUnit);
    let j = i, lo = Infinity, hi = -Infinity;
    for (; j < points.length && Math.round(points[j].t * pxPerUnit) === x; j++) {
      const v = points[j].v;
      if (v !== null) { const y = yOf(v); if (y < lo) lo = y; if (y > hi) hi = y; }
    }
    const lastV = points[j - 1].v;
    const x2 = j < points.length ? points[j].t * pxPerUnit : chartW;
    if (lo <= hi) {
      d += penDown ? ` V ${lo} V ${hi}` : ` M ${x} ${lo} V ${hi}`;
      if (lastV !== null) { d += ` V ${yOf(lastV)} H ${x2}`; penDown = true; } else penDown = false;
    } else penDown = false;
    i = j;
  }

  const label = (y: number, v: number) => (
    <text x={4} y={y} fontSize={9} fill="#4a4d60" fontFamily="monospace" style={{ userSelect: "none" }}>{v}</text>
  );
  return (
    <g key={sig.id}>
      <line x1={0} x2={chartW} y1={yTop} y2={yTop} stroke="#1f2130" strokeDasharray="2 4" />
      <line x1={0} x2={chartW} y1={yBot} y2={yBot} stroke="#1f2130" strokeDasharray="2 4" />
      {d && <path d={d} stroke="#4db8ff" fill="none" strokeWidth={1.5} strokeLinejoin="round" />}
      {label(yTop - 2, max)}
      {min !== max && label(yBot - 3, min)}
    </g>
  );
}
// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────
/** Two buses against each other (values at every change of either), e.g. I/Q or a DAC sweep. */
export function XyPlot({ buses, signedOf, onClose }: {
  buses: VcdSignal[];
  signedOf: (s: VcdSignal) => boolean;
  onClose: () => void;
}) {
  const [xi, setXi] = useState(0);
  const [yi, setYi] = useState(Math.min(1, buses.length - 1));
  const x = buses[xi], y = buses[yi];
  const pts = useMemo(() => (x && y ? xyPoints(x, y, signedOf(x), signedOf(y)) : []), [x, y, signedOf]);

  const W = 300, H = 210, P = 30;
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = (v: number) => (x1 === x0 ? W / 2 : P + ((v - x0) / (x1 - x0)) * (W - P - 10));
  const sy = (v: number) => (y1 === y0 ? H / 2 : H - P - ((v - y0) / (y1 - y0)) * (H - P - 10));
  const pick = (value: number, set: (n: number) => void, label: string) => (
    <label className="flex items-center gap-1">
      <span className="text-dim">{label}</span>
      <select value={value} onChange={(e) => set(Number(e.target.value))}
        className="bg-pit border border-rim/60 rounded px-1 text-pale max-w-[110px]">
        {buses.map((b, i) => <option key={b.id} value={i}>{b.name}</option>)}
      </select>
    </label>
  );

  return (
    <div className="absolute top-2 right-2 z-20 bg-surface border border-rim rounded-lg shadow-xl p-2 font-mono text-[10px] space-y-1">
      <div className="flex items-center gap-2">
        <span className="text-ghost uppercase tracking-wider">X–Y plot</span>
        {buses.length >= 2 && pick(xi, setXi, "x")}
        {buses.length >= 2 && pick(yi, setYi, "y")}
        <button onClick={onClose} aria-label="Close X–Y plot" className="ml-auto text-dim hover:text-ghost px-1">×</button>
      </div>
      {buses.length < 2 ? (
        <p className="text-dim w-[300px]">Needs two buses (signals wider than 1 bit) in the waveform.</p>
      ) : pts.length === 0 ? (
        <p className="text-dim w-[300px]">No time where both have a known value.</p>
      ) : (
        <svg width={W} height={H} className="block bg-pit rounded">
          <line x1={P} y1={H - P} x2={W - 6} y2={H - P} stroke="#2e3040" />
          <line x1={P} y1={6} x2={P} y2={H - P} stroke="#2e3040" />
          <polyline points={pts.map(([a, c]) => `${sx(a)},${sy(c)}`).join(" ")} fill="none" stroke="#4db8ff" strokeOpacity={0.35} />
          {pts.map(([a, c], i) => <circle key={i} cx={sx(a)} cy={sy(c)} r={2} fill="#4db8ff" />)}
          <text x={P} y={H - P + 12} fontSize={9} fill="#4a4d60">{x0}</text>
          <text x={W - 6} y={H - P + 12} fontSize={9} fill="#4a4d60" textAnchor="end">{x1}</text>
          <text x={P - 3} y={H - P} fontSize={9} fill="#4a4d60" textAnchor="end">{y0}</text>
          <text x={P - 3} y={14} fontSize={9} fill="#4a4d60" textAnchor="end">{y1}</text>
          <text x={(W + P) / 2} y={H - 4} fontSize={9} fill="#8b8fa3" textAnchor="middle">{x.name}</text>
          <text x={10} y={(H - P) / 2} fontSize={9} fill="#8b8fa3" textAnchor="middle" transform={`rotate(-90 10 ${(H - P) / 2})`}>{y.name}</text>
        </svg>
      )}
    </div>
  );
}
export const FRAME_COLOR: Record<Frame["kind"], string> = { data: "#4db8ff", start: "#ffb020", stop: "#ffb020", error: "#ff4f4f" };
/** "Decode": pick UART / SPI / I2C, map 1-bit signals to its roles, list the frames (click one to jump to it). */
export function DecodePanel({ spec, setSpec, oneBit, frames, autoBit, onJump, onClose }: {
  spec: DecoderSpec | null;
  setSpec: (d: DecoderSpec | null) => void;
  /** row keys of the 1-bit signals */
  oneBit: string[];
  frames: Frame[] | string | null;
  autoBit: number | null;
  onJump: (f: Frame) => void;
  onClose: () => void;
}) {
  const input = "bg-pit border border-rim/60 rounded px-1 text-pale";
  const set = (patch: Partial<DecoderSpec>) => spec && setSpec({ ...spec, ...patch });
  const list = Array.isArray(frames) ? frames : [];
  const errors = list.filter((f) => f.error).length;
  return (
    <div className="absolute top-2 right-2 z-20 w-[320px] bg-surface border border-rim rounded-lg shadow-xl p-2 font-mono text-[10px] space-y-1.5">
      <div className="flex items-center gap-2">
        <span className="text-ghost uppercase tracking-wider">Decode</span>
        <select aria-label="Protocol" value={spec?.kind ?? ""} className={input}
          onChange={(e) => setSpec(e.target.value ? guessDecoder(e.target.value as DecoderKind, oneBit) : null)}>
          <option value="">off</option>
          <option value="uart">UART</option>
          <option value="spi">SPI</option>
          <option value="i2c">I2C</option>
        </select>
        <button onClick={onClose} aria-label="Close decoder" className="ml-auto text-dim hover:text-ghost px-1">×</button>
      </div>
      {oneBit.length === 0 && <p className="text-dim">Needs 1-bit signals in the waveform.</p>}
      {spec && (
        <>
          <div className="grid grid-cols-2 gap-1">
            {ROLES[spec.kind].map((r) => (
              <label key={r.role} className="flex items-center gap-1">
                <span className="text-dim w-12 shrink-0">{r.label.split(" ")[0]}</span>
                <select aria-label={r.label} value={spec.signals[r.role] ?? ""} className={`${input} min-w-0 flex-1`}
                  onChange={(e) => set({ signals: { ...spec.signals, [r.role]: e.target.value } })}>
                  <option value="">{r.optional ? "none" : "choose…"}</option>
                  {oneBit.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </label>
            ))}
          </div>
          {spec.kind === "uart" && spec.uart && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1"><span className="text-dim">bit time</span>
                <input type="number" min={0} value={spec.uart.bitTime || ""} placeholder={autoBit ? `auto ${autoBit}` : "auto"}
                  onChange={(e) => set({ uart: { ...spec.uart!, bitTime: Math.max(0, Number(e.target.value) || 0) } })}
                  className={`${input} w-20`} /></label>
              <label className="flex items-center gap-1"><span className="text-dim">bits</span>
                <select value={spec.uart.dataBits} className={input} onChange={(e) => set({ uart: { ...spec.uart!, dataBits: Number(e.target.value) } })}>
                  {[5, 6, 7, 8, 9].map((n) => <option key={n}>{n}</option>)}
                </select></label>
              <label className="flex items-center gap-1"><span className="text-dim">parity</span>
                <select value={spec.uart.parity} className={input}
                  onChange={(e) => set({ uart: { ...spec.uart!, parity: e.target.value as "none" | "even" | "odd" } })}>
                  <option>none</option><option>even</option><option>odd</option>
                </select></label>
            </div>
          )}
          {spec.kind === "spi" && spec.spi && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1"><span className="text-dim">mode</span>
                <select value={spec.spi.cpol * 2 + spec.spi.cpha} className={input}
                  onChange={(e) => { const m = Number(e.target.value); set({ spi: { ...spec.spi!, cpol: (m >> 1) as 0 | 1, cpha: (m & 1) as 0 | 1 } }); } }>
                  {[0, 1, 2, 3].map((m) => <option key={m} value={m}>{m} (CPOL {m >> 1}, CPHA {m & 1})</option>)}
                </select></label>
              <label className="flex items-center gap-1"><span className="text-dim">bits</span>
                <input type="number" min={1} max={16} value={spec.spi.bits} className={`${input} w-12`}
                  onChange={(e) => set({ spi: { ...spec.spi!, bits: Math.min(16, Math.max(1, Number(e.target.value) || 8)) } })} /></label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={spec.spi.msbFirst} onChange={(e) => set({ spi: { ...spec.spi!, msbFirst: e.target.checked } })} />
                <span className="text-dim">MSB first</span></label>
            </div>
          )}
          {typeof frames === "string" ? <p className="text-amber-400">{frames}</p> : (
            <>
              <div className="text-dim">{list.length} frame{list.length === 1 ? "" : "s"}{errors ? ` · ${errors} with errors` : ""}</div>
              {list.length > 0 && (
                <ul className="max-h-40 overflow-auto border border-rim/40 rounded">
                  {list.slice(0, 500).map((f, i) => (
                    <li key={i}>
                      <button onClick={() => onJump(f)} title={f.error ?? "Jump to this frame"}
                        className="w-full flex gap-2 px-1.5 py-0.5 text-left hover:bg-rim/40">
                        <span className="text-dim w-14 shrink-0 text-right">{+f.start.toFixed(2)}</span>
                        <span style={{ color: FRAME_COLOR[f.kind] }}>{f.label}{f.error ? ` — ${f.error}` : ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
export function EmptyState() {
  return (
    <div className="flex flex-1 items-center justify-center text-[12px] font-mono text-dim">
      <div className="text-center space-y-1">
        <PixelSprite anim="think" size={48} className="mx-auto" />
        <div>No signals found in waveform.</div>
        <div className="text-[11px]">
          Make sure your testbench calls{" "}
          <span className="text-pale">$dumpfile</span> and{" "}
          <span className="text-pale">$dumpvars</span>.
        </div>
      </div>
    </div>
  );
}
// ─────────────────────────────────────────────────────────────────────────────
// SignalLabel — rendered in the sticky left column
// Re-renders only when hoverValue changes (one per mouse-move).
// ─────────────────────────────────────────────────────────────────────────────
export interface SignalLabelProps {
  sig: VcdSignal;
  hoverValue: string | undefined; // undefined = no cursor; string = live value
  radix: Radix;
  onRadixChange: (key: string, radix: Radix) => void;
  dimmed: boolean; // true when search active and signal doesn't match

  /** Row key: the name, plus "#n" for a repeated name (see WaveformPanel). */
  rowKey: string;
  onHide: (key: string) => void;
  /** Drag a label onto another to move it there. */
  onMove: (from: string, to: string) => void;
  /** Bus drawn as a line plot (a taller row). */
  plotted: boolean;
  onPlotToggle: (key: string) => void;
  /** Bus shown with one row per bit below it. */
  expanded: boolean;
  onExpandToggle: (sig: VcdSignal) => void;
  /** The row [ and ] step through (edges of this signal). */
  selected: boolean;
  onSelect: (key: string) => void;
  /** Different from the previous run somewhere. */
  differs: boolean;
  onReveal?: (sig: VcdSignal) => void;
}
export const SignalLabel = React.memo(function SignalLabel({
  sig, hoverValue, radix, onRadixChange, dimmed, rowKey, onHide, onMove, plotted, onPlotToggle, expanded, onExpandToggle, selected, onSelect, differs, onReveal,
}: SignalLabelProps) {
  const isBus = sig.width > 1;
  const display = hoverValue !== undefined
    ? formatWithRadix(hoverValue, sig.width, radix)
    : undefined;

  // Value badge colour depends on signal type and current value
  const badgeClass = (() => {
    if (display === undefined) return "";
    if (sig.width === 1) {
      if (display === "1") return "bg-phosphor/20 text-phosphor";
      if (display === "0") return "bg-surface text-ghost";
      return "bg-surface text-warn"; // x or z
    }
    if (display === "x" || display === "z" || display === "X") return "bg-surface text-warn";
    return "bg-info/10 text-info"; // formatted bus value
  })();

  return (
    <div
      className={`group flex items-center justify-between px-2 border-b border-rim/30 shrink-0 select-none transition-opacity duration-100 cursor-grab ${selected ? "bg-phosphor/10 shadow-[inset_2px_0_0_#00e87a]" : ""}`}
      style={{ height: plotted ? PLOT_H : ROW_H, opacity: dimmed ? 0.25 : 1 }}
      draggable
      title="Drag to reorder"
      onDragStart={(e) => { e.dataTransfer.setData("text/x-bitflow-signal", rowKey); e.dataTransfer.effectAllowed = "move"; } }
      onDragOver={(e) => { if (e.dataTransfer.types.includes("text/x-bitflow-signal")) e.preventDefault(); } }
      onDrop={(e) => { e.preventDefault(); const from = e.dataTransfer.getData("text/x-bitflow-signal"); if (from && from !== rowKey) onMove(from, rowKey); } }
    >
      {/* Signal name — truncated with tooltip for long names */}
      <span
        className={`font-mono text-[11px] truncate flex-1 min-w-0 mr-1 cursor-pointer ${differs ? "text-danger" : "text-pale"}`}
        title={`${sig.scope ? sig.scope + "." : ""}${sig.name}${differs ? " (differs from the previous run)" : ""}: click to select, then [ and ] step through its edges`}
        onClick={() => onSelect(rowKey)}
      >
        {differs && "≠ "}{sig.name}
      </span>

      {/* Right side: radix button + width badge + live value badge */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Plot toggle and radix cycle button — only for buses */}
        {onReveal && (
          <button
            onClick={() => onReveal(sig)}
            title={`Where is ${sig.name} driven? Opens the line in the editor`}
            aria-label={`Show where ${sig.name} is driven`}
            className="font-mono text-[10px] w-4 h-4 rounded flex items-center justify-center text-dim hover:text-phosphor hover:bg-phosphor/10 opacity-0 group-hover:opacity-100 focus:opacity-100"
          >
            ↗
          </button>
        )}
        {isBus && (
          <button
            onClick={() => onExpandToggle(sig)}
            title={expanded ? "Collapse the bits" : "Show each bit as its own row"}
            aria-label={expanded ? `Collapse ${sig.name}` : `Expand ${sig.name} into bits`}
            aria-pressed={expanded}
            className={`font-mono text-[10px] w-4 h-4 rounded flex items-center justify-center transition-colors duration-100 ${expanded ? "text-info bg-info/10" : "text-dim hover:text-info hover:bg-info/10"}`}
          >
            {expanded ? "▾" : "▸"}
          </button>
        )}
        {isBus && (
          <button
            onClick={() => onPlotToggle(rowKey)}
            title={plotted ? "Show as values" : "Plot as a line (signed when the radix is ±)"}
            aria-label={plotted ? `Show ${sig.name} as values` : `Plot ${sig.name} as a line`}
            aria-pressed={plotted}
            className={`font-mono text-[10px] w-4 h-4 rounded flex items-center justify-center transition-colors duration-100 ${plotted ? "text-info bg-info/10" : "text-dim hover:text-info hover:bg-info/10"}`}
          >
            ∿
          </button>
        )}
        {isBus && (
          <button
            onClick={() => onRadixChange(rowKey, nextRadix(radix))}
            title={`Switch display radix (current: ${radix})`}
            className={[
              "font-mono text-[8px] w-4 h-4 rounded",
              "flex items-center justify-center",
              "text-dim hover:text-info hover:bg-info/10",
              "transition-colors duration-100",
            ].join(" ")}
          >
            {RADIX_LABEL[radix]}
          </button>
        )}

        {isBus && (
          <span className="font-mono text-[9px] text-dim">[{sig.width}]</span>
        )}

        {display !== undefined && (
          <span className={`font-mono text-[9px] px-1 py-px rounded ${badgeClass}`}>
            {display}
          </span>
        )}

        <button
          onClick={() => onHide(rowKey)}
          title={`Hide ${sig.name}`}
          aria-label={`Hide signal ${sig.name}`}
          className="font-mono text-[10px] w-3 text-dim hover:text-danger opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
        >
          ×
        </button>
      </div>
    </div>
  );
});

