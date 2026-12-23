/**
 * lib/lab/engine.ts — runs a design with the parts wired to it, on lib/core/compile.ts (fast) with lib/gate-sim.ts behind it
 * for designs that can't be compiled. Pure: the lab's worker (lib/lab/worker.ts) and the graders both use it.
 *
 *   BoardSim   one design: set and get ports as numbers, tick() for a clock cycle
 *   LabEngine  a BoardSim plus parts (lib/lab/parts), wired pin by pin: run(n), views(), send(part, message)
 *   Recorder   a logic analyser on any ports: a ring of the latest cycles, with a trigger
 *
 * Self-check: scripts/lab-engine.check.ts (every lesson, against GateSim).
 */
import { compile, type Sim } from "../core/compile";
import type { BoardNetlist } from "../gate-sim";
import { CLOCK } from "../board-io";
import type { Trace } from "../studio/circuit-analysis";
import { PARTS, type Part, type PartKind } from "./parts";

export class BoardSim {
  readonly ports: BoardNetlist["ports"];
  /** The clock port's name, or null for a design without one. */
  readonly clock: string | null;
  readonly gates: number;
  readonly ffs: number;
  /** Runs on GateSim: right, but far slower. */
  readonly slow: boolean;
  private sim: Sim;
  private driven: Record<string, number> = {};
  private stale = true;

  /** Throws on an unsupported cell or a combinational loop. */
  constructor(net: BoardNetlist) {
    this.ports = net.ports;
    this.clock = Object.keys(net.ports).find((n) => CLOCK.test(n) && net.ports[n].direction === "input") ?? null;
    this.sim = compile(net, [], this.clock ?? "clk");
    this.gates = this.sim.gates; this.ffs = this.sim.ffs; this.slow = this.sim.slow;
    this.settle();
  }
  set(name: string, value: number) {
    if ((this.driven[name] ?? 0) === value) return;
    this.driven[name] = value;
    this.sim.set[name]?.(value);
    this.stale = true;
  }
  get(name: string): number {
    if (this.stale) this.settle();
    return this.sim.get[name]?.() ?? 0;
  }
  /** Reads a port with nothing in between, for the inner loop; call settle() or tick() first. */
  reader(name: string): () => number { return this.sim.get[name] ?? (() => 0); }
  settle() { this.sim.settle(0); this.stale = false; }
  /** One clock cycle: the inputs as they are, a rising edge, and everything that follows from it. */
  tick() {
    if (this.stale) this.settle();
    this.sim.clock();
    this.sim.settle(0);
  }
}

/** Where a pin of a part goes: a port ("led"), one of its bits ("led[2]") or some of them ("led[5:2]"). */
export type Ref = string;
export interface PartSetup { id: string; kind: PartKind; pins: Record<string, Ref>; opts?: Record<string, number> }

const REF = /^([A-Za-z_]\w*)(?:\[(\d+)(?::(\d+))?\])?$/;
/** A reference as port, lowest bit and width, or null if the design has no such pins. */
export function resolve(ref: Ref, ports: BoardNetlist["ports"]): { port: string; lo: number; width: number } | null {
  const m = REF.exec(ref), p = m && ports[m[1]];
  if (!m || !p) return null;
  if (m[2] === undefined) return { port: m[1], lo: 0, width: Math.min(32, p.bits.length) };
  const a = Number(m[2]), b = m[3] === undefined ? a : Number(m[3]), lo = Math.min(a, b), hi = Math.max(a, b);
  return hi < p.bits.length && hi < 32 ? { port: m[1], lo, width: hi - lo + 1 } : null;
}
const mask = (width: number) => (width >= 32 ? 0xffffffff : 2 ** width - 1);

export class LabEngine {
  readonly sim: BoardSim;
  cycles = 0;
  recorder: Recorder | null = null;
  private parts = new Map<string, Part>();
  private before: (() => void)[] = [];
  private after: (() => void)[] = [];
  private lights: (() => void)[] = [];
  /** Lights are looked at every `stride` cycles: an eye can't tell, and a fast design isn't slowed down by its LEDs. */
  private stride: number;
  private phase = 0;
  private looks = 0;
  private watching: Watch | null = null;
  /** Watched wires are looked at about 12,000 times a second at most: 200 looks for every picture. */
  private every = 1;
  private skipped = 0;

  constructor(net: BoardNetlist, readonly hz: number, setup: PartSetup[]) {
    this.sim = new BoardSim(net);
    this.stride = Math.max(1, Math.floor(hz / 100_000)) | 1;   // odd, so it can't keep time with a counter's bits
    const { sim } = this, inputs: Record<string, number> = {};
    for (const s of setup) {
      const spec = PARTS[s.kind], at = (pin: string) => (s.pins[pin] ? resolve(s.pins[pin], sim.ports) : null);
      const part = spec.make({
        hz, opts: s.opts ?? {},
        width: (pin) => at(pin)?.width ?? 0,
        read: (pin) => {
          const r = at(pin);
          if (!r) return null;
          const get = sim.reader(r.port), m = mask(r.width);
          return r.lo === 0 && r.width === sim.ports[r.port].bits.length ? get : () => (get() >>> r.lo) & m;
        },
        drive: (pin) => {
          const r = at(pin);
          if (!r || sim.ports[r.port].direction !== "input") return null;
          const m = (mask(r.width) << r.lo) >>> 0;
          return (v) => sim.set(r.port, (inputs[r.port] = (((inputs[r.port] ?? 0) & ~m) | ((v << r.lo) & m)) >>> 0));
        },
      });
      this.parts.set(s.id, part);
      if (part.before) this.before.push(part.before);
      if (part.after) (spec.light ? this.lights : this.after).push(part.after);
    }
    this.look();
  }

  /** What the lights show now, for a design without a clock (or one that is paused). */
  look() {
    for (const f of this.before) f();
    this.sim.settle();
    for (const f of this.lights) f();
    if (!this.sim.clock) for (const f of this.after) f();
    this.watching?.look();
    this.looks++;
  }

  run(n: number) {
    const { sim, before, after, lights, stride } = this, rec = this.recorder;
    if (!sim.clock) { this.look(); rec?.cycle(); return; }
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < before.length; k++) before[k]();
      sim.tick();
      for (let k = 0; k < after.length; k++) after[k]();
      if (++this.phase >= stride) { this.phase = 0; this.looks++; for (let k = 0; k < lights.length; k++) lights[k](); if (this.watching && ++this.skipped >= this.every) { this.skipped = 0; this.watching.look(); } }
      if (rec) rec.cycle();
    }
    this.cycles += n;
  }

  /** What every part shows since the last call. */
  views(): Record<string, unknown> {
    const looks = Math.max(1, this.looks);
    this.looks = 0;
    return Object.fromEntries([...this.parts].map(([id, p]) => [id, p.view(looks)]));
  }
  /** Keep an eye on every bit of these outputs, for the chip view; none: stop. */
  watch(ports: string[]) {
    this.every = Math.max(1, Math.floor(this.hz / this.stride / 12_000)) | 1;   // odd, like stride
    this.watching = ports.length ? new Watch(ports.map((p) => this.sim.reader(p)), ports.length * 32) : null;
  }
  /** How each watched bit has been since the last call. */
  watched() { return this.watching?.take() ?? null; }
  send(id: string, message: unknown) { this.parts.get(id)?.send?.(message); if (!this.sim.clock) this.look(); }
  record(refs: Ref[], depth: number, trigger: Trigger | null) { this.recorder = refs.length ? new Recorder(this.sim, refs, depth, trigger) : null; }
}

/** Many wires at once: how much of the time each was 1, and whether it moved. Only a wire that changes costs anything. */
class Watch {
  private last: Uint32Array; private high: Float64Array; private since: Float64Array; private moved: Uint8Array;
  private now = 0;
  constructor(private reads: (() => number)[], n: number) { this.last = new Uint32Array(reads.length); this.high = new Float64Array(n); this.since = new Float64Array(n); this.moved = new Uint8Array(n); }
  look() {
    const { reads, last, high, since, moved } = this, now = ++this.now;
    for (let k = 0; k < reads.length; k++) {
      const v = reads[k]() >>> 0; let d = (v ^ last[k]) >>> 0;
      if (!d) continue;
      last[k] = v;
      while (d) { const b = 31 - Math.clz32(d), i = k * 32 + b; d = (d & ~(1 << b)) >>> 0; if ((v >>> b) & 1) since[i] = now; else high[i] += now - since[i]; if (moved[i] < 255) moved[i]++; }
    }
  }
  /** level: 0 to 255, the share of looks it was 1 (its value, if it stood still). moved: how often it changed, up to 255. */
  take() {
    const { last, high, since, now } = this, n = high.length, level = new Uint8Array(n), moved = this.moved.slice();
    for (let i = 0; i < n; i++) { const on = (last[i >> 5] >>> (i & 31)) & 1; level[i] = moved[i] ? Math.round(255 * Math.min(1, (high[i] + (on ? now - since[i] + 1 : 0)) / Math.max(1, now))) : on * 255; }
    high.fill(0); this.moved.fill(0); since.fill(0); this.now = 0;
    return { level, moved };
  }
}

/** When to stop recording: `ref` starts to equal `value`, or changes in the way `edge` says. */
export type Trigger = { ref: Ref; edge: "rise" | "fall" | "change" } | { ref: Ref; value: number };

/** The last `depth` cycles of some pins. With a trigger it keeps a quarter of them from before the event and then stops. */
export class Recorder {
  readonly probes: { name: string; width: number }[] = [];
  state: "running" | "waiting" | "triggered" | "done";
  /** Cycles recorded in all, and the one the trigger fired on. */
  count = 0;
  at = -1;
  private rows: Uint32Array[] = [];
  private reads: (() => number)[] = [];
  private left = 0;
  private fires: (() => boolean) | null = null;

  constructor(sim: BoardSim, refs: Ref[], readonly depth: number, trigger: Trigger | null) {
    const reader = (ref: Ref) => {
      const r = resolve(ref, sim.ports);
      if (!r) return null;
      const get = sim.reader(r.port), m = mask(r.width);
      return { width: r.width, get: () => ((get() >>> r.lo) & m) >>> 0 };
    };
    for (const ref of refs) { const r = reader(ref); if (r) { this.probes.push({ name: ref, width: r.width }); this.reads.push(r.get); this.rows.push(new Uint32Array(depth)); } }
    const t = trigger && reader(trigger.ref);
    this.state = t ? "waiting" : "running";
    if (t && trigger) {
      let last = t.get();
      this.fires = () => {
        const v = t.get(), was = last;
        last = v;
        return "value" in trigger ? v === trigger.value && was !== v : trigger.edge === "change" ? v !== was : trigger.edge === "rise" ? v > was : v < was;
      };
    }
  }
  cycle() {
    if (this.state === "done") return;
    const i = this.count % this.depth;
    for (let k = 0; k < this.reads.length; k++) this.rows[k][i] = this.reads[k]();
    if (this.state === "waiting" && this.fires!()) { this.state = "triggered"; this.at = this.count; this.left = Math.floor(this.depth * 0.75); }
    else if (this.state === "triggered" && --this.left <= 0) this.state = "done";
    this.count++;
  }
  /** Oldest first. `trigger`: the step the event is on, if it's among them. */
  trace(): Trace & { trigger: number | null } {
    const n = Math.min(this.count, this.depth), first = this.count - n;
    return {
      probes: this.probes,
      steps: Array.from({ length: n }, (_, k) => this.rows.map((r) => r[(first + k) % this.depth])),
      trigger: this.at >= first ? this.at - first : null,
    };
  }
}
