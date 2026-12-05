/**
 * scripts/figures.check.ts — self-check for the Academy's Anatomy figures (lib/figures): the models behind them tell
 * the truth, and every figure draws at every pose (npx tsx scripts/figures.check.ts).
 */
import assert from "node:assert/strict";
import { TECH, settleInverter, settleNand, stepInverter, stepNand, nOpen, pOpen, type InvState } from "../lib/figures/cmos";
import * as inv from "../lib/figures/inverter-rig";
import * as nand from "../lib/figures/nand-rig";
import * as dramRig from "../lib/figures/dram-rig";
import * as shiftRig from "../lib/figures/shift-rig";
import * as lockRig from "../lib/figures/lock-rig";
import * as odoRig from "../lib/figures/odometer-rig";
import * as sluice from "../lib/figures/sluice-rig";
import * as camRig from "../lib/figures/cam-rig";
import * as gantry from "../lib/figures/gantry";
import * as gantryRig from "../lib/figures/gantry-rig";
import rtlToGds from "../content/rtl-to-gds/chapter";
import * as shutter from "../lib/figures/shutter-rig";
import { readFileSync } from "node:fs";
import { SKY130_TEACH } from "../lib/analog/mos";
import * as dram from "../lib/figures/dram";
import { MOORE_101, captureResult, dramLeak, dramRefresh, latchFfTick, rippleSteps, shiftStep } from "../lib/academy/anim";

// ── the inverter's truth ──
{
  const low = settleInverter(0), high = settleInverter(TECH.vdd);
  assert.ok(low.vout > TECH.vdd - 1e-3, "input low: full swing up");
  assert.ok(high.vout < 1e-3, "input high: full swing down");
  assert.ok(low.idd < 1e-9 && high.idd < 1e-9, "settled at either rail: no current from the supply");
  const mid = settleInverter(0.9);
  assert.ok(mid.idd > 40e-6, `half way both conduct: ${(mid.idd * 1e6).toFixed(1)} µA straight through`);
  // switching takes time: the output lags the input, and current flows while it switches
  let s: InvState = low, peak = 0, half = -1;
  for (let ps = 0; ps < 600; ps += 1) {
    s = stepInverter(s, TECH.vdd, 1);
    peak = Math.max(peak, s.ignd);
    if (half < 0 && s.vout < TECH.vdd / 2) half = ps;
  }
  assert.ok(half > 15 && half < 60, `the output crosses half way ${half} ps after the input steps`);
  assert.ok(peak > 300e-6, "the NMOS carries real current while it discharges the load");
  assert.ok(s.vout < 1e-3 && s.ignd < 1e-9, "and none once it's done");
  // the valves: the lower one opens as the lever rises, the upper one closes, and each only past its threshold
  assert.equal(nOpen(TECH.vtn), 0);
  assert.equal(pOpen(TECH.vtp), 0);
  assert.ok(nOpen(1.2) > 0 && pOpen(TECH.vdd - 1.2) > 0, "both partly open half way up");
  const t0 = inv.gateTravel(0), t1 = inv.gateTravel(TECH.vdd);
  assert.ok(t0.n < 0 && t1.n > 0 && t0.p > 0 && t1.p < 0, "one rocker drives the two gates in opposite directions");
}

// ── the NAND's truth: its truth table, and why ──
{
  const V = TECH.vdd;
  for (const [a, b] of [[0, 0], [0, V], [V, 0]]) {
    const s = settleNand(a, b);
    assert.ok(s.vout > V - 1e-3, `NAND(${a}, ${b}) is high: either PMOS alone holds the output up`);
    assert.ok(s.idd < 1e-9, `NAND(${a}, ${b}) draws nothing once settled`);
  }
  const both = settleNand(V, V);
  assert.ok(both.vout < 1e-3 && both.idd < 1e-9, "NAND(1, 1) is low: both NMOS in series drain it, both PMOS are off");
  // in series: B high alone leaves the output up, but it does pull the node between the NMOS to ground
  const bOnly = settleNand(0, V);
  assert.ok(bOnly.vx < 0.01, "B alone empties the node between the two NMOS, and the output can't follow");
  // from (1, 0), raising B makes it fall, through the stack, in a few tens of ps
  let s = settleNand(V, 0), half = -1;
  for (let ps = 0; ps < 400 && half < 0; ps++) { s = stepNand(s, V, V, 1); if (s.vout < V / 2) half = ps; }
  assert.ok(half > 5 && half < 80, `the NAND output falls half way ${half} ps after B rises`);
  const tA = nand.gateTravel(V, "a"), tB = nand.gateTravel(V, "b");
  assert.ok(tA.n > 0 && tA.p < 0 && tB.n > tA.n, "a raised lever pulls its NMOS gate out and pushes its PMOS gate in; B's long arm travels further");
}

// ── the DRAM cell's truth: the same leak and refresh as the chapter's 2D animation, and charge sharing ──
{
  // leaking over 4 ms is exactly one tick of dramLeak at its 4% rate; 64 ms is sixteen ticks
  let q = [1];
  for (let i = 0; i < 16; i++) q = dramLeak(q, dram.LEAK);
  assert.ok(Math.abs(dram.leakOver(1, dram.REFRESH_MS) - q[0]) < 1e-12, "64 ms of leaking is sixteen of the 2D animation's ticks");
  assert.ok(dram.holdMs > dram.REFRESH_MS && dram.holdMs < dram.REFRESH_MS + 8, `a 1 lasts ${dram.holdMs.toFixed(1)} ms, just past one refresh period`);
  assert.equal(dram.read(dram.leakOver(1, dram.REFRESH_MS)).bit, 1, "a refresh on time still reads the 1");
  assert.equal(dram.read(dram.leakOver(1, dram.holdMs + 1)).bit, 0, "a refresh too late reads it as 0");
  // the sense amplifier decides exactly as a refresh does, at every charge
  for (let c = 0; c <= 1.0001; c += 0.01) assert.equal(dram.read(c).bit, dramRefresh([c])[0], `the read of a cell at ${c.toFixed(2)} agrees with dramRefresh`);
  // charge sharing conserves charge and moves the big bit line only a little
  const m = dram.shared(1, 0.5);
  assert.ok(Math.abs(dram.CS_FF * 1 + dram.CBL_FF * 0.5 - (dram.CS_FF + dram.CBL_FF) * m) < 1e-9, "sharing keeps the charge");
  const full = dram.read(1).swingMv;
  assert.ok(full > 40 && full < 70, `a full 1 swings the bit line ${full.toFixed(1)} mV: tens of millivolts`);
  assert.ok(dram.read(1).line < 0.6, "and leaves the cell itself far below a 1: the read destroyed it, so it must write back");
  assert.ok(dramRig.stemLift(1) > 5 && dramRig.stemLift(0) === 0, "the word-line lever lifts the valve's stem");
}

// ── the shift register: the escapement's pockets after each turn are shiftStep's, and a word goes through in 8 ──
{
  let bits = [0, 0, 0, 0];
  const out: number[] = [];
  for (const b of [1, 0, 1, 1]) bits = shiftStep(bits, b, "right").bits;
  assert.deepEqual(bits, [1, 1, 0, 1], "four clocks shift 1011 in, the first bit in now furthest along");
  for (let i = 0; i < 4; i++) { const r = shiftStep(bits, 0, "right"); bits = r.bits; out.push(r.out); }
  assert.deepEqual(out, [1, 0, 1, 1], "four more push it out of the far end in the order it went in");
  assert.ok(shiftRig.lift(0) === 0 && shiftRig.lift(1) < 1e-9 && shiftRig.lift(0.5) === 1, "the comb is down at rest and highest half way through a turn");
  assert.equal(shiftRig.pocketX(1) - shiftRig.pocketX(0), shiftRig.pocketX(0) - shiftRig.pocketX(-1), "the hopper sits one pitch before the first pocket");
}

// ── the master-slave lock: one gate at a time, and Q is latchFfTick's flip-flop ──
{
  for (let sw = -1; sw <= 1.0001; sw += 0.01) assert.equal(Math.min(...lockRig.gates(sw)), 0, `at swing ${sw.toFixed(2)} at most one gate is open`);
  assert.deepEqual(lockRig.gates(0), [0, 0], "with the beam level, both gates are shut");
  assert.ok(lockRig.gates(-1)[0] === 1 && lockRig.gates(1)[1] === 1, "each gate opens fully at its end of the swing");
  let seed = 7;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let s: lockRig.Lock = { d: 0, clk: 0, swing: -1, river: lockRig.LOW, master: lockRig.LOW, slave: lockRig.LOW };
  let ff = { clk: 0, latch: 0, ff: 0 };
  for (let i = 0; i < 400; i++) {
    const what = rand() < 0.5 ? "d" : "clk";                     // one change at a time, as a real D settles before an edge
    s = { ...s, [what]: s[what] ^ 1 };
    ff = latchFfTick(ff, s.clk, s.d);
    for (let t = 0; t < 1.6; t += 1 / 60) s = lockRig.stepLock(s, 1 / 60);
    assert.equal(lockRig.bit(s.slave), ff.ff, `step ${i}: the well reads the flip-flop's Q`);
    assert.equal(lockRig.bit(s.master), s.clk ? ff.ff : s.d, `step ${i}: the chamber follows D while low and holds while high`);
    for (const v of [s.master, s.slave]) assert.ok(Math.abs(v - 0.5) > 0.3, `step ${i}: levels settle well clear of half (${v.toFixed(3)})`);
  }
}

// ── the ripple odometer: every count passes through rippleSteps and lands on the next value ──
for (let v = 0; v < 16; v++) {
  let o = odoRig.clockOdo({ bits: odoRig.bitsOf(v), turning: -1, t: 0, passed: [] });
  for (let i = 0; i < 400 && o.turning >= 0; i++) o = odoRig.stepOdo(o, 0.1);
  assert.equal(o.turning, -1, `${v}: the ripple settles`);
  assert.deepEqual(o.passed, rippleSteps(v, odoRig.N), `${v}: the readings on the way are rippleSteps'`);
  assert.equal(odoRig.valueOf(o.bits), (v + 1) % 16, `${v}: it settles on ${(v + 1) % 16}`);
  for (let i = 0; i < odoRig.N; i++) assert.equal(odoRig.turnsOf(o, i) % 1, o.bits[i] * 0.5, `${v}: wheel ${i} rests with its bit's half up`);
}
assert.deepEqual(odoRig.clockOdo({ bits: [1, 1, 1, 0], turning: 1, t: 0.3, passed: [6] }).turning, 1, "a clock while rippling is ignored by the model");

// ── the FSM turntable: each clock lands on MOORE_101's next state, and the flag shows the state's output ──
const settleCam = (c: camRig.Cam) => { for (let i = 0; i < 100 && c.target >= 0; i++) c = camRig.stepCam(c, 0.1); return c; };
for (let s = 0; s < 4; s++) for (const x of [0, 1]) {
  const c = settleCam(camRig.clockCam(camRig.restCam(s, x)));
  assert.equal(c.state, MOORE_101[s].next[x], `${MOORE_101[s].name} on ${x} goes to ${MOORE_101[MOORE_101[s].next[x]].name}`);
  assert.equal(c.phi % 4, c.state, "the table rests with the new state under the feeler");
}
for (let s = 0; s < 4; s++) assert.equal(camRig.lobeUnderFlag(s), MOORE_101[s].out === 1, `at rest in ${MOORE_101[s].name}, the lobe is under the flag only if its output is 1`);
{
  let c = camRig.restCam(0), ref = 0, seed = 11;
  for (let i = 0; i < 400; i++) {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    const x = (seed >> 16) & 1;
    c = settleCam(camRig.clockCam({ ...c, input: x }));
    ref = MOORE_101[ref].next[x];
    assert.equal(c.state, ref, `step ${i}: the turntable tracks the reference machine`);
    assert.equal(camRig.outOf(c), MOORE_101[ref].out, `step ${i}: its output is the state's`);
  }
}
assert.equal(camRig.clockCam({ ...camRig.restCam(1, 1), target: 2.5, next: 2 }).target, 2.5, "a clock while turning is ignored");

// ── the RTL-to-GDS gantry: a legal placement, a routing that passes its own DRC and LVS, and a run that builds all of it ──
{
  const segs = gantryRig.SEGS;
  assert.deepEqual(gantry.drc(segs), [], "the layout is DRC clean: cells legal in their rows, no two nets touching");
  assert.deepEqual(gantry.lvs(segs), [], "the layout matches the netlist: every pin of every net is joined");
  const u = gantry.utilization();
  assert.ok(u >= 0.4 && u <= 0.7, `utilization ${u.toFixed(2)} is in the chapter's 40–70% band`);
  assert.ok(/40–70%/.test(JSON.stringify(rtlToGds)), "the chapter still states the 40–70% band");
  assert.equal(new Set(segs.map((x) => x.net)).size, gantry.NETS.length, "every net is routed");
  for (const x of segs) assert.ok(x.layer === "m1" ? x.a[1] === x.b[1] : x.a[0] === x.b[0], `${x.net}: metal 1 runs along the rows, metal 2 across them`);
  const starts = gantryRig.STAGES.map(gantryRig.stageStart);
  assert.ok(starts.every((t, i) => i === 0 || t > starts[i - 1]), "the stages run in the flow's order");
  for (let t = 0; t <= gantryRig.DURATION; t += 0.05) {
    const st = gantryRig.stateAt(t);
    assert.ok(st.head[2] >= 5 - 1e-9, `t ${t.toFixed(2)}: the head never goes below the die`);
    assert.ok(gantryRig.readoutOf(st).length <= 50, `t ${t.toFixed(2)}: the readout fits`);
    if (st.drawn > 0 && st.stage === "Placement") assert.ok(st.drawn === gantryRig.MARKS.filter((m) => m.kind === "floor").length, "placement starts after the floorplan is drawn");
  }
  const signal = segs.filter((x) => !gantry.NETS.find((n) => n.id === x.net)!.clock);
  assert.equal(Math.round(gantry.wireUm(signal)), 34, "the caption's 34 µm of signal wire");
  assert.equal(Math.round(gantry.wireUm(segs)), 49, "the caption's 49 µm with the clock");
  assert.equal(Math.round(gantry.utilization() * 100), 61, "the caption's 61% of the core");
  const end = gantryRig.stateAt(gantryRig.DURATION);
  assert.equal(end.drawn, gantryRig.MARKS.length, "the run draws every line");
  assert.deepEqual([...end.placed].sort(), gantry.CELLS.map((c) => c.id).sort(), "the run places every cell");
  assert.equal(end.held, null, "the head ends empty");
  assert.equal(gantryRig.readoutOf(end), `Signoff · DRC 0 · LVS clean · ${Math.round(u * 100)}% used`);
  for (const t of [0, 5, 14, 20, 26, 31, 36, gantryRig.DURATION]) {
    const ls = gantryRig.layers(gantryRig.stateAt(t));
    assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "gantry layer ids are unique");
    for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `gantry ${l.id} draws cleanly at ${t}`);
  }
}

// ── the setup/hold rail: the chapter's own window, captureResult's verdicts, and a Q flag that ends where they say ──
{
  const src = readFileSync("components/academy/anim/systems.tsx", "utf8");
  assert.ok(src.includes(`const setup = ${shutter.SETUP}, hold = ${shutter.HOLD}`), "the rail's window is the chapter's SetupHold animation's");
  assert.ok(src.includes(`X(${shutter.CLK_Q})`), "Q changes clk-to-q after the edge, as in the chapter's animation");
  for (let e = -50; e <= 50; e++) {
    const edge = e / 10, r = shutter.resultOf(edge);
    assert.equal(r, captureResult(edge, 1.5, 1), `${edge} ns: the rail's verdict is captureResult's`);
    const end = shutter.qTarget(edge, shutter.SPAN);
    assert.equal(end, r === "new" ? 1 : r === "old" ? 0 : shutter.settlesTo(edge), `${edge} ns: Q ends where the verdict says`);
    assert.equal(shutter.qTarget(edge, shutter.CLK_Q - 0.01), 0, `${edge} ns: Q holds its old value until clk-to-q`);
    if (r === "metastable") assert.equal(shutter.qTarget(edge, (shutter.CLK_Q + shutter.SETTLE) / 2), 0.5, `${edge} ns: metastable Q hangs halfway`);
    assert.equal(shutter.dAt(edge, edge - 0.01), 0, "D is 0 until it changes"); assert.equal(shutter.dAt(edge, edge), 1, "and 1 from then");
    assert.ok(shutter.readoutOf(edge).length <= 50, `${edge} ns: the readout fits`);
  }
  for (const [edge, tau] of [[-3, -5.5], [-3, 2], [0.5, 2], [2, -1], [-1, 4], [4.5, 5.5]]) {
    const ls = shutter.layers({ edge, tau, d: shutter.dAt(edge, tau), shut: tau >= 0 ? 1 : 0, q: shutter.qTarget(edge, tau), shake: 0.9 });
    assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "rail layer ids are unique");
    for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `rail ${l.id} draws cleanly at ${edge}, ${tau}`);
  }
}

// ── the MOSFET flume: its flow is the square law, and the water pinches off exactly when the transistor saturates ──
for (let g = 0; g <= 18; g++) for (let d = 0; d <= 18; d++) {
  const vgs = g / 10, vds = d / 10, r = sluice.idOf(vgs, vds), flow = sluice.flowOf(vgs, vds);
  assert.ok(Math.abs(r.i / (1 + SKY130_TEACH.lambda * vds) - flow) < 1e-12, `${vgs}, ${vds}: the flume's flow is mosCurrent's, before channel-length modulation`);
  const qs = sluice.depthAt(vgs, vds, 0), qd = sluice.depthAt(vgs, vds, 1);
  assert.equal(r.region, qs === 0 ? "off" : qd === 0 && vds > 0 ? "saturation" : "linear", `${vgs}, ${vds}: dry, pinched or running matches the region`);
  for (let x = 0; x < 1; x += 0.1) assert.ok(sluice.depthAt(vgs, vds, x + 0.1) <= sluice.depthAt(vgs, vds, x) + 1e-12, "the water only thins toward the drain");
  if (qd > 0) assert.ok(Math.abs(sluice.sillZ(vgs) + qd * (sluice.drainZ(0) - sluice.drainZ(1)) - sluice.drainZ(vds)) < 1e-9, `${vgs}, ${vds}: unpinched, the water at the sill's end is at the drain's level`);
}
assert.ok(Math.abs(sluice.idOf(1.8, 1.8).i / (1 + SKY130_TEACH.lambda * 1.8) - 0.51e-3) < 0.005e-3, "the chapter's example: about 0.51 mA saturated at V_GS = 1.8 V");

// ── every figure draws, at every pose, without a NaN ──
for (const vin of [0, 0.45, 0.9, 1.35, 1.8]) {
  const s = settleInverter(vin);
  const ls = inv.layers({ vin, vout: s.vout, idd: s.idd });
  assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "layer ids are unique");
  for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `inverter ${l.id} at ${vin} V draws cleanly`);
}
for (const [a, b] of [[0, 0], [1.8, 0], [0, 1.8], [1.8, 1.8], [0.9, 0.9]]) {
  const s = settleNand(a, b);
  const ls = nand.layers({ a, b, vout: s.vout, idd: s.idd });
  assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "NAND layer ids are unique");
  for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `NAND ${l.id} at ${a}, ${b} V draws cleanly`);
}

for (const [cell, line, open, drive, drip] of [[0, 0.5, 0, 0, -1], [1, 0.5, 0, 0, 0.4], [0.55, 0.55, 1, 1, -1], [0, 0, 1, -1, -1], [0.5, 1, 0.3, 0, 0.9]]) {
  const ls = dramRig.layers({ cell, line, open, drive, drip });
  assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "DRAM layer ids are unique");
  for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `DRAM ${l.id} draws cleanly`);
}

for (const turn of [0, 0.3, 0.5, 0.8, 1]) {
  const ls = shiftRig.layers({ bits: [1, 0, 1, 1], input: 1, turn, out: [1, 0, 1, 1, 0] });
  assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "shift register layer ids are unique");
  for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `shift register ${l.id} at ${turn} draws cleanly`);
}

for (const [river, master, slave, swing, lever] of [[0.06, 0.06, 0.06, -1, 0], [0.94, 0.94, 0.06, -1, 1], [0.06, 0.88, 0.82, 1, 0], [0.5, 0.5, 0.5, 0, 0.5], [0.94, 0.3, 0.7, 0.4, 0.2]]) {
  const ls = lockRig.layers({ river, master, slave, swing, lever });
  assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "lock layer ids are unique");
  for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `lock ${l.id} draws cleanly`);
}

for (const [v, turning, t] of [[0, -1, 0], [7, 0, 0.5], [6, 1, 0.5], [4, 2, 0.9], [0, 3, 0.2], [15, -1, 0]]) {
  const ls = odoRig.layers({ odo: { bits: odoRig.bitsOf(v), turning, t, passed: [] } });
  assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "odometer layer ids are unique");
  for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `odometer ${l.id} draws cleanly`);
}

for (const [vgs, vds, phase] of [[0, 0, 0], [0.3, 1.8, 0.5], [1.2, 0, 0], [1.2, 0.3, 0.2], [1.2, 0.75, 0.9], [1.8, 1.8, 0.4], [0.46, 0.01, 0.3]]) {
  const ls = sluice.layers({ vgs, vds, phase });
  assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "flume layer ids are unique");
  for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `flume ${l.id} draws cleanly at ${vgs}, ${vds}`);
}

for (const [state, input, phi, lift] of [[0, 0, 0, 0], [1, 1, 1, 0], [2, 1, 2.5, 1], [3, 0, 3, 0], [2, 0, 3.4, 0.6]]) {
  const ls = camRig.layers({ cam: { ...camRig.restCam(state, input), phi }, finger: input, lift, lever: input, press: 0.5 });
  assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "turntable layer ids are unique");
  for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `turntable ${l.id} draws cleanly`);
}

console.log("figures.check: ok");
