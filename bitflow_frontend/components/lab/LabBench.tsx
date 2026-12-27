"use client";
/**
 * components/lab/LabBench.tsx — a bench of your own (/lab/bench): Verilog on the left, a 3D table on the right where parts are
 * dragged on and wired pin by pin, with logic-analyser probes to clip on. Runs in this browser (lib/lab/worker.ts). A shared
 * bench (/s/<id>) is the same page with `shared`: play with it, then keep a copy.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SavedProjects, { type OpenProject } from "@/components/SavedProjects";
import PixelLoader, { PixelSpinner } from "@/components/pixel/PixelLoader";
import { useBenchSound } from "@/hooks/useBenchSound";
import { useLab, type LabView } from "@/hooks/useLab";
import { CLOCK } from "@/lib/board-io";
import { toNumber, type BoardNetlist } from "@/lib/gate-sim";
import { CLOCKS, MAX_PARTS, MAX_PROBES, MODULE_KINDS, ONLY_ONE, addPart, headerPorts, parseBench, portsOf, setupOf, wiringProblems, type Bench, type Ports } from "@/lib/lab/bench";
import { BENCHES } from "@/lib/lab/benches";
import type { Trigger } from "@/lib/lab/engine";
import type { ModuleKind } from "@/lib/lab/layout";
import { PARTS } from "@/lib/lab/parts";
import { UART_CYCLES, withParams } from "@/lib/lab/run";
import { traceToParsed } from "@/lib/studio/circuit-analysis";
import { synthToolsLoaded, synthesizeDesign } from "@/lib/synth/client";
import type { ParsedVcd } from "@/lib/vcd-parser";
import { useChip } from "@/hooks/useChip";
import type { ChipDesign } from "@/lib/lab/chip";
import type { BoardHandle, Probe, Wire } from "./Board3D";
import ChipStage, { OpenChip } from "./ChipStage";
import type { ChipHandle } from "./ChipView";
import PartControls from "./PartControls";

const Editor = dynamic(() => import("@/components/Editor"), { ssr: false, loading: () => <div className="h-full bg-pit" /> });
const WaveformPanel = dynamic(() => import("@/components/WaveformPanel"), { ssr: false, loading: () => <div className="h-40 bg-pit" /> });
const Board3D = dynamic(() => import("./Board3D"), { ssr: false, loading: () => <div className="h-full grid place-items-center"><PixelLoader label="Setting up the bench…" /></div> });

export const BENCH_INCOMING = "bitflow_bench_incoming";
const DRAFT = "bitflow_lab_bench", DRAG = "application/x-bitflow-part", DEPTH = 8000;
export const PROBE_COLOURS = ["#ffd23c", "#4da3ff", "#ff6b9d", "#2bff88", "#ff8a3d", "#a78bfa", "#f2f2f2", "#48d1cc"];
const btn = "px-3 py-1.5 rounded border font-mono text-[11px] disabled:opacity-40", soft = `${btn} border-rim text-ghost hover:text-pale`, field = "bg-pit border border-rim rounded px-2 py-1 font-mono text-[11px] text-pale";
const heading = "font-mono text-[11px] uppercase tracking-widest text-dim", card = "rounded-lg border border-rim bg-pit/40 p-4 space-y-3 min-w-0";
const keep = (b: Bench): Bench => ({ name: b.name, code: b.code, hz: b.hz, parts: b.parts, probes: b.probes, trigger: b.trigger });
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string | null) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* private mode */ } };

type Status = { kind: "idle" } | { kind: "building" } | { kind: "error"; text: string };

export default function LabBench({ shared }: { shared?: string }) {
  const router = useRouter();
  const [bench, setBench] = useState<Bench>(() => { const s = shared ? parseBench(shared) : null; return s && typeof s !== "string" ? s : keep(BENCHES[0]); });
  const [project, setProject] = useState<OpenProject | null>(null);
  const [savePanel, setSavePanel] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [loadedCode, setLoadedCode] = useState<string | null>(null);   // the code running now
  const [running, setRunning] = useState(true);
  const [gates, setGates] = useState<{ gates: number; ffs: number; clocked: boolean } | null>(null);
  const [loads, setLoads] = useState(0);   // how often a design has been put on the board: each time, recording starts afresh
  const [speed, setSpeed] = useState(1);
  const [inputs, setInputs] = useState({ btn: [0, 0], sw: [0, 0, 0, 0] });
  const [serial, setSerial] = useState("");
  const [line, setLine] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [screenNote, setScreenNote] = useState<string | null>(null);
  const [boardStatus, setBoardStatus] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [analyse, setAnalyse] = useState(false);
  const [clipping, setClipping] = useState(false);
  const [wave, setWave] = useState<{ vcd: ParsedVcd; at?: { time: number } } | null>(null);
  const [armed, setArmed] = useState(false);

  const chipRef = useRef<ChipHandle | null>(null), placed = useRef<ChipDesign | null>(null);   // the placed design, while the chip is open
  const board = useRef<BoardHandle>(null), net = useRef<{ key: string; net: BoardNetlist } | null>(null), clock = useRef<HTMLSpanElement>(null);
  const benchRef = useRef(bench); benchRef.current = bench;
  const hz = useRef(bench.hz);   // the clock of the design running now
  const inputsRef = useRef(inputs); inputsRef.current = inputs;
  const sound = useBenchSound();
  const change = useCallback((next: Partial<Bench>) => setBench((b) => ({ ...b, ...next })), []);

  // The last bench worked on here, or one opened from a share link.
  const restored = useRef(false);
  useEffect(() => {
    if (shared) return;
    const incoming = read(BENCH_INCOMING), b = parseBench(incoming ?? read(DRAFT) ?? "");
    if (incoming) write(BENCH_INCOMING, null);
    if (typeof b !== "string") setBench(b);
    restored.current = true;
  }, [shared]);
  useEffect(() => { if (restored.current && !shared) { const t = setTimeout(() => write(DRAFT, JSON.stringify(bench)), 400); return () => clearTimeout(t); } }, [bench, shared]);

  // Ports follow the code while it's typed; when they can't be read, the ones it had before stay.
  const [ports, setPorts] = useState<Ports>(() => portsOf(bench.code) ?? {});
  useEffect(() => { const t = setTimeout(() => { const p = portsOf(bench.code) ?? net.current?.net.ports; if (p) setPorts((was) => { const sig = (x: Ports) => JSON.stringify(Object.entries(x).map(([n, v]) => [n, v.direction, v.bits.length])); return sig(was) === sig(p) ? was : p; }); }, 250); return () => clearTimeout(t); }, [bench.code]);
  const header = useMemo(() => headerPorts(ports), [ports]), problems = useMemo(() => wiringProblems(bench, ports), [bench, ports]), errors = problems.filter((p) => p.level === "error");
  const names = Object.keys(ports);

  const onView = (m: LabView) => {
    board.current?.update({ ...m.views, buttons: toNumber(inputsRef.current.btn), switches: toNumber(inputsRef.current.sw) });
    sound.play(m.views);
    if (m.chip) chipRef.current?.update(m.chip);
    if (clock.current) clock.current.textContent = `${(m.cycles / hz.current).toFixed(1)} s`;
    setSpeed((s) => { const now = m.speed > 0.9 ? 1 : Math.max(0.01, Math.round(m.speed * 20) / 20); return s === now ? s : now; });
    const text = (m.views.serial as { text: string } | undefined)?.text; if (text) setSerial((t) => (t + text.replace(/\r/g, "")).slice(-2000));
    const note = (m.views.screen as { note: string | null } | undefined)?.note ?? null; setScreenNote((n) => (n === note ? n : note));
  };
  const lab = useLab({
    onView,
    onLoaded: (l) => setGates({ gates: l.gates, ffs: l.ffs, clocked: l.clocked }),
    onTrace: ({ trace }) => { setArmed(false); setWave(trace.steps.length ? { vcd: traceToParsed(trace), at: trace.trigger === null ? undefined : { time: trace.trigger } } : null); },
    onError: (text) => { setLoadedCode(null); setStatus({ kind: "error", text }); },
  });

  const { post } = lab;
  const load = useCallback((n: BoardNetlist) => {
    const b = benchRef.current;
    hz.current = b.hz; setLoads((k) => k + 1);
    post({ t: "load", net: placed.current?.net ?? n, hz: b.hz, parts: setupOf(b, n.ports), watch: placed.current?.watch });
    post({ t: "send", part: "buttons", message: toNumber(inputsRef.current.btn) }); post({ t: "send", part: "switches", message: toNumber(inputsRef.current.sw) });
  }, [post]);
  const source = (b: Bench) => withParams(b.code, { CLK_HZ: b.hz, BAUD: Math.round(b.hz / UART_CYCLES) });
  const chip = useChip({ board, source: () => source(benchRef.current), run: (d) => { placed.current = d; if (net.current) load(net.current.net); } }), { close: closeChip } = chip;
  const run = useCallback(async () => {
    const { code, hz } = benchRef.current, key = `${hz}\n${code}`;
    setMessage(null);
    if (net.current?.key !== key) {
      setStatus({ kind: "building" });
      const r = await synthesizeDesign("board", source(benchRef.current));
      if (!r?.ok) { setStatus({ kind: "error", text: r?.error ?? "Synthesis failed." }); return; }
      net.current = { key, net: r as BoardNetlist };
      setPorts((r as BoardNetlist).ports);
    }
    setStatus({ kind: "idle" }); setSerial(""); setRunning(true); setSpeed(1);
    closeChip(false); placed.current = null;
    load(net.current.net); setLoadedCode(key);
  }, [load, closeChip]);
  // Rewired while running: the same design, started again with the new wires. Moving a part changes nothing.
  const wiring = JSON.stringify(bench.parts.map((p) => [p.id, p.kind, p.pins]));
  const live = loadedCode !== null, last = useRef(wiring);
  useEffect(() => { if (last.current !== wiring) { last.current = wiring; if (live && net.current) load(net.current.net); } }, [wiring, live, load]);
  // Recording costs speed, so only while the analyser is open.
  const { probes, trigger } = bench, arm = useCallback(() => { post({ t: "record", refs: probes, depth: DEPTH, trigger }); setArmed(!!trigger); }, [post, probes, trigger]);
  useEffect(() => { if (!live) return; if (analyse && probes.length) arm(); else { post({ t: "record", refs: [], depth: DEPTH, trigger: null }); setArmed(false); } }, [live, analyse, probes, arm, post, loads]);
  const stale = live && loadedCode !== `${bench.hz}\n${bench.code}`;

  const setInput = useCallback((name: "btn" | "sw", i: number, value: number) => {
    const next = { ...inputsRef.current, [name]: inputsRef.current[name].map((b, k) => (k === i ? value : b)) };
    inputsRef.current = next; setInputs(next);
    lab.send(name === "btn" ? "buttons" : "switches", toNumber(next[name]));
    board.current?.update({ buttons: toNumber(next.btn), switches: toNumber(next.sw) });
  }, [lab]);
  const onButton = useCallback((i: number, down: boolean) => setInput("btn", i, down ? 1 : 0), [setInput]);
  const onSwitch = useCallback((i: number) => setInput("sw", i, inputsRef.current.sw[i] ? 0 : 1), [setInput]);

  // ── Parts and wires ──
  const add = (kind: ModuleKind, at?: { x: number; z: number }) => {
    const p = addPart(bench, kind, ports, at);
    if (!p) { setMessage(ONLY_ONE.includes(kind) && bench.parts.some((q) => q.kind === kind) ? `The bench already has a ${PARTS[kind].name.toLowerCase()}: one is the most.` : bench.parts.length >= MAX_PARTS ? `A bench holds ${MAX_PARTS} parts. Remove one first.` : "There's no room left on the bench. Move or remove something first."); return; }
    setMessage(null); change({ parts: [...bench.parts, p] }); setSelected(p.id);
  };
  const remove = (id: string) => { change({ parts: bench.parts.filter((p) => p.id !== id) }); setSelected(null); if (focused === id) setFocused(null); };
  const wire = useCallback((id: string, pin: string, ref: string) => setBench((b) => ({ ...b, parts: b.parts.map((p) => { if (p.id !== id) return p; const pins = { ...p.pins }; if (ref) pins[pin] = ref; else delete pins[pin]; return { ...p, pins }; }) })), []);
  const wires = useMemo<Wire[]>(() => bench.parts.flatMap((p) => Object.entries(p.pins).map(([pin, ref]) => ({ part: p.id, pin, port: ref.replace(/\[.*/, "") }))), [bench.parts]);
  const clips = useMemo<Probe[]>(() => (analyse ? bench.probes.map((r, i) => ({ at: { port: r.replace(/\[.*/, "") }, colour: PROBE_COLOURS[i] })) : []), [analyse, bench.probes]);
  const toggleProbe = (ref: string) => { if (bench.probes.includes(ref)) change({ probes: bench.probes.filter((r) => r !== ref), trigger: bench.trigger?.ref === ref ? null : bench.trigger }); else if (bench.probes.length < MAX_PROBES) change({ probes: [...bench.probes, ref] }); };
  const onPin = (id: string, pin: string) => {
    setSelected(id);
    const ref = bench.parts.find((p) => p.id === id)?.pins[pin];
    if (clipping) { if (ref) toggleProbe(ref); else setMessage(`${pin} isn't wired to anything yet, so there's nothing to measure.`); return; }
    document.getElementById(`pin-${id}-${pin}`)?.focus({ preventScroll: true });
  };
  const setTrigger = (ref: string, when: string) => change({ trigger: !ref ? null : when === "equals" ? { ref, value: 0 } : ({ ref, edge: when } as Trigger) });
  const openBench = (json: string) => {
    const b = parseBench(json);
    if (typeof b === "string") return b;
    closeChip(false); placed.current = null;
    setBench(b); setSelected(null); setFocused(null); setWave(null); setLoadedCode(null); setStatus({ kind: "idle" }); post({ t: "run", on: false }); sound.quiet();
    return null;
  };
  const startFrom = (slug: string) => {
    const b = BENCHES.find((x) => x.slug === slug); if (!b) return;
    const clean = BENCHES.some((x) => x.code === bench.code);
    if (!clean && !window.confirm(`Open "${b.name}"? It replaces what's on the bench${project ? "; your saved copy stays" : ", and this bench isn't saved"}.`)) return;
    setProject(null); openBench(JSON.stringify(keep(b)));
  };
  const copyShared = () => { write(BENCH_INCOMING, JSON.stringify(keep(bench))); router.push("/lab/bench"); };

  const t = bench.trigger, when = t ? ("value" in t ? "equals" : t.edge) : "rise";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {shared ? <button className={`${btn} border-phosphor/50 text-phosphor hover:bg-phosphor/10`} onClick={copyShared}>Keep a copy on my bench</button> : <>
          <input value={bench.name} onChange={(e) => change({ name: e.target.value.slice(0, 80) })} aria-label="Name of this bench" className={`${field} w-44`} />
          <label className="flex items-center gap-2 font-mono text-[11px] text-dim">Start from
            <select value="" onChange={(e) => startFrom(e.target.value)} className={field}><option value="">a ready-made bench…</option>{BENCHES.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select>
          </label>
          <button className={soft} aria-expanded={savePanel} onClick={() => setSavePanel(!savePanel)}>{project ? `Saved as ${project.name}` : "Save or share"}</button>
        </>}
        <label className="flex items-center gap-2 font-mono text-[11px] text-dim sm:ml-auto min-w-0 max-w-full">Clock
          <select value={bench.hz} onChange={(e) => change({ hz: +e.target.value })} className={`${field} min-w-0 flex-1`}>{CLOCKS.map((c) => <option key={c.hz} value={c.hz}>{c.label}: {c.use}</option>)}</select>
        </label>
      </div>
      {savePanel && !shared && <SavedProjects kind="bench" noun="bench" name={bench.name} json={() => JSON.stringify(keep(bench))} current={project} setCurrent={setProject} open={openBench} />}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="flex flex-col rounded-lg border border-rim bg-pit/40 overflow-hidden min-w-0 h-[420px] order-last lg:order-none lg:h-auto lg:min-h-[640px]" aria-label="Verilog">
          <div className="px-3 min-h-11 flex items-center justify-between border-b border-rim"><h2 className={heading}>bench.v</h2><span className="font-mono text-[10px] text-dim">{gates && live ? `${gates.gates} gates · ${gates.ffs} flip-flops` : ""}</span></div>
          <div className="flex-1 min-h-0"><Editor value={bench.code} onChange={(code) => change({ code })} language="verilog" lint revealLines /></div>
        </section>

        <section className="flex flex-col rounded-lg border border-rim bg-pit/40 overflow-hidden min-w-0" aria-label="Bench">
          <div className="flex flex-wrap items-center gap-2 px-3 min-h-11 py-1.5 border-b border-rim">
            <button className={`${btn} border-phosphor/50 text-phosphor hover:bg-phosphor/10`} onClick={run} disabled={status.kind === "building"}>{status.kind === "building" ? "Synthesizing…" : live ? "Reload the design" : "Run the bench"}</button>
            {live && gates?.clocked && <button className={`${btn} ${running ? "border-warn/50 text-warn" : "border-rim text-pale"}`} onClick={() => { setRunning(!running); post({ t: "run", on: !running }); if (running) sound.quiet(); }}>{running ? "Pause" : "Resume"}</button>}
            <OpenChip state={chip.state} ready={live && !stale} onOpen={chip.open} className={btn} />
            {stale && status.kind !== "building" && <span className="font-mono text-[10px] text-info">Changed since it was loaded</span>}
            <span className="ml-auto font-mono text-[10px] text-dim">{live ? <>{speed < 1 ? <span className="text-warn">running at {Math.round(speed * 100)}% speed · </span> : ""}<span ref={clock}>0.0 s</span></> : "drag to turn · scroll to zoom"}</span>
          </div>
          <div data-theme="dark" className={`relative ${chip.state.kind === "open" ? "h-[480px] sm:h-[560px] lg:h-[640px]" : "h-[340px] sm:h-[440px] lg:h-[520px]"}`} onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } }}
               onDrop={(e) => { const kind = e.dataTransfer.getData(DRAG) as ModuleKind; if (!MODULE_KINDS.includes(kind)) return; e.preventDefault(); add(kind, board.current?.at(e.clientX, e.clientY) ?? undefined); }}>
            <ChipStage state={chip.state} handle={chipRef} clockHz={hz.current} onClose={() => chip.close(true)}>
            <Board3D handle={board} parts={bench.parts} wires={wires} ports={header} probes={clips} selected={selected} send={lab.send} onButton={onButton} onSwitch={onSwitch} onStatus={setBoardStatus}
                     onMove={(id, x, z) => setBench((b) => ({ ...b, parts: b.parts.map((p) => (p.id === id ? { ...p, x, z } : p)) }))} onSelect={setSelected} onPin={onPin} onWire={wire} />
            </ChipStage>
            <div className="absolute inset-x-3 top-2 space-y-1 pointer-events-none font-mono text-[10px]">
              {boardStatus && <p className="text-info">{boardStatus}</p>}
              {clipping && <p className="text-warn">Clip mode: click a pin on a part to measure it.</p>}
              {message && <p role="status" className="text-warn">{message}</p>}
            </div>
            <div className="absolute inset-x-3 bottom-2 pointer-events-none font-mono text-[10px]">
              {status.kind === "building" ? <p className="flex items-center gap-1.5 text-info"><PixelSpinner size={12} />{synthToolsLoaded() ? "Synthesizing to gates…" : "Loading the synthesis tools (about 6 MB, first time only)…"}</p>
                : !live && <p className="text-ghost">Press Run the bench: your Verilog becomes gates in this browser, and they drive everything on the table.</p>}
            </div>
          </div>
          <div className="px-3 py-2 border-t border-rim space-y-2">
            <h3 className={heading}>Parts <span className="normal-case tracking-normal">(drag one onto the bench, or click)</span></h3>
            <div className="flex flex-wrap gap-1.5">
              {MODULE_KINDS.map((k) => (
                <button key={k} draggable title={PARTS[k].what} onDragStart={(e) => { e.dataTransfer.setData(DRAG, k); e.dataTransfer.effectAllowed = "copy"; }} onClick={() => add(k as ModuleKind)}
                        className={`${soft} cursor-grab active:cursor-grabbing hover:border-phosphor/40`}>+ {PARTS[k].name}</button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-rim">
            {[3, 2, 1, 0].map((k) => <button key={`sw${k}`} aria-pressed={!!inputs.sw[k]} onClick={() => onSwitch(k)} className={`${btn} ${inputs.sw[k] ? "border-info/60 text-info" : "border-rim text-ghost"}`}>SW{k} {inputs.sw[k] ? "on" : "off"}</button>)}
            <span className="w-2" aria-hidden />
            {[1, 0].map((k) => (
              <button key={`btn${k}`} aria-pressed={!!inputs.btn[k]} onPointerDown={() => onButton(k, true)} onPointerUp={() => onButton(k, false)} onPointerLeave={() => { if (inputs.btn[k]) onButton(k, false); }}
                      onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); onButton(k, true); } }} onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") onButton(k, false); }}
                      className={`${btn} ${inputs.btn[k] ? "border-phosphor/60 text-phosphor" : "border-rim text-ghost"}`}>BTN{k} (hold)</button>
            ))}
          </div>
          <PartControls parts={bench.parts} send={lab.send} sound={sound} screenNote={screenNote} focused={focused} focus={(id) => { setFocused(id); board.current?.focus(id); }} />
        </section>
      </div>

      {status.kind === "error" && <pre role="alert" className="whitespace-pre-wrap rounded border border-danger/40 bg-danger/5 p-3 font-mono text-[11px] text-danger">{status.text}</pre>}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card} aria-labelledby="wiring">
          <h2 id="wiring" className={heading}>Wiring</h2>
          <p className="text-[12px] text-ghost">Drag from a pin on a part to a labelled socket on the board, or choose the port here. Ports called <code>led</code>, <code>rgb</code>, <code>hex0</code> to <code>hex3</code>, <code>btn</code>, <code>sw</code>, <code>tx</code> and <code>rx</code> go to the parts on the board by themselves.</p>
          {problems.length > 0 && <ul className="space-y-1 text-[12px]" aria-live="polite">{problems.map((p, i) => <li key={i} className={p.level === "error" ? "text-danger" : "text-dim"}><span aria-hidden>{p.level === "error" ? "✗ " : "· "}</span>{p.text}</li>)}</ul>}
          {!errors.length && bench.parts.length > 0 && names.length > 0 && !problems.length && <p className="text-[12px] text-phosphor">Every wire makes sense.</p>}
          {!bench.parts.length && <p className="text-[12px] text-dim">No parts yet. Add one from under the bench.</p>}
          <ul className="space-y-2">
            {bench.parts.map((p) => (
              <li key={p.id} className={`rounded border p-2 ${selected === p.id ? "border-phosphor/50 bg-phosphor/5" : "border-rim"}`} onFocus={() => setSelected(p.id)}>
                <div className="flex items-center gap-2">
                  <button className="font-mono text-[11px] text-pale hover:text-phosphor" onClick={() => setSelected(p.id)}>{PARTS[p.kind].name}{p.id !== p.kind ? ` ${p.id.replace(p.kind, "")}` : ""}</button>
                  <button className="ml-auto font-mono text-[10px] text-dim hover:text-danger" onClick={() => remove(p.id)} aria-label={`Remove ${p.id}`}>remove</button>
                </div>
                <div className="mt-1.5 grid gap-x-3 gap-y-1.5 sm:grid-cols-2">
                  {PARTS[p.kind].pins.map((pin) => {
                    const ref = p.pins[pin.name] ?? "", bad = errors.some((e) => e.part === p.id && e.pin === pin.name), fit = names.filter((n) => (ports[n].direction === "input") === (pin.dir === "out") && !(pin.dir === "out" && CLOCK.test(n)));
                    return (
                      <label key={pin.name} className="flex items-center gap-2 font-mono text-[11px] text-ghost min-w-0" title={pin.what}>
                        <span className="w-14 shrink-0">{pin.name}{pin.width > 1 ? <span className="text-dim">[{pin.width - 1}:0]</span> : ""}</span><span className="text-dim" aria-hidden>{pin.dir === "in" ? "←" : "→"}</span>
                        <select id={`pin-${p.id}-${pin.name}`} value={ref} onChange={(e) => wire(p.id, pin.name, e.target.value)} aria-invalid={bad} className={`${field} flex-1 min-w-0 ${bad ? "border-danger/60" : ""}`}>
                          <option value="">not wired</option>
                          {ref && !fit.includes(ref) && <option value={ref}>{ref}</option>}
                          {fit.map((n) => <option key={n} value={n}>{n}{ports[n].bits.length > 1 ? ` [${ports[n].bits.length - 1}:0]` : ""}</option>)}
                          {fit.flatMap((n) => (pin.width === 1 && ports[n].bits.length > 1 && ports[n].bits.length <= 16 ? ports[n].bits.map((_, i) => <option key={`${n}${i}`} value={`${n}[${i}]`}>{n}[{i}]</option>).filter((o) => o.props.value !== ref) : []))}
                        </select>
                      </label>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className={card} aria-labelledby="probes">
          <div className="flex items-center justify-between gap-2"><h2 id="probes" className={heading}>Logic analyser</h2><button className={soft} aria-expanded={analyse} onClick={() => { setAnalyse(!analyse); if (analyse) setClipping(false); }}>{analyse ? "Put it away" : "Get it out"}</button></div>
          {!analyse ? <p className="text-[12px] text-ghost">Clip probes onto any wire, choose what to wait for, and see {DEPTH.toLocaleString("en")} clock cycles around it. The waveform can read serial, SPI and I2C for you.</p> : <>
            <div className="flex flex-wrap gap-1.5">
              {bench.probes.map((r, i) => <button key={r} onClick={() => toggleProbe(r)} aria-label={`Take the probe off ${r}`} className={`${soft} flex items-center gap-1.5`}><span className="w-2 h-2 rounded-full" style={{ background: PROBE_COLOURS[i] }} />{r}<span aria-hidden className="text-dim">×</span></button>)}
              {bench.probes.length < MAX_PROBES && <select value="" onChange={(e) => e.target.value && toggleProbe(e.target.value)} aria-label="Clip a probe on" className={field}><option value="">+ clip a probe on…</option>{names.filter((n) => !bench.probes.includes(n)).map((n) => <option key={n}>{n}</option>)}</select>}
              <button className={`${btn} ${clipping ? "border-warn/60 text-warn" : "border-rim text-ghost"}`} aria-pressed={clipping} onClick={() => setClipping(!clipping)}>{clipping ? "Done clipping" : "Clip in 3D"}</button>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ghost">
              <label className="flex items-center gap-2">Stop when <select value={t?.ref ?? ""} onChange={(e) => setTrigger(e.target.value, when)} className={field}><option value="">I say so</option>{bench.probes.map((r) => <option key={r}>{r}</option>)}{t && !bench.probes.includes(t.ref) && <option>{t.ref}</option>}</select></label>
              {t && <select value={when} onChange={(e) => setTrigger(t.ref, e.target.value)} aria-label="What it has to do" className={field}><option value="rise">goes up</option><option value="fall">goes down</option><option value="change">changes</option><option value="equals">becomes</option></select>}
              {t && "value" in t && <input type="number" min={0} value={t.value} onChange={(e) => change({ trigger: { ref: t.ref, value: Math.max(0, Math.floor(+e.target.value || 0)) } })} aria-label="Value to wait for" className={`${field} w-24`} />}
              {t ? <button className={soft} disabled={!live || !bench.probes.length} onClick={arm}>{armed ? "Waiting for it…" : "Wait for the next one"}</button>
                : <button className={soft} disabled={!live || !bench.probes.length} onClick={() => post({ t: "capture" })}>Capture the latest</button>}
            </div>
            {!live && <p className="text-[12px] text-dim">Run the bench to measure something.</p>}
          </>}
          {("tx" in ports || "rx" in ports) && (
            <div className="space-y-1">
              <h3 className={heading}>Serial terminal</h3>
              <pre className="h-20 overflow-auto rounded bg-void border border-rim p-2 font-mono text-[11px] text-phosphor whitespace-pre-wrap">{serial || " "}</pre>
              {"rx" in ports && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (line && live) { lab.send("serial", `${line}\n`); setSerial((s) => `${s}> ${line}\n`); setLine(""); } }}><input value={line} onChange={(e) => setLine(e.target.value)} aria-label="Text to send to the design" className={`${field} flex-1`} /><button className={soft} disabled={!live}>Send</button></form>}
              <p className="text-[11px] text-dim">One bit lasts {UART_CYCLES} clock cycles. A <code>BAUD</code> parameter is set to match.</p>
            </div>
          )}
        </section>
      </div>
      {analyse && wave && <div className="h-[340px] rounded-lg border border-rim overflow-hidden"><WaveformPanel parsedVcd={wave.vcd} viewKey="lab:bench" markAt={wave.at} /></div>}
      {!shared && <p className="text-[12px] text-dim">New here? The <Link href="/lab" className="text-info hover:underline">lessons</Link> start with one LED and end with a robot that follows a line.</p>}
    </div>
  );
}
