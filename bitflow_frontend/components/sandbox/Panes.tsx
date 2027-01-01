"use client";
/**
 * components/sandbox/Panes.tsx — the movable dividers, file tabs and language menus between the Sandbox's panes
 * (app/sandbox/page.tsx).
 */
import type { Coverage, DesignLanguage, TestbenchLanguage } from "@/lib/types";

// ─────────────────────────────────────────────────────────────────────────────
// Layout constants
// ─────────────────────────────────────────────────────────────────────────────
/** Pixel thickness of each splitter bar. */
export const SPLITTER_V_H = 6; // vertical bar (controls editor height)
export const SPLITTER_H_W = 6; // horizontal bar (controls left editor width)
// ─────────────────────────────────────────────────────────────────────────────
// Splitter bar components
// Purely presentational — all state/handlers come from useSplitter() above.
// ─────────────────────────────────────────────────────────────────────────────
/**
 * VSplitter — horizontal bar between the editor row and the bottom panels.
 * Drag it up/down to trade screen space between editors and terminal/waveform.
 */
export function VSplitter({
  onMouseDown, isDragging,
}: {
  onMouseDown: (e: React.MouseEvent) => void;
  isDragging: boolean;
}) {
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize editors vs output panels"
      onMouseDown={onMouseDown}
      className="group flex-none flex items-center justify-center transition-colors duration-100 select-none"
      style={{
        height: SPLITTER_V_H,
        cursor: "row-resize",
        background: isDragging
          ? "rgba(0,232,122,0.30)"
          : "var(--color-rim, #22232d)",
        // Expand the visual hit-target on hover without affecting layout
        boxShadow: isDragging
          ? "0 0 0 1px rgba(0,232,122,0.40)"
          : undefined,
      }}
    >
      {/* Grip dots — horizontal row */}
      <div className="flex gap-[3px] pointer-events-none">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="rounded-full transition-colors duration-100"
            style={{
              width: 3,
              height: 3,
              background: isDragging
                ? "rgba(0,232,122,0.80)"
                : "rgba(74,77,96,0.50)",
            }} />
        ))}
      </div>
    </div>
  );
}
/**
 * HSplitter — vertical bar between the left and right editor panes.
 * Drag it left/right to shift the design.v / tb.v width balance.
 */
export function HSplitter({
  onMouseDown, isDragging,
}: {
  onMouseDown: (e: React.MouseEvent) => void;
  isDragging: boolean;
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize design.v vs tb.v editor"
      onMouseDown={onMouseDown}
      className="group flex-none flex flex-col items-center justify-center transition-colors duration-100 select-none"
      style={{
        width: SPLITTER_H_W,
        cursor: "col-resize",
        background: isDragging
          ? "rgba(0,232,122,0.30)"
          : "var(--color-rim, #22232d)",
        boxShadow: isDragging
          ? "0 0 0 1px rgba(0,232,122,0.40)"
          : undefined,
      }}
    >
      {/* Grip dots — vertical column */}
      <div className="flex flex-col gap-[3px] pointer-events-none">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="rounded-full transition-colors duration-100"
            style={{
              width: 3,
              height: 3,
              background: isDragging
                ? "rgba(0,232,122,0.80)"
                : "rgba(74,77,96,0.50)",
            }} />
        ))}
      </div>
    </div>
  );
}
// ─────────────────────────────────────────────────────────────────────────────
// EditorTab — label strip above each Monaco pane
// ─────────────────────────────────────────────────────────────────────────────
export function EditorTab({
  filename, sublabel, action,
}: {
  filename: string;
  sublabel: string;
  action?: JSX.Element | false;
}) {
  return (
    <div
      className="flex items-center justify-between px-4 shrink-0 bg-surface border-b border-rim select-none"
      style={{ height: 36 }}
    >
      <div className="flex items-center gap-2">
        <svg
          viewBox="0 0 10 12"
          className="text-dim shrink-0"
          fill="currentColor"
          style={{ width: 10, height: 12 }}
        >
          <path d="M1 0h6l3 3v9H1V0zm6 0v3h3" fillRule="evenodd" />
        </svg>
        <span className="font-mono text-[12px] text-pale">{filename}</span>
      </div>
      <span className="flex items-center gap-3 font-mono text-[10px] text-dim tracking-wider">
        {action}
        {sublabel}
      </span>
    </div>
  );
}
/** Tabs for the design files of a Verilog project: design.v first, then any added files. */
export function FileTabs({ files, active, onSelect, onAdd, onRemove, errors, disabled }: {
  files: string[]; active: string; onSelect: (name: string) => void; onAdd: () => void;
  onRemove: (name: string) => void; errors: (name: string) => boolean; disabled?: boolean;
}) {
  return (
    <div className="flex items-stretch shrink-0 bg-surface border-b border-rim select-none overflow-x-auto" style={{ height: 36 }}
      role="tablist" aria-label="Design files">
      {files.map((name) => (
        <div key={name} role="tab" aria-selected={name === active} tabIndex={0}
          className={`flex items-center gap-1.5 px-3 border-r border-rim/60 font-mono text-[12px] cursor-pointer whitespace-nowrap ${name === active ? "bg-void text-pale shadow-[inset_0_-2px_0_#00e87a]" : "text-dim hover:text-ghost"}`}
          onClick={() => onSelect(name)} onKeyDown={(e) => { if (e.key === "Enter") onSelect(name); } }>
          {errors(name) && <span className="w-1.5 h-1.5 rounded-full bg-danger" aria-label="has errors" />}
          {name}
          {name !== "design.v" && !disabled && (
            <button className="ml-1 text-dim hover:text-danger" aria-label={`Delete ${name}`} title={`Delete ${name}`}
              onClick={(e) => { e.stopPropagation(); onRemove(name); } }>×</button>
          )}
        </div>
      ))}
      <button onClick={onAdd} disabled={disabled} title="Add a design file (another module, or a data file for $readmemh)"
        aria-label="Add a design file" className="px-3 font-mono text-[14px] text-dim hover:text-phosphor disabled:opacity-40">+</button>
      <span className="ml-auto self-center pr-4 font-mono text-[10px] text-dim tracking-wider">DUT</span>
    </div>
  );
}
export const DESIGN_FILES: Record<DesignLanguage, [string, string]> = { verilog: ["design.v", "systemverilog"], vhdl: ["design.vhd", "vhdl"] };
export const TESTBENCH_FILES: Record<TestbenchLanguage, [string, string]> = {
  verilog: ["tb.v", "systemverilog"], vhdl: ["tb.vhd", "vhdl"], python: ["test_tb.py", "python"],
};
/** The weakest of line and branch coverage: the honest single number for the Coverage button. */
export function lowestCoverage(c: Coverage | null | undefined): number | null {
  const ps = [c?.summary.line.percent, c?.summary.branch.percent].filter((p): p is number => typeof p === "number");
  return ps.length ? Math.min(...ps) : null;
}
/** Small native select for the editor languages (same look as the template menu). */
export function LanguageSelect<T extends string>({ label, value, options, onChange, disabled }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean;
}) {
  return (
    <label className="flex items-center gap-1.5 font-mono text-[9px] text-dim tracking-wider uppercase select-none">
      <span className="hidden sm:inline">{label}</span>
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)} aria-label={`${label} language`}
        className="font-mono text-[10px] normal-case tracking-normal h-6 bg-surface border border-rim rounded text-ghost hover:text-pale px-1.5 cursor-pointer disabled:opacity-40">
        {options.map(([v, text]) => <option key={v} value={v} style={{ backgroundColor: "#13141a" }}>{text}</option>)}
      </select>
    </label>
  );
}

