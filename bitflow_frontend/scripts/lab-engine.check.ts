/**
 * scripts/lab-engine.check.ts — the Board Lab's engine (lib/lab/engine.ts) and parts (lib/lab/parts). Always: wiring, the
 * recorder's triggers, the screen's timings and messages, the robot, the speaker. With YOWASP_YOSYS=<path to @yowasp/yosys>
 * also every lesson on the engine and on GateSim: the same results, and the same pins for 2,000 cycles of random input.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { GateSim, toNumber, type BoardNetlist } from "../lib/gate-sim";
import { BoardSim, LabEngine, resolve } from "../lib/lab/engine";
import { LESSONS } from "../lib/lab/lessons";
import { PARTS, autoWire, type PartKind } from "../lib/lab/parts";
import { BOXES, MAT, RADIUS, TRACK, dark, range, type RobotView } from "../lib/lab/parts/robot";
import { MODES, cyclesOf, lineOf, linesOf, type Mode, type ScreenView } from "../lib/lab/parts/screen";
import { grade, simParams, withParams } from "../lib/lab/run";
import { synthesize, type RunYosys } from "../lib/synth/run";

/** A part on its own, its pins held in plain variables. */
function bench(kind: PartKind, hz: number, widths: Record<string, number>) {
  const pins: Record<string, number> = {};
  const part = PARTS[kind].make({ hz, opts: {}, width: (p) => widths[p] ?? 0, read: (p) => (widths[p] ? () => pins[p] ?? 0 : null), drive: (p) => (widths[p] ? (v) => { pins[p] = v; } : null) });
  return { pins, part, cycle: () => { part.before?.(); part.after?.(); } };
}

// ── Wiring ──────────────────────────────────────────────────────────────────
{
  // q flips on every clock edge; bus = {q, q, q, q}; a goes to b.
  const net: BoardNetlist = {
    ports: { clk: { direction: "input", bits: [2] }, a: { direction: "input", bits: [5, 6] }, q: { direction: "output", bits: [3] }, bus: { direction: "output", bits: [3, 4, 3, 4] }, b: { direction: "output", bits: [5, 6] } },
    cells: [{ type: "$_NOT_", conn: { A: [3], Y: [4] } }, { type: "$_DFF_P_", conn: { C: [2], D: [4], Q: [3] } }],
  };
  assert.deepEqual(resolve("bus[2:1]", net.ports), { port: "bus", lo: 1, width: 2 });
  assert.deepEqual(resolve("bus[1:2]", net.ports), { port: "bus", lo: 1, width: 2 });
  for (const bad of ["bus[4]", "nope", "bus[", "q; x"]) assert.equal(resolve(bad, net.ports), null, bad);
  const e = new LabEngine(net, 1000, [{ id: "l", kind: "leds", pins: { led: "bus" } }, { id: "s", kind: "switches", pins: { sw: "a[1]" } }, { id: "b", kind: "buttons", pins: { btn: "a[0]" } }]);
  e.views();
  e.run(100);
  assert.deepEqual((e.views().l as number[]).map((x) => Math.round(x * 100)), [50, 50, 50, 50, 0, 0], "half the time on is half as bright");
  e.send("s", 1); e.run(1); assert.equal(e.sim.get("b"), 2);
  e.send("b", 1); e.run(1); assert.equal(e.sim.get("b"), 3, "two parts share a port, a bit each");
  assert.deepEqual(autoWire({ clk: { direction: "input" }, led: { direction: "output" }, btn: { direction: "input" }, vga_hs: { direction: "output" }, rx: { direction: "output" } }).map((p) => p.kind), ["leds", "buttons", "screen"], "rx must be an input");

  // The recorder: a trigger on a pattern keeps cycles from before it, then stops.
  e.record(["q", "b"], 64, { ref: "b", value: 1 });
  e.run(200); assert.equal(e.recorder!.state, "waiting");
  e.send("s", 0); e.run(200);
  const t = e.recorder!.trace();
  assert.equal(e.recorder!.state, "done"); assert.equal(t.steps.length, 64);
  assert.equal(t.steps[t.trigger!][1], 1); assert.equal(t.steps[t.trigger! - 1][1], 3); assert.ok(t.trigger! >= 14 && t.trigger! <= 17, `the event is a quarter of the way in (${t.trigger})`);
  e.record(["q"], 8, { ref: "q", edge: "rise" }); e.run(20);
  assert.equal(e.recorder!.trace().steps[e.recorder!.trace().trigger!][0], 1);
  const still = new LabEngine({ ports: { a: { direction: "input", bits: [2] }, y: { direction: "output", bits: [3] } }, cells: [{ type: "$_NOT_", conn: { A: [2], Y: [3] } }] }, 1000, [{ id: "l", kind: "leds", pins: { led: "y" } }, { id: "s", kind: "switches", pins: { sw: "a" } }]);
  assert.equal((still.views().l as number[])[0], 1, "a design without a clock shows its lights at once");
  still.send("s", 1); assert.equal((still.views().l as number[]).at(0), 0);
}

// ── The screen ──────────────────────────────────────────────────────────────
{
  const draw = (m: Mode, flip: number, frames: number, extra = 0, width = 6) => {
    const s = bench("screen", 1e6, { hs: 1, vs: 1, rgb: width }), W = lineOf(m) + extra;
    for (let f = 0; f < frames; f++) for (let y = 0; y < linesOf(m); y++) for (let x = 0; x < W; x++) {
      s.pins.hs = Number(x >= m.w + m.hFront && x < m.w + m.hFront + m.hSync) ^ flip;
      s.pins.vs = Number(y >= m.h + m.vFront && y < m.h + m.vFront + m.vSync) ^ flip;
      s.pins.rgb = x < m.w && y < m.h ? (x === 0 && y === 0 ? 63 : x === m.w - 1 && y === m.h - 1 ? 42 : (x ^ y) & 1 ? 1 : 0) & (2 ** width - 1) : 0;
      s.cycle();
    }
    return s.part.view(1) as ScreenView;
  };
  for (const m of MODES) for (const flip of [0, 1]) {
    const v = draw(m, flip, 4);
    assert.equal(v.note, null); assert.equal(v.w, m.w); assert.ok(v.pixels && v.frames >= 2, `${m.w}: ${v.frames} pictures`);
    assert.equal(v.pixels![0], 63, `${m.w}, sync ${flip ? "low" : "high"}: the first pixel is in the corner`);
    assert.equal(v.pixels![m.w * m.h - 1], 42, `${m.w}: so is the last`);
    assert.equal(v.pixels![1], 1);
  }
  assert.equal(draw(MODES[1], 0, 4, 0, 1).pixels![1], 63, "one wire is black and white");
  assert.match(draw(MODES[0], 0, 5, 3).note!, /403 clocks long/);
  const idle = bench("screen", 1e6, { hs: 1, vs: 1, rgb: 6 });
  for (let i = 0; i < 5 * cyclesOf(MODES[0]); i++) idle.cycle();
  assert.match((idle.part.view(1) as ScreenView).note!, /hsync never pulses/);
  assert.match((bench("screen", 1e6, { hs: 1 }).part.view(1) as ScreenView).note!, /Wire up/);
}

// ── The robot ───────────────────────────────────────────────────────────────
{
  const HZ = 20_000, r = bench("robot", HZ, { motor_l: 2, motor_r: 2, line: 3, trig: 1, echo: 1 }), at = () => r.part.view(1) as RobotView;
  assert.ok(r.pins.line & 2, "it starts with its middle sensor on the line");
  // Follow the line with the three sensors: once round, never far from it.
  let far = 0; const passed = new Set<number>();
  for (let i = 0; i < HZ * 14; i++) {
    const l = r.pins.line, slow = i % 4 === 0 ? 2 : 0;
    r.pins.motor_l = l & 4 ? 0 : l & 1 ? 2 : slow || (i % 4 < 3 ? 2 : 0); r.pins.motor_r = l & 1 ? 0 : l & 4 ? 2 : slow || (i % 4 < 3 ? 2 : 0);
    r.cycle();
    if (i % 200 === 0) { const v = at(); let best = 1e9, k = 0; TRACK.forEach(([x, y], j) => { const d = Math.hypot(x - v.x, y - v.y); if (d < best) { best = d; k = j; } }); far = Math.max(far, best); passed.add(Math.floor(k / 24)); }
  }
  assert.equal(passed.size, 10, `three sensors are enough to follow the line all the way round (${passed.size} of 10 stretches)`);
  assert.ok(far < 70, `it strayed ${far.toFixed(0)} mm`);
  // The distance sensor: echo is as long as the way to the wall.
  r.part.send!({ x: 300, y: 400, a: Math.PI }); r.pins.motor_l = r.pins.motor_r = 0;
  r.pins.trig = 1; r.cycle(); r.pins.trig = 0; let high = 0;
  for (let i = 0; i < 400; i++) { r.cycle(); high += r.pins.echo; }
  assert.ok(Math.abs(high - (300 * 5.83 * HZ) / 1e6) <= 1.5, `300 mm gave ${high} cycles`);
  assert.equal(Math.round(range(300, 400, 0)), BOXES[0].x - 300, "it sees the box");
  // Walls stop it.
  r.pins.motor_l = r.pins.motor_r = 2; for (let i = 0; i < HZ * 3; i++) r.cycle();
  assert.ok(Math.abs(at().x - RADIUS) < 1 && at().bumped); assert.ok(at().x <= MAT.w);
  assert.equal(dark(600, 400), 0); assert.equal(dark(...TRACK[17]), 1);
}

// ── Sound, matrix, knob ─────────────────────────────────────────────────────
{
  const s = bench("speaker", 192_000, { audio: 1 });
  for (let i = 0; i < 19_200; i++) { s.pins.audio = Math.floor(i / 200) & 1; s.cycle(); }
  const v = s.part.view(1) as { rate: number; samples: Float32Array };
  assert.equal(v.rate, 48_000); assert.ok(Math.abs(v.samples.length - 4800) <= 1); assert.equal(v.samples[10], 0); assert.equal(v.samples[60], 1);
  const m = bench("matrix", 1000, { row: 8, col: 8 });
  for (let i = 0; i < 800; i++) { m.pins.row = 1 << (i % 8); m.pins.col = i % 8 === 2 ? 0b10000001 : 0; m.cycle(); }
  const lit = (m.part.view(800) as number[]).flatMap((b, i) => (b > 0.9 ? [i] : []));
  assert.deepEqual(lit, [16, 23], "row 2, the leftmost and rightmost columns");
  const k = bench("knob", 1000, { knob: 4 }); k.part.send!(255); assert.equal(k.pins.knob, 15, "four wires get the top four bits"); assert.equal(k.part.view(1), 255);
}
console.log("lab-engine: wiring, recorder, screen, robot and add-ons ok");

// ── Every lesson on both simulators ─────────────────────────────────────────
class OldBoard {
  private sim: GateSim; readonly ports: BoardNetlist["ports"];
  constructor(net: BoardNetlist) { this.sim = new GateSim(net); this.ports = net.ports; }
  set(name: string, v: number) { this.sim.set(name, (this.ports[name]?.bits ?? []).map((_, i) => (v >>> i) & 1)); }
  get(name: string) { return toNumber(this.sim.get(name)); }
  tick() { this.sim.set("clk", [1]); this.sim.set("clk", [0]); }
}
async function lessons() {
  if (!process.env.YOWASP_YOSYS) return console.log("lab-engine lessons: skipped (set YOWASP_YOSYS)");
  const { runYosys } = (await import(pathToFileURL(process.env.YOWASP_YOSYS).href)) as { runYosys: RunYosys };
  const file = join(__dirname, "..", "private", "lab-solutions.ts");
  const SOLUTIONS: Record<string, string> = existsSync(file) ? (await import(pathToFileURL(file).href)).SOLUTIONS : {};
  {  // reg x = <not 0> starts there, as it does on an FPGA
    const r: any = await synthesize(runYosys, "board", "module lab(input clk, output [7:0] led, output reg [1:0] rgb); reg [7:0] a = 40; assign led = a; initial rgb = 2; always @(posedge clk) begin a <= a + 1; rgb <= rgb; end endmodule");
    assert.ok(r.ok, r.error); const s = new BoardSim(r); assert.equal(s.get("led"), 40, "starts at 40"); s.tick(); assert.equal(s.get("led"), 41); assert.equal(s.get("rgb"), 2);
  }
  let old = 0, now = 0, slow = 0;
  for (const l of LESSONS) for (const code of [l.starter, SOLUTIONS[l.slug]]) {
    if (!code) continue;
    const r: any = await synthesize(runYosys, "board", withParams(code, simParams(l)));
    assert.ok(r.ok, `${l.slug}: ${r.error}`);
    const net = r as BoardNetlist;
    let t = performance.now(); const a = grade(l, net, new OldBoard(net)); old += performance.now() - t;
    t = performance.now(); const b = grade(l, net); now += performance.now() - t;
    assert.deepEqual(b, a, `${l.slug}: the engine grades it like GateSim`);
    const x = new OldBoard(net), y = new BoardSim(net), names = Object.entries(net.ports); let seed = 7; slow += Number(y.slow);
    const rnd = () => (seed = (seed * 48271) % 2147483647);
    for (let c = 0; c < 2000; c++) {
      if (c % 5 === 0) for (const [n, p] of names) if (p.direction === "input" && n !== "clk") { const v = rnd() % 2 ** p.bits.length; x.set(n, v); y.set(n, v); }
      if ("clk" in net.ports) { x.tick(); y.tick(); }
      for (const [n] of names) if (n !== "clk") assert.equal(y.get(n), x.get(n), `${l.slug}: ${n} at cycle ${c}`);
    }
  }
  console.log(`lab-engine lessons: all ${LESSONS.length} the same on both. Grading took ${(now / 1000).toFixed(1)} s, GateSim ${(old / 1000).toFixed(1)} s; ${slow} design(s) on the slow path`);
}
lessons().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
