/**
 * scripts/inkworks.check.ts — the Academy's 3D drawings (public/ink, lib/academy/ink.ts):
 * phase boundaries come from the physics and are in order, the words shown before the drawing
 * loads match the drawing's own, and each mechanism behaves like the real circuit.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { INK_FIGURES, INK_IDS } from "../lib/academy/ink";
import { ANIM_IDS } from "../lib/academy/anim";

const MECH = path.join(__dirname, "..", "public", "ink", "js", "mechanisms");
const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

(async () => {
  // ── Every figure has its mechanism, its anim id, and the same phases in words ──
  for (const id of INK_IDS) {
    assert.ok((ANIM_IDS as readonly string[]).includes(id), `${id} is a chapter animation`);
    const fig = INK_FIGURES[id];
    const file = path.join(MECH, `${fig.mechanism}.js`);
    assert.ok(fs.existsSync(file), `${id}: ${file} exists`);
    const mod = await import(pathToFileURL(file).href);
    const mech = mod.default;
    assert.equal(mech.id, fig.mechanism);
    assert.deepEqual(mech.phases.map((p: { name: string; text: string }) => ({ name: p.name, text: p.text })), fig.phases, `${id}: the words match the drawing`);
    for (const p of fig.phases) assert.ok(!/[—–]/.test(p.text + p.name), `${id}: no dashes in "${p.name}"`);
    const b: number[] = mech.bounds({ mech: {}, input: mech.driver.input });
    assert.equal(b.length, mech.phases.length, `${id}: one boundary per phase`);
    assert.equal(b[0], 0, `${id}: the cycle starts a phase`);
    for (let i = 1; i < b.length; i++) assert.ok(b[i] > b[i - 1] && b[i] < mech.cycle, `${id}: boundaries in order inside the cycle`);
    assert.equal(mech.meta.layout, "figure");
    for (const s of mech.speeds) assert.ok(mech.speedNames?.[s], `${id}: speed ${s} has a name (the drawing isn't real time)`);
  }

  // ── CMOS inverter: the boundaries are the thresholds; never both on outside the crossovers ──
  const cmos = await import(pathToFileURL(path.join(MECH, "cmos-inverter.js")).href);
  const { BOUNDS, VDD, VTN, VTP, vin, gn, gp, vout, currents } = cmos;
  assert.ok(close(BOUNDS[1], 120, 1e-9) && close(BOUNDS[2], 180, 1e-9) && close(BOUNDS[3], 300, 1e-9), `bounds ${BOUNDS}`);
  assert.ok(close(vin(BOUNDS[0]), VTN) && close(vin(BOUNDS[1]), VTN), "output high ends where the input reaches the NMOS threshold");
  assert.ok(close(vin(BOUNDS[2]), VDD - VTP) && close(vin(BOUNDS[3]), VDD - VTP), "switching ends where the PMOS turns off");
  for (let phi = 0.25; phi < 360; phi += 0.5) {   // between the boundaries, not on them
    const x = vin(phi), both = gn(x) > 0 && gp(x) > 0;
    const crossover = (phi > BOUNDS[1] && phi < BOUNDS[2]) || (phi > BOUNDS[3] && phi < 360);
    if (!crossover) assert.ok(!both, `both on at ${phi}°, outside a crossover`);
    else assert.ok(both, `not both on at ${phi}°, inside a crossover`);
  }
  // Light load: the output follows the input. Heavy load: it lags.
  assert.ok(vout(60, 1) > 0.97 * VDD && vout(240, 1) < 0.03 * VDD, "light load: full swing");
  assert.ok(vout(185, 8) > vout(185, 1) + 0.3, "heavy load: still high just after switching down");
  assert.ok(close(vout(0, 3), vout(360, 3), 1e-3), "periodic steady state");
  assert.ok(currents(240, 1).ip < 0.01 && currents(60, 1).ip < 0.01, "no static current when settled");
  assert.ok(currents(150, 2).through > 0, "shoot-through while both conduct");

  // ── DRAM: reading at 64 ms works, far too late it doesn't; levels are continuous ──
  const dram = await import(pathToFileURL(path.join(MECH, "dram-cell.js")).href);
  assert.equal(dram.readsAs(64), 1, "refreshed every 64 ms: still reads 1");
  assert.equal(dram.readsAs(160), 0, "160 ms: the 1 has leaked into a 0");
  assert.ok(dram.shared(1) < 1 && dram.shared(1) > 0.5, "charge sharing moves the bit line only a little");
  for (const ms of [8, 64, 160])
    for (const at of [150, 200, 260]) {
      const a = dram.cell(at - 1e-6, ms), z = dram.cell(at, ms);
      assert.ok(close(a.q, z.q, 1e-3) && close(a.b, z.b, 1e-3), `DRAM continuous at ${at}° (${ms} ms)`);
    }
  assert.equal(dram.cell(100, 64).word, false);
  assert.equal(dram.cell(170, 64).word, true);
  assert.equal(dram.cell(300, 64).word, false);
  assert.ok(close(dram.cell(359.9, 64).b, 0.5, 1e-2), "bit line back at half the supply");

  // ── Shift register: one place per edge, all at once; the outputs change after clock-to-Q ──
  const sr = await import(pathToFileURL(path.join(MECH, "shift-register.js")).href);
  const pat = "10110010";
  assert.equal(sr.edges(40), 0); assert.equal(sr.edges(120), 1); assert.equal(sr.edges(479), 1); assert.equal(sr.edges(480), 2);
  assert.deepEqual(sr.contents(pat, 0), [0, 0, 0, 0]);
  assert.deepEqual(sr.contents(pat, 1), [1, 0, 0, 0]);
  assert.deepEqual(sr.contents(pat, 4), [1, 1, 0, 1], "Q1 holds the newest bit");
  assert.deepEqual(sr.contents(pat, 5).slice(1), sr.contents(pat, 4).slice(0, 3), "every bit moves one place per edge");
  assert.deepEqual(sr.shown(pat, 360 * 3 + 130), sr.contents(pat, 3), "just after the edge, Q hasn't changed yet");
  assert.deepEqual(sr.shown(pat, 360 * 3 + 160), sr.contents(pat, 4), "after clock-to-Q, it has");
  assert.equal(sr.patternOf(0), "10110010");
  assert.equal(sr.patternOf(1), "10000000");

  console.log("inkworks: ok");
})().catch((e) => { console.error(e); process.exit(1); });
