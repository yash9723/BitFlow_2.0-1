/// <reference lib="webworker" />
/**
 * lib/core/worker.ts — runs the computer of /core (lib/core/machine.ts) off the page's own thread, so that a CPU gone
 * wrong can't freeze anything. Fed by components/core/CoreLab.tsx.
 *
 * A frame is over when the program says so, or after BUDGET_MS: a slow CPU then carries on with the same frame next time.
 */
import { breakGate, compile, type Sim } from "@/lib/core/compile";
import { CPU_ORDER, CPU_PORTS, Machine, NetlistCore, PARTS, PartsCore, type Fault, type PartName } from "@/lib/core/machine";
import { FPS, PROGRAMS, type Program } from "@/lib/core/programs";
import { assemble, type Assembled } from "@/lib/riscv/asm";
import { disasm } from "@/lib/riscv/iss";
import type { BoardNetlist } from "@/lib/gate-sim";

export type Hardware = PartName | "cpu";
export type ToWorker =
  | { t: "program"; id: string }
  | { t: "nets"; nets: Partial<Record<Hardware, BoardNetlist>> }
  /** Which hardware to run on: any of the four parts, or the whole CPU on its own. */
  | { t: "use"; hardware: Hardware[] }
  | { t: "break"; part: Hardware | null }
  | { t: "keys"; held: number }
  | { t: "run"; on: boolean }
  | { t: "step" }
  | { t: "restart" };
export interface Inside { pc: number; line: number; text: string; regs: number[]; steps: number; touched: number }
export type FromWorker =
  | { t: "frame"; screen: Uint8Array; score: number; fps: number; hz: number; need: number; busy: Record<Hardware, number>; auto: boolean; slow: boolean }
  | { t: "inside"; at: Inside }
  | { t: "fault"; fault: Fault; text: string; line: number }
  | { t: "refused"; part: Hardware; why: string };

const BUDGET_MS = 42;
const post = (m: FromWorker, move: Transferable[] = []) => self.postMessage(m, move);

let program: Program = PROGRAMS[0], code: Assembled = assemble(program.src), labels: Record<number, string> = {};
let machine: Machine;
const nets: Partial<Record<Hardware, BoardNetlist>> = {}, sims = new Map<string, Sim>();
let using: Hardware[] = [], broken: { part: Hardware; gate: number; value: 0 | 1 } | null = null;
let held = 0, touchedByHand = false, running = true, told = false;
let hz = 0, recent = { steps: 0, frames: 0, since: 0, fps: FPS, need: 0 };
const TEST = assemble(PROGRAMS.find((p) => p.id === "life")!.src).words;
const kinds = new Uint32Array(32);          // instructions run since the last picture, by opcode

function sim(part: Hardware): Sim {
  const flaw = broken?.part === part ? broken : null, key = flaw ? `${part}:${flaw.gate}:${flaw.value}` : part;
  let s = sims.get(key);
  if (!s) {
    const net = nets[part]!, want = part === "cpu" ? CPU_PORTS : PARTS.find((p) => p.name === part)!.ports;
    const missing = want.filter((p) => !(p in net.ports));
    if (missing.length) throw new Error(`It has no port called ${missing.join(" or ")}.`);
    s = compile(flaw ? breakGate(net, flaw.gate, flaw.value) : net, part === "cpu" ? CPU_ORDER : []);
    sims.set(key, s);
  }
  return s;
}

function build() {
  const parts: Partial<Record<PartName, Sim>> = {};
  let whole: Sim | null = null;
  for (const h of using) {
    try { if (h === "cpu") whole = sim(h); else parts[h] = sim(h); }
    catch (err) { using = using.filter((x) => x !== h); post({ t: "refused", part: h, why: err instanceof Error ? err.message : String(err) }); }
  }
  const core = whole ? new NetlistCore(whole) : new PartsCore(parts);
  if (using.join() !== timed) { timed = using.join(); hz = speed(new Machine(TEST, core)); }
  machine = new Machine(code.words, core, Date.now() | 1);
  told = false;
  recent = { steps: 0, frames: 0, since: performance.now() + 1000, fps: FPS, need: 0 };      // the first second sets things up: it isn't typical
}

/**
 * Instructions a second this CPU manages flat out, from the Game of Life. The browser takes a moment to optimise a new
 * netlist's code, so this goes on until it stops getting faster (at most 1.5 s); the game then starts at full speed.
 */
let timed = "?";
function speed(m: Machine): number {
  let best = 0, flat = 0;
  for (const t0 = performance.now(); flat < 8 && performance.now() - t0 < 1500;) {
    const t = performance.now(), from = m.steps;
    do { m.run(100); if (m.waiting) m.nextFrame(); } while (performance.now() - t < 40);
    const rate = (m.steps - from) / ((performance.now() - t) / 1000);
    flat = rate > best * 1.05 ? 0 : flat + 1;
    best = Math.max(best, rate);
  }
  return best;
}

const where = (pc: number, word: number) => ({ text: disasm(word, pc, labels), line: code.lines[pc >>> 2] ?? 0 });
function step() {
  machine.step();
  kinds[(machine.core.last.word >>> 2) & 31]++;
  const f = machine.core.fault;
  if (f && !told) { told = true; post({ t: "fault", fault: f, ...where(f.pc, f.word) }); }
}

/** How much each part worked in this frame, 0 to 1, for the glow on the die: from the kinds of instruction that ran. */
function busy(): Record<Hardware, number> {
  const n = (op: number) => kinds[op >>> 2], all = Math.max(1, kinds.reduce((a, b) => a + b, 0));
  const alu = n(0x33) + n(0x13) + n(0x03) + n(0x23), out = {
    alu: alu / all, regfile: (all - n(0x6f) - n(0x37)) / all, immgen: (all - n(0x33)) / all, branch: n(0x63) / all, cpu: 1,
  };
  kinds.fill(0);
  return out;
}

function show() {
  const picture = machine.screen.slice();
  post({
    t: "frame", screen: picture, score: machine.score, fps: recent.fps, hz, need: recent.need, busy: busy(),
    auto: !touchedByHand && !!program.autopilot, slow: using.some((h) => sim(h).slow),
  }, [picture.buffer]);
}
function inside() {
  const pc = machine.core.pc, last = machine.core.last;
  post({ t: "inside", at: { pc, ...where(pc, machine.fetch(pc)), regs: Array.from({ length: 32 }, (_, r) => machine.core.reg(r)), steps: machine.steps, touched: last.wbEn ? last.wbRd : 0 } });
}

function frame() {
  const t0 = performance.now();
  if (running) {
    if (machine.waiting) machine.nextFrame();
    machine.buttons = touchedByHand || !program.autopilot ? held : program.autopilot(machine.screen);
    const from = machine.steps, t1 = performance.now();
    try {
      while (!machine.waiting && performance.now() - t0 < BUDGET_MS) for (let i = 0; i < 200 && !machine.waiting; i++) step();
    } catch (err) {                          // a design that can't settle: back to software
      using.forEach((part) => post({ t: "refused", part, why: err instanceof Error ? err.message : String(err) }));
      using = []; broken = null;
      build();
    }
    const ran = machine.steps - from, ms = performance.now() - t1;
    if (ran >= 500 && ms > 1) hz = Math.max(hz, (ran / ms) * 1000);      // a busy frame says more than the test did
    recent.steps += ran;
    if (machine.waiting) recent.frames++;
    if (t0 < recent.since) recent.steps = recent.frames = 0;
    else if (t0 - recent.since > 1000) {
      const s = (t0 - recent.since) / 1000;
      recent = { steps: 0, frames: 0, since: t0, fps: recent.frames / s, need: recent.steps / s };
    }
    show();
  }
  setTimeout(frame, Math.max(0, 1000 / FPS - (performance.now() - t0)));
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  switch (m.t) {
    case "program":
      program = PROGRAMS.find((p) => p.id === m.id) ?? PROGRAMS[0];
      code = assemble(program.src);
      labels = Object.fromEntries(Object.entries(code.labels).map(([name, at]) => [at, name]));
      held = 0; touchedByHand = false;
      build();
      break;
    case "nets": Object.assign(nets, m.nets); Object.keys(m.nets).forEach((k) => sims.delete(k)); break;
    case "use": using = m.hardware.filter((h) => nets[h]); broken = null; build(); break;
    case "break": {
      const gates = m.part ? nets[m.part]?.cells.length ?? 0 : 0;
      broken = m.part && gates ? { part: m.part, gate: Math.floor(Math.random() * gates), value: Math.random() < 0.5 ? 0 : 1 } : null;
      build();
      break;
    }
    case "keys": held = m.held; if (m.held) touchedByHand = true; break;
    case "run": running = m.on; if (!running) inside(); break;
    case "step": if (machine.waiting) machine.nextFrame(); step(); show(); inside(); break;
    case "restart": machine.reset(); told = false; break;
  }
  if (!running && m.t !== "step" && m.t !== "run" && m.t !== "keys") { show(); inside(); }
};

labels = Object.fromEntries(Object.entries(code.labels).map(([name, at]) => [at, name]));
build();
frame();
