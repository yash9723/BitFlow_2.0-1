/**
 * scripts/figures.check.ts — self-check for the Academy's Anatomy figures (lib/figures): the models behind them tell
 * the truth, and every figure draws at every pose (npx tsx scripts/figures.check.ts).
 */
import assert from "node:assert/strict";
import { TECH, settleInverter, stepInverter, nOpen, pOpen, type InvState } from "../lib/figures/cmos";
import * as inv from "../lib/figures/inverter-rig";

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

// ── every figure draws, at every pose, without a NaN ──
for (const vin of [0, 0.45, 0.9, 1.35, 1.8]) {
  const s = settleInverter(vin);
  const ls = inv.layers({ vin, vout: s.vout, idd: s.idd });
  assert.equal(new Set(ls.map((l) => l.id)).size, ls.length, "layer ids are unique");
  for (const l of ls) assert.ok(!/NaN|undefined|Infinity/.test(l.svg), `inverter ${l.id} at ${vin} V draws cleanly`);
}

console.log("figures.check: ok");
