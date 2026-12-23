/// <reference lib="webworker" />
/**
 * lib/lab/worker.ts — the Board Lab's engine off the page's own thread, so a design that draws video can't freeze the page.
 * Fed by hooks/useLab.ts. It runs the cycles owed since the last picture for at most BUDGET_MS at a time; a design too big
 * for its clock runs slower than asked and says how much (`speed`).
 */
import type { BoardNetlist } from "@/lib/gate-sim";
import { LabEngine, type PartSetup, type Recorder, type Ref, type Trigger } from "@/lib/lab/engine";

export type ToLab =
  /** watch: outputs of a placed design to report bit by bit (lib/lab/chip.ts). */
  | { t: "load"; net: BoardNetlist; hz: number; parts: PartSetup[]; watch?: string[] }
  | { t: "run"; on: boolean }
  | { t: "step"; n: number }
  | { t: "send"; part: string; message: unknown }
  /** Record these pins from now on (none: stop). */
  | { t: "record"; refs: Ref[]; depth: number; trigger: Trigger | null }
  | { t: "capture" };
export type FromLab =
  | { t: "loaded"; gates: number; ffs: number; slow: boolean; clocked: boolean }
  /** values: every output port. speed: how much of the wanted clock it manages, 0 to 1. */
  | { t: "view"; views: Record<string, unknown>; values: Record<string, number>; cycles: number; speed: number; chip: { level: Uint8Array; moved: Uint8Array } | null }
  | { t: "trace"; trace: ReturnType<Recorder["trace"]>; state: Recorder["state"] }
  | { t: "error"; text: string };

const BUDGET_MS = 13, FRAME_MS = 16;
let engine: LabEngine | null = null, outputs: string[] = [], running = false, timer: ReturnType<typeof setTimeout> | undefined;
let last = 0, owed = 0, chunk = 500, speed = 1, told: Recorder["state"] | null = null;

const post = (m: FromLab, move: Transferable[] = []) => self.postMessage(m, move);
function show() {
  if (!engine) return;
  const views = engine.views(), move: Transferable[] = [];
  for (const v of Object.values(views)) if (v && typeof v === "object") for (const x of Object.values(v)) if (ArrayBuffer.isView(x) && x.buffer instanceof ArrayBuffer && x.byteLength) move.push(x.buffer);
  post({ t: "view", views, values: Object.fromEntries(outputs.map((n) => [n, engine!.sim.get(n)])), cycles: engine.cycles, speed, chip: engine.watched() }, move);
  const r = engine.recorder;
  if (r && r.state !== told) { told = r.state; if (r.state === "done") post({ t: "trace", trace: r.trace(), state: r.state }); }
}
function frame() {
  if (!engine || !running) return;
  try {
    const now = performance.now(), want = ((now - last) * engine.hz) / 1000;
    last = now;
    owed = Math.min(owed + want, engine.hz / 15);
    let n = Math.floor(owed), ran = 0;
    const until = now + BUDGET_MS;
    while (ran < n) {
      const c = Math.min(chunk, n - ran), t = performance.now();
      engine.run(c); ran += c;
      const took = performance.now() - t;
      if (c === chunk) chunk = Math.max(50, Math.min(50_000, Math.round(chunk * (took < 1 ? 2 : took > 3 ? 0.5 : 1))));
      if (performance.now() >= until) break;
    }
    owed -= ran;
    if (ran < n) owed = Math.min(owed, engine.hz / 60);     // it will never catch up: don't let the debt grow
    if (want > 0) speed += (Math.min(1, ran / Math.max(1, want)) - speed) * 0.1;
    show();
    timer = setTimeout(frame, Math.max(0, FRAME_MS - (performance.now() - now)));
  } catch (e) { running = false; post({ t: "error", text: (e as Error).message }); }
}
function start() { clearTimeout(timer); last = performance.now(); owed = 0; if (running) frame(); }

self.onmessage = (e: MessageEvent<ToLab>) => {
  const m = e.data;
  try {
    switch (m.t) {
      case "load": {
        engine = null;
        const next = new LabEngine(m.net, m.hz, m.parts);
        next.watch(m.watch ?? []);
        engine = next; chunk = 500; speed = 1; told = null;
        outputs = Object.entries(m.net.ports).filter(([n, p]) => p.direction !== "input" && !m.watch?.includes(n)).map(([n]) => n).slice(0, 64);
        running = !!next.sim.clock;
        post({ t: "loaded", gates: next.sim.gates, ffs: next.sim.ffs, slow: next.sim.slow, clocked: !!next.sim.clock });
        show(); start();
        break;
      }
      case "run": running = m.on && !!engine?.sim.clock; start(); break;
      case "step": engine?.run(m.n); show(); break;
      case "send":
        engine?.send(m.part, m.message);
        if (engine && !engine.sim.clock) engine.recorder?.cycle();     // without a clock, each change of an input is a step
        if (!running) show();
        break;
      case "record": engine?.record(m.refs, m.depth, m.trigger); told = null; break;
      case "capture": if (engine?.recorder) post({ t: "trace", trace: engine.recorder.trace(), state: engine.recorder.state }); break;
    }
  } catch (err) { running = false; post({ t: "error", text: (err as Error).message }); }
};
