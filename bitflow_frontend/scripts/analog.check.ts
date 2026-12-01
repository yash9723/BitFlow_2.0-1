/**
 * scripts/analog.check.ts — self-check for lib/analog (npx tsx scripts/analog.check.ts): the transistor solver against
 * the closed-form results a textbook derives from the same square law.
 */
import assert from "node:assert/strict";
import { CMOS_5V, SKY130_TEACH, mosCurrent, type Tech } from "../lib/analog/mos";
import { inputCap, type GateKind, type Sizes } from "../lib/analog/gates";
import { energy, measure, switchingThreshold, transfer, transient } from "../lib/analog/solve";

const t = SKY130_TEACH;
const close = (a: number, b: number, rel: number, what: string) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel, `${what}: ${a} vs ${b}`);

// ---- the device ----
{
  const sat = mosCurrent("n", 1, 0.15, 1.8, 1.8, 0, { ...t, lambda: 0 });
  close(sat.i, (t.kn / 2) * (1 / 0.15) * (1.8 - t.vtn) ** 2, 1e-12, "NMOS saturation current");
  assert.equal(sat.region, "saturation");
  assert.equal(mosCurrent("n", 1, 0.15, 1.8, 0.3, 0, t).region, "off");
  assert.equal(mosCurrent("n", 1, 0.15, 0.1, 1.8, 0, t).region, "linear");
  // symmetric: swapping drain and source reverses the current; a PMOS mirrors an NMOS
  assert.equal(mosCurrent("n", 1, 0.15, 0, 1.8, 0.5, t).i, -mosCurrent("n", 1, 0.15, 0.5, 1.8, 0, t).i);
  const p = mosCurrent("p", 1, 0.15, 1.8, 0, 0, t);   // a = source at VDD, gate low: current flows a → b
  assert.ok(p.i > 0 && p.region === "saturation");
}

// ---- the switching threshold matches the closed form (no channel-length modulation, so it's exact) ----
const flat: Tech = { ...t, lambda: 0 };
for (const [wn, wp] of [[0.42, 0.42], [0.42, 1.05], [0.42, 2], [1, 0.42]]) {
  const r = Math.sqrt((flat.kp * wp) / (flat.kn * wn));
  const expect = (flat.vtn + r * (flat.vdd - flat.vtp)) / (1 + r);
  close(switchingThreshold("inv", { wn, wp, l: 0.15 }, flat), expect, 0.01, `VM for Wn ${wn}, Wp ${wp}`);
}
// Wp/Wn = kn/kp balances it at VDD/2, with or without channel-length modulation
const balanced: Sizes = { wn: 0.42, wp: 0.42 * (t.kn / t.kp), l: 0.15 };
close(switchingThreshold("inv", balanced, t), t.vdd / 2, 0.01, "balanced inverter");
close(switchingThreshold("inv", { wn: 1, wp: 1, l: 0.15 }, CMOS_5V), 2.5, 0.01, "matched 5 V inverter");

// ---- the transfer curve ----
for (const kind of ["inv", "nand2", "nor2"] as GateKind[]) {
  const v = transfer(kind, balanced, t);
  assert.ok(v.converged, `${kind}: Newton converges at every point`);
  assert.ok(v.vout[0] > t.vdd - 1e-3 && v.vout[v.vout.length - 1] < 1e-3, `${kind}: rail to rail`);
  assert.ok(v.vout.every((x, i) => i === 0 || x <= v.vout[i - 1] + 1e-9), `${kind}: falls monotonically`);
}
// with both inputs switching together, series NMOS pull the NAND's threshold up and series PMOS pull the NOR's down;
// with one input switching the shift is small
const vmInv = switchingThreshold("inv", balanced, t);
assert.ok(switchingThreshold("nand2", balanced, t, true) > vmInv + 0.1, "NAND (both inputs): threshold well above the inverter's");
assert.ok(switchingThreshold("nor2", balanced, t, true) < vmInv - 0.1, "NOR (both inputs): threshold well below the inverter's");
assert.ok(switchingThreshold("nand2", balanced, t) > vmInv, "NAND (one input): a little above");
assert.ok(transfer("nand2", balanced, t, 61, true).converged && transfer("nor2", balanced, t, 61, true).converged, "both-input sweeps converge");

// ---- noise margins of a balanced inverter are symmetric and positive ----
const m = measure("inv", balanced, t, 10);
assert.ok(m.nml > 0.4 && m.nmh > 0.4, `noise margins ${m.nml}, ${m.nmh}`);
close(m.nml, m.nmh, 0.05, "symmetric margins");

// ---- energy per up-and-down cycle is C·VDD² (fast edges, so almost no short-circuit current) ----
{
  const cl = 50, w = transient("inv", balanced, t, cl, 1);
  const ctot = cl + 0.42 * t.cj + balanced.wp * t.cj;
  close(energy(w, t), ctot * t.vdd ** 2, 0.03, "energy per cycle");
}

// ---- delay grows linearly with the load ----
{
  const d = [20, 40, 60].map((c) => measure("inv", balanced, t, c, 5).tpd);
  close(d[2] - d[1], d[1] - d[0], 0.05, "delay is linear in load");
  assert.ok(d[1] > d[0], "more load, more delay");
  // doubling both widths roughly halves the delay into a big load
  const big = measure("inv", { ...balanced, wn: 0.84, wp: balanced.wp * 2 }, t, 60, 5).tpd;
  close(big, d[2] / 2, 0.15, "twice as wide, about half the delay");
}
// a balanced inverter rises and falls alike
close(m.tpHL, m.tpLH, 0.1, "balanced inverter: equal delays");

// ---- stacks: two NMOS in series pull down slower, two PMOS in series pull up slower ----
{
  const inv = measure("inv", balanced, t, 30, 5), nand = measure("nand2", balanced, t, 30, 5), nor = measure("nor2", balanced, t, 30, 5);
  assert.ok(nand.tpHL > inv.tpHL * 1.4, `NAND pull-down ${nand.tpHL} vs inverter ${inv.tpHL}`);
  assert.ok(nor.tpLH > inv.tpLH * 1.4, `NOR pull-up ${nor.tpLH} vs inverter ${inv.tpLH}`);
  assert.equal(inv.cinFf, inputCap(balanced, t));
}

console.log("analog.check: ok");
