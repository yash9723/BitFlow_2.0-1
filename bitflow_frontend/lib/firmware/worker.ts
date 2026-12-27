/// <reference lib="webworker" />
/**
 * lib/firmware/worker.ts — the board of /firmware in real time, off the page's own thread. A CPU that can't keep up makes the board slower, never the page. A program that reaches for
 * memory that isn't there, or runs off its own end, is stopped and told where: a real chip would hang or reset.
 */
import { compile, type Sim } from "@/lib/core/compile";
import { CPU_ORDER, CPU_PORTS, NetlistCore, PartsCore, type Fault } from "@/lib/core/machine";
import type { BoardNetlist } from "@/lib/gate-sim";
import { Board, RAM, TICKS } from "./board";
import { imageOf, lineMap, movesStack, type Built } from "./image";

export type ToWorker = { t: "load"; built: Built } | { t: "cpu"; net: BoardNetlist | null } | { t: "run"; on: boolean } | { t: "step" } | { t: "reset" } | { t: "buttons"; held: number } | { t: "type"; bytes: number[] };
export type State = "running" | "paused" | "ended" | "crashed";
export type FromWorker =
  | { t: "frame"; leds: number[]; /** Every change of the LEDs since the last frame, and every byte sent: when, and what. */ edges: [number, number][]; bytes: [number, number][]; text: string; time: number; /** How much of real time it keeps up with. */ speed: number; interrupts: number; lost: number; state: State; line: number; why?: string }
  | { t: "fault"; fault: Fault; line: number }
  | { t: "refused"; why: string };

const post = (m: FromWorker) => self.postMessage(m), hex = (n: number) => `0x${(n >>> 0).toString(16).padStart(8, "0")}`;
let built: Built | null = null, line: (pc: number) => number = () => 0, sim: Sim | null = null, board: Board | null = null, state: State = "paused", why: string | undefined, told = false, last = 0, speed = 1, held = 0, ownStacks = false, bytes: [number, number][] = [];

function restart() { if (!built) return; board = new Board(imageOf(built), sim ? new NetlistCore(sim) : new PartsCore()); board.buttons = held; board.shown = []; bytes = []; told = false; why = undefined; last = performance.now(); }
function crash(text: string) { state = "crashed"; why = text; }
/** Up to `most` ticks, within `ms`. How many ran. */
function go(most: number, ms: number): number {
  const b = board!, end = built!.size[0], t0 = performance.now(), from = b.time;
  while (b.time - from < most && state === "running") {
    for (let i = 0; i < 200 && b.time - from < most; i++) {
      const pc = b.core.pc, n = b.interrupts, had = b.sent.length; b.step(); if (b.sent.length > had) bytes.push([b.time, b.sent[had]]);
      if (b.stray) { const l = line(b.stray.pc); crash(`${l ? `Line ${l}` : "The program"} ${b.stray.store ? "wrote to" : "read from"} ${hex(b.stray.addr)}, where there's no memory. Usually that's a pointer that was never set, or an index that's too big.`); break; }
      if (b.core.pc >= end) { crash("The program ran off its own end. Usually that's a function pointer that was never set, or a stack that was overwritten."); break; }
      if (b.core.pc === pc && b.interrupts === n && b.idle) { state = "ended"; break; }
    }
    if (state === "running" && !ownStacks && b.core.reg(2) && (b.core.reg(2) >>> 0) < RAM + built!.size[2]) crash("The stack grew into your variables. It has what's left of the 8,192 bytes of memory: look for a function that calls itself without end, or a big array inside a function.");
    if (performance.now() - t0 > ms) break;
  }
  return b.time - from;
}
function frame() {
  // Running, an LED is as bright as the share of the time it's lit; on a board that stands still it's on or off.
  const b = board!, glow = b.glow(), leds = state === "running" ? glow : glow.map((_, i) => (b.leds >> i) & 1); post({ t: "frame", leds, edges: b.shown?.splice(0) ?? [], bytes: bytes.splice(0), text: String.fromCharCode(...b.sent.splice(0)), time: b.time, speed, interrupts: b.interrupts, lost: b.lost, state, line: line(b.core.pc), why });
  const f = b.core.fault; if (f && !told) { told = true; post({ t: "fault", fault: f, line: line(f.pc) }); }
}
function tick() {
  setTimeout(tick, 16); if (state !== "running" || !board) return; const now = performance.now(), gap = Math.min(120, now - last), want = (gap * TICKS) / 1000; last = now;
  const did = go(want, 14); if (state === "running") speed += (Math.min(1, did / want) - speed) * 0.08; frame();
}
tick();

self.onmessage = ({ data: m }: MessageEvent<ToWorker>) => {
  if (m.t === "load") { built = m.built; line = lineMap(built); ownStacks = movesStack(imageOf(built).code); restart(); state = "running"; speed = 1; }
  else if (m.t === "cpu") {
    try { if (m.net) { const missing = CPU_PORTS.filter((p) => !(p in m.net!.ports)); if (missing.length) throw new Error(`It has no port called ${missing.join(" or ")}.`); sim = compile(m.net, CPU_ORDER); } else sim = null; }
    catch (e) { sim = null; post({ t: "refused", why: e instanceof Error ? e.message : String(e) }); }
    restart(); if (built) { state = "running"; speed = 1; }
  }
  else if (m.t === "run") { if (state === "ended" || state === "crashed") return; state = m.on ? "running" : "paused"; last = performance.now(); if (board) frame(); }
  else if (m.t === "step") {      // on to another line of main.c, or as far as a second goes
    if (!board || state !== "paused") return; const from = line(board.core.pc), t0 = board.time; state = "running"; do go(1, 5); while (state === "running" && board.time - t0 < TICKS && (!line(board.core.pc) || line(board.core.pc) === from)); if (state === "running") state = "paused"; frame();
  }
  else if (m.t === "reset") { restart(); if (built) { state = "running"; speed = 1; frame(); } }
  else if (m.t === "buttons") { held = m.held; board?.happen({ button: held }); }
  else if (m.t === "type") board?.type(m.bytes);
};
