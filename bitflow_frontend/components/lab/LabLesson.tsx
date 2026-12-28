"use client";
/**
 * components/lab/LabLesson.tsx — one Board Lab lesson: the editor, the design running live on
 * the 3D board (synthesized in the browser, run by lib/lab/engine.ts in a worker at the lesson's clock rate), grading
 * against the lesson's goals (lib/lab/run.ts grade), and building it for a real board for /flash.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toNumber, type BoardNetlist } from "@/lib/gate-sim";
import { synthesizeDesign, synthToolsLoaded, bitstreamToolsLoaded, buildBitstreamInBrowser } from "@/lib/synth/client";
import { BOARDS, buildsInBrowser, labClockMhz, type BoardId } from "@/lib/synth/boards";
import { FLASH } from "@/lib/flash";
import { downloadBlob } from "@/lib/api";
import { putBitstream } from "@/lib/bitstream-handoff";
import { LESSONS, lessonBySlug, lessonIndex } from "@/lib/lab/lessons";
import { gradeLesson } from "@/lib/lab/grade-client";
import { boardDesign, missingParts, simHz, simParams, withParams, type GoalResult } from "@/lib/lab/run";
import { doneLessons, loadDraft, markDone, saveDraft } from "@/lib/lab/progress";
import { useCelebrate } from "@/components/pixel/CelebrationProvider";
import type { BoardHandle } from "./Board3D";
import { PARTS, autoWire } from "@/lib/lab/parts";
import { useBenchSound } from "@/hooks/useBenchSound";
import { useLab, type LabView } from "@/hooks/useLab";
import { headerPorts } from "@/lib/lab/bench";
import { arrange } from "@/lib/lab/layout";
import ChipStage, { OpenChip } from "./ChipStage";
import { useChip } from "@/hooks/useChip";
import type { ChipDesign } from "@/lib/lab/chip";
import type { ChipHandle } from "./ChipView";
import PartControls from "./PartControls";
import { BoardPicker } from "./BoardPicker";
import { VIEWS, viewFor, type ViewId } from "@/lib/lab/boards3d";
import { rich } from "./rich";
import { useAuth } from "@/hooks/useAuth";
import { LESSONS_SYNCED, fetchDraft, reportLesson } from "@/lib/lesson-sync";
import BoardCheck from "./BoardCheck";
import { traceToParsed, traceToVcd, type Trace } from "@/lib/studio/circuit-analysis";
import type { ParsedVcd } from "@/lib/vcd-parser";
import PixelLoader, { PixelSpinner } from "@/components/pixel/PixelLoader";

const Editor = dynamic(() => import("@/components/Editor"), { ssr: false, loading: () => <div className="h-full bg-pit" /> });
const ModelShelf = dynamic(() => import("./ModelShelf"), { ssr: false });
const WaveformPanel = dynamic(() => import("@/components/WaveformPanel"), { ssr: false, loading: () => <div className="h-40 bg-pit" /> });
const Board3D = dynamic(() => import("./Board3D"), { ssr: false, loading: () => <div className="h-full grid place-items-center"><PixelLoader label="Loading the board…" /></div> });

/** Boards a lesson can be built for here; those in FLASH are also programmed from /flash. */
const BUILD_BOARDS = (Object.keys(BOARDS) as BoardId[]).filter((id) => buildsInBrowser(BOARDS[id]));
const LOG_LINES = 60;
const LOG_GAP_MS = 150;   // a port that changes faster than this is logged at most this often
const WAVE_CYCLES = 8000; // the waveform tab keeps this many of the latest clock cycles

/** Parts of lib/lab/run.ts missingParts() that stand beside whichever board is shown. */
const BESIDE = new Set(["a buzzer", "a servo", "a shift register", "a keypad", "a screen", "a speaker", "a robot"]);

type Status = { kind: "idle" } | { kind: "building" } | { kind: "error"; text: string };
type Flash = { kind: "idle" } | { kind: "building" } | { kind: "error"; text: string } | { kind: "ready"; name: string; bytes: Uint8Array; notes: string[] };

const fmt = (name: string, width: number, v: number) =>
  /^hex/.test(name) ? v.toString(16).toUpperCase() : width > 1 ? `${width}'b${v.toString(2).padStart(width, "0")}` : String(v);
const hzText = (hz: number) => (hz >= 1e6 ? `${+(hz / 1e6).toFixed(2)} MHz` : hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`);

export default function LabLesson({ slug }: { slug: string }) {
  const lesson = lessonBySlug(slug)!;
  const hz = simHz(lesson);
  const [code, setCode] = useState(lesson.starter);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(true);
  const [results, setResults] = useState<GoalResult[] | null>(null);
  const [done, setDone] = useState(false);
  const celebrate = useCelebrate();
  const [xpEarned, setXpEarned] = useState(0);
  const userId = useAuth().user?.id;
  const [log, setLog] = useState<string[]>([]);
  const [serial, setSerial] = useState("");
  const [inputs, setInputs] = useState({ btn: [0, 0], sw: [0, 0, 0, 0] });
  const [board, setBoard] = useState<BoardId>("tangnano9k");
  const [view, setView] = useState<ViewId>("lab");
  const [boardStatus, setBoardStatus] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash>({ kind: "idle" });
  const [checking, setChecking] = useState(false);

  const boardRef = useRef<BoardHandle>(null);
  const chipRef = useRef<ChipHandle | null>(null);
  const net = useRef<{ code: string; net: BoardNetlist } | null>(null);
  const loaded = useRef(false);
  const inputsRef = useRef(inputs);
  const timeRef = useRef<HTMLSpanElement>(null);
  const logged = useRef<Record<string, { value: number; at: number }>>({});
  const widths = useRef<Record<string, number>>({});
  const sound = useBenchSound();
  const [typedLine, setTypedLine] = useState("");
  /** How much of the lesson's clock this device manages, when that's clearly less than all of it. */
  const [speed, setSpeed] = useState(1);
  const [screenNote, setScreenNote] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  // The waveform tab: every port but the clock, recorded only while the tab is open.
  const trace = useRef<Trace | null>(null);
  const [waveOpen, setWaveOpen] = useState(false);
  const waveOpenRef = useRef(false);
  const [wave, setWave] = useState<ParsedVcd | null>(null);
  const [waveEmpty, setWaveEmpty] = useState(false);

  useEffect(() => {
    const draft = loadDraft(slug);
    if (draft) setCode(draft);
    setDone(doneLessons().includes(slug));
    const wanted = VIEWS.find((v) => v.id === new URLSearchParams(window.location.search).get("board"));   // from the boards on /lab
    if (wanted) { setView(wanted.id); if (wanted.flash) setBoard(wanted.flash); }
    // Finished on another device: the account's progress arrives a moment later.
    const refresh = () => setDone(doneLessons().includes(slug));
    window.addEventListener(LESSONS_SYNCED, refresh);
    return () => window.removeEventListener(LESSONS_SYNCED, refresh);
  }, [slug]);

  // Signed in with no draft in this browser: pick up the one saved on the account.
  useEffect(() => {
    if (!userId || loadDraft(slug)) return;
    let live = true;
    void fetchDraft("lab", slug).then((d) => { if (live && d && !loadDraft(slug)) { setCode(d); saveDraft(slug, d); } });
    return () => { live = false; };
  }, [slug, userId]);

  // Drafts reach the account a few seconds after typing stops, and when leaving the lesson.
  const pendingDraft = useRef<{ text: string | null } | null>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flushDraft = useCallback(() => {
    clearTimeout(draftTimer.current);
    if (pendingDraft.current) void reportLesson({ kind: "lab", slug, draft: pendingDraft.current.text });
    pendingDraft.current = null;
  }, [slug]);
  useEffect(() => flushDraft, [flushDraft]);

  const edit = (text: string) => {
    setCode(text);
    setResults(null);
    const draft = text === lesson.starter ? null : text;
    saveDraft(slug, draft);
    if (userId) {
      pendingDraft.current = { text: draft };
      clearTimeout(draftTimer.current);
      draftTimer.current = setTimeout(flushDraft, 3000);
    }
  };

  /** The netlist for the current code, synthesized once per version (Yosys in the browser). */
  const synthesize = useCallback(async (): Promise<BoardNetlist | null> => {
    if (net.current?.code === code) return net.current.net;
    setStatus({ kind: "building" });
    const r = await synthesizeDesign("board", withParams(code, simParams(lesson)));
    if (!r?.ok) { setStatus({ kind: "error", text: r?.error ?? "Synthesis failed." }); return null; }
    net.current = { code, net: r as BoardNetlist };
    setStatus({ kind: "idle" });
    return net.current.net;
  }, [code, lesson]);

  const onView = (m: LabView) => {
    const serial = (m.views.serial as { text: string } | undefined)?.text;
    boardRef.current?.update({ ...m.views, buttons: toNumber(inputsRef.current.btn), switches: toNumber(inputsRef.current.sw) });
    sound.play(m.views);
    if (m.chip) chipRef.current?.update(m.chip);
    const note = (m.views.screen as { note: string | null } | undefined)?.note ?? null;
    setScreenNote((n) => (n === note ? n : note));
    if (timeRef.current) timeRef.current.textContent = `${(m.cycles / hz).toFixed(1)} s`;
    setSpeed((s) => { const now = m.speed > 0.9 ? 1 : Math.round(m.speed * 20) / 20; return s === now ? s : now; });
    if (serial) setSerial((t) => (t + serial.replace(/\r/g, "")).slice(-2000));

    // The pin log: each output's value as it changes.
    const now = performance.now(), lines: string[] = [];
    for (const [name, value] of Object.entries(m.values)) {
      if (name === "tx" || name === "audio" || name.startsWith("vga_")) continue;   // shown by their own parts, and far too fast to read
      const prev = logged.current[name];
      if (prev && (prev.value === value || now - prev.at < LOG_GAP_MS)) continue;
      logged.current[name] = { value, at: now };
      if (prev) lines.push(`${(m.cycles / hz).toFixed(2).padStart(7)} s  ${name} = ${fmt(name, widths.current[name] ?? 1, value)}`);
    }
    if (lines.length) setLog((l) => [...l, ...lines].slice(-LOG_LINES));
  };
  const lab = useLab({
    onView,
    onTrace: ({ trace: t }) => { trace.current = t; setWaveEmpty(!t.steps.length); if (t.steps.length) setWave(traceToParsed(t)); },
    onError: (text) => { loaded.current = false; setReady(false); setStatus({ kind: "error", text }); },
  });
  const recordAll = useCallback(() => {
    const refs = Object.keys(widths.current).filter((n) => n !== "clk");
    lab.post({ t: "record", refs: waveOpenRef.current ? refs : [], depth: WAVE_CYCLES, trigger: null });
  }, [lab]);

  /** Load a design onto the board: registers as they start, inputs as they are now. `chip`: the one that was placed, watched net by net. */
  const load = useCallback((n: BoardNetlist, chip?: ChipDesign) => {
    widths.current = Object.fromEntries(Object.entries(n.ports).filter(([name]) => !chip?.watch.includes(name)).map(([name, p]) => [name, p.bits.length]));
    logged.current = {}; trace.current = null;
    setWave(null); setLog([]); setSerial(""); setSpeed(1);
    lab.post({ t: "load", net: n, hz, parts: autoWire(n.ports), watch: chip?.watch });
    loaded.current = true;
    for (const [part, name] of [["buttons", "btn"], ["switches", "sw"]] as const) lab.post({ t: "send", part, message: toNumber(inputsRef.current[name]) });
    if (lesson.robot) lab.post({ t: "send", part: "robot", message: lesson.robot });
    recordAll();
    setReady(true); setRunning(true);
  }, [lab, hz, recordAll, lesson.robot]);
  const chip = useChip({ board: boardRef, source: () => withParams(net.current?.code ?? code, simParams(lesson)), run: (d) => { if (d) load(d.net, d); else if (net.current) load(net.current.net); } });
  const power = async () => { const n = await synthesize(); if (n) { chip.close(false); load(n); } };

  const setInput = useCallback((name: "btn" | "sw", i: number, value: number) => {
    const next = { ...inputsRef.current, [name]: inputsRef.current[name].map((b, k) => (k === i ? value : b)) };
    inputsRef.current = next;
    setInputs(next);
    if (loaded.current) lab.post({ t: "send", part: name === "btn" ? "buttons" : "switches", message: toNumber(next[name]) });
    boardRef.current?.update({ buttons: toNumber(next.btn), switches: toNumber(next.sw) });
  }, [lab]);
  const onButton = useCallback((i: number, down: boolean) => setInput("btn", i, down ? 1 : 0), [setInput]);
  const onSwitch = useCallback((i: number) => setInput("sw", i, 1 - inputsRef.current.sw[i]), [setInput]);
  const sendLine = () => {
    if (!typedLine) return;
    lab.send("serial", `${typedLine}\n`);
    setSerial((t) => `${t}> ${typedLine}\n`);
    setTypedLine("");
  };
  /** The parts this lesson's ports ask for, beyond what's on the lab board. */
  const { parts, wires, header } = useMemo(() => {
    const ports = Object.fromEntries(Object.entries(lesson.ports).map(([n, [direction, w]]) => [n, { direction, bits: Array(w).fill(0) }])), beside = autoWire(ports).filter((p) => !PARTS[p.kind].onBoard);
    return { parts: arrange(beside), wires: beside.flatMap((p) => Object.entries(p.pins).map(([pin, port]) => ({ part: p.id, pin, port }))), header: headerPorts(ports) };
  }, [lesson]);

  const check = async () => {
    const n = await synthesize();
    if (!n) return;
    setChecking(true);
    const r = await gradeLesson(slug, n);
    setChecking(false);
    setResults(r);
    if (r.every((g) => g.ok)) {
      if (!done) celebrate({ kind: "win" });
      markDone(slug);
      setDone(true);
      void reportLesson({ kind: "lab", slug, done: true }).then(setXpEarned);
    }
  };

  const buildForBoard = async () => {
    setFlash({ kind: "building" });
    let design: string;
    try { design = boardDesign(code, lesson.ports, board); } catch (e) { return setFlash({ kind: "error", text: (e as Error).message }); }
    const r = await buildBitstreamInBrowser(board, design);
    if (!r.ok) return setFlash({ kind: "error", text: r.error });
    setFlash({ kind: "ready", name: `${slug}-${board}${r.file.slice(r.file.lastIndexOf("."))}`, bytes: r.bin, notes: [
      ...(r.fmaxMhz !== null && r.fmaxMhz < labClockMhz(BOARDS[board]) ? [`This design can only keep up with ${r.fmaxMhz} MHz, and here it gets ${labClockMhz(BOARDS[board])} MHz, so it may go wrong on the board. Do less between one clock edge and the next.`] : []),
      ...r.notes.filter((n) => !/active low/.test(n))] });   // boardDesign already flipped them
  };
  const openFlasher = async () => {
    if (flash.kind !== "ready") return;
    try { await putBitstream({ name: flash.name, board, bytes: flash.bytes }); } catch { /* /flash still takes a file */ }
    window.open("/flash", "_blank", "noopener");
  };

  const toggleWave = (open: boolean) => {
    setWaveOpen(open);
    waveOpenRef.current = open;
    if (loaded.current) recordAll();   // closing stops it: a gap in the recording would read as a flat signal
  };
  const captureWave = () => lab.post({ t: "capture" });

  const passed = results?.every((g) => g.ok) ?? false;
  const next = LESSONS[lessonIndex(slug) + 1];
  const missing = missingParts(lesson.ports, board);
  const shown = VIEWS.find((v) => v.id === view)!;
  const notShown = shown.flash ? missingParts(lesson.ports, shown.flash).filter((m) => !BESIDE.has(m) && m !== "a USB serial port" && !shown.has?.includes(m)) : [];
  // The board on screen and the board to build for follow each other where a view exists.
  const pickView = (id: ViewId) => {
    setView(id);
    const v = VIEWS.find((x) => x.id === id)!;
    if (v.flash && viewFor(board) !== id) { setBoard(v.flash); setFlash({ kind: "idle" }); }
  };
  const pickBoard = (id: BoardId) => {
    setBoard(id);
    setFlash({ kind: "idle" });
    const v = viewFor(id);
    if (v) setView(v);
  };
  const hasClock = "clk" in lesson.ports;
  const inside = chip.state.kind === "open";   // the chip view covers the board, and its messages with it
  const flipped = BOARDS[board].ledsActiveLow || BOARDS[board].buttons.some((b) => b.activeLow);
  const btnCls = "px-3 py-1.5 rounded border font-mono text-[11px] select-none disabled:opacity-40";
  const heading = "font-mono text-[10px] text-dim uppercase tracking-widest";

  return (
    <div className="space-y-4">
      {lesson.models && <ModelShelf ids={lesson.models} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Editor */}
        <section className="flex flex-col rounded-lg border border-rim bg-pit/40 overflow-hidden min-w-0" aria-label="Your Verilog">
          <div className="flex items-center justify-between gap-2 px-3 h-11 border-b border-rim">
            <span className={heading}>lab.v</span>
            <button className="font-mono text-[10px] text-ghost hover:text-bright" onClick={() => edit(lesson.starter)} title="Throw away your changes">Start over</button>
          </div>
          <div className="h-[380px] lg:h-[470px]">
            <Editor value={code} onChange={edit} language="verilog" lint revealLines />
          </div>
        </section>

        {/* Board */}
        <section className="flex flex-col rounded-lg border border-rim bg-pit/40 overflow-hidden min-w-0" aria-label="Lab board">
          <div className="flex flex-wrap items-center gap-2 px-3 min-h-11 py-1.5 border-b border-rim">
            <button className={`${btnCls} border-phosphor/50 text-phosphor hover:bg-phosphor/10`} onClick={power} disabled={status.kind === "building"}>
              {status.kind === "building" ? "Synthesizing…" : ready ? "Reload the design" : "Run on the board"}
            </button>
            {ready && hasClock && (
              <button className={`${btnCls} ${running ? "border-warn/50 text-warn" : "border-rim text-pale"}`} onClick={() => { setRunning(!running); lab.post({ t: "run", on: !running }); if (running) sound.quiet(); }}>
                {running ? "Pause" : "Resume"}
              </button>
            )}
            <OpenChip state={chip.state} ready={ready} onOpen={chip.open} className={btnCls} />
            <span className="ml-auto font-mono text-[10px] text-dim">
              {ready ? <>{hasClock ? `clock ${hzText(hz)}${speed < 1 ? `, running at ${Math.round(speed * 100)}%` : ""} · ` : ""}<span ref={timeRef}>0.0 s</span></> : "drag to turn · scroll to zoom"}
            </span>
          </div>
          <BoardPicker view={view} onPick={pickView} />
          <div data-theme="dark" className={`relative ${inside ? "h-[480px] sm:h-[540px] lg:h-[600px]" : "h-[300px] sm:h-[360px] lg:h-[400px]"}`}>
            <ChipStage state={chip.state} handle={chipRef} clockHz={hz} other={view === "lab" || view === "icezum" ? undefined : shown.name} onClose={() => chip.close(true)}>
            <Board3D handle={boardRef} onButton={onButton} onSwitch={onSwitch} view={view} onStatus={setBoardStatus} parts={parts} wires={wires} ports={header} send={lab.send}
                     ledColors={view === "lab" ? lesson.ledColors : undefined} />
            </ChipStage>
            {boardStatus && !inside && <p className="absolute top-2 left-3 font-mono text-[10px] text-info pointer-events-none">{boardStatus}</p>}
            {shown.showcase && !inside && (
              <p className="absolute top-7 left-3 right-3 font-mono text-[10px] text-ghost pointer-events-none">{shown.showcase}</p>
            )}
            {notShown.length > 0 && !inside && (
              <p className="absolute top-2 right-3 max-w-[60%] text-right font-mono text-[10px] text-warn pointer-events-none">
                The {shown.name} doesn&apos;t have {notShown.join(" or ")}: switch to the Lab board to see them.
              </p>
            )}
            {!ready && status.kind !== "building" && (
              <p className="absolute bottom-2 left-3 right-3 font-mono text-[10px] text-ghost pointer-events-none">
                Press Run on the board: your Verilog is turned into gates in this browser and runs here, cycle by cycle.
              </p>
            )}
            {status.kind === "building" && (
              <p className="absolute bottom-2 left-3 flex items-center gap-1.5 font-mono text-[10px] text-info pointer-events-none">
                <PixelSpinner size={12} />
                {synthToolsLoaded() ? "Synthesizing to gates…" : "Loading the synthesis tools (about 6 MB, first time only)…"}
              </p>
            )}
          </div>
          {/* The same controls as plain buttons: keyboard, screen readers, no WebGL */}
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-rim">
            {[3, 2, 1, 0].map((k) => (
              <button key={`sw${k}`} aria-pressed={!!inputs.sw[k]} onClick={() => onSwitch(k)}
                      className={`${btnCls} ${inputs.sw[k] ? "border-info/60 text-info" : "border-rim text-ghost"}`}>SW{k} {inputs.sw[k] ? "on" : "off"}</button>
            ))}
            <span className="w-2" aria-hidden />
            {[1, 0].map((k) => (
              <button key={`btn${k}`} aria-pressed={!!inputs.btn[k]}
                      onPointerDown={() => onButton(k, true)} onPointerUp={() => onButton(k, false)} onPointerLeave={() => { if (inputs.btn[k]) onButton(k, false); }}
                      onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); onButton(k, true); } }}
                      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") onButton(k, false); }}
                      className={`${btnCls} ${inputs.btn[k] ? "border-phosphor/60 text-phosphor" : "border-rim text-ghost"}`}>BTN{k} (hold)</button>
            ))}
          </div>
          <PartControls home={lesson.robot} parts={parts} send={lab.send} sound={sound} screenNote={screenNote} focused={focused} focus={(id) => { setFocused(id); boardRef.current?.focus(id); }} />
          {shown.credit && (
            <p className="px-3 pb-2 font-mono text-[9px] text-dim">3D model: {shown.credit}. <Link href="/lab/credits" className="hover:text-ghost underline">Credits</Link></p>
          )}
        </section>
      </div>

      {status.kind === "error" && (
        <pre role="alert" className="whitespace-pre-wrap rounded border border-danger/40 bg-danger/5 p-3 font-mono text-[11px] text-danger">{status.text}</pre>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Goals */}
        <section className="rounded-lg border border-rim bg-pit/40 p-4 space-y-3" aria-labelledby="goals">
          <div className="flex items-center justify-between gap-2">
            <h2 id="goals" className={heading}>Goals</h2>
            {done && <span className="font-mono text-[10px] text-phosphor">✓ lesson complete{xpEarned > 0 ? ` · +${xpEarned} XP` : ""}</span>}
          </div>
          <ul className="space-y-2" aria-live="polite">
            {lesson.goals.map((g, k) => {
              const r = results?.[k];
              return (
                <li key={k} className="flex gap-2 text-[13px] leading-snug">
                  <span className={`w-4 shrink-0 font-mono text-[12px] ${r ? (r.ok ? "text-phosphor" : "text-danger") : "text-dim"}`} aria-label={r ? (r.ok ? "passed" : "failed") : "not checked"}>{r ? (r.ok ? "✓" : "✗") : "○"}</span>
                  <span className="min-w-0">
                    <span className={r?.ok ? "text-bright" : "text-pale"}>{rich(g)}</span>
                    {r && !r.ok && r.message && <span className="block font-mono text-[11px] text-danger/90 mt-0.5">{r.message}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button className={`${btnCls} border-phosphor/60 text-phosphor hover:bg-phosphor/10`} onClick={check} disabled={status.kind === "building" || checking}>{checking ? "Trying it out…" : "Check my design"}</button>
            {passed && next && <Link href={`/lab/${next.slug}`} className="font-mono text-[11px] text-info hover:underline">Next: {next.title} →</Link>}
            {passed && !next && <Link href="/lab" className="font-mono text-[11px] text-info hover:underline">You finished the track. Back to the Lab →</Link>}
          </div>
          <details className="text-[12px] text-ghost">
            <summary className="cursor-pointer font-mono text-[11px] text-dim hover:text-ghost">Hints</summary>
            <ol className="list-decimal pl-5 pt-2 space-y-1">{lesson.hints.map((h, k) => <li key={k}>{rich(h)}</li>)}</ol>
          </details>
        </section>

        {/* Pin log, serial, real board */}
        <section className="rounded-lg border border-rim bg-pit/40 p-4 space-y-4 min-w-0">
          <div className="space-y-1">
            <h2 className={heading}>Pin log</h2>
            <pre className="h-28 overflow-auto rounded bg-void border border-rim p-2 font-mono text-[10px] text-ghost">
              {log.length ? log.join("\n") : ready ? "Outputs show here as they change." : "Run the design to see its outputs change."}
            </pre>
          </div>
          {("tx" in lesson.ports || "rx" in lesson.ports) && (
            <div className="space-y-1">
              <h2 className={heading}>Serial terminal{"rx" in lesson.ports ? " (type to send on rx)" : " (tx)"}</h2>
              <pre className="h-20 overflow-auto rounded bg-void border border-rim p-2 font-mono text-[11px] text-phosphor whitespace-pre-wrap">{serial || " "}</pre>
              {"rx" in lesson.ports && (
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); sendLine(); }}>
                  <input value={typedLine} onChange={(e) => setTypedLine(e.target.value)} disabled={!ready} aria-label="Text to send to the design"
                         placeholder={ready ? "Type and press Enter (a new line is added)" : "Run the design first"}
                         className="flex-1 min-w-0 bg-void border border-rim rounded px-2 py-1 font-mono text-[11px] text-pale disabled:opacity-50" />
                  <button type="submit" disabled={!ready} className={`${btnCls} border-rim text-ghost hover:text-bright`}>Send</button>
                </form>
              )}
            </div>
          )}
          <div className="space-y-2">
            <h2 className={heading}>Put it on a real board</h2>
            <div className="flex flex-wrap items-center gap-2">
              <select value={board} onChange={(e) => pickBoard(e.target.value as BoardId)} aria-label="Board"
                      className="bg-void border border-rim rounded px-2 py-1.5 font-mono text-[11px] text-pale max-w-full">
                {BUILD_BOARDS.map((id) => <option key={id} value={id}>{BOARDS[id].name}</option>)}
              </select>
              <button className={`${btnCls} border-info/50 text-info hover:bg-info/10`} onClick={buildForBoard} disabled={flash.kind === "building"}>
                {flash.kind === "building" ? "Building…" : "Build for this board"}
              </button>
              {flash.kind === "ready" && FLASH[board] && (
                <button className={`${btnCls} border-phosphor/60 text-phosphor hover:bg-phosphor/10`} onClick={openFlasher}>Open the flasher →</button>
              )}
              {flash.kind === "ready" && (
                <button className={`${btnCls} border-rim text-ghost hover:text-bright`} onClick={() => downloadBlob(flash.name, new Uint8Array(flash.bytes), "application/octet-stream")}>Download {flash.name}</button>
              )}
            </div>
            {flash.kind === "building" && (
              <p className="font-mono text-[10px] text-dim">
                {bitstreamToolsLoaded(board) ? "Placing and routing…" : `Downloading the tools for this board (about ${BOARDS[board].downloadMb} MB, first time only), then placing and routing…`}
              </p>
            )}
            {flash.kind === "error" && <pre className="whitespace-pre-wrap font-mono text-[10px] text-danger">{flash.text}</pre>}
            {flash.kind === "ready" && <p className="font-mono text-[10px] text-phosphor">Built {flash.name}.{FLASH[board] ? " The flasher opens with it loaded." : ""}</p>}
            <ul className="font-mono text-[10px] text-dim space-y-0.5">
              {missing.length > 0 && <li>The {BOARDS[board].name} doesn&apos;t have {missing.join(" or ")}: those ports go to header pins, where you can wire them.</li>}
              {"vga_hs" in lesson.ports && <li>The picture is timed for this bench. A real VGA monitor wants 640 × 480 timing at about 25 MHz.</li>}
              <li>The clock is set to {BOARDS[board].labDivide ? `${labClockMhz(BOARDS[board])} MHz, half the board's ${BOARDS[board].clockMhz} MHz` : `the board's ${BOARDS[board].clockMhz} MHz`}{flipped ? ", and its active-low buttons and LEDs are flipped for you" : ""}.</li>
              {flash.kind === "ready" && flash.notes.map((n, k) => <li key={k}>{n}</li>)}
              {flash.kind === "ready" && BOARDS[board].program && <li>{BOARDS[board].program!.first} <span className="text-pale">{BOARDS[board].program!.run(flash.name)}</span></li>}
            </ul>
          </div>
          <BoardCheck slug={slug} code={code} board={board} ports={Object.keys(lesson.ports)} signedIn={!!userId} />
        </section>
      </div>

      <details className="rounded-lg border border-rim bg-pit/40" onToggle={(e) => toggleWave(e.currentTarget.open)}>
        <summary className={`${heading} px-4 py-3 cursor-pointer`}>Waveform</summary>
        {waveOpen && (
          <div className="border-t border-rim">
            <div className="flex flex-wrap items-center gap-2 px-4 py-2">
              <button className={`${btnCls} border-info/50 text-info hover:bg-info/10`} onClick={captureWave} disabled={!ready}>Capture the latest cycles</button>
              {wave && trace.current && (
                <button className={`${btnCls} border-rim text-ghost hover:text-bright`} onClick={() => downloadBlob(`${slug}.vcd`, traceToVcd(trace.current!, slug.replace(/-/g, "_")), "text/plain")}>Download VCD</button>
              )}
              <span className="font-mono text-[10px] text-dim">
                {!ready ? "Run the design first."
                  : waveEmpty ? "Nothing recorded yet: let the design run for a moment, then capture again."
                  : hasClock ? `Records every port except the clock while this is open, up to ${WAVE_CYCLES.toLocaleString("en-IN")} cycles. Time is in clock cycles.`
                  : "This design has no clock, so each change of its ports is one step. Flip a switch, then capture."}
              </span>
            </div>
            {wave && <div className="h-[320px] border-t border-rim"><WaveformPanel parsedVcd={wave} viewKey={`lab:${slug}`} /></div>}
          </div>
        )}
      </details>
    </div>
  );
}
