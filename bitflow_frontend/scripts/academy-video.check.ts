/**
 * scripts/academy-video.check.ts — self-check for the Academy's ManimGX videos (lib/academy/videos.ts): every video
 * anim has its files, they stay small, the MP4 lasts as long as its captions say, and every scene's FACTS (the numbers
 * the video shows) are the same as the TypeScript transistor model's (npx tsx scripts/academy-video.check.ts).
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { ANIM_IDS, MOORE_101, captureResult, latchFfTick, rippleSteps, shiftStep, timingBudget } from "../lib/academy/anim";
import { VIDEOS } from "../lib/academy/videos";
import { L, LOAD_FF, NAND_WN, NODE_FF, TECH, WN, WP } from "../lib/figures/cmos";
import * as dram from "../lib/figures/dram";
import { N as SHIFT_N } from "../lib/figures/shift-rig";
import sequential from "../content/sequential/chapter";
import counters from "../content/counters/chapter";
import cmosChapter from "../content/cmos-transistors/chapter";
import * as sluice from "../lib/figures/sluice-rig";
import { SKY130_TEACH } from "../lib/analog/mos";
import { N as ODO_N } from "../lib/figures/odometer-rig";
import { TOUR_STREAM } from "../lib/figures/cam-rig";
import fsms from "../content/fsms/chapter";
import * as gantry from "../lib/figures/gantry";
import * as shutter from "../lib/figures/shutter-rig";
import timing from "../content/timing/chapter";

const MAX_BYTES = 3 * 1024 * 1024, MAX_TOTAL = 25 * 1024 * 1024;

/** An MP4's duration in seconds, from its movie header (mvhd). */
function mp4Seconds(buf: Buffer): number {
  const at = buf.indexOf("mvhd");
  assert.ok(at > 0, "an MP4 has a movie header");
  const v = buf[at + 4];
  // after "mvhd": version(1) flags(3) created modified timescale duration, the times 8 bytes in version 1
  return v === 1 ? Number(buf.readBigUInt64BE(at + 28)) / buf.readUInt32BE(at + 24) : buf.readUInt32BE(at + 20) / buf.readUInt32BE(at + 16);
}

/** The FACTS dict a scene declares, as numbers. */
function factsOf(py: string): Record<string, number> {
  const m = py.match(/FACTS\s*=\s*\{([\s\S]*?)\}/);
  assert.ok(m, "the scene declares FACTS");
  return Object.fromEntries([...m![1].matchAll(/"(\w+)":\s*([-\d.e]+)/g)].map(([, k, v]) => [k, Number(v)]));
}

/** The chapter's own "D flip-flop" timing diagram as bits, after checking its Q is latchFfTick's flip-flop fed its D. */
function flipFlopFacts(): Record<string, number> {
  const blocks = sequential.sections.flatMap((s) => s.blocks);
  const t = blocks.find((b) => b.kind === "timing" && b.diagram.title === "D flip-flop");
  assert.ok(t && t.kind === "timing", "the sequential chapter has its D flip-flop timing diagram");
  const sig = (name: string) => t.diagram.signals.find((s) => s.name === name)!.values.map(Number);
  const d = sig("d"), q = sig("q");
  let prev = { clk: 1, latch: 0, ff: 0 };
  d.forEach((_, i) => {
    prev = latchFfTick(latchFfTick(prev, 0, i ? d[i - 1] : 0), 1, i ? d[i - 1] : 0);       // low, then the rising edge
    assert.equal(prev.ff, q[i], `cycle ${i}: the chapter's Q is D one edge late`);
  });
  return { cycles: t.diagram.cycles, d: parseInt(d.join(""), 2), q: parseInt(q.join(""), 2) };
}

/** The ripples from 7 and from 15 (rippleSteps, as hex digits) and the counters chapter's practice question on the highest safe clock. */
function rippleFacts(): Record<string, number> {
  const hex = (v: number) => parseInt(rippleSteps(v, ODO_N).map((s) => s.toString(16)).join(""), 16);
  const q = counters.sections.flatMap((s) => s.blocks).find((b) => b.kind === "practice" && /ripple counter.*delay/.test(b.question));
  assert.ok(q && q.kind === "practice", "the counters chapter has its ripple counter practice question");
  const bits = Number(q.question.match(/(\d+)-bit/)![1]), tpd = Number(q.question.match(/(\d+) ns/)![1]);
  const mhz = Number(q.options[q.correctIndex].match(/([\d.]+) MHz/)![1]);
  assert.equal(Math.round(1000 / (bits * tpd)), mhz, "the practice answer is 1 / (n × t_pd)");
  return { bits: ODO_N, steps_from_7: hex(7), steps_from_15: hex(15), practice_bits: bits, practice_tpd_ns: tpd, practice_mhz: mhz };
}

/** The chapter's transistor, and its worked example's saturated current, checked against the flume's square law. */
function mosfetFacts(): Record<string, number> {
  const ex = cmosChapter.sections.flatMap((s) => s.blocks).find((b) => b.kind === "example" && b.title === "A saturated NMOS");
  assert.ok(ex && ex.kind === "example", "the cmos-transistors chapter has its saturated NMOS example");
  assert.match(ex.problem, new RegExp(`${sluice.W_UM} µm wide and ${sluice.L_UM} µm long`), "the example's transistor is the figure's");
  const ma = Number(ex.answer.match(/([\d.]+) mA/)![1]), isat = sluice.flowOf(SKY130_TEACH.vdd, SKY130_TEACH.vdd) * 1e6;
  assert.equal(Math.round(isat / 10) / 100, ma, "the example's answer is the square law's");
  return { vdd: SKY130_TEACH.vdd, vt: SKY130_TEACH.vtn, kn: SKY130_TEACH.kn, w: sluice.W_UM, l: sluice.L_UM, lam: SKY130_TEACH.lambda, isat_ua: Math.round(isat) };
}

/** The Moore 101 detector over the figure's tour stream, and the fsms chapter's state-count practice question. */
function fsmFacts(): Record<string, number> {
  let s = 0;
  const outs = TOUR_STREAM.map((x) => MOORE_101[(s = MOORE_101[s].next[x])].out);
  const q = fsms.sections.flatMap((sec) => sec.blocks).find((b) => b.kind === "practice" && /Moore machine need.*(\d+)-bit pattern/.test(b.question));
  assert.ok(q && q.kind === "practice", "the fsms chapter has its Moore state-count practice question");
  const bits = Number(q.question.match(/(\d+)-bit/)![1]), states = Number(q.options[q.correctIndex]);
  assert.equal(states, bits + 1, "the practice answer is n + 1");
  const bin = (a: number[]) => parseInt(a.join(""), 2);
  return { states: MOORE_101.length, stream_len: TOUR_STREAM.length, stream: bin(TOUR_STREAM), outputs: bin(outs),
    overlap_next: MOORE_101[MOORE_101.findIndex((st) => st.out === 1)].next[0], practice_bits: bits, practice_states: states };
}

/** The gantry layout the RTL-to-GDS video draws: its JSON must be the model's, and FACTS its sums and checks. */
function rtlFacts(): Record<string, number> {
  const data = gantry.layoutData();
  assert.deepEqual(JSON.parse(readFileSync("manim/rtl_to_gds.json", "utf8")), JSON.parse(JSON.stringify(data)), "manim/rtl_to_gds.json is gantry.layoutData() (regenerate it if the model changed)");
  const segs = gantry.route(), used = gantry.CELLS.reduce((a, c) => a + gantry.LIBRARY[c.type].sites, 0);
  return {
    rows: gantry.ROWS, sites: gantry.SITES, cells: gantry.CELLS.length, nets: gantry.NETS.length, used_sites: used,
    util_pct: Math.round(gantry.utilization() * 100),
    signal_um: Math.round(gantry.wireUm(segs.filter((x) => !gantry.NETS.find((n) => n.id === x.net)!.clock))),
    total_um: Math.round(gantry.wireUm(segs)), drc: gantry.drc(segs).length, lvs_opens: gantry.lvs(segs).length,
  };
}

/** The setup/hold video: the window is Fig 17.1's, its three captures are captureResult's, and its budget is the chapter's example. */
function timingFacts(): Record<string, number> {
  const early = -3, inside = -0.5, late = 2;
  assert.deepEqual([early, inside, late].map((e) => captureResult(e, shutter.SETUP, shutter.HOLD)), ["new", "metastable", "old"], "the video's three captures");
  const ex = { clkToQ: 2, logic: 5, setup: 1 }, fmax = Math.round(timingBudget({ ...ex, shortest: 0, hold: 0, skew: 0, period: 8 }).fmaxMhz);
  const text = JSON.stringify(timing);
  assert.ok(text.includes("t_clk-q = 2 ns, the slowest logic path is 5 ns and t_setup = 1 ns") && text.includes(`${fmax} MHz`), "the chapter's worked example is the video's");
  return { setup: shutter.SETUP, hold: shutter.HOLD, clk_q: shutter.CLK_Q, early, inside, late, ex_clkq: ex.clkToQ, ex_logic: ex.logic, ex_setup: ex.setup, ex_fmax: fmax };
}

/** The model each video restates: every FACTS key a scene declares must be here, with the same value. */
const cmos: Record<string, number> = { vdd: TECH.vdd, vtn: TECH.vtn, vtp: TECH.vtp, kn: TECH.kn, kp: TECH.kp, wn: WN, wp: WP, nand_wn: NAND_WN, load_ff: LOAD_FF, node_ff: NODE_FF, l: L, lam: TECH.lambda };
const MODELS: Record<string, Record<string, number>> = {
  "cmos-inverter": cmos,
  "cmos-nand": cmos,
  "dram-cell": { vdd: dram.VDD, cs_ff: dram.CS_FF, cbl_ff: dram.CBL_FF, leak: dram.LEAK, leak_ms: dram.LEAK_MS, refresh_ms: dram.REFRESH_MS },
  // the word the figure's tour shifts in (1011), read Q(N-1)..Q0 after N clocks of shiftStep
  "master-slave": flipFlopFacts(),
  "ripple-counter": rippleFacts(),
  "mosfet": mosfetFacts(),
  "fsm": fsmFacts(),
  "rtl-to-gds": rtlFacts(),
  "timing": timingFacts(),
  "shift-register": { width: SHIFT_N, word: parseInt([1, 0, 1, 1].reduce((b, x) => shiftStep(b, x, "right").bits, Array(SHIFT_N).fill(0)).reverse().join(""), 2) },
};

let total = 0;
for (const id of ANIM_IDS.filter((a) => a.startsWith("vid-"))) {
  const name = id.slice(4), v = VIDEOS.find((x) => x.id === name);
  assert.ok(v, `${id}: listed in lib/academy/videos.ts`);
  const mp4 = `public/academy/video/${name}.mp4`, jpg = `public/academy/video/${name}.jpg`, py = `manim/${name.replace(/-/g, "_")}.py`;
  for (const f of [mp4, jpg, py]) assert.ok(existsSync(f), `${id}: ${f} exists`);
  const size = statSync(mp4).size;
  total += size + statSync(jpg).size;
  assert.ok(size <= MAX_BYTES, `${id}: ${(size / 1048576).toFixed(1)} MB is within ${MAX_BYTES / 1048576} MB`);
  const secs = mp4Seconds(readFileSync(mp4));
  assert.ok(Math.abs(secs - v!.seconds) < 0.5, `${id}: the MP4 lasts ${secs.toFixed(1)} s, the list says ${v!.seconds}`);
  v!.cues.forEach((c, i) => {
    assert.ok(c.from < c.to && c.to <= v!.seconds + 0.01, `${id}: cue ${i + 1} sits inside the video`);
    if (i) assert.ok(c.from >= v!.cues[i - 1].to - 1e-9, `${id}: cue ${i + 1} doesn't overlap the one before`);
  });
  const facts = factsOf(readFileSync(py, "utf8")), model = MODELS[name];
  assert.ok(model, `${id}: scripts/academy-video.check.ts knows which model it restates`);
  assert.ok(Object.keys(facts).length > 0, `${id}: FACTS declares its numbers`);
  for (const [k, val] of Object.entries(facts)) {
    assert.ok(k in model, `${id}: FACTS.${k} is a number the model has`);
    assert.ok(Math.abs(val - model[k]) <= Math.abs(model[k]) * 1e-9, `${id}: FACTS.${k} = ${val}, the model says ${model[k]}`);
  }
}
for (const v of VIDEOS) assert.ok(ANIM_IDS.includes(`vid-${v.id}` as (typeof ANIM_IDS)[number]), `video ${v.id} has an anim id`);
assert.ok(total <= MAX_TOTAL, `all videos together are ${(total / 1048576).toFixed(1)} MB`);

console.log("academy-video.check: ok");
