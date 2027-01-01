"use client";
/**
 * components/studio/CircuitPanels.tsx — the panels beside the circuit editor's drawing
 * (components/studio/CircuitTool.tsx): the selected part, timing, K-maps, Verilog import, the analyzer and the
 * problems found.
 */
import { useMemo, useState } from "react";
import { hex } from "@/components/studio/CircuitParts";
import { Live } from "@/components/studio/CircuitCanvas";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { type Circuit, portWidth, pinWidth, pins, INPUT_KINDS, PinRef, type PartKind, type Part, width, selBits, constValue, MAX_WIDTH, ALU_OPS, toBits, inputParts, compile, type Library, romWord, validate } from "@/lib/studio/circuit";
import type { Selection } from "@/lib/studio/circuit-edit";
import { waveformSvg } from "@/lib/waveform-svg";
import { type Delays, DEFAULT_DELAYS, type Hazard, DelaySim, transientToParsed, findHazards } from "@/lib/studio/delay-sim";
import { KmapStudy, QmWorking } from "@/components/studio/Kmap";
import { FORM_LABELS, type CircuitForm, circuitFromTable, gateCount } from "@/lib/studio/logic-circuit";
import { type TruthTable, minimizeSop, minimizePos, sopText, posText, invertingText } from "@/lib/studio/logic-min";
import type { BoardNetlist } from "@/lib/gate-sim";
import { netlistToCircuit, MAX_IMPORT_CELLS } from "@/lib/studio/circuit-import";
import { synthesizeDesign } from "@/lib/synth/client";
import { downloadBlob } from "@/lib/api";
import { type Trace, traceToParsed, traceToVcd } from "@/lib/studio/circuit-analysis";

export const TRACE_SHOWN = 160; // steps drawn
export const sameRef = (a: PinRef, b: PinRef) => a.part === b.part && a.pin === b.pin;
/** A probe's name and width: a port's label, a single-output part's label, else <label>.<pin>. */
export function probeInfo(c: Circuit, r: PinRef): { name: string; width: number; } {
  const p = c.parts.find((x) => x.id === r.part)!;
  if (p.kind !== "keypad" && (INPUT_KINDS.includes(p.kind) || ["led", "seg7", "hexout"].includes(p.kind))) return { name: p.label, width: portWidth(p) };
  return { name: pins(p).outputs.length > 1 ? `${p.label}.${r.pin}` : p.label, width: pinWidth(p, r.pin) };
}
export const WIDTHS: Partial<Record<PartKind, number[]>> = {
  decoder: [1, 2, 3, 4], encoder: [1, 2, 3, 4], priority: [1, 2, 3, 4], split: [2, 3, 4, 5, 6, 7, 8, 12, 16], merge: [2, 3, 4, 5, 6, 7, 8, 12, 16],
};
export const widthChoices = (k: PartKind) => WIDTHS[k] ?? [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16];
export const hasWidth = (k: PartKind) => ["hexin", "hexout", "const", "adder", "cmp", "decoder", "split", "merge", "reg", "counter",
  "not", "and", "or", "xor", "nand", "nor", "xnor", "mux2", "mux", "demux", "encoder", "priority", "alu", "shift", "rom", "ram", "probe", "tri", "bus", "tunin", "tunout"].includes(k);
// ── Side panels ────────────────────────────────────────────────────────────────
export function Inspector({ c, edit, sel, onDelete, onDuplicate, onHelp, probes, onProbe, onOpen, onMakeBlock, onTurn }: {
  c: Circuit; edit: (c: Circuit, group?: string) => void; sel: Selection; onDelete: () => void; onDuplicate: () => void; onHelp: () => void;
  probes: PinRef[]; onProbe: (r: PinRef) => void; onOpen: (block: string) => void; onMakeBlock: () => void;
  onTurn: (how: "rotate" | "flip") => void;
}) {
  const box = "p-3 rounded-xl border border-rim/60 bg-surface/30 space-y-2 font-mono text-[11px]";
  const field = "w-full bg-pit border border-rim/60 rounded px-2 py-1 text-[12px] text-pale";
  /** A checkbox that adds a signal to the logic analyzer. */
  const probe = (r: PinRef, label = "Probe in the logic analyzer") => (
    <label key={`${r.part}.${r.pin}`} className="flex items-center gap-2 text-ghost">
      <input type="checkbox" checked={probes.some((x) => sameRef(x, r))} onChange={() => onProbe(r)} /> {label}
    </label>
  );
  const turning = (
    <span className="flex gap-3">
      <button onClick={() => onTurn("rotate")} className="text-info hover:underline" title="R">Rotate 90°</button>
      <button onClick={() => onTurn("flip")} className="text-info hover:underline" title="F">Flip</button>
    </span>
  );
  const count = sel.parts.length + sel.wires.length + sel.notes.length;
  const actions = (dup = true) => (
    <span className="flex gap-3">
      {dup && <button onClick={onDuplicate} className="text-dim hover:text-bright" title="Ctrl+D">duplicate</button>}
      <button onClick={onDelete} className="text-dim hover:text-danger" title="Delete">delete</button>
    </span>
  );
  if (!count) {
    return (
      <div className={box}>
        <div className="text-ghost">Nothing selected.</div>
        <ul className="text-dim list-disc pl-4 space-y-1">
          <li>Add parts from the palette; drag a part&apos;s body to move it.</li>
          <li>Drag from an output pin (right) to an input pin (left) to wire them; drag a wire to bend it.</li>
          <li>Drag on empty space to select several parts; Ctrl+C / Ctrl+V copies them.</li>
          <li>Click a switch, button or clock knob to drive it.</li>
        </ul>
        <button onClick={onHelp} className="text-info hover:underline">All keyboard shortcuts (?)</button>
      </div>
    );
  }
  if (count > 1) {
    const many = (n: number, w: string) => (n ? `${n} ${w}${n === 1 ? "" : "s"}` : "");
    return (
      <div className={box}>
        <div className="flex items-center justify-between"><span className="text-ghost uppercase tracking-wider">Selection</span>{actions()}</div>
        <div className="text-pale">{[many(sel.parts.length, "part"), many(sel.wires.length, "wire"), many(sel.notes.length, "note")].filter(Boolean).join(", ")}</div>
        <div className="text-dim">Drag one of them to move them all; arrows nudge; Ctrl+C copies.</div>
        {sel.parts.length > 0 && turning}
        {sel.parts.length > 0 && <button onClick={onMakeBlock} className="text-info hover:underline" title="Ctrl+G">⧉ Make a block from these parts</button>}
      </div>
    );
  }
  if (sel.notes.length) {
    const n = (c.notes ?? []).find((x) => x.id === sel.notes[0]);
    if (!n) return null;
    return (
      <div className={box}>
        <div className="flex items-center justify-between"><span className="text-ghost uppercase tracking-wider">Note</span>{actions()}</div>
        <textarea value={n.text} rows={4} aria-label="Note text" className={field}
          onChange={(e) => edit({ ...c, notes: (c.notes ?? []).map((x) => (x.id === n.id ? { ...x, text: e.target.value } : x)) }, `note:${n.id}`)} />
        <div className="text-dim">Notes are exported as comments at the top of the Verilog.</div>
      </div>
    );
  }
  if (sel.wires.length) {
    const w = c.wires.find((x) => x.id === sel.wires[0]);
    if (!w) return null;
    const name = (r: PinRef) => `${c.parts.find((p) => p.id === r.part)?.label ?? "?"}.${r.pin}`;
    return (
      <div className={box}>
        <div className="flex items-center justify-between"><span className="text-ghost uppercase tracking-wider">Wire</span>{actions(false)}</div>
        <div className="text-pale">{name(w.from)} → {name(w.to)}</div>
        {probe(w.from)}
        {(w.bend !== undefined || w.route) && (
          <button className="text-info hover:underline" onClick={() => edit({ ...c, wires: c.wires.map((x) => (x.id === w.id ? { ...x, bend: undefined, route: undefined } : x)) })}>
            Straighten (automatic route)
          </button>
        )}
      </div>
    );
  }
  const p = c.parts.find((x) => x.id === sel.parts[0]);
  if (!p) return null;
  const set = (patch: Partial<Part>, group = "") => {
    const next = { ...p, ...patch };
    const { inputs: ins, outputs: outs } = pins(next); // dropping pins drops their wires
    edit({
      ...c, parts: c.parts.map((x) => (x.id === p.id ? next : x)),
      wires: c.wires.filter((w) => (w.to.part !== p.id || ins.includes(w.to.pin)) && (w.from.part !== p.id || outs.includes(w.from.pin)))
    }, group);
  };
  const gate = ["and", "or", "xor", "nand", "nor", "xnor"].includes(p.kind);
  const resettable = ["dff", "tff", "jkff", "reg", "counter", "shift"].includes(p.kind);
  return (
    <div className={box}>
      <div className="flex items-center justify-between"><span className="text-ghost uppercase tracking-wider">{p.kind}</span>{actions()}</div>
      {p.kind !== "const0" && p.kind !== "const1" && (
        <label className="block space-y-1"><span className="text-dim">Label (its Verilog name)</span>
          <input value={p.label} onChange={(e) => set({ label: e.target.value.trim() }, `label:${p.id}`)} aria-label="Label" className={field} />
        </label>
      )}
      {turning}
      {(p.kind === "tunin" || p.kind === "tunout") && (
        <label className="block space-y-1"><span className="text-dim">Net name: tunnels with the same name are one wire</span>
          <input value={p.net ?? ""} onChange={(e) => set({ net: e.target.value.trim() }, `net:${p.id}`)} aria-label="Net name" className={field} />
        </label>
      )}
      {(p.kind === "mux" || p.kind === "demux" || p.kind === "rom" || p.kind === "ram") && (
        <label className="flex items-center gap-2 text-dim">{p.kind === "rom" || p.kind === "ram" ? "address bits" : "select bits"}
          <select value={selBits(p)} onChange={(e) => set({ n: Number(e.target.value) })} aria-label={p.kind === "rom" || p.kind === "ram" ? "Address bits" : "Select bits"} className="bg-pit border border-rim/60 rounded px-1 text-[12px] text-pale">
            {(p.kind === "rom" || p.kind === "ram" ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3]).map((n) => (
              <option key={n} value={n}>{n} ({2 ** n} {p.kind === "rom" || p.kind === "ram" ? "words" : "ways"})</option>
            ))}
          </select>
        </label>
      )}
      {p.kind === "bus" && (
        <label className="flex items-center gap-2 text-dim">drivers
          <select value={p.n ?? 2} onChange={(e) => set({ n: Number(e.target.value) })} aria-label="Number of drivers" className="bg-pit border border-rim/60 rounded px-1 text-[12px] text-pale">
            {[2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      )}
      {gate && (
        <label className="flex items-center gap-2 text-dim">inputs
          <select value={p.n ?? 2} onChange={(e) => set({ n: Number(e.target.value) })} aria-label="Number of inputs" className="bg-pit border border-rim/60 rounded px-1 text-[12px] text-pale">
            {[2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      )}
      {hasWidth(p.kind) && (
        <label className="flex items-center gap-2 text-dim">{p.kind === "decoder" ? "select bits" : p.kind === "encoder" || p.kind === "priority" ? "code bits" : "width"}
          <select value={width(p)} onChange={(e) => set({ w: Number(e.target.value) })} aria-label="Width" className="bg-pit border border-rim/60 rounded px-1 text-[12px] text-pale">
            {widthChoices(p.kind).filter((n) => n <= MAX_WIDTH).map((n) => <option key={n} value={n}>{n} bit{n === 1 ? "" : "s"}</option>)}
          </select>
        </label>
      )}
      {p.kind === "const" && (
        <label className="flex items-center gap-2 text-dim">value
          <input type="number" min={0} max={2 ** width(p) - 1} value={constValue(p)} aria-label="Constant value"
            onChange={(e) => set({ value: Math.max(0, Math.min(2 ** width(p) - 1, Number(e.target.value) || 0)) }, `value:${p.id}`)}
            className="w-24 bg-pit border border-rim/60 rounded px-2 py-0.5 text-[12px] text-pale" />
        </label>
      )}
      {p.kind === "hexin" && <div className="text-dim">Click its display to count up, shift-click to count down.</div>}
      {p.kind === "rom" && <RomEditor p={p} onChange={(data) => set({ data }, `rom:${p.id}`)} />}
      {p.kind === "ram" && <div className="text-dim">Reads at <span className="text-pale">addr</span> all the time; on a rising <span className="text-pale">clk</span> with <span className="text-pale">we</span> = 1 it stores <span className="text-pale">d</span>. Starts all 0, and &quot;Power up again&quot; clears it.</div>}
      {p.kind === "shift" && <div className="text-dim"><span className="text-pale">si</span> enters and <span className="text-pale">so</span> leaves: si to so is serial in, serial out; si to q, serial in, parallel out; <span className="text-pale">load</span> + d to so, parallel in, serial out. <span className="text-pale">dir</span> = 0 shifts towards bit 0, 1 away from it.</div>}
      {p.kind === "alu" && <div className="text-dim">op: {ALU_OPS.map((o, i) => `${i} ${o}`).join(", ")}. slt is signed; cout is for add and sub.</div>}
      {p.kind === "encoder" && <div className="text-dim">One input set gives its number on y; with several set, their numbers OR together. Use a priority encoder if that can happen.</div>}
      {p.kind === "priority" && <div className="text-dim">The highest input set wins; valid = 1 if any is set.</div>}
      {p.kind === "bcd7" && <div className="text-dim">Wire a..g to a 7-segment display. 10 to 15 stay blank.</div>}
      {p.kind === "keypad" && <div className="text-dim">While a key is held, code is its value (A-D are 10-13, * 14, # 15) and pressed is 1. In Verilog it is one port, {"{pressed, code}"}.</div>}
      {p.kind === "probe" && <div className="text-dim">Shows a wire&apos;s value and records it in the logic analyzer. It is not a port and adds nothing to the Verilog.</div>}
      {p.kind === "tri" && <div className="text-dim">With <span className="text-pale">en</span> = 1 it drives the bus with d. Wire tri-states into a Bus; only one should be enabled at a time.</div>}
      {p.kind === "bus" && <div className="text-dim">The value of whichever driver is enabled. With none enabled it reads 0 here, where a real bus would float.</div>}
      {p.kind === "block" && p.block && (
        <div className="space-y-1.5">
          <div className="text-dim">An instance of block <span className="text-info">{p.block}</span> (Verilog: <span className="text-pale">{p.block} u_{p.label}</span>).</div>
          <div className="text-dim">in: <span className="text-pale">{(p.ports?.inputs ?? []).map((x) => (x.width > 1 ? `${x.name}[${x.width}]` : x.name)).join(", ") || "none"}</span></div>
          <div className="text-dim">out: <span className="text-pale">{(p.ports?.outputs ?? []).map((x) => (x.width > 1 ? `${x.name}[${x.width}]` : x.name)).join(", ") || "none"}</span></div>
          <button onClick={() => onOpen(p.block!)} className="text-info hover:underline">Open {p.block} (or double-click it) →</button>
        </div>
      )}
      {resettable && (
        <label className="flex items-center gap-2 text-ghost">
          <input type="checkbox" checked={!!p.reset} onChange={(e) => set({ reset: e.target.checked })} /> asynchronous reset input
        </label>
      )}
      {(p.kind === "reg" || p.kind === "counter") && <div className="text-dim">An unconnected <span className="text-pale">en</span> reads 1: always enabled.</div>}
      {["led", "seg7", "hexout"].includes(p.kind) ? probe({ part: p.id, pin: "in" })
        : pins(p).outputs.length === 1 ? probe({ part: p.id, pin: pins(p).outputs[0] })
          : pins(p).outputs.map((o) => probe({ part: p.id, pin: o }, `Probe ${o}`))}
    </div>
  );
}
/**
 * The Timing panel: click an input to change it for real, and see what every probed signal did
 * on the way, with each gate taking its delay. Starts from the live circuit's state.
 */
export function TimingPanel({ c, lib, live, inputs, probes, drive }: {
  c: Circuit; lib: Library; live: NonNullable<Live>; inputs: Record<string, number>; probes: PinRef[]; drive: (label: string, v: number) => void;
}) {
  const [delays, setDelays] = useLocalStorage<Delays>("bitflow_studio_circuit_delays", DEFAULT_DELAYS);
  const [result, setResult] = useState<{ svg: string; changed: string; settled: number; hazards: Hazard[]; truncated: boolean; } | null>(null);
  const step = (p: Part) => {
    const w = portWidth(p), v = w === 1 ? (inputs[p.label] ?? 0) ^ 1 : ((inputs[p.label] ?? 0) + 1) % 2 ** w;
    const { net } = compile(c, lib);
    const ds = new DelaySim(net, { ...DEFAULT_DELAYS, ...delays }, (b) => live.sim.net(b));
    const t = ds.run(p.label, toBits(v, w));
    const signals = probes.map((r) => {
      const part = c.parts.find((x) => x.id === r.part)!;
      const isPort = ["led", "seg7", "hexout"].includes(part.kind);
      return { name: probeInfo(c, r).name, bits: isPort ? net.ports[part.label]?.bits ?? [] : live.bitsOf(r) ?? [] };
    }).filter((s) => s.bits.length);
    const parsed = transientToParsed(t, signals, (b) => ds.value(b));
    setResult({
      svg: signals.length ? waveformSvg(parsed, {}, { width: 900, theme: "dark", maxSignals: 24 }).svg : "", changed: `${p.label} → ${w === 1 ? v : hex(v, w)}`,
      settled: t.settled, hazards: findHazards(t, net), truncated: t.truncated
    });
    drive(p.label, v);
  };
  const field = "w-14 bg-pit border border-rim/60 rounded px-1 py-0.5 text-[12px] text-pale";
  const say = (h: Hazard) => {
    const part = c.parts.find((x) => x.label === h.port);
    const name = part && portWidth(part) === 1 ? h.port : `${h.port}[${h.bit}]`;
    return h.kind === "dynamic" ? `${name} changed ${h.edges} times on its way to the new value: a dynamic hazard.`
      : `${name} should have stayed ${h.kind === "static-1" ? 1 : 0}, but changed ${h.edges} times: a ${h.kind} hazard.`;
  };
  return (
    <div className="rounded-xl border border-info/30 bg-info/5 p-3 space-y-3 font-mono text-[11px]">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-pale">Gate delays</span>
        {(Object.keys(DEFAULT_DELAYS) as (keyof Delays)[]).map((k) => (
          <label key={k} className="flex items-center gap-1 text-dim">{k === "ff" ? "clk→q" : k.toUpperCase()}
            <input type="number" min={0} step={0.5} value={delays[k] ?? DEFAULT_DELAYS[k]} aria-label={`${k} delay`} className={field}
              onChange={(e) => setDelays({ ...delays, [k]: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
        ))}
        <span className="text-dim">in any unit. NAND counts as AND, NOR as OR, XNOR as XOR.</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-pale">Change an input:</span>
        {inputParts(c).filter((p) => p.kind !== "keypad").map((p) => (
          <button key={p.id} data-step={p.label} onClick={() => step(p)} className="px-2 py-0.5 rounded border border-phosphor/40 text-phosphor hover:bg-phosphor/10">
            {p.label} = {portWidth(p) === 1 ? inputs[p.label] ?? 0 : hex(inputs[p.label] ?? 0, portWidth(p))}
          </button>
        ))}
        <span className="text-dim">Probe any gate from the side panel to add it here.</span>
      </div>
      {result && (
        <div className="space-y-2">
          <div className="text-ghost">{result.changed}: everything settled after {result.settled} unit{result.settled === 1 ? "" : "s"}.{result.truncated ? " It never settled: the circuit keeps oscillating." : ""}</div>
          {result.hazards.length > 0
            ? <ul className="space-y-0.5 text-warn">{result.hazards.map((h) => <li key={`${h.port}${h.bit}`}>⚠ {say(h)}</li>)}</ul>
            : <div className="text-phosphor/80">✓ No output glitched on this change.</div>}
          {result.svg && <div className="overflow-x-auto rounded-lg border border-rim/60 bg-void/60 [&>svg]:w-full [&>svg]:h-auto [&>svg]:min-w-[640px]" dangerouslySetInnerHTML={{ __html: result.svg }} />}
        </div>
      )}
    </div>
  );
}
/** A ROM's words as hex, first address first. */

export function RomEditor({ p, onChange }: { p: Part; onChange: (data: number[]) => void; }) {
  const depth = 2 ** selBits(p), digits = Math.ceil(width(p) / 4);
  const format = () => Array.from({ length: depth }, (_, a) => romWord(p, a).toString(16).toUpperCase().padStart(digits, "0")).join(" ");
  const [draft, setDraft] = useState<string | null>(null); // what is being typed; undo and resizes show the real contents
  const words = (draft ?? "").trim().split(/[\s,]+/).filter(Boolean);
  const bad = words.find((x) => !/^[0-9a-fA-F]+$/.test(x));
  const change = (s: string) => {
    setDraft(s);
    const next = s.trim().split(/[\s,]+/).filter(Boolean);
    if (next.every((x) => /^[0-9a-fA-F]+$/.test(x))) onChange(next.slice(0, depth).map((x) => parseInt(x, 16) % 2 ** width(p)));
  };
  return (
    <label className="block space-y-1"><span className="text-dim">Contents in hex, address 0 first (missing words read 0)</span>
      <textarea value={draft ?? format()} onChange={(e) => change(e.target.value)} onBlur={() => setDraft(null)} rows={4} spellCheck={false} aria-label="ROM contents"
        className="w-full bg-pit border border-rim/60 rounded px-2 py-1 text-[12px] text-pale" />
      {bad && <span className="text-danger">&quot;{bad}&quot; isn&apos;t hex.</span>}
    </label>
  );
}
/** A combinational circuit's K-map, with the row the switches are on; can rebuild the circuit from the minimal form. */
export function CircuitKmap({ t, row, current, module, onBuild }: { t: TruthTable; row: number; current: number; module: string; onBuild?: (c: Circuit) => void; }) {
  const [sel, setSel] = useState(0);
  const [form, setForm] = useState<"sop" | "pos">("sop");
  const o = Math.min(sel, t.outputs.length - 1), out = t.outputs[o], n = t.inputs.length;
  const sop = useMemo(() => minimizeSop(n, out.cells), [n, out.cells]);
  const pos = useMemo(() => minimizePos(n, out.cells), [n, out.cells]);
  const forms = Object.keys(FORM_LABELS) as CircuitForm[];
  const builds = useMemo(() => forms.map((f) => circuitFromTable(t, f, module)), [t, module]); // eslint-disable-line react-hooks/exhaustive-deps
  const chip = (on: boolean) => `px-2 py-0.5 rounded border ${on ? "border-info/60 text-info bg-info/10" : "border-rim/60 text-ghost"}`;
  return (
    <div className="rounded-xl border border-info/30 bg-info/5 p-3 space-y-3 font-mono text-[11px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-pale">K-map of this circuit</span>
        {t.outputs.length > 1 && t.outputs.map((x, i) => <button key={x.name} className={chip(i === o)} onClick={() => setSel(i)}>{x.name}</button>)}
        <span className="ml-auto text-dim">Group</span>
        <button className={chip(form === "sop")} onClick={() => setForm("sop")}>1s (SOP)</button>
        <button className={chip(form === "pos")} onClick={() => setForm("pos")}>0s (POS)</button>
      </div>
      {n >= 2 ? <KmapStudy names={t.inputs} cells={out.cells} terms={form === "sop" ? sop : pos} form={form} mark={row} title={out.name} />
        : <p className="text-dim">A K-map needs at least two inputs.</p>}
      <div className="space-y-0.5">
        <div className="text-[13px] text-bright break-words">{out.name} = {form === "sop" ? sopText(sop, t.inputs, "math") : posText(pos, t.inputs, "math")}</div>
        <div className="text-dim break-words">NAND only: {invertingText(sop, t.inputs, "nand")} · NOR only: {invertingText(pos, t.inputs, "nor")}</div>
      </div>
      <QmWorking names={t.inputs} cells={out.cells} form={form} />
      {onBuild && <div className="flex flex-wrap items-center gap-2">
        <span className="text-ghost">Rebuild from the minimal form ({current} gate{current === 1 ? "" : "s"} now):</span>
        {forms.map((f, i) => (
          <button key={f} onClick={() => onBuild(builds[i])} className="px-2 py-0.5 rounded border border-phosphor/40 text-phosphor hover:bg-phosphor/10">
            {FORM_LABELS[f]} · {gateCount(builds[i])}
          </button>
        ))}
        <span className="text-dim">Ctrl+Z undoes it.</span>
      </div>}
    </div>
  );
}
export const IMPORT_EXAMPLE = `module full_adder (
    input  wire a, b, cin,
    output wire sum, cout
);
    assign sum  = a ^ b ^ cin;
    assign cout = (a & b) | (cin & (a ^ b));
endmodule
`;
/** Paste Verilog, synthesize it in the browser (lib/synth/client.ts), and draw it. */
export function ImportPanel({ onCancel, onImport }: { onCancel: () => void; onImport: (c: Circuit, asBlock: boolean) => void; }) {
  const [src, setSrc] = useState(IMPORT_EXAMPLE);
  const [asBlock, setAsBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setError(null);
    try {
      const name = /\bmodule\s+([A-Za-z_]\w*)/.exec(src)?.[1] ?? "imported";
      const net = await synthesizeDesign("board", src, "verilog");
      if (!net?.ok) throw new Error(net?.error ?? "Synthesis failed.");
      const circuit = netlistToCircuit(net as BoardNetlist, name);
      if (typeof circuit === "string") throw new Error(circuit);
      onImport(circuit, asBlock);
    } catch (e) {
      setError((e as Error).message || "Synthesis failed.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-xl border border-info/30 bg-info/5 p-3 space-y-2 font-mono text-[11px]">
      <div className="text-ghost">
        Paste a Verilog module. It is synthesized to gates in your browser (the first run downloads the tools) and drawn as a circuit:
        up to {MAX_IMPORT_CELLS} gates; flip-flops must reset to 0. Ports named <span className="text-pale">clk</span> become clocks.
      </div>
      <textarea value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} rows={9} aria-label="Verilog to import"
        className="w-full bg-pit border border-rim/60 rounded px-2 py-1.5 text-[12px] text-pale" />
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={go} disabled={busy} className="px-3 py-1 rounded bg-info/20 border border-info/50 text-info hover:text-bright disabled:opacity-50">
          {busy ? "Synthesizing…" : "Import"}
        </button>
        <label className="flex items-center gap-1.5 text-ghost">
          <input type="checkbox" checked={asBlock} onChange={(e) => setAsBlock(e.target.checked)} /> as a block in this circuit (else replace it; Ctrl+Z undoes)
        </label>
        <button onClick={onCancel} className="text-dim hover:text-bright">cancel</button>
        {error && <span className="text-danger">{error}</span>}
      </div>
    </div>
  );
}
/** The logic analyzer: probed signals over the last steps, drawn by lib/waveform-svg.ts; VCD to download. */
export function Analyzer({ c, probes, steps, paused, live, onPause, onClear }: {
  c: Circuit; probes: PinRef[]; steps: number[][]; paused: boolean; live: boolean; onPause: () => void; onClear: () => void;
}) {
  const trace: Trace = { probes: probes.map((r) => probeInfo(c, r)), steps };
  const shown: Trace = { ...trace, steps: steps.slice(-TRACE_SHOWN) };
  const svg = live && probes.length && steps.length ? waveformSvg(traceToParsed(shown), {}, { width: 900, theme: "dark", maxSignals: 24 }).svg : "";
  const btn = "px-2 py-0.5 rounded border border-rim/60 text-ghost hover:text-bright disabled:opacity-40";
  return (
    <section className="space-y-2 font-mono text-[11px]">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-[15px] font-semibold mr-1">Logic analyzer</h2>
        <span className="text-dim">{Math.max(0, steps.length - 1)} step{steps.length === 2 ? "" : "s"} · {probes.length} probe{probes.length === 1 ? "" : "s"}</span>
        <button className={btn} onClick={onPause} disabled={!live}>{paused ? "Resume" : "Pause"}</button>
        <button className={btn} onClick={onClear} disabled={!live}>Clear</button>
        <button className={btn} disabled={!live || steps.length < 2}
          onClick={() => downloadBlob(`${c.module}_trace.vcd`, traceToVcd(trace, c.module), "text/plain")}>Download VCD</button>
        <span className="text-dim">Each input change or clock edge is one step. Probe any wire or part from the side panel.</span>
      </div>
      {svg
        ? <div className="overflow-x-auto rounded-lg border border-rim/60 bg-void/60 [&>svg]:w-full [&>svg]:h-auto [&>svg]:min-w-[640px]" dangerouslySetInnerHTML={{ __html: svg }} />
        : <p className="text-dim">{live ? "Nothing probed yet." : "Fix the errors above to run the circuit."}</p>}
    </section>
  );
}
export function Issues({ issues, onPick }: { issues: ReturnType<typeof validate>; onPick: (id: string) => void; }) {
  if (!issues.length) return <p className="font-mono text-[11px] text-phosphor/80">✓ No problems found.</p>;
  return (
    <ul className="space-y-1 font-mono text-[11px] max-h-60 overflow-auto">
      {issues.map((i, k) => (
        <li key={k}>
          <button onClick={() => i.at && onPick(i.at)} disabled={!i.at}
            className={`text-left ${i.level === "error" ? "text-danger" : "text-warn"} ${i.at ? "hover:underline" : ""}`}>
            {i.level === "error" ? "✗" : "!"} {i.msg}
          </button>
        </li>
      ))}
    </ul>
  );
}

