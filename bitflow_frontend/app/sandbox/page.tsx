/**
 * app/page.tsx — BitFlow IDE layout orchestration (v2)
 *
 * ─── What changed from v1 ─────────────────────────────────────────────────────
 *
 *  All child components (Toolbar, Editor, Terminal, WaveformPanel) are
 *  completely unchanged.  useSimulation hook is completely unchanged.
 *  Only this file — the layout shell — was modified.
 *
 *  NEW: Resizable editor / bottom split (vertical)
 *    A VSplitter bar between the editor row and the bottom panels lets the
 *    user drag up/down to balance screen real estate.  The split is stored
 *    as a fraction (editorFrac) so it scales correctly when the window is
 *    resized.  Default: 68% for editors (satisfies "dominate the screen").
 *
 *  NEW: Resizable left / right editor split (horizontal)
 *    An HSplitter bar between design.v and tb.v lets the user pull either
 *    panel wider.  Stored as leftFrac (0..1).  Default: 50/50.
 *
 *  NEW: Drag overlay div
 *    A zero-content fixed div rendered during any active drag.  It sits
 *    above Monaco's iframe at z-50 and carries the correct resize cursor,
 *    preventing the cursor from flickering to `text` as it crosses editors.
 *    useSplitter already sets document.body.style.userSelect="none" for
 *    the same reason.
 *
 *  NEW: ResizeObserver on the main container
 *    Measures the available height below the toolbar.  On window resize the
 *    pixel height of the editor section is recomputed from editorFrac ×
 *    new container height — the fraction stays fixed, the pixels scale.
 *
 *  NEW: Ctrl+Enter / ⌘+Enter → Run simulation
 *    A global keydown listener; the callback ref pattern ensures the handler
 *    always sees the latest `isRunning` and `simulate` values without being
 *    re-registered on every render.
 *
 * ─── Layout diagram ───────────────────────────────────────────────────────────
 *
 *   ┌──────────────────────────────────────────────────────┐
 *   │  Toolbar (48px, fixed)                               │
 *   ├────────────────────────┬─────────────────────────────┤
 *   │                        │                             │
 *   │   design.v  (Monaco)   │   tb.v  (Monaco)            │ editorFrac × containerH
 *   │                        │                             │
 *   │       ◀ leftFrac ▶     │ ◀ 1−leftFrac ▶             │
 *   ├════════════════════════╪═════════════════════════════╡ ← VSplitter (drag ↕)
 *   │          HSplitter (drag ↔) is the vertical bar above│
 *   ├──────────────────────────────────────────────────────┤
 *   │  Terminal (fixed 240px, fills then scrolls)          │ ┐
 *   ├──────────────────────────────────────────────────────┤ │ (1−editorFrac) × containerH
 *   │  WaveformPanel (220px open / 32px collapsed)         │ ┘
 *   └──────────────────────────────────────────────────────┘
 *
 * ─── Files changed ───────────────────────────────────────────────────────────
 *   MODIFIED  app/page.tsx          ← this file
 *   NEW       hooks/useSplitter.ts  ← reusable drag primitive
 *   UNCHANGED hooks/useSimulation.ts
 *   UNCHANGED components/Toolbar.tsx
 *   UNCHANGED components/Editor.tsx
 *   UNCHANGED components/Terminal.tsx
 *   UNCHANGED components/WaveformPanel.tsx
 *   UNCHANGED lib/vcd-parser.ts
 *   UNCHANGED lib/types.ts
 *   UNCHANGED lib/api.ts
 */

"use client";

import LiveLabBanner from "@/components/LiveLabBanner";
import PairBar, { PairButton } from "@/components/PairBar";
import { usePair } from "@/hooks/usePair";
import { PAIR_KEYS } from "@/lib/pair";
import {
  useRef,
  useState,
  useEffect,
  useCallback,
  useMemo,
}                                     from "react";
import dynamic                        from "next/dynamic";
import Toolbar                        from "@/components/Toolbar";
import Terminal                       from "@/components/Terminal";
import WaveformPanel                  from "@/components/WaveformPanel";
import TemplateMenu                   from "@/components/TemplateMenu";
import PixelLoader from "@/components/pixel/PixelLoader";
import ProjectsMenu, { CURRENT_KEY }  from "@/components/ProjectsMenu";
import { cursorLine, revealInProject, setVerilogContext, uriOf } from "@/lib/verilog-monaco";
import { driverOf }                   from "@/lib/verilog-lang";
import { compileInBrowser, runPreferBrowser } from "@/lib/sim/browser-sim";
import { generateTestbench, parseModule } from "@/lib/studio/tbgen";
import { parseDiagnostics }           from "@/lib/diagnostics";
import { TEMPLATES }                  from "@/lib/templates";
import type { Coverage, DesignLanguage, Simulator, TestbenchLanguage } from "@/lib/types";
import ExportCard                     from "@/components/ExportCard";
import AuthGate                       from "@/components/AuthGate";
import { useSimulation }              from "@/hooks/useSimulation";
import { useSplitter }                from "@/hooks/useSplitter";
import { useLocalStorage }            from "@/hooks/useLocalStorage";
import { exportProjectZip }           from "@/lib/export-zip";
import { CODE_FILE, combineDesign, dataFiles, fileNameProblem, relabelOutput } from "@/lib/project-files";
import { exportSnapshotPng }          from "@/lib/export-image";
import { saveSubmission, loadSubmission, submissionAge } from "@/lib/submission-storage";
import EditorSettings                 from "@/components/EditorSettings";
import { usePrefs }                   from "@/hooks/usePrefs";



// ─────────────────────────────────────────────────────────────────────────────
// Monaco — browser-only, excluded from SSR bundle
// ─────────────────────────────────────────────────────────────────────────────

const Editor = dynamic(() => import("@/components/Editor"), {
  ssr:     false,
  loading: () => <div className="w-full h-full bg-pit grid place-items-center"><PixelLoader label="Loading the editor…" /></div>,
});
// Panels start closed, so they load after the page instead of in its first bundle.
const FormalPanel = dynamic(() => import("@/components/FormalPanel"), { ssr: false });
const BoardPanel = dynamic(() => import("@/components/BoardPanel"), { ssr: false });
const SynthesisPanel = dynamic(() => import("@/components/SynthesisPanel"), { ssr: false });
const CoveragePanel = dynamic(() => import("@/components/CoveragePanel"), { ssr: false });
const AsicPanel = dynamic(() => import("@/components/AsicPanel"), { ssr: false });
const LivePane = dynamic(() => import("@/components/live/LivePane"), { ssr: false });
const LabReport      = dynamic(() => import("@/components/LabReport"), { ssr: false });
const AIAssistantPanel = dynamic(() => import("@/components/AIAssistantPanel"), { ssr: false });
const TimeTravel = dynamic(() => import("@/components/debug/TimeTravel"), { ssr: false });
const CdcPanel = dynamic(() => import("@/components/CdcPanel"), { ssr: false });
const EquivalencePanel = dynamic(() => import("@/components/EquivalencePanel"), { ssr: false });
const TestsPanel = dynamic(() => import("@/components/TestsPanel"), { ssr: false });

// ─────────────────────────────────────────────────────────────────────────────
// Layout constants
// ─────────────────────────────────────────────────────────────────────────────

/** Height of the Toolbar component (must match h-toolbar in tailwind.config). */
const TOOLBAR_H         = 48;

/** Pixel thickness of each splitter bar. */
const SPLITTER_V_H      = 6;   // vertical bar (controls editor height)
const SPLITTER_H_W      = 6;   // horizontal bar (controls left editor width)
const SPLITTER_WF_H     = 6;   // vertical bar (controls terminal vs waveform height)

/** Fraction of container height the editor section occupies at default. */
const DEFAULT_EDITOR_FRAC = 0.68;

/** Fraction of container width the left editor occupies at default. */
const DEFAULT_LEFT_FRAC   = 0.50;

/** Guard rails so neither panel can be completely hidden. */
const MIN_EDITOR_FRAC = 0.12;   // editor can shrink to ~12%
const MAX_EDITOR_FRAC = 0.94;   // editor can grow to ~94%
const MIN_LEFT_FRAC   = 0.15;
const MAX_LEFT_FRAC   = 0.85;

/**
 * waveformFrac: fraction of the bottom section that the Terminal occupies.
 * 1 - waveformFrac is the WaveformPanel share.
 * Default 0.55 → Terminal gets ~55%, WaveformPanel gets ~45%.
 */
const DEFAULT_WAVEFORM_FRAC = 0.55;
const MIN_WAVEFORM_FRAC     = 0.15;   // terminal can be squeezed to ~15%
const MAX_WAVEFORM_FRAC     = 0.88;   // waveform can be squeezed to ~12%

// ─────────────────────────────────────────────────────────────────────────────
// Splitter bar components
// Purely presentational — all state/handlers come from useSplitter() above.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * VSplitter — horizontal bar between the editor row and the bottom panels.
 * Drag it up/down to trade screen space between editors and terminal/waveform.
 */
function VSplitter({
  onMouseDown,
  isDragging,
}: {
  onMouseDown: (e: React.MouseEvent) => void;
  isDragging:  boolean;
}) {
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize editors vs output panels"
      onMouseDown={onMouseDown}
      className="group flex-none flex items-center justify-center transition-colors duration-100 select-none"
      style={{
        height:     SPLITTER_V_H,
        cursor:     "row-resize",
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
              width:      3,
              height:     3,
              background: isDragging
                ? "rgba(0,232,122,0.80)"
                : "rgba(74,77,96,0.50)",
            }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * HSplitter — vertical bar between the left and right editor panes.
 * Drag it left/right to shift the design.v / tb.v width balance.
 */
function HSplitter({
  onMouseDown,
  isDragging,
}: {
  onMouseDown: (e: React.MouseEvent) => void;
  isDragging:  boolean;
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize design.v vs tb.v editor"
      onMouseDown={onMouseDown}
      className="group flex-none flex flex-col items-center justify-center transition-colors duration-100 select-none"
      style={{
        width:      SPLITTER_H_W,
        cursor:     "col-resize",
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
              width:      3,
              height:     3,
              background: isDragging
                ? "rgba(0,232,122,0.80)"
                : "rgba(74,77,96,0.50)",
            }}
          />
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// EditorTab — label strip above each Monaco pane
// ─────────────────────────────────────────────────────────────────────────────

function EditorTab({
  filename,
  sublabel,
  action,
}: {
  filename:  string;
  sublabel:  string;
  action?:   JSX.Element | false;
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
function FileTabs({ files, active, onSelect, onAdd, onRemove, errors, disabled }: {
  files: string[]; active: string; onSelect: (name: string) => void; onAdd: () => void;
  onRemove: (name: string) => void; errors: (name: string) => boolean; disabled?: boolean;
}) {
  return (
    <div className="flex items-stretch shrink-0 bg-surface border-b border-rim select-none overflow-x-auto" style={{ height: 36 }}
         role="tablist" aria-label="Design files">
      {files.map((name) => (
        <div key={name} role="tab" aria-selected={name === active} tabIndex={0}
             className={`flex items-center gap-1.5 px-3 border-r border-rim/60 font-mono text-[12px] cursor-pointer whitespace-nowrap ${name === active ? "bg-void text-pale shadow-[inset_0_-2px_0_#00e87a]" : "text-dim hover:text-ghost"}`}
             onClick={() => onSelect(name)} onKeyDown={(e) => { if (e.key === "Enter") onSelect(name); }}>
          {errors(name) && <span className="w-1.5 h-1.5 rounded-full bg-danger" aria-label="has errors" />}
          {name}
          {name !== "design.v" && !disabled && (
            <button className="ml-1 text-dim hover:text-danger" aria-label={`Delete ${name}`} title={`Delete ${name}`}
                    onClick={(e) => { e.stopPropagation(); onRemove(name); }}>×</button>
          )}
        </div>
      ))}
      <button onClick={onAdd} disabled={disabled} title="Add a design file (another module, or a data file for $readmemh)"
              aria-label="Add a design file" className="px-3 font-mono text-[14px] text-dim hover:text-phosphor disabled:opacity-40">+</button>
      <span className="ml-auto self-center pr-4 font-mono text-[10px] text-dim tracking-wider">DUT</span>
    </div>
  );
}

const DESIGN_FILES:    Record<DesignLanguage, [string, string]>    = { verilog: ["design.v", "systemverilog"], vhdl: ["design.vhd", "vhdl"] };
const TESTBENCH_FILES: Record<TestbenchLanguage, [string, string]> = {
  verilog: ["tb.v", "systemverilog"], vhdl: ["tb.vhd", "vhdl"], python: ["test_tb.py", "python"],
};

/** The weakest of line and branch coverage: the honest single number for the Coverage button. */
function lowestCoverage(c: Coverage | null | undefined): number | null {
  const ps = [c?.summary.line.percent, c?.summary.branch.percent].filter((p): p is number => typeof p === "number");
  return ps.length ? Math.min(...ps) : null;
}

/** Small native select for the editor languages (same look as the template menu). */
function LanguageSelect<T extends string>({ label, value, options, onChange, disabled }: {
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

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

export default function Page() {
  return (
    <AuthGate>
      <SandboxContent />
    </AuthGate>
  );
}

function SandboxContent() {
  // ── Simulation state — hook completely unchanged ──────────────────────────
  const {
    designCode,
    testbenchCode,
    setDesignCode,
    setTestbenchCode,
    designLanguage,
    testbenchLanguage,
    setDesignLanguage,
    setTestbenchLanguage,
    simulator,
    setSimulator,
    loadProject,
    extraFiles,
    setExtraFiles,
    projectDesign,
    runState,
    isRunning,
    result,
    errorMsg,
    parsedVcd,        // ← sourced from hook; VCD is parsed once there, not again here
    vcdSource,
    simulate,
    clearResult,
  } = useSimulation();
  const [proveOpen, setProveOpen] = useState(false);
  const [cdcOpen, setCdcOpen] = useState(false);
  const [equivOpen, setEquivOpen] = useState(false);
  const [testsOpen, setTestsOpen] = useState(false);
  // The waveform area shows the waves, or the time-travel debugger (Verilog only).
  const [lowerView, setLowerView] = useState<"waves" | "debug">("waves");
  const editorContent = useMemo(() => ({ designCode, testbenchCode, files: extraFiles, designLanguage, testbenchLanguage }),
    [designCode, testbenchCode, extraFiles, designLanguage, testbenchLanguage]);
  // Pair mode (hooks/usePair.ts): the open project's owner can invite one person to type in it at the same time.
  const [openProject, setOpenProject] = useState<{ id: string; name: string } | null>(null);
  const pair = usePair(openProject?.id ?? null, editorContent, loadProject);
  const [designFile, designMonaco] = DESIGN_FILES[designLanguage];
  // The editor's completion and hover also know the files in other tabs (lib/verilog-monaco.ts).
  // Every Verilog file by name, so definitions, references and rename work across them; a rename's edits to
  // files not on screen come back through `edit`, and a definition in another tab switches to it.
  useEffect(() => {
    setVerilogContext([
      ...(designLanguage === "verilog"
        ? [{ name: "design.v", text: designCode }, ...extraFiles.filter((f) => CODE_FILE.test(f.name)).map((f) => ({ name: f.name, text: f.content }))]
        : []),
      ...(testbenchLanguage === "verilog" ? [{ name: "tb.v", text: testbenchCode }] : []),
    ], {
      open: (name) => { if (name !== "tb.v") setActiveFile(name); },
      edit: (name, text) => {
        if (name === "design.v") setDesignCode(text);
        else if (name === "tb.v") setTestbenchCode(text);
        else setExtraFiles(extraFiles.map((f) => (f.name === name ? { ...f, content: text } : f)));
      },
    });
  }, [designLanguage, testbenchLanguage, designCode, testbenchCode, extraFiles]);  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setVerilogContext([]), []);
  const [tbFile, tbMonaco] = TESTBENCH_FILES[testbenchLanguage];

  // ── Design files: design.v plus extra tabs (Verilog projects, lib/project-files.ts) ──
  const [activeFile, setActiveFile] = useState("design.v");
  const openFile = extraFiles.find((f) => f.name === activeFile) ?? null;   // null: design.v
  const addFile = useCallback(() => {
    const name = window.prompt("New file name, e.g. alu.v, regs.sv, or rom.hex for $readmemh:")?.trim();
    if (!name) return;
    const problem = fileNameProblem(name, extraFiles);
    if (problem) { window.alert(problem); return; }
    const moduleName = name.replace(/\.[^.]+$/, "").replace(/\W/g, "_");
    setExtraFiles([...extraFiles, { name, content: CODE_FILE.test(name) ? `module ${moduleName} (\n);\n\nendmodule\n` : "" }]);
    setActiveFile(name);
  }, [extraFiles, setExtraFiles]);
  const removeFile = useCallback((name: string) => {
    if (!window.confirm(`Delete ${name} from this project?`)) return;
    setExtraFiles(extraFiles.filter((f) => f.name !== name));
    setActiveFile("design.v");
  }, [extraFiles, setExtraFiles]);
  const editOpenFile = useCallback((content: string) => {
    setExtraFiles(extraFiles.map((f) => (f.name === activeFile ? { ...f, content } : f)));
  }, [extraFiles, setExtraFiles, activeFile]);

  // ── AI assistant ──────────────────────────────────────────────────────────

  /**
   * isAIOpen: controls the right-side AI panel visibility.
   * Toggled by the toolbar button; persisted to localStorage so the panel
   * remembers its open/closed state across refreshes.
   */
  const [isAIOpen, setIsAIOpen] = useState(false);
  // The AI panel follows the saved choice (lib/prefs.ts, which may arrive from the server a moment later) until
  // the learner opens or closes it themselves.
  const [prefs] = usePrefs();
  const aiTouched = useRef(false);
  useEffect(() => { if (!aiTouched.current) setIsAIOpen(prefs.aiOpen); }, [prefs.aiOpen]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [synthOpen, setSynthOpen] = useState(false);
  const [livePane, setLivePane] = useState(false), liveOn = livePane && designLanguage === "verilog";   // the live chip in the testbench's place
  const [asicOpen, setAsicOpen] = useState(false);
  // Cross-probing with the schematic: Yosys sees one combined design.v; map its lines to and from the files.
  const synthProject = useMemo(() => combineDesign(designCode, extraFiles), [designCode, extraFiles]);
  const [synthCursor, setSynthCursor] = useState<{ file: string; line: number } | null>(null);
  useEffect(() => {
    if (!synthOpen && !asicOpen) return;
    const name = activeFile;
    const line = cursorLine(name);
    const at = line === null ? null : synthProject.place(name, line);
    setSynthCursor(at === null ? null : { file: "design.v", line: at });
  }, [synthOpen, asicOpen]);  // eslint-disable-line react-hooks/exhaustive-deps
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  // Live check: with the in-browser engine, the whole project (every design file + the testbench) is compiled a
  // moment after typing stops; its errors replace the last run's until the next run.
  const [liveOutput, setLiveOutput] = useState<string | null>(null);
  const liveCheck = simulator === "browser" && designLanguage === "verilog" && testbenchLanguage === "verilog";
  useEffect(() => { setLiveOutput(null); }, [result]);
  useEffect(() => {
    if (!liveCheck || isRunning) return;
    let stale = false;
    const t = setTimeout(async () => {
      const project = combineDesign(designCode, extraFiles);
      const out = await compileInBrowser(project.multi ? project.code : designCode, testbenchCode);
      if (!stale && out !== null) setLiveOutput(project.multi ? relabelOutput(out, project.locate) ?? out : out);
    }, 1200);
    return () => { stale = true; clearTimeout(t); };
  }, [liveCheck, isRunning, designCode, testbenchCode, extraFiles]);
  const diagnostics = useMemo(() => parseDiagnostics(liveOutput ?? result?.stdout), [liveOutput, result]);

  /** tb.v from the top module's ports (lib/studio/tbgen.ts): self-checking stimulus, clock and reset found by name. */
  const generateTb = useCallback(() => {
    const info = parseModule(designCode);
    if (typeof info === "string") { window.alert(info); return; }
    if (testbenchCode.trim() && !window.confirm(`Replace tb.v with a generated testbench for ${info.name}?`)) return;
    setTestbenchCode(generateTestbench(info));   // Verilog style: its X checks need no $isunknown, so it runs in the browser too
  }, [designCode, testbenchCode, setTestbenchCode]);

  /**
   * Save the editors as a read-only link, copy it, and show it (clipboard access can be blocked).
   * With a saved project open, sharing it again updates that project's link instead of making a new one.
   */
  const handleShare = useCallback(async () => {
    let projectId: string | undefined;
    try { projectId = JSON.parse(localStorage.getItem(CURRENT_KEY) ?? "null")?.id; } catch { /* no project open */ }
    try {
      const res = await fetch("/api/share", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ designCode, testbenchCode, files: extraFiles, designLanguage, testbenchLanguage, projectId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `Sharing failed (${res.status}).`);
      const url = `${window.location.origin}${data.url}`;
      const copied = await navigator.clipboard?.writeText(url).then(() => true, () => false);
      const what = data.updated ? "Updated this project's link, which stays the same." : "Anyone with this link can view and fork this design.";
      window.prompt(`${what} ${copied ? "Link copied:" : "Copy it:"}`, url);
    } catch (err) {
      window.alert((err as Error).message || "Sharing failed.");
    }
  }, [designCode, testbenchCode, extraFiles, designLanguage, testbenchLanguage]);
  const toggleAI = useCallback(() => { aiTouched.current = true; setIsAIOpen((v) => !v); }, []);

  // ── Export state ──────────────────────────────────────────────────────────

  /**
   * isExporting: true while a ZIP or PNG export is in progress.
   * Used to disable export buttons and show a loading state.
   */
  const [isExporting, setIsExporting] = useState(false);

  /**
   * exportCardRef: ref to the off-screen <ExportCard> DOM node.
   * Passed to exportSnapshotPng() — html-to-image reads from this element.
   */
  const exportCardRef = useRef<HTMLDivElement>(null);

  // ── Submission persistence ────────────────────────────────────────────────

  /**
   * lastSubmission: the stored record from localStorage.
   * Loaded once on mount (SSR-safe via loadSubmission guard).
   * Updated whenever a successful simulation completes.
   */
  const [lastSubmission, setLastSubmission] = useState<ReturnType<typeof loadSubmission>>(null);

  // Load stored submission on mount (client-side only)
  useEffect(() => {
    setLastSubmission(loadSubmission());
  }, []);

  /**
   * Save submission whenever a successful simulation completes.
   * "Successful" = HTTP 200 AND status === "success" (iverilog compiled + ran).
   * Compile errors, timeouts, and runtime errors are NOT saved.
   */
  useEffect(() => {
    if (result?.success) {
      const record = {
          designCode,
          testbenchCode,
          timestamp: Date.now(),
          status: result.success?"success":"error",   // add this
       };
      }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]); // only re-run when result changes, not on every keystroke

  // ── Export handlers ───────────────────────────────────────────────────────

  const handleExportZip = useCallback(async () => {
    if (!result || isExporting) return;
    setIsExporting(true);
    try {
      await exportProjectZip({ designCode, testbenchCode, result, files: extraFiles });
    } catch (err) {
      console.error("[BitFlow] ZIP export failed:", err);
    } finally {
      setIsExporting(false);
    }
  }, [result, designCode, testbenchCode, extraFiles, isExporting]);

  const handleExportImage = useCallback(async () => {
    if (!result || !exportCardRef.current || isExporting) return;
    setIsExporting(true);
    try {
      await exportSnapshotPng(exportCardRef.current);
    } catch (err) {
      console.error("[BitFlow] PNG export failed:", err);
    } finally {
      setIsExporting(false);
    }
  }, [result, isExporting]);

  // ── Layout state ──────────────────────────────────────────────────────────

  /**
   * containerRef: the div immediately below the Toolbar.
   * Its height is the denominator for editorFrac → pixel conversion.
   * Its width is the denominator for leftFrac → pixel conversion.
   */
  const containerRef = useRef<HTMLDivElement>(null);

  /**
   * containerH: live pixel height of the area below the toolbar.
   * Kept in state so editorH recomputes when the window resizes.
   * Initialised to 0; ResizeObserver populates it after mount.
   */
  const [containerH, setContainerH] = useState(0);

  /**
   * editorFrac: fraction [MIN_EDITOR_FRAC … MAX_EDITOR_FRAC] of containerH
   * the editor row occupies.  Persisted as a fraction so window resize
   * preserves the *proportion*, not the raw pixel count.
   */
  const [editorFrac, setEditorFrac] = useLocalStorage<number>("bitflow_editor_frac", DEFAULT_EDITOR_FRAC);

  /**
   * leftFrac: fraction [MIN_LEFT_FRAC … MAX_LEFT_FRAC] of the editor row
   * width that the left (design.v) panel occupies.
   */
  const [leftFrac, setLeftFrac] = useLocalStorage<number>("bitflow_left_frac", DEFAULT_LEFT_FRAC);

  /**
   * waveformFrac: fraction [MIN … MAX] of the bottom section height that the
   * Terminal occupies.  The remainder goes to the WaveformPanel.
   * Only meaningful when parsedVcd is non-null (waveform splitter is visible).
   */
  const [waveformFrac, setWaveformFrac] = useLocalStorage<number>("bitflow_waveform_frac", DEFAULT_WAVEFORM_FRAC);

  // Derived: editor section pixel height.
  // Falls back to percentage string before containerH is known (avoids
  // a layout flash on the first paint before ResizeObserver fires).
  const editorH: number | string =
    containerH > 0
      ? Math.floor((containerH - SPLITTER_V_H) * editorFrac)
      : "68%";

  /**
   * bottomRef / bottomH: measure the bottom section so the waveform splitter
   * can convert dy pixels → fraction correctly.  Separate from containerH
   * because the bottom section height = containerH − editorH − SPLITTER_V_H.
   */
  const bottomRef = useRef<HTMLDivElement>(null);
  const [bottomH, setBottomH] = useState(0);

  /**
   * Derived: terminal and waveform pixel heights within the bottom section.
   * The waveform splitter bar itself (SPLITTER_WF_H) is subtracted so the
   * two panels together exactly fill the bottom section height.
   */
  const terminalH: number | string =
    bottomH > 0
      ? Math.floor((bottomH - SPLITTER_WF_H) * waveformFrac)
      : "55%";
  const waveformH: number | string =
    bottomH > 0
      ? Math.floor((bottomH - SPLITTER_WF_H) * (1 - waveformFrac))
      : "45%";

  // ── ResizeObserver — measure container below toolbar ─────────────────────

  /**
   * Attached once on mount.  Fires immediately with the initial dimensions,
   * then again on every resize.  On resize we keep editorFrac constant
   * so the editor section scales proportionally — no manual adjustment needed.
   *
   * We only need `setContainerH` here because editorH is a derived value
   * (editorFrac × containerH).  leftFrac is purely horizontal and doesn't
   * depend on containerH.
   */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      setContainerH(entries[0].contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /**
   * bottomH observer — measures the bottom section separately.
   * Re-fires whenever the bottom div resizes (including when editorFrac changes).
   */
  useEffect(() => {
    const el = bottomRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      setBottomH(entries[0].contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ── Splitter drag callbacks ────────────────────────────────────────────────

  /**
   * handleVDelta: called by useSplitter on each mousemove during a vertical
   * drag.  Converts the dy pixel delta to a fraction change relative to the
   * current container height and clamps to allowed range.
   *
   * Using a functional update (setEditorFrac(f => …)) means we always see
   * the latest fraction even during rapid drags where React batches renders.
   */
  const handleVDelta = useCallback((_dx: number, dy: number) => {
    const h = containerRef.current?.clientHeight ?? 0;
    if (h === 0) return;
    const available = h - SPLITTER_V_H;
    setEditorFrac((f) =>
      Math.max(MIN_EDITOR_FRAC, Math.min(MAX_EDITOR_FRAC, f + dy / available)),
    );
  }, [setEditorFrac]);

  /**
   * handleHDelta: converts dx → fraction change relative to container width.
   * The container width is re-read on each event (not captured at drag-start)
   * so a window resize mid-drag produces correct results.
   */
  const handleHDelta = useCallback((dx: number, _dy: number) => {
    const w = containerRef.current?.clientWidth ?? window.innerWidth;
    if (w === 0) return;
    setLeftFrac((f) =>
      Math.max(MIN_LEFT_FRAC, Math.min(MAX_LEFT_FRAC, f + dx / w)),
    );
  }, [setLeftFrac]);

  // useSplitter instances — each returns { handleMouseDown, isDragging }
  const vSplitter  = useSplitter({ axis: "y", onDelta: handleVDelta });
  const hSplitter  = useSplitter({ axis: "x", onDelta: handleHDelta });

  /**
   * handleWFDelta: same pattern as handleVDelta but operates on the bottom
   * section height (bottomH) instead of the full containerH.
   * Reads bottomRef.current so it's always current without re-registration.
   */
  const handleWFDelta = useCallback((_dx: number, dy: number) => {
    const h = bottomRef.current?.clientHeight ?? 0;
    if (h === 0) return;
    const available = h - SPLITTER_WF_H;
    setWaveformFrac((f) =>
      Math.max(MIN_WAVEFORM_FRAC, Math.min(MAX_WAVEFORM_FRAC, f + dy / available)),
    );
  }, [setWaveformFrac]);

  const wfSplitter = useSplitter({ axis: "y", onDelta: handleWFDelta });

  // ── Ctrl+Enter / ⌘+Enter → Run simulation ────────────────────────────────

  /**
   * The handler refs pattern:
   *   • The keydown listener is registered once (empty dep array).
   *   • `isRunning` and `simulate` are kept in refs so the handler always
   *     sees current values without being re-registered on every render.
   *
   * Why not just include [isRunning, simulate] in deps?
   *   Adding them to deps re-registers the listener on every simulation
   *   state change, which causes a brief window (between removeEventListener
   *   and addEventListener) where Ctrl+Enter is silently dropped.
   */
  const isRunningRef = useRef(isRunning);
  const simulateRef  = useRef(simulate);
  useEffect(() => { isRunningRef.current = isRunning; }, [isRunning]);
  useEffect(() => { simulateRef.current  = simulate;  }, [simulate]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (!isRunningRef.current) simulateRef.current();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []); // registered once, reads latest values via refs

  // ── Any active drag? (used for drag overlay) ──────────────────────────────
  const isDragging   = vSplitter.isDragging || hSplitter.isDragging || wfSplitter.isDragging;
  const dragCursor   = hSplitter.isDragging ? "col-resize" : "row-resize";

  // ─────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-void scanlines">

      {/* ── Toolbar (48px, fixed) ───────────────────────────────────────── */}
      <Toolbar
        runState={runState}
        result={result}
        onRun={simulate}
        isAIOpen={isAIOpen}
        onAIToggle={toggleAI}
        onSynthesize={() => setSynthOpen(true)}
        onReport={() => setReportOpen(true)}
        onBoard={() => setBoardOpen(true)}
        onProve={() => setProveOpen(true)}
        onCdc={designLanguage === "verilog" ? () => setCdcOpen(true) : undefined}
        onEquiv={designLanguage === "verilog" ? () => setEquivOpen(true) : undefined}
        onTests={designLanguage === "verilog" ? () => setTestsOpen(true) : undefined}
        onAsic={() => setAsicOpen(true)}
        onShare={handleShare}
        onExportZip={result ? handleExportZip : undefined}
        onExportImage={result ? handleExportImage : undefined}
        isExporting={isExporting}
        onSettings={() => setSettingsOpen(true)}
      />
      <LiveLabBanner designCode={designCode} testbenchCode={testbenchCode} files={extraFiles} result={result} />
      <PairBar pair={pair} />

      {/*
       * ── Action bar — sits between toolbar and editors ────────────────────
       *
       * A slim 32px strip that hosts the TemplateMenu.  Separated from the
       * toolbar so the toolbar stays clean (branding + Run only) and editors
       * have a clear top-left anchor.
       *
       * flex-none: never grows/shrinks — not involved in layout calculations.
       */}
      <div className="flex-none flex items-center justify-between px-4 h-8 bg-surface/60 border-b border-rim/60">
        <div className="flex items-center gap-3">
          <TemplateMenu
            currentDesign={projectDesign}
            currentTestbench={testbenchCode}
            onLoad={loadProject}
            disabled={isRunning}
          />
          {pair.role === "guest" && !pair.invited
            ? <span className="text-[11px] text-info whitespace-nowrap" title="You're editing someone else's project; its owner saves it">Pairing</span>
            : <ProjectsMenu content={editorContent} onLoad={loadProject} disabled={isRunning} onCurrent={setOpenProject} />}
          <PairButton pair={pair} />
          <LanguageSelect<DesignLanguage> label="Design" value={designLanguage} disabled={isRunning}
            options={[["verilog", "Verilog / SV"], ["vhdl", "VHDL"]]} onChange={setDesignLanguage} />
          <LanguageSelect<TestbenchLanguage> label="Testbench" value={testbenchLanguage} disabled={isRunning}
            options={[["verilog", "Verilog / SV"], ["vhdl", "VHDL"], ["python", "Python (cocotb)"]]} onChange={setTestbenchLanguage} />
          {testbenchLanguage === "verilog" && (
            <LanguageSelect<Simulator> label="Simulator" value={simulator} disabled={isRunning}
              options={[["browser", "Icarus · in your browser"], ["icarus", "Icarus · server"], ["verilator", "Verilator: assertions + coverage"]]} onChange={setSimulator} />
          )}
          {(result?.coverage || (result?.assertions?.length ?? 0) > 0) && (
            <button onClick={() => setCoverageOpen(true)} title="Coverage and assertion results of the last Verilator run"
              className={`h-6 px-2 rounded border font-mono text-[10px] ${(result?.assertions?.length ?? 0) > 0 ? "border-danger/50 text-danger" : "border-phosphor/40 text-phosphor"} hover:bg-phosphor/10`}>
              Coverage{lowestCoverage(result?.coverage) !== null ? ` ${lowestCoverage(result?.coverage)}%` : ""}
            </button>
          )}
          {/* Last submission metadata — shown when a prior successful run exists */}
          {lastSubmission && (
            <span
              className="hidden md:flex items-center gap-1.5 font-mono text-[9px] text-dim/70"
              title={`Last saved: ${new Date(lastSubmission.timestamp).toLocaleString()}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-phosphor/40" />
              Saved {submissionAge(lastSubmission.timestamp)}
            </span>
          )}
        </div>
        <span className="font-mono text-[8px] text-dim/30 select-none hidden md:block">
          Ctrl+Enter to run
        </span>
      </div>

      {/*
       * ── Drag capture overlay ─────────────────────────────────────────────
       *
       * Rendered whenever ANY splitter is being dragged.  Sits at z-50 so
       * it overlays Monaco's iframe and any other interactive children.
       *
       * Purpose:
       *   1. Holds the correct resize cursor (row-resize / col-resize) so
       *      it doesn't flicker to `text` as the cursor moves over the editor.
       *   2. Swallows pointer events during drag — Monaco gets no hover events
       *      while the user is resizing, preventing unwanted text selections.
       *      (useSplitter also sets body.style.userSelect="none" as a belt-
       *      and-suspenders measure.)
       */}
      {isDragging && (
        <div
          className="fixed inset-0 z-50"
          style={{ cursor: dragCursor }}
        />
      )}

      {/*
       * ── Main container (everything below the toolbar) ────────────────────
       *
       * flex-col: stacks editor row, VSplitter, bottom panels vertically.
       * flex-1 + min-h-0: lets it grow into the remaining viewport height
       *   without spilling past the bottom of the screen.
       * overflow-hidden: no page-level scroll — ever.
       */}
      <div
        ref={containerRef}
        className="flex flex-col flex-1 overflow-hidden min-h-0"
      >

        {/*
         * ── Editor row ───────────────────────────────────────────────────────
         *
         * Height = editorH px (derived from editorFrac × containerH).
         * flex-none prevents the flex parent from shrinking/growing this row —
         * its size is 100% controlled by the VSplitter drag.
         *
         * On the very first render before ResizeObserver fires, editorH is
         * the CSS string "68%" which correctly estimates the layout.  After
         * the first ResizeObserver callback (~1 frame later) it switches to
         * a precise pixel value — imperceptible to the user.
         *
         * border-b: visual separation from the VSplitter.
         */}
        <div
          className="flex flex-row flex-none overflow-hidden border-b border-rim"
          style={{ height: editorH }}
        >
          {/*
           * Left editor — design.v
           *
           * width = leftFrac × 100%.  Explicit percentage so the browser
           * computes pixels; the HSplitter to its right then gets flex-none
           * and the right editor gets flex-1 (remaining width).
           *
           * min-w-0: allows the flex item to shrink below its intrinsic size
           *   (without this, Monaco's minimum content size would prevent
           *   the left panel from getting narrower than ~300px).
           * overflow-hidden: clips Monaco's own scrollbars to this panel.
           */}
          <div
            className="flex flex-col overflow-hidden min-w-0"
            style={{ width: `${leftFrac * 100}%` }}
          >
            {designLanguage === "verilog"
              ? <FileTabs files={["design.v", ...extraFiles.map((f) => f.name)]} active={openFile?.name ?? "design.v"}
                          onSelect={setActiveFile} onAdd={addFile} onRemove={removeFile} disabled={isRunning}
                          errors={(name) => (diagnostics.files[name] ?? []).some((d) => d.severity === "error")} />
              : <EditorTab filename={designFile} sublabel="DUT" />}
            <div className="flex-1 min-h-0">
              <Editor
                key={openFile?.name ?? "design.v"}
                value={openFile ? openFile.content : designCode}
                onChange={openFile ? editOpenFile : setDesignCode}
                language={openFile ? (CODE_FILE.test(openFile.name) ? "systemverilog" : "plaintext") : designMonaco}
                readOnly={isRunning}
                diagnostics={diagnostics.files[openFile?.name ?? "design.v"] ?? []}
                lint={!liveCheck && designLanguage === "verilog" && (!openFile || CODE_FILE.test(openFile.name))}
                path={designLanguage === "verilog" && (!openFile || CODE_FILE.test(openFile.name)) ? uriOf(openFile?.name ?? "design.v") : undefined}
                collabText={pair.text(openFile ? PAIR_KEYS.file(openFile.name) : PAIR_KEYS.design)}
                collabAwareness={pair.awareness}
              />
            </div>
          </div>

          {/* Horizontal splitter — drag left/right to resize editor panes */}
          <HSplitter
            onMouseDown={hSplitter.handleMouseDown}
            isDragging={hSplitter.isDragging}
          />

          {/*
           * Right editor — tb.v
           *
           * flex-1: takes all remaining width after the left panel and splitter.
           * min-w-0: same as left panel — prevents Monaco overflow.
           */}
          <div className="flex flex-col flex-1 overflow-hidden min-w-0">
            <EditorTab filename={liveOn ? "Live chip" : tbFile} sublabel={liveOn ? "" : testbenchLanguage === "python" ? "cocotb testbench" : "Testbench"}
              action={designLanguage === "verilog" && <>
                <button onClick={() => setLivePane(!livePane)} aria-pressed={liveOn} title="A chip that follows your design as you type"
                        className={`px-2 py-0.5 rounded border normal-case tracking-normal ${liveOn ? "border-phosphor/60 text-phosphor" : "border-rim text-ghost hover:text-phosphor hover:border-phosphor/50"}`}>
                  {liveOn ? "Back to the testbench" : "Live chip"}
                </button>
                {testbenchLanguage === "verilog" && !liveOn && <button onClick={generateTb} disabled={isRunning} title="Write a self-checking testbench for the top module of design.v"
                        className="px-2 py-0.5 rounded border border-rim text-ghost hover:text-phosphor hover:border-phosphor/50 disabled:opacity-40 normal-case tracking-normal">
                  Generate testbench
                </button>}
              </>} />
            {liveOn && <div className="flex-1 min-h-0"><LivePane design={projectDesign} where={(n) => { const at = synthProject.locate(n); return `${at.file}, line ${at.line}`; }} onLayOut={() => setAsicOpen(true)} /></div>}
            <div className={liveOn ? "hidden" : "flex-1 min-h-0"}>
              <Editor
                value={testbenchCode}
                onChange={setTestbenchCode}
                language={tbMonaco}
                readOnly={isRunning}
                diagnostics={diagnostics.tb}
                path={testbenchLanguage === "verilog" ? uriOf("tb.v") : undefined}
                collabText={pair.text(PAIR_KEYS.testbench)}
                collabAwareness={pair.awareness}
              />
            </div>
          </div>
        </div>

        {/* Vertical splitter — drag up/down to resize editor vs bottom panels */}
        <VSplitter
          onMouseDown={vSplitter.handleMouseDown}
          isDragging={vSplitter.isDragging}
        />

        {/*
         * ── Bottom panels ────────────────────────────────────────────────────
         *
         * flex-1 + min-h-0: grows into whatever vertical space the editor row
         *   doesn't occupy.  flex-col stacks Terminal above WaveformPanel.
         * overflow-hidden: no page-level scroll — panels are individually sized.
         *
         * When there is no waveform (parsedVcd is null), Terminal gets the
         * full bottom section height by omitting the waveform splitter and panel.
         * When waveform is present both panels have explicit pixel heights
         * derived from waveformFrac so the WFSplitter drag works correctly.
         */}
        <div
          ref={bottomRef}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          {/* ── Terminal ───────────────────────────────────────────────────── */}
          <div
            className="flex-none overflow-hidden"
            style={{
              height: parsedVcd && result ? terminalH : "100%",
            }}
          >
            <Terminal
              runState={runState}
              result={result}
              errorMsg={errorMsg}
              onClear={clearResult}
            />
          </div>

          {/*
           * WaveformPanel + its own splitter — only rendered when VCD is ready.
           * Unmounting on clearResult resets WaveformPanel's internal zoom/scroll
           * so every new simulation auto-fits to viewport width (hidden rows, order,
           * radix and markers survive: they are kept under viewKey).
           */}
          {parsedVcd && result && (
            <>
              {/* Splitter between Terminal and WaveformPanel */}
              <VSplitter
                onMouseDown={wfSplitter.handleMouseDown}
                isDragging={wfSplitter.isDragging}
              />

              <div
                className="flex-none overflow-hidden flex flex-col"
                style={{ height: waveformH }}
              >
                {designLanguage === "verilog" && testbenchLanguage === "verilog" && (
                  <div role="tablist" aria-label="Waveform area" className="flex gap-1 border-b border-rim/50 px-2 pt-1 text-[12px]">
                    {(["waves", "debug"] as const).map((v) => (
                      <button key={v} type="button" role="tab" aria-selected={lowerView === v} onClick={() => setLowerView(v)}
                              className={`rounded-t px-2.5 py-1 ${lowerView === v ? "bg-pit text-bright" : "text-ghost hover:text-bright"}`}>
                        {v === "waves" ? "Waves" : "Debugger"}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex-1 min-h-0">
                {lowerView === "debug" && designLanguage === "verilog" && testbenchLanguage === "verilog" ? (
                  <TimeTravel
                    files={[{ name: "design.v", text: designCode }, ...extraFiles.filter((f) => CODE_FILE.test(f.name)).map((f) => ({ name: f.name, text: f.content })),
                            { name: "tb.v", text: testbenchCode }]}
                    design={projectDesign} testbench={testbenchCode}
                    run={(tb) => { const files = dataFiles(extraFiles); return runPreferBrowser({ design_v: projectDesign, ...(files ? { files } : {}), testbench_v: tb, timeout: 30, lint: false, design_language: "verilog", testbench_language: "verilog" }, true); }}
                    reveal={(file, line) => { revealInProject(file, line, 1); }} />
                ) : (
                <WaveformPanel parsedVcd={parsedVcd} result={result} viewKey="/sandbox"
                  onReveal={designLanguage === "verilog" && testbenchLanguage === "verilog" ? (name, scope) => {
                    const files = [{ name: "design.v", text: designCode }, ...extraFiles.filter((f) => CODE_FILE.test(f.name)).map((f) => ({ name: f.name, text: f.content })),
                                   { name: "tb.v", text: testbenchCode }];
                    const at = driverOf(files, name, scope);
                    if (!at || !revealInProject(at.file, at.line, at.column)) window.alert(`Couldn't find where ${name} is driven in your files.`);
                  } : undefined} />
                )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/*
       * ── AI Assistant Panel ───────────────────────────────────────────────
       *
       * Fixed right-side drawer — overlays the IDE without disrupting the
       * splitter layout.  z-40 keeps it above editors, below the drag overlay.
       * State (chat history) lives in useAI inside AIAssistantPanel so it
       * survives open/close cycles.
       */}
      <SynthesisPanel isOpen={synthOpen} onClose={() => setSynthOpen(false)} designCode={projectDesign} language={designLanguage}
        cursor={designLanguage === "verilog" ? synthCursor : null}
        describe={(loc) => { const at = loc.file === "design.v" ? synthProject.locate(loc.line) : { file: loc.file, line: loc.line }; return `${at.file}:${at.line}`; }}
        onOpenSource={designLanguage === "verilog" ? (loc) => {
          const at = loc.file === "design.v" ? synthProject.locate(loc.line) : { file: loc.file, line: loc.line };
          setSynthOpen(false);
          setTimeout(() => revealInProject(at.file, at.line), 0);
        } : undefined} />
      <CoveragePanel isOpen={coverageOpen} onClose={() => setCoverageOpen(false)} result={result} designCode={projectDesign} />
      <AsicPanel isOpen={asicOpen} onClose={() => setAsicOpen(false)} designCode={projectDesign} language={designLanguage}
                 testbenchCode={testbenchLanguage === "verilog" ? testbenchCode : ""}
                 recording={!vcdSource ? null
                   : vcdSource.design === projectDesign && vcdSource.testbench === testbenchCode ? vcdSource.unusable ?? parsedVcd
                   : "the code changed since your last run; run it again"}
                 cursor={designLanguage === "verilog" ? synthCursor : null}
                 describe={(loc) => { const at = loc.file === "design.v" ? synthProject.locate(loc.line) : { file: loc.file, line: loc.line }; return `${at.file}:${at.line}`; }}
                 onOpenSource={designLanguage === "verilog" ? (loc) => {
                   const at = loc.file === "design.v" ? synthProject.locate(loc.line) : { file: loc.file, line: loc.line };
                   setAsicOpen(false);
                   setTimeout(() => revealInProject(at.file, at.line), 0);
                 } : undefined} />
      {reportOpen && (
        <LabReport onClose={() => setReportOpen(false)} result={result} parsedVcd={parsedVcd} viewKey="/sandbox" synthDesign={projectDesign}
                   files={[{ name: DESIGN_FILES[designLanguage][0], content: designCode }, { name: TESTBENCH_FILES[testbenchLanguage][0], content: testbenchCode }, ...extraFiles]} />
      )}
      <BoardPanel isOpen={boardOpen} onClose={() => setBoardOpen(false)} designCode={projectDesign} language={designLanguage} />
      <TestsPanel isOpen={testsOpen} onClose={() => setTestsOpen(false)} design={projectDesign} designCode={designCode} files={dataFiles(extraFiles)}
        projectId={(() => { try { return JSON.parse(localStorage.getItem(CURRENT_KEY) ?? "null")?.id ?? null; } catch { return null; } })()}
        testbench={testbenchCode} testbenchLanguage={testbenchLanguage} onLoadTestbench={setTestbenchCode} />
      <EquivalencePanel isOpen={equivOpen} onClose={() => setEquivOpen(false)} design={projectDesign}
        projectId={(() => { try { return JSON.parse(localStorage.getItem(CURRENT_KEY) ?? "null")?.id ?? null; } catch { return null; } })()} />
      <CdcPanel isOpen={cdcOpen} onClose={() => setCdcOpen(false)} design={projectDesign}
        files={[{ name: "design.v", text: designCode }, ...extraFiles.filter((f) => CODE_FILE.test(f.name)).map((f) => ({ name: f.name, text: f.content }))]}
        reveal={(file, line) => { setCdcOpen(false); revealInProject(file, line, 1); }} />
      <FormalPanel isOpen={proveOpen} onClose={() => setProveOpen(false)} designCode={projectDesign} language={designLanguage}
                   testbenchCode={testbenchLanguage === "verilog" ? testbenchCode : ""}
                   onLoadExample={() => {
                     if (window.confirm("Replace both editors with the formal example (a BCD counter with properties)?")) {
                       loadProject(TEMPLATES.formalCounter);
                     }
                   }} />

      <AIAssistantPanel
        top={48} /* h-toolbar: the gear, Share and ASIC stay clickable with the panel open */
        isOpen={isAIOpen}
        onClose={() => { aiTouched.current = true; setIsAIOpen(false); }}
        designCode={designCode}
        testbenchCode={testbenchCode}
        result={result}
        setDesignCode={setDesignCode}
        setTestbenchCode={setTestbenchCode}
      />

      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-void/60" onClick={() => setSettingsOpen(false)}>
          <aside role="dialog" aria-modal="true" aria-label="Editor and Sandbox settings" onClick={(e) => e.stopPropagation()}
                 onKeyDown={(e) => { if (e.key === "Escape") setSettingsOpen(false); }}
                 className="w-[340px] max-w-full h-full overflow-y-auto bg-pit border-l border-rim p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[13px] text-bright">Settings</h2>
              <button onClick={() => setSettingsOpen(false)} aria-label="Close settings" autoFocus className="text-dim hover:text-bright text-lg leading-none">×</button>
            </div>
            <EditorSettings layouts={[
              { label: "Balanced", apply: () => { setEditorFrac(DEFAULT_EDITOR_FRAC); setLeftFrac(DEFAULT_LEFT_FRAC); } },
              { label: "Code focus", apply: () => setEditorFrac(MAX_EDITOR_FRAC) },
              { label: "Design focus", apply: () => setLeftFrac(MAX_LEFT_FRAC) },
              { label: "Output focus", apply: () => setEditorFrac(0.35) },
            ]} />
          </aside>
        </div>
      )}

      {/*
       * ── Off-screen ExportCard ────────────────────────────────────────────
       *
       * Always mounted when a result exists so exportCardRef is ready before
       * the user clicks "PNG".  Positioned at left:-9999px so it is fully
       * laid out (html-to-image requires live computed styles) but never visible.
       */}
      {result && (
        <ExportCard
          ref={exportCardRef}
          designCode={designCode}
          testbenchCode={testbenchCode}
          result={result}
          parsedVcd={parsedVcd}
        />
      )}
    </div>
  );
}