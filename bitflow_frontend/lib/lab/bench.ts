/**
 * lib/lab/bench.ts — a bench of your own (/lab/bench): the Verilog, the clock, the parts beside the board and how each pin is
 * wired. Saved as a Project and shared as a SharedDesign of kind "bench", with its JSON as the design code. Pure; the server
 * checks what's saved with parseBench. Self-check: scripts/lab-bench.check.ts.
 */
import { CLOCK } from "../board-io";
import { resolve, type PartSetup, type Ref, type Trigger } from "./engine";
import { REACH, findSpot, isModule, type ModuleKind, type Placed } from "./layout";
import { PARTS, PART_KINDS, autoWire, type PartKind } from "./parts";
import { MODES, screenHz } from "./parts/screen";
import { topModule } from "./run";

export interface BenchPart extends Placed { kind: ModuleKind; pins: Record<string, Ref> }
export interface Bench { name: string; code: string; hz: number; parts: BenchPart[]; probes: Ref[]; trigger: Trigger | null }
export type Ports = Record<string, { direction: string; bits: unknown[] }>;

export const MAX_PARTS = 12, MAX_PROBES = 8, MAX_CODE = 64 * 1024;
/** Clocks to choose from, and what each is good for. */
export const CLOCKS: { hz: number; label: string; use: string }[] = [
  { hz: 1000, label: "1 kHz", use: "lights, buttons and the display" }, { hz: 100_000, label: "100 kHz", use: "servo, matrix, simple sound" }, { hz: 1_000_000, label: "1 MHz", use: "good sound, the robot" },
  { hz: screenHz(MODES[1]), label: "1.572 MHz", use: "the screen at 160×120" }, { hz: screenHz(MODES[0]), label: "6.288 MHz", use: "the screen at 320×240" },
];
/** One each: they are slow to draw. */
export const ONLY_ONE: PartKind[] = ["screen", "robot"];
export const MODULE_KINDS = PART_KINDS.filter(isModule);
const ON_BOARD = PART_KINDS.filter((k) => !isModule(k));

const NAME = /^[A-Za-z][\w-]{0,31}$/, REF = /^[A-Za-z_]\w{0,63}(\[\d{1,4}(:\d{1,4})?\])?$/;
/** A bench from its JSON, or what's wrong with it. */
export function parseBench(json: string): Bench | string {
  let v: any;
  try { v = JSON.parse(json); } catch { return "This isn't a saved bench."; }
  if (!v || typeof v !== "object" || typeof v.code !== "string" || !Array.isArray(v.parts)) return "This isn't a saved bench.";
  if (v.code.length > MAX_CODE) return "The code must be under 64 KB.";
  if (!CLOCKS.some((c) => c.hz === v.hz)) return "This bench has an unknown clock.";
  if (v.parts.length > MAX_PARTS) return `A bench holds at most ${MAX_PARTS} parts.`;
  const parts: BenchPart[] = [];
  for (const p of v.parts) {
    if (!p || !NAME.test(p.id) || parts.some((q) => q.id === p.id) || ON_BOARD.includes(p.id) || !MODULE_KINDS.includes(p.kind)) return "This bench has a part BitFlow doesn't know.";
    if (![p.x, p.z].every((n) => typeof n === "number" && Math.abs(n) <= REACH)) return "A part of this bench is off the table.";
    if (ONLY_ONE.includes(p.kind) && parts.some((q) => q.kind === p.kind)) return `A bench has room for one ${PARTS[p.kind as PartKind].name.toLowerCase()}.`;
    const pins: Record<string, Ref> = {};
    for (const pin of PARTS[p.kind as PartKind].pins) { const ref = p.pins?.[pin.name]; if (ref === undefined || ref === "") continue; if (typeof ref !== "string" || !REF.test(ref)) return `The wire on ${pin.name} goes nowhere.`; pins[pin.name] = ref; }
    parts.push({ id: p.id, kind: p.kind, x: p.x, z: p.z, pins });
  }
  const probes: Ref[] = (Array.isArray(v.probes) ? v.probes : []).filter((r: unknown): r is string => typeof r === "string" && REF.test(r)).slice(0, MAX_PROBES);
  const t = v.trigger, trigger: Trigger | null = t && typeof t.ref === "string" && REF.test(t.ref) ? (["rise", "fall", "change"].includes(t.edge) ? { ref: t.ref, edge: t.edge } : Number.isInteger(t.value) && t.value >= 0 ? { ref: t.ref, value: t.value } : null) : null;
  return { name: typeof v.name === "string" && v.name.trim() ? v.name.trim().slice(0, 80) : "My bench", code: v.code, hz: v.hz, parts, probes, trigger };
}

/** The top module's ports read from the code, so wiring can keep up with typing; null when only a synthesizer can tell. */
export function portsOf(code: string): Ports | null {
  const src = code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, " "), top = topModule(src), at = top ? src.search(new RegExp(`\\bmodule\\s+${top}\\b`)) : -1;
  if (at < 0) return null;
  /** The text inside the brackets that open at i. */
  const inside = (i: number) => { let depth = 0; for (let k = i; k < src.length; k++) { if (src[k] === "(") depth++; else if (src[k] === ")" && --depth === 0) return src.slice(i + 1, k); } return null; };
  let i = src.indexOf(top!, at) + top!.length;
  const params = /^\s*#\s*/.exec(src.slice(i));
  if (params) { const p = inside(i + params[0].length); if (p === null) return null; i += params[0].length + p.length + 2; }
  i += /^\s*/.exec(src.slice(i))![0].length;
  const list = src[i] === "(" ? inside(i) : null;
  if (list === null) return null;
  const out: Ports = {};
  let direction = "", width = 1;
  for (const raw of list.split(",")) {
    const m = /^\s*(input|output|inout)?((?:\s*\b(?:wire|reg|logic|signed|unsigned)\b)*)\s*(?:\[\s*(\d+)\s*:\s*(\d+)\s*\])?\s*([A-Za-z_]\w*)\s*(?:=[\s\S]*)?$/.exec(raw);
    if (!m) return null;
    if (m[1]) { direction = m[1]; width = 1; }
    if (m[3] !== undefined) width = Math.abs(Number(m[3]) - Number(m[4])) + 1;
    if (!direction || width > 1024) return null;
    out[m[5]] = { direction, bits: Array(width).fill(0) };
  }
  return Object.keys(out).length ? out : null;
}

/** The parts on the board itself go by the ports' names; the rest are wired by hand. */
export const setupOf = (bench: Pick<Bench, "parts">, ports: Ports): PartSetup[] => [
  ...autoWire(ports, ON_BOARD),
  ...bench.parts.map((p) => ({ id: p.id, kind: p.kind, pins: Object.fromEntries(Object.entries(p.pins).filter(([pin, ref]) => { const r = resolve(ref, ports as any), dir = PARTS[p.kind].pins.find((x) => x.name === pin)?.dir; return r && (ports[r.port].direction === "input") === (dir === "out"); })) })),
];
/** Ports nothing on the board uses: these come out at the header. */
export function headerPorts(ports: Ports): string[] {
  const used = new Set(autoWire(ports, ON_BOARD).flatMap((p) => Object.values(p.pins)));
  return Object.keys(ports).filter((n) => !used.has(n) && !(CLOCK.test(n) && ports[n].direction === "input"));
}

export interface Problem { part: string | null; pin: string | null; level: "error" | "note"; text: string }
/** What's wrong with the wiring, in words: errors are wires that can't work, notes are things to know. */
export function wiringProblems(bench: Pick<Bench, "parts">, ports: Ports): Problem[] {
  const out: Problem[] = [], drivers: { by: string; part: string | null; pin: string | null; lo: number; hi: number; port: string }[] = [];
  const bits = (n: number) => `${n} bit${n === 1 ? "" : "s"}`;
  for (const p of autoWire(ports, ON_BOARD)) for (const [pin, port] of Object.entries(p.pins)) if (PARTS[p.kind].pins.find((x) => x.name === pin)!.dir === "out") drivers.push({ by: `the board's ${PARTS[p.kind].name.toLowerCase()}`, part: null, pin: null, lo: 0, hi: ports[port].bits.length - 1, port });
  for (const p of bench.parts) {
    const spec = PARTS[p.kind], many = bench.parts.filter((q) => q.kind === p.kind).length > 1, name = many ? `${spec.name} (${p.id})` : spec.name;
    for (const pin of spec.pins) {
      const ref = p.pins[pin.name], say = (level: Problem["level"], text: string) => out.push({ part: p.id, pin: pin.name, level, text });
      if (!ref) { if (!pin.optional) say("note", `${name}: ${pin.name} isn't wired. It wants ${pin.what}.`); continue; }
      const base = ref.replace(/\[.*/, ""), port = ports[base], r = resolve(ref, ports as any);
      if (!port) { say("error", `${name}: ${pin.name} is wired to ${base}, and your design has no port called ${base}.`); continue; }
      if (!r) { say("error", `${name}: ${pin.name} is wired to ${ref}, but ${base} only has ${bits(port.bits.length)}${port.bits.length > 1 ? ` (0 to ${port.bits.length - 1})` : ""}.`); continue; }
      if (CLOCK.test(base) && port.direction === "input") { say("error", `${name}: ${pin.name} is wired to ${base}, which the board's clock already drives.`); continue; }
      if (pin.dir === "in" && port.direction === "input") { say("error", `${name}: ${pin.name} listens, and so does ${base}: it's an input of your design. Make ${base} an output, or pick another port.`); continue; }
      if (pin.dir === "out" && port.direction !== "input") { say("error", `${name}: ${pin.name} and ${base} both drive this wire. The part sends ${pin.what}, so ${base} has to be an input.`); continue; }
      if (pin.dir === "out") drivers.push({ by: `${name}'s ${pin.name}`, part: p.id, pin: pin.name, lo: r.lo, hi: r.lo + r.width - 1, port: base });
      if (r.width > pin.width) say("note", `${name}: ${pin.name} has ${bits(pin.width)} and ${ref} has ${r.width}, so only the lowest ${pin.width === 1 ? "one counts" : `${pin.width} count`}.`);
    }
  }
  drivers.forEach((a, i) => { const b = drivers.slice(0, i).find((d) => d.port === a.port && d.lo <= a.hi && a.lo <= d.hi); if (b) out.push({ part: a.part, pin: a.pin, level: "error", text: `${a.by} and ${b.by} both drive ${a.port}. Two outputs on one wire fight each other: give one of them another port.`.replace(/^./, (c) => c.toUpperCase()) }); });
  const wired = new Set(bench.parts.flatMap((p) => Object.values(p.pins).map((r) => r.replace(/\[.*/, ""))));
  for (const n of headerPorts(ports)) if (ports[n].direction === "input" && !wired.has(n)) out.push({ part: null, pin: null, level: "note", text: `Nothing drives your design's input ${n}, so it stays 0.` });
  return out.sort((a, b) => Number(a.level === "note") - Number(b.level === "note"));
}

/** A new part, on a free spot near `at`, wired to ports of the right names. Null when there's no room. */
export function addPart(bench: Bench, kind: ModuleKind, ports: Ports, at?: { x: number; z: number }): BenchPart | null {
  if (bench.parts.length >= MAX_PARTS || (ONLY_ONE.includes(kind) && bench.parts.some((p) => p.kind === kind))) return null;
  const spot = findSpot(kind, bench.parts, at);
  if (!spot) return null;
  let id: string = kind; for (let n = 2; bench.parts.some((p) => p.id === id); n++) id = `${kind}${n}`;
  const taken = new Set(bench.parts.flatMap((p) => Object.values(p.pins)));
  const pins = Object.fromEntries(Object.entries(autoWire(ports, [kind])[0]?.pins ?? {}).filter(([, port]) => !taken.has(port)));
  return { id, kind, ...spot, pins };
}
