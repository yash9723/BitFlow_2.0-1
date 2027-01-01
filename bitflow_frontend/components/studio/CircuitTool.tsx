"use client";
/**
 * components/studio/CircuitTool.tsx — /studio/circuit: place gates, flip-flops,
 * switches and LEDs, wire them, and watch them run live (lib/gate-sim.ts via
 * lib/studio/circuit.ts compile()). Exports structural Verilog with a testbench,
 * and hands combinational circuits to the truth-table tool.
 * Loaded client-only (components/studio/loaders.tsx): the draft is in localStorage.
 *
 * Canvas (geometry and edits in lib/studio/circuit-edit.ts): drag a part to move it
 * (and everything selected with it); drag on empty space to box-select; shift-click
 * adds to the selection; drag pin to pin to wire; drag a wire to bend it. Ctrl+wheel
 * zooms, Space+drag or the middle button pans. Keys work while the canvas has focus:
 * undo/redo, copy/cut/paste/duplicate, select all, delete, arrow nudges.
 *
 * Blocks (subcircuits): Ctrl+G turns the selection into a block (a Verilog module of its
 * own) whose pins are the wires crossing the selection. Double-click an instance to open its
 * definition; edits apply to every instance. The library lives on the top circuit (blocks).
 * Import Verilog synthesizes a module in the browser and draws it (lib/studio/circuit-import.ts).
 * R and F turn the selection; Auto-route redraws the wires around the parts (lib/studio/circuit-route.ts).
 * The Timing panel steps an input with real gate delays, to show glitches (lib/studio/delay-sim.ts).
 * Save keeps circuits on the account (components/studio/CircuitProjects.tsx). With challengeId
 * this is a graded challenge (lib/studio/circuit-challenges.ts): its own draft, only its parts.
 * The K-map panel shows a combinational circuit's function, and can rebuild it from the
 * minimal form; the truth-table tool sends circuits here the same way (lib/studio/logic-circuit.ts).
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import GeneratedCode from "@/components/studio/GeneratedCode";
import CircuitChallengeBar from "@/components/studio/CircuitChallengeBar";
import CircuitProjects, { type OpenProject } from "@/components/studio/CircuitProjects";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { GateSim, toNumber } from "@/lib/gate-sim";
import {
  type Circuit, type InputEvent, type Library, type Note, type Part, type PartKind, type PinRef, CIRCUIT_EXAMPLES, 
  MAX_EXHAUSTIVE_INPUTS, blockPorts, busConflicts, compile, defaultEvents, generateTestbench, generateVerilog, hasState, inputParts,
  outputParts, pins, portWidth, toBits, validate,
} from "@/lib/studio/circuit";
import {
  type Clip, type Selection, History, NONE, SNAP, blockNameIssue, bounds, copy, isEmpty, makeBlock, move, nextLabel,
  paste, remove, renameBlock, selectAll, turnParts, ungroupBlock, usesBlock, withBlock,
} from "@/lib/studio/circuit-edit";
import { FREE_PARTS, challengeById, challengeKey, starterCircuit } from "@/lib/studio/circuit-challenges";
import { routeAll } from "@/lib/studio/circuit-route";
import { tableFromNetlist } from "@/lib/studio/logic-min";
import { CIRCUIT_INCOMING_KEY, gateCount } from "@/lib/studio/logic-circuit";
import { longestPath } from "@/lib/studio/circuit-analysis";
import { downloadBlob } from "@/lib/api";
import { standaloneSvg, svgToPng } from "@/lib/svg-image";
import { Canvas, Live, snap, uid, View, VIEW, ZOOM } from "@/components/studio/CircuitCanvas";
import { Analyzer, CircuitKmap, ImportPanel, Inspector, Issues, sameRef, TimingPanel } from "@/components/studio/CircuitPanels";

const TRACE_STEPS = 400;          // steps kept by the logic analyzer
const GATE_PS = 100;              // assumed gate delay for the timing estimate

/** Probed signals: the user's choice, or every input and output. */
const probeRefs = (c: Circuit): PinRef[] =>
  (c.probes ?? [...inputParts(c).map((p) => ({ part: p.id, pin: pins(p).outputs[0] })), ...outputParts(c).map((p) => ({ part: p.id, pin: "in" })),
    ...c.parts.filter((p) => p.kind === "probe").flatMap((p) => c.wires.filter((w) => w.to.part === p.id).map((w) => w.from))])
    .filter((r) => c.parts.some((p) => p.id === r.part));
const CLIP_KEY = "bitflow_circuit_clip";

const LABEL_POOL: Partial<Record<PartKind, string[]>> = {
  switch: ["a", "b", "c", "d", "e", "f", "g", "h"], clock: ["clk", "clk2"], button: ["btn", "rst", "go"], hexin: ["a", "b", "x", "y"],
  hexout: ["value", "result"], counter: ["count"],
};
const PREFIX: Record<PartKind, string> = {
  switch: "sw", button: "btn", clock: "clk", hexin: "in", const0: "zero", const1: "one", const: "k", not: "n", and: "g", or: "g", xor: "g",
  nand: "g", nor: "g", xnor: "g", mux2: "m", dff: "q", tff: "t", jkff: "jk", reg: "r", counter: "cnt",
  adder: "add", cmp: "cmp", decoder: "dec", split: "sp", merge: "mg", led: "led", seg7: "seg", hexout: "hex", block: "blk",
  mux: "mx", demux: "dm", encoder: "enc", priority: "pri", bcd7: "bcd", alu: "alu", shift: "sr", rom: "rom", ram: "ram", keypad: "keys", probe: "probe", tri: "tri", bus: "bus", tunin: "tun", tunout: "tun",
};
/** Widths and options a new part starts with. */
const DEFAULTS: Partial<Record<PartKind, Partial<Part>>> = {
  hexin: { w: 4 }, hexout: { w: 4 }, const: { w: 4, value: 0 }, adder: { w: 4 }, cmp: { w: 4 }, decoder: { w: 2 },
  split: { w: 4 }, merge: { w: 4 }, reg: { w: 4, reset: false }, counter: { w: 4, reset: false },
  dff: { reset: false }, tff: { reset: false }, jkff: { reset: false },
  mux: { n: 2 }, demux: { n: 2 }, encoder: { w: 2 }, priority: { w: 2 }, alu: { w: 4 }, shift: { w: 4, reset: false },
  rom: { n: 4, w: 8, data: [] }, ram: { n: 4, w: 8 }, bus: { n: 2 }, tunin: { net: "net1" }, tunout: { net: "net1" },
};
function freshLabel(c: Circuit, kind: PartKind): string {
  const used = new Set(c.parts.map((p) => p.label));
  const pooled = LABEL_POOL[kind]?.find((l) => !used.has(l));
  if (pooled) return pooled;
  for (let i = 1; ; i++) if (!used.has(`${PREFIX[kind]}${i}`)) return `${PREFIX[kind]}${i}`;
}

const PALETTE: { group: string; items: { kind: PartKind; label: string }[] }[] = [
  { group: "Inputs", items: [{ kind: "switch", label: "Switch" }, { kind: "button", label: "Button" }, { kind: "clock", label: "Clock" },
    { kind: "hexin", label: "Hex input" }, { kind: "keypad", label: "Keypad" }, { kind: "const0", label: "0" }, { kind: "const1", label: "1" }, { kind: "const", label: "Constant" }] },
  { group: "Gates", items: [{ kind: "not", label: "NOT" }, { kind: "and", label: "AND" }, { kind: "or", label: "OR" }, { kind: "xor", label: "XOR" },
    { kind: "nand", label: "NAND" }, { kind: "nor", label: "NOR" }, { kind: "xnor", label: "XNOR" }, { kind: "mux2", label: "MUX 2:1" }] },
  { group: "Select & code", items: [{ kind: "mux", label: "MUX 4:1, 8:1" }, { kind: "demux", label: "DEMUX" }, { kind: "decoder", label: "Decoder" },
    { kind: "encoder", label: "Encoder" }, { kind: "priority", label: "Priority enc." }, { kind: "bcd7", label: "BCD to 7-seg" }] },
  { group: "Arithmetic", items: [{ kind: "adder", label: "Adder" }, { kind: "cmp", label: "Comparator" }, { kind: "alu", label: "ALU" }] },
  { group: "Memory", items: [{ kind: "dff", label: "D flip-flop" }, { kind: "tff", label: "T flip-flop" }, { kind: "jkff", label: "JK flip-flop" },
    { kind: "reg", label: "Register" }, { kind: "counter", label: "Counter" }, { kind: "shift", label: "Shift register" }, { kind: "rom", label: "ROM" }, { kind: "ram", label: "RAM" }] },
  { group: "Wiring", items: [{ kind: "split", label: "Splitter" }, { kind: "merge", label: "Merger" }, { kind: "tri", label: "Tri-state" }, { kind: "bus", label: "Bus" },
    { kind: "tunin", label: "Tunnel in" }, { kind: "tunout", label: "Tunnel out" }] },
  { group: "Outputs", items: [{ kind: "led", label: "LED" }, { kind: "hexout", label: "Hex display" }, { kind: "seg7", label: "7-segment" }, { kind: "probe", label: "Probe" }] },
];

const SHORTCUTS: [string, string][] = [
  ["Ctrl+Z / Ctrl+Shift+Z", "undo / redo"], ["Ctrl+C / X / V", "copy / cut / paste"], ["Ctrl+D", "duplicate"],
  ["Ctrl+A", "select all"], ["Delete", "delete the selection"], ["Arrows (Shift: ×5)", "nudge the selection"], ["R / F", "rotate / flip the selection"],
  ["Shift+click", "add to / remove from the selection"], ["Drag empty space", "box select"], ["Drag a wire", "bend it"],
  ["Ctrl+wheel", "zoom"], ["Space+drag, middle button", "pan"], ["Esc", "clear the selection"],
  ["Ctrl+G", "make a block from the selection"], ["Ctrl+Shift+G", "ungroup the selected block"], ["Double-click a block", "open it to edit or test it"],
];

function valid(c: Circuit | null): c is Circuit {
  return !!c && Array.isArray(c.parts) && Array.isArray(c.wires) && typeof c.module === "string" && (c.notes === undefined || Array.isArray(c.notes));
}

const EMPTY: Circuit = { module: "my_circuit", parts: [], wires: [], notes: [] };

/** The clipboard: kept in localStorage too, so it works across tabs and reloads. */
let clipboard: Clip | null = null;
function readClip(): Clip | null {
  if (clipboard) return clipboard;
  try { const raw = localStorage.getItem(CLIP_KEY); return raw ? (JSON.parse(raw) as Clip) : null; } catch { return null; }
}
function writeClip(clip: Clip) {
  clipboard = clip;
  try { localStorage.setItem(CLIP_KEY, JSON.stringify(clip)); } catch { /* in-memory copy still works */ }
}

export default function CircuitTool({ challengeId, solved = false }: { challengeId?: string; solved?: boolean }) {
  const router = useRouter();
  const challenge = challengeId ? challengeById(challengeId) : undefined;
  const fresh = useMemo(() => (challenge ? starterCircuit(challenge) : CIRCUIT_EXAMPLES[0].circuit), [challenge]);
  const [stored, setStored] = useLocalStorage<Circuit>(challenge ? challengeKey(challenge.id) : "bitflow_studio_circuit", fresh);
  const top = valid(stored) ? stored : fresh;
  const palette = useMemo(() => {
    if (!challenge) return PALETTE;
    const allowed = new Set<PartKind>([...challenge.parts, ...FREE_PARTS]);
    return PALETTE.map((g) => ({ ...g, items: g.items.filter((i) => allowed.has(i.kind)) })).filter((g) => g.items.length);
  }, [challenge]);
  const [project, setProject] = useState<OpenProject | null>(null);
  const [saving, setSaving] = useState(false);
  const lib: Library = top.blocks ?? {};
  // The block being edited (and the blocks it was opened from); [] = the top circuit
  const [openPath, setPath] = useState<string[]>([]);
  const path: string[] = [];
  for (const n of openPath) { if (!lib[n]) break; path.push(n); }       // undo can delete a block that is open
  const cur = path[path.length - 1];
  const c: Circuit = cur ? { ...lib[cur], module: cur } : top;
  const [sel, setSel] = useState<Selection>(NONE);
  const [view, setView] = useState<View>({ x: 0, y: 0, z: 1 });
  const [help, setHelp] = useState(false);

  // Undo history (of the top circuit, library included): every change goes through commit(), which
  // records the state before it; edit() changes the circuit on screen, the top one or an open block
  const cRef = useRef(c);
  cRef.current = c;
  const topRef = useRef(top);
  topRef.current = top;
  const curRef = useRef(cur);
  curRef.current = cur;
  const hist = useRef(new History());
  const [, setHistTick] = useState(0);
  const commit = useCallback((nextTop: Circuit, group = "") => {
    hist.current.push(topRef.current, group);
    setStored(nextTop);
    setHistTick((t) => t + 1);
  }, [setStored]);
  const edit = useCallback((next: Circuit, group = "") => {
    const name = curRef.current;
    commit(name ? withBlock(topRef.current, name, next) : next, group);
  }, [commit]);
  const undo = useCallback(() => {
    const prev = hist.current.undo(topRef.current);
    if (prev) { setStored(prev); setSel(NONE); setHistTick((t) => t + 1); }
  }, [setStored]);
  const redo = useCallback(() => {
    const next = hist.current.redo(topRef.current);
    if (next) { setStored(next); setSel(NONE); setHistTick((t) => t + 1); }
  }, [setStored]);

  // Positions, bends and notes don't change the logic, so editing them doesn't rebuild the simulation or the checks
  const logicOf = (x: Circuit) => ({
    p: x.parts.map((p) => ({ id: p.id, kind: p.kind, label: p.label, n: p.n, reset: p.reset, w: p.w, value: p.value, block: p.block, ports: p.ports, data: p.data })),
    w: x.wires.map((w) => [w.id, w.from, w.to]),
  });
  const logicKey = JSON.stringify({ m: c.module, ...logicOf(c), lib: Object.entries(lib).map(([n, d]) => [n, logicOf(d)]) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const issues = useMemo(() => validate(c, lib), [logicKey]);
  const ok = !issues.some((i) => i.level === "error");

  // Live simulation: rebuilt when the logic changes; inputs keep their values, flip-flops restart at 0
  const simRef = useRef<Live>(null);
  const inputsRef = useRef<Record<string, number>>({});
  const [recorded, setRecorded] = useState<InputEvent[]>([]);
  const [, setTick] = useState(0);
  const redraw = () => setTick((t) => t + 1);

  // Logic analyzer: one row of probe values per step (an input change or clock edge)
  const probes = probeRefs(c);
  const probesRef = useRef(probes);
  probesRef.current = probes;
  const probeKey = JSON.stringify(probes);
  const traceRef = useRef<number[][]>([]);
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const sample = useCallback(() => {
    const s = simRef.current;
    if (!s || pausedRef.current) return;
    const cc = cRef.current;
    traceRef.current.push(probesRef.current.map((r) => {
      const p = cc.parts.find((x) => x.id === r.part);
      if (!p) return 0;
      if (["led", "seg7", "hexout"].includes(p.kind)) return toNumber(s.sim.get(p.label));
      return toNumber((s.bitsOf(r) ?? []).map((b) => s.sim.net(b)));
    }));
    if (traceRef.current.length > TRACE_STEPS) traceRef.current.shift();
  }, []);
  const restartTrace = useCallback(() => { traceRef.current = []; sample(); }, [sample]);

  useEffect(() => {
    if (!ok) { simRef.current = null; redraw(); return; }
    const { net, bitsOf } = compile(c, lib);
    const sim = new GateSim(net);
    for (const p of inputParts(c)) {
      const v = (inputsRef.current[p.label] ?? 0) % 2 ** portWidth(p);
      inputsRef.current[p.label] = v;
      if (v) sim.set(p.label, toBits(v, portWidth(p)));
    }
    simRef.current = { sim, bitsOf };
    setRecorded([]);                                  // the recording starts from this power-up
    restartTrace();
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logicKey, ok]);
  // A different set of probes starts a new trace
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { restartTrace(); redraw(); }, [probeKey]);

  const drive = useCallback((label: string, v: number) => {
    const s = simRef.current;
    if (!s || inputsRef.current[label] === v) return;
    inputsRef.current[label] = v;
    s.sim.set(label, toBits(v, s.sim.ports[label]?.bits.length ?? 1));
    setRecorded((r) => [...r, { port: label, value: v }]);
    sample();
    redraw();
  }, [sample]);
  const pulse = useCallback((labels: string[]) => {
    for (const l of labels) drive(l, 1);
    for (const l of labels) drive(l, 0);
  }, [drive]);
  const powerUp = () => {
    for (const p of inputParts(c)) inputsRef.current[p.label] = 0;
    if (ok) { const { net, bitsOf } = compile(c, lib); simRef.current = { sim: new GateSim(net), bitsOf }; }
    setRecorded([]);
    restartTrace();
    redraw();
  };
  const toggleProbe = (r: PinRef) => {
    const cur = probeRefs(c);
    edit({ ...c, probes: cur.some((x) => sameRef(x, r)) ? cur.filter((x) => !sameRef(x, r)) : [...cur, r] });
  };

  // Timing: the longest combinational path, mapped back to the parts and wires it runs through
  const [showPath, setShowPath] = useState(false);
  const timing = useMemo(() => {
    if (!ok) return null;
    const { net, bitsOf } = compile(c, lib);
    const lp = longestPath(net);
    const onPath = new Set(lp.nets);
    const netPart = new Map<number, Part>();
    for (const p of c.parts) for (const o of pins(p).outputs) for (const b of bitsOf({ part: p.id, pin: o }) ?? []) if (typeof b === "number") netPart.set(b, p);
    const parts = new Set<string>(), labels: string[] = [];
    const add = (p: Part | undefined) => { if (!p) return; parts.add(p.id); if (labels[labels.length - 1] !== p.label) labels.push(p.label); };
    lp.nets.forEach((n) => add(netPart.get(n)));
    const end = lp.nets[lp.nets.length - 1];
    const ff = net.cells.find((x) => x.type.startsWith("$_DFF") && x.conn.D[0] === end);   // ends at a flip-flop's input...
    add(outputParts(c).find((p) => net.ports[p.label]?.bits.includes(end)) ?? (ff ? netPart.get(Number(ff.conn.Q[0])) : undefined));   // ...or an output
    const wires = new Set(c.wires.filter((w) => parts.has(w.from.part) && parts.has(w.to.part) && (bitsOf(w.from) ?? []).some((b) => onPath.has(Number(b)))).map((w) => w.id));
    return { delay: lp.delay, labels, parts, wires };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logicKey, ok]);

  // Free-running clock
  const [hz, setHz] = useState(0);
  const clocks = c.parts.filter((p) => p.kind === "clock").map((p) => p.label);
  const clockKey = clocks.join(",");
  useEffect(() => {
    if (!hz || !clockKey || !ok) return;
    const t = setInterval(() => pulse(clockKey.split(",")), 1000 / hz);
    return () => clearInterval(t);
  }, [hz, clockKey, ok, pulse]);

  // ── Selection commands ───────────────────────────────────────────────────────
  const pasteCount = useRef(0);
  const deleteSel = useCallback(() => {
    if (isEmpty(sel)) return;
    edit(remove(cRef.current, sel));
    setSel(NONE);
  }, [sel, edit]);
  const copySel = useCallback(() => {
    if (isEmpty(sel)) return false;
    writeClip(copy(cRef.current, sel));
    pasteCount.current = 0;
    return true;
  }, [sel]);
  const pasteClip = useCallback((clip: Clip | null = readClip()) => {
    if (!clip || (!clip.parts.length && !clip.notes.length)) return;
    const k = ++pasteCount.current;
    const { circuit, sel: pasted } = paste(cRef.current, clip, 20 * k, 20 * k, uid);
    edit(circuit);
    setSel(pasted);
  }, [edit]);
  const duplicate = useCallback(() => {
    if (isEmpty(sel)) return;
    pasteCount.current = 0;
    pasteClip(copy(cRef.current, sel));
  }, [sel, pasteClip]);
  const blockFromSel = () => {
    if (!sel.parts.length) { window.alert("Select the parts to put in the block first (drag a box around them)."); return; }
    let i = 1;
    while (lib[`block${i}`]) i++;
    const name = window.prompt("Name the new block (it becomes a Verilog module):", `block${i}`)?.trim();
    if (!name) return;
    const bad = blockNameIssue(top, name);
    if (bad) { window.alert(bad); return; }
    const r = makeBlock(c, sel, name, uid);
    if (typeof r === "string") { window.alert(r); return; }
    const blocks = { ...lib, [name]: r.def };
    commit(cur ? withBlock({ ...top, blocks }, cur, r.circuit) : { ...r.circuit, blocks });
    setSel({ ...NONE, parts: [r.instance] });
  };
  const openBlock = (name: string, nested = false) => {
    setPath(nested ? [...path, name] : [name]);
    setSel(NONE);
    requestAnimationFrame(fit);
  };
  const leaveTo = (depth: number) => { setPath(path.slice(0, depth)); setSel(NONE); requestAnimationFrame(fit); };
  const renameCurrent = () => {
    const name = window.prompt("New name for this block:", cur)?.trim();
    if (!cur || !name || name === cur) return;
    const bad = blockNameIssue(top, name);
    if (bad) { window.alert(bad); return; }
    commit(renameBlock(top, cur, name));
    setPath(path.map((n) => (n === cur ? name : n)));
  };
  const uses = (name: string) => [top, ...Object.values(lib)].reduce((n, x) => n + x.parts.filter((p) => p.kind === "block" && p.block === name).length, 0);
  const deleteBlock = (name: string) => {
    const { [name]: _gone, ...rest } = lib;
    commit({ ...top, blocks: rest });
  };
  const [importing, setImporting] = useState(false);
  const imported = (circuit: Circuit, asBlock: boolean) => {
    setImporting(false);
    if (!asBlock) { load(circuit); return; }
    const name = nextLabel(circuit.module, new Set([top.module, ...Object.keys(lib)]));
    const blocks = { ...lib, [name]: { ...circuit, module: name } };
    const ctr = visibleCentre();
    const inst: Part = { id: uid("p"), kind: "block", block: name, ports: blockPorts(circuit), label: nextLabel(`${name}1`, new Set(c.parts.map((x) => x.label))),
      x: snap(ctr.x - 50), y: snap(ctr.y - 40) };
    const next = { ...c, parts: [...c.parts, inst] };
    commit(cur ? withBlock({ ...top, blocks }, cur, next) : { ...next, blocks });
    setSel({ ...NONE, parts: [inst.id] });
  };
  const nudge = useCallback((dx: number, dy: number) => {
    if (!sel.parts.length && !sel.notes.length) return;
    edit(move(cRef.current, sel, dx, dy), "nudge");
  }, [sel, edit]);

  const onKey = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    let handled = true;
    if (mod && k === "z") (e.shiftKey ? redo : undo)();
    else if (mod && k === "y") redo();
    else if (mod && k === "c") handled = copySel();
    else if (mod && k === "x") { if (copySel()) deleteSel(); }
    else if (mod && k === "v") pasteClip();
    else if (mod && k === "d") duplicate();
    else if (mod && k === "a") setSel(selectAll(cRef.current));
    else if (mod && k === "g") (e.shiftKey ? ungroupSel : blockFromSel)();
    else if (k === "delete" || k === "backspace") deleteSel();
    else if (k === "escape") { setSel(NONE); setHelp(false); }
    else if (k === "?") setHelp((h) => !h);
    else if ((k === "r" || k === "f") && !mod) { if (sel.parts.length) edit(turnParts(cRef.current, sel, k === "r" ? "rotate" : "flip")); else handled = false; }
    else if (k.startsWith("arrow")) {
      const d = e.shiftKey ? 5 * SNAP : SNAP;
      nudge(k === "arrowleft" ? -d : k === "arrowright" ? d : 0, k === "arrowup" ? -d : k === "arrowdown" ? d : 0);
    } else handled = false;
    if (handled) e.preventDefault();
  };

  // ── Adding things ────────────────────────────────────────────────────────────
  const visibleCentre = () => ({ x: view.x + VIEW.w / view.z / 2, y: view.y + VIEW.h / view.z / 2 });
  const addPart = (kind: PartKind) => {
    const k = c.parts.length, ctr = visibleCentre();
    const p: Part = {
      id: uid("p"), kind, label: freshLabel(c, kind), x: snap(ctr.x - 60 + (k % 6) * 20), y: snap(ctr.y - 60 + (k % 8) * 20),
      ...DEFAULTS[kind],
    };
    edit({ ...c, parts: [...c.parts, p] });
    setSel({ ...NONE, parts: [p.id] });
  };
  const addBlock = (name: string) => {
    const ctr = visibleCentre();
    const p: Part = { id: uid("p"), kind: "block", block: name, ports: blockPorts(lib[name]), label: nextLabel(`${name}1`, new Set(c.parts.map((x) => x.label))),
      x: snap(ctr.x - 50), y: snap(ctr.y - 40) };
    edit({ ...c, parts: [...c.parts, p] });
    setSel({ ...NONE, parts: [p.id] });
  };
  const addNote = () => {
    const ctr = visibleCentre();
    const n: Note = { id: uid("n"), x: snap(ctr.x - 60), y: snap(ctr.y - 20), text: "Note: describe this part of the circuit" };
    edit({ ...c, notes: [...(c.notes ?? []), n] });
    setSel({ ...NONE, notes: [n.id] });
  };
  const fit = useCallback(() => {
    const b = bounds(cRef.current);
    if (!b) { setView({ x: 0, y: 0, z: 1 }); return; }
    const z = Math.max(ZOOM.min, Math.min(1.5, VIEW.w / (b.w + 80), VIEW.h / (b.h + 80)));
    setView({ x: b.x - (VIEW.w / z - b.w) / 2, y: b.y - (VIEW.h / z - b.h) / 2, z });
  }, []);
  /** Replace the whole design (examples, New, import): always at the top level. */
  const load = (circuit: Circuit) => {
    inputsRef.current = {};
    commit(circuit);
    setProject(null);                        // Save must not overwrite the project this came from
    setPath([]);
    setSel(NONE);
    setHz(0);
    requestAnimationFrame(fit);
  };
  // A circuit sent over by the truth-table tool: loaded once, undoable like any other load
  useEffect(() => {
    if (challenge) return;
    let raw: string | null = null;
    try { raw = localStorage.getItem(CIRCUIT_INCOMING_KEY); if (raw) localStorage.removeItem(CIRCUIT_INCOMING_KEY); } catch { return; }
    if (!raw) return;
    try { const incoming = JSON.parse(raw); if (valid(incoming)) load(incoming); } catch { /* not ours: ignore it */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const zoomBy = (f: number) => setView((v) => {
    const z = Math.max(ZOOM.min, Math.min(ZOOM.max, v.z * f));
    const cx = v.x + VIEW.w / v.z / 2, cy = v.y + VIEW.h / v.z / 2;      // keep the centre still
    return { x: cx - VIEW.w / z / 2, y: cy - VIEW.h / z / 2, z };
  });

  const [tbSource, setTbSource] = useState<"auto" | "mine">("auto");
  const events = tbSource === "mine" && recorded.length ? recorded : null;
  const notesKey = JSON.stringify(c.notes ?? []);
  const code = useMemo(
    () => (ok ? { design: generateVerilog(c, lib), testbench: generateTestbench(c, events ?? defaultEvents(c, 48, 1, lib), lib) } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logicKey, ok, events, notesKey],
  );
  const sequential = hasState(c, lib);
  const inputBits = inputParts(c).reduce((n, p) => n + portWidth(p), 0);
  const tableable = ok && !sequential && inputBits > 0 && inputBits <= 6 && outputParts(c).length > 0;
  const [symbols, setSymbols] = useLocalStorage<"ieee" | "iec">("bitflow_studio_circuit_symbols", "ieee");
  const [timingOpen, setTimingOpen] = useState(false);
  // The circuit's own function on a K-map, in place
  const [kmapOpen, setKmapOpen] = useState(false);
  const table = useMemo(
    () => (kmapOpen && tableable ? tableFromNetlist(compile(c, lib).net) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kmapOpen, tableable, logicKey],
  );
  /** The truth-table row the inputs are on now. */
  const inputRow = inputParts(c).reduce((m, p) => m * 2 ** portWidth(p) + (inputsRef.current[p.label] ?? 0), 0);
  const read = (r: PinRef) => { const s = simRef.current; return s ? toNumber((s.bitsOf(r) ?? []).map((b) => s.sim.net(b))) : 0; };
  const conflicts = ok && simRef.current ? busConflicts(c, read) : [];

  const toTable = () => {
    const t = tableFromNetlist(compile(c, lib).net);
    if (typeof t === "string") { window.alert(t); return; }
    try { localStorage.setItem("bitflow_studio_logic", JSON.stringify(t)); } catch { window.alert("Your browser blocked local storage."); return; }
    router.push("/studio/logic");
  };

  // Ungroup a block instance: its parts back in this circuit (Ctrl+Shift+G)
  const selBlock = sel.parts.length === 1 && !sel.wires.length ? c.parts.find((p) => p.id === sel.parts[0] && p.kind === "block") : undefined;
  const ungroupSel = () => {
    if (!selBlock) { window.alert("Select one block to ungroup."); return; }
    const r = ungroupBlock({ ...c, blocks: lib }, selBlock.id, uid);
    if (typeof r === "string") { window.alert(r); return; }
    edit(r.circuit);
    setSel(r.sel);
  };
  // The canvas as an image, cropped to the circuit (selection cleared first so it isn't highlighted)
  const wrapRef = useRef<HTMLDivElement>(null);
  const exportImage = (fmt: "svg" | "png") => {
    setSel(NONE);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const live = wrapRef.current?.querySelector<SVGSVGElement>('svg[aria-label="Circuit editor"]');
      const b = bounds(cRef.current);
      if (!live || !b) { window.alert("The canvas is empty."); return; }
      const svg = standaloneSvg(live, { x: b.x - 24, y: b.y - 24, w: b.w + 48, h: b.h + 48 }, "#0b0c10", 'rect[fill="url(#cgrid)"]');
      const name = cRef.current.module || "circuit";
      if (fmt === "svg") downloadBlob(`${name}.svg`, svg, "image/svg+xml");
      else svgToPng(svg).then((png) => downloadBlob(`${name}.png`, png, "image/png")).catch(() => window.alert("This browser couldn't make the PNG; use the SVG."));
    }));
  };

  const btn = "px-2 py-1 rounded border border-rim/60 text-ghost hover:text-bright font-mono text-[11px] disabled:opacity-40";
  return (
    <div ref={wrapRef} className="space-y-5">
      {challenge && <CircuitChallengeBar ch={challenge} circuit={top} solved={solved} onStartOver={() => load(starterCircuit(challenge))} onLoadSolution={load} />}
      {!challenge && <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] text-ghost max-w-3xl">
            Add parts from the palette, drag them into place, and drag from pin to pin to wire them. Click a switch, button or
            clock to drive it: the circuit runs as you build it, and wires light up when they carry a 1. Press <kbd className="text-pale">?</kbd> on
            the canvas for shortcuts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="text-dim">Examples:</span>
          {CIRCUIT_EXAMPLES.map((e) => <button key={e.label} onClick={() => load(e.circuit)} className={btn}>{e.label}</button>)}
          <button onClick={() => load(EMPTY)} className="px-2 py-1 rounded border border-dashed border-rim text-ghost hover:text-bright"
                  title="Start an empty circuit (Ctrl+Z brings the old one back)">New</button>
          <a href="/studio/challenges" className="px-2 py-1 text-info hover:underline">Challenges →</a>
        </div>
      </div>}

      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
        {cur ? (
          <span className="flex items-center gap-2 text-dim">block <span className="text-info text-[12px]">{cur}</span>
            <button className="text-dim hover:text-bright underline" onClick={renameCurrent}>rename</button></span>
        ) : (
          <label className="flex items-center gap-2 text-dim">module
            <input value={c.module} onChange={(e) => edit({ ...c, module: e.target.value.trim() }, "module")} aria-label="Module name"
                   className="w-36 bg-pit border border-rim/60 rounded px-2 py-1 text-[12px] text-pale" />
          </label>
        )}
        <span className="text-rim">|</span>
        <button className={btn} onClick={undo} disabled={!hist.current.canUndo} title="Undo (Ctrl+Z)">↶ Undo</button>
        <button className={btn} onClick={redo} disabled={!hist.current.canRedo} title="Redo (Ctrl+Shift+Z)">↷ Redo</button>
        <span className="text-rim">|</span>
        <button className={btn} onClick={() => zoomBy(1 / 1.25)} aria-label="Zoom out">−</button>
        <span className="text-dim w-10 text-center">{Math.round(view.z * 100)}%</span>
        <button className={btn} onClick={() => zoomBy(1.25)} aria-label="Zoom in">+</button>
        <button className={btn} onClick={fit} title="Zoom to fit the whole circuit">Fit</button>
        <span className="text-rim">|</span>
        <button className={btn} disabled={!clocks.length || !ok} onClick={() => pulse(clocks)} title="One rising and falling edge on every clock">Step clock</button>
        <label className="flex items-center gap-1 text-dim">run
          <select value={hz} onChange={(e) => setHz(Number(e.target.value))} disabled={!clocks.length || !ok} aria-label="Clock speed"
                  className="bg-pit border border-rim/60 rounded px-1 py-0.5 text-[12px] text-pale">
            {[0, 1, 2, 5, 10, 50].map((h) => <option key={h} value={h}>{h ? `${h} Hz` : "stopped"}</option>)}
          </select>
        </label>
        <button className={btn} onClick={powerUp} title="All inputs to 0, flip-flops to 0, recording cleared">Power up again</button>
        {tableable && <button className={`${btn} ${kmapOpen ? "border-info/60 text-info" : ""}`} onClick={() => setKmapOpen((o) => !o)} title="Show this circuit's K-map here">K-map</button>}
        {tableable && <button className={btn} onClick={toTable} title="Open this circuit's truth table in the K-map tool">Truth table →</button>}
        <button className={`${btn} ${showPath ? "border-warn/60 text-warn" : ""}`} disabled={!timing} onClick={() => setShowPath((s) => !s)}
                title="Highlight the longest chain of gates between inputs/flip-flops and outputs/flip-flops">Longest path</button>
        <span className="text-rim">|</span>
        <button className={btn} onClick={blockFromSel} disabled={!sel.parts.length} title="Turn the selected parts into a reusable block (Ctrl+G)">⧉ Make block</button>
        <button className={btn} onClick={ungroupSel} disabled={!selBlock} title="Put the selected block's parts back into this circuit (Ctrl+Shift+G)">Ungroup</button>
        <span className="text-rim">|</span>
        <button className={btn} onClick={() => edit(routeAll(c))} disabled={!c.wires.length} title="Redraw every wire around the parts (Ctrl+Z undoes it)">Auto-route</button>
        <button className={btn} onClick={() => setSymbols(symbols === "ieee" ? "iec" : "ieee")} title="Switch between IEEE distinctive shapes and IEC rectangular gate symbols">Symbols: {symbols === "ieee" ? "IEEE" : "IEC"}</button>
        <button className={`${btn} ${timingOpen ? "border-info/60 text-info" : ""}`} disabled={!ok} onClick={() => setTimingOpen((o) => !o)} title="Step an input with real gate delays and see the glitches">Timing</button>
        <span className="text-rim">|</span>
        <button className={btn} onClick={() => exportImage("svg")} title="Download the circuit as an SVG drawing">⤓ SVG</button>
        <button className={btn} onClick={() => exportImage("png")} title="Download the circuit as a PNG image">⤓ PNG</button>
        {!challenge && <button className={`${btn} ${importing ? "border-info/60 text-info" : ""}`} onClick={() => setImporting((v) => !v)}
                title="Draw a circuit from a Verilog module">⇣ Import Verilog</button>}
        {!challenge && <button className={`${btn} ${saving ? "border-info/60 text-info" : ""}`} onClick={() => setSaving((v) => !v)}
                title="Save this circuit to your account, or get a share link">Save…</button>}
      </div>
      {importing && <ImportPanel onCancel={() => setImporting(false)} onImport={imported} />}
      {saving && !challenge && <CircuitProjects circuit={top} current={project} setCurrent={setProject} onOpen={load} />}
      {timingOpen && ok && simRef.current && <TimingPanel c={c} lib={lib} live={simRef.current} inputs={inputsRef.current} probes={probes} drive={drive} />}
      {kmapOpen && tableable && (typeof table === "string"
        ? <p className="font-mono text-[11px] text-warn -mt-2">{table}</p>
        : table && <CircuitKmap t={table} row={inputRow} current={gateCount(c)} module={c.module} onBuild={challenge ? undefined : load} />)}
      {conflicts.length > 0 && (
        <p role="alert" className="font-mono text-[11px] text-danger -mt-2">
          Bus conflict on {conflicts.join(", ")}: more than one tri-state driver is enabled. On real wires they would fight each other; here the bus reads the OR of them.
        </p>
      )}
      {showPath && timing && (
        <p className="font-mono text-[11px] text-warn -mt-2">
          {timing.delay === 0
            ? "No gates between the inputs (or flip-flops) and the outputs."
            : <>Longest path: {timing.delay} gate delay{timing.delay === 1 ? "" : "s"} ({timing.labels.join(" → ")}). At {GATE_PS} ps per gate that is{" "}
                {((timing.delay * GATE_PS) / 1000).toFixed(1)} ns, so {sequential ? "the clock can run at up to" : "results settle in time for a clock of up to"} about{" "}
                {Math.round(1e6 / (timing.delay * GATE_PS))} MHz.</>}
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-[150px_minmax(0,1fr)_280px]">
        <div className="flex xl:flex-col flex-wrap gap-1.5 font-mono text-[11px] xl:max-h-[640px] xl:overflow-y-auto xl:pr-1">
          {palette.map((g) => (
            <div key={g.group} className="contents xl:block xl:space-y-1">
              <div className="hidden xl:block text-[9px] uppercase tracking-wider text-dim pt-1">{g.group}</div>
              {g.items.map((p) => (
                <button key={p.kind} onClick={() => addPart(p.kind)} className="xl:w-full px-2 py-1 rounded border border-rim/60 text-ghost hover:text-bright hover:border-phosphor/50 text-left">
                  + {p.label}
                </button>
              ))}
            </div>
          ))}
          <div className="contents xl:block xl:space-y-1">
            <div className="hidden xl:block text-[9px] uppercase tracking-wider text-dim pt-1">Blocks</div>
            {Object.keys(lib).map((name) => {
              const loops = !!cur && usesBlock(lib, name, cur);                  // a block can't contain itself
              const n = uses(name);
              return (
                <div key={name} className="flex gap-1 xl:w-full">
                  <button onClick={() => addBlock(name)} disabled={loops} title={loops ? "A block can't contain itself" : `Place a ${name}`}
                          className="flex-1 min-w-0 truncate px-2 py-1 rounded border border-info/40 text-info/90 hover:text-bright text-left disabled:opacity-40">+ {name}</button>
                  <button onClick={() => openBlock(name)} title={`Open ${name} to edit or test it`} aria-label={`Open ${name}`}
                          className="px-1.5 rounded border border-rim/60 text-dim hover:text-bright">✎</button>
                  {!n && <button onClick={() => deleteBlock(name)} title={`Delete ${name} (unused)`} aria-label={`Delete ${name}`}
                                 className="px-1.5 rounded border border-rim/60 text-dim hover:text-danger">×</button>}
                </div>
              );
            })}
            {!Object.keys(lib).length && <div className="hidden xl:block text-[10px] text-dim leading-snug">Select some parts and press Ctrl+G to make a reusable block.</div>}
          </div>
          <button onClick={addNote} className="px-2 py-1.5 rounded border border-dashed border-warn/40 text-ghost hover:text-bright text-left">+ Note</button>
        </div>
        <div className="relative min-w-0">
          {path.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-2 px-3 py-1.5 rounded-lg border border-info/30 bg-info/5 font-mono text-[11px]">
              <button onClick={() => leaveTo(0)} className="text-info hover:underline">{top.module}</button>
              {path.map((n, i) => (
                <Fragment key={`${n}${i}`}>
                  <span className="text-dim">›</span>
                  {i === path.length - 1 ? <span className="text-bright">{n}</span> : <button onClick={() => leaveTo(i + 1)} className="text-info hover:underline">{n}</button>}
                </Fragment>
              ))}
              <span className="text-dim">· editing a block: changes apply to all {uses(cur!)} instance{uses(cur!) === 1 ? "" : "s"}; its switches and LEDs are its pins</span>
              <button onClick={() => leaveTo(path.length - 1)} className="ml-auto px-2 py-0.5 rounded border border-rim/60 text-ghost hover:text-bright">↑ Back</button>
            </div>
          )}
          <Canvas c={c} edit={edit} sel={sel} setSel={setSel} live={simRef.current} inputs={inputsRef.current} drive={drive} pulse={pulse}
                  view={view} setView={setView} onKey={onKey} hot={showPath && timing ? timing : null} onOpen={(name) => openBlock(name, true)} iec={symbols === "iec"} />
          {help && (
            <div className="absolute top-2 right-2 z-10 w-72 rounded-lg border border-rim bg-pit/95 p-3 font-mono text-[10px] shadow-xl">
              <div className="flex justify-between mb-1.5"><span className="text-pale uppercase tracking-wider">Shortcuts</span>
                <button className="text-dim hover:text-bright" onClick={() => setHelp(false)}>close</button></div>
              <table><tbody>{SHORTCUTS.map(([k, v]) => <tr key={k}><td className="pr-2 text-info whitespace-nowrap align-top">{k}</td><td className="text-ghost">{v}</td></tr>)}</tbody></table>
            </div>
          )}
        </div>
        <div className="space-y-4 min-w-0">
          <Inspector c={c} edit={edit} sel={sel} onDelete={deleteSel} onDuplicate={duplicate} onHelp={() => setHelp(true)}
                     probes={probes} onProbe={toggleProbe} onOpen={(name) => openBlock(name, true)} onMakeBlock={blockFromSel}
                     onTurn={(how) => edit(turnParts(c, sel, how))} />
          <Issues issues={issues} onPick={(id) => setSel({ ...NONE, parts: [id] })} />
        </div>
      </div>

      <Analyzer c={c} probes={probes} steps={traceRef.current} paused={paused} live={!!simRef.current}
                onPause={() => { pausedRef.current = !paused; setPaused(!paused); }}
                onClear={() => { restartTrace(); redraw(); }} />

      <section className="space-y-3 border-t border-rim/40 pt-5">
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
          <h2 className="font-display text-[15px] font-semibold">Verilog</h2>
          <span className="text-dim">testbench drives</span>
          <label className="flex items-center gap-1">
            <input type="radio" checked={tbSource === "auto"} onChange={() => setTbSource("auto")} />
            {sequential || inputBits > MAX_EXHAUSTIVE_INPUTS ? "a random walk (the clock toggles every other step)" : "every input combination (one bit changes per step)"}
          </label>
          <label className={`flex items-center gap-1 ${recorded.length ? "" : "opacity-50"}`}>
            <input type="radio" disabled={!recorded.length} checked={tbSource === "mine"} onChange={() => setTbSource("mine")} />
            my {recorded.length} input change{recorded.length === 1 ? "" : "s"} since power-up
          </label>
        </div>
        {code ? <GeneratedCode module={c.module} design={code.design} testbench={code.testbench} />
              : <p className="text-[12px] text-dim">Fix the errors above to generate Verilog.</p>}
      </section>
    </div>
  );
}

