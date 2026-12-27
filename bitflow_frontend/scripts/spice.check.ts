/**
 * scripts/spice.check.ts — the simulator of /analog (public/analog/*.bin, lib/analog/engine.ts) against Debian's ordinary ngspice, whose answers for 28 random circuits are in
 * spice.ref.json; and the circuits themselves: each misses its goals at the start, can be solved, and is drawn with the sizes it's simulated with.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { CIRCUITS, SHEET, STRIPE, measure, met, sizesOf, startOf } from "@/lib/analog/circuits";
import { simulator } from "@/lib/analog/engine";
import { fingersOf, siliconOf } from "@/lib/analog/silicon";
import { nameOf, wrongWires } from "./analog-wires";
import ref from "./spice.ref.json";

/** One answer for each, only here. */
const GOOD: Record<string, Record<string, number>> = { mirror: { w: 3.38, l: 3.47 }, clock: { wn: 0.42, wp: 0.63, l: 0.22 }, amplifier: { w1: 10.18, l1: 0.85, w3: 1.46, l3: 0.95, w5: 1.42, ib: 11.46 }, converter: { p1: 0.45, n1: 3.1, p2: 0.52, n2: 0.42, p3: 7.18, n3: 0.42 }, comparator: { wi: 6.2, wn: 1.27, wp: 0.86, wt: 6.5 }, reference: { w2: 35.91, r1: 96.22, r2: 189.24, lp: 2.21 } };
(async () => {
  const file = (n: string) => gunzipSync(readFileSync(join(__dirname, `../public/analog/${n}.bin`))), s = await simulator(file("spice"), file("models").toString("utf8")); let n = 0, worst = 0;
  const near = (got: number[], want: number[], floor: number, what: string) => { const d = Math.hypot(...got.map((g, i) => g - want[i])) / Math.max(Math.hypot(...want), floor); n++; worst = Math.max(worst, d); assert.ok(d < 1e-4, `${what}: ${got}, and the ordinary ngspice says ${want}`); };
  for (const [i, c] of (ref as { kind: string; net: string[]; do: string; curves: string[]; at: number[]; want: number[][] }[]).entries()) s.solve(c.net, [c.do], (get) => {
    if (c.kind === "devices") c.curves.forEach((v, k) => near([get.one(v)], c.want[k], 1e-12, `case ${i} ${v}`));
    else if (c.kind === "ring") { const t = get("time"), v = get("n0"), up: number[] = []; for (let k = 1; k < t.length; k++) if (v[k - 1] < 0.9 && v[k] >= 0.9) up.push(t[k - 1] + ((0.9 - v[k - 1]) / (v[k] - v[k - 1])) * (t[k] - t[k - 1])); near([(up[up.length - 1] - up[1]) / (up.length - 2)], c.want[0], 0, `case ${i}`); }
    else c.curves.forEach((v, k) => { const y = c.kind === "ota" ? get.both(v) : get(v); c.at.forEach((p, j) => c.kind === "ota" ? near([y[2 * p], y[2 * p + 1]], [c.want[1 + 2 * k][j], c.want[2 + 2 * k][j]], 1e-6, `case ${i} ${v}`) : near([y[p]], [c.want[1 + k][j]], 1e-9, `case ${i} ${v}`)); });
  });
  assert.throws(() => s.solve(["r1 a 0 1k", "v1 a 0 1"], ["op"], (get) => get("nothing")), /has no nothing/); assert.equal(s.solve(["r1 a 0 1k", "v1 a 0 1"], ["op"], (get) => get.one("v1#branch"))[0], -1e-3);      // an error leaves it fit for the next
  assert.deepEqual(CIRCUITS.map((c) => c.n), CIRCUITS.map((_, i) => i + 1));
  for (const c of CIRCUITS) {
    const first = measure(s, c, startOf(c)).values, k = sizesOf(c, GOOD[c.id])!, good = measure(s, c, k); assert.ok(c.goals.some((g) => !met(g, first[g.key])), `${c.id} is solved at the start`); for (const g of c.goals) { assert.ok(met(g, good.values[g.key]), `${c.id}: ${g.key} is ${good.values[g.key]}`); assert.ok(g.lo < g.at && g.at < g.hi); }
    assert.equal(sizesOf(c, {}), null); assert.equal(sizesOf(c, "x"), null); for (const q of c.knobs) { assert.equal(sizesOf(c, { ...k, [q.key]: 1e9 })![q.key], q.hi); assert.equal(sizesOf(c, { ...k, [q.key]: NaN }), null); assert.ok(q.start >= q.lo && q.start <= q.hi); }
    // the drawing: to scale, whole, and inside its piece, at every end of every size
    for (const sizes of [startOf(c), k, Object.fromEntries(c.knobs.map((q) => [q.key, q.lo])), Object.fromEntries(c.knobs.map((q) => [q.key, q.hi]))]) { const d = siliconOf(c.id, sizes); assert.ok(d.blocks.every(Number.isFinite)); for (let i = 0; i < d.blocks.length; i += 9) for (const [a, b, most] of [[0, 3, d.w], [1, 4, d.h]]) assert.ok(d.blocks[i + a] >= -1e-3 && d.blocks[i + b] <= most + 1e-3 && d.blocks[i + a] < d.blocks[i + b], `${c.id} ${JSON.stringify(sizes)}: a block sticks out`);
      assert.deepEqual(wrongWires(c, sizes), [], `${c.id} ${JSON.stringify(sizes)} isn't wired as it's simulated`);
      const net = new Map(c.net(sizes).map((l) => l.split(" ")).map((l) => [l[0], l])); for (const x of d.spots) { if (x.kind === "r") { const y = net.get(x.id.toLowerCase())!, want = (Number(y[4].slice(2, -1)) * 1e3 * STRIPE) / SHEET, long = ((x.box[2] - x.box[0]) / d.k - STRIPE) * x.fingers; assert.ok(Math.abs(long / want - 1) < 1e-3, `${c.id} ${x.id} is ${long} µm long, and should be ${want}`); continue; }
        const line = net.get(nameOf(c.id, x.id))!, v = (k: string) => parseFloat(line.find((y) => y.startsWith(`${k}=`))!.slice(k.length + 1)), w = v("w"), l = v("l"), twice = v("m"); assert.equal(x.l, l); assert.equal(x.fingers, fingersOf(w, l) * twice); assert.ok(Math.abs(((x.box[3] - x.box[1]) / d.k) * x.fingers - w * twice) < 1e-3, `${c.id} ${x.id} is drawn too wide or too narrow`); } }
  }
  console.log(`spice: ${n} numbers as the ordinary ngspice has them, the worst ${(worst * 100).toExponential(1)} % off; ${CIRCUITS.length} circuits that can be solved`);
})().catch((e) => { console.error(e); process.exit(1); });
