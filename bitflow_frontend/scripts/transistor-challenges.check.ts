/**
 * scripts/transistor-challenges.check.ts — self-check for lib/studio/transistor-challenges.ts
 * (npx tsx scripts/transistor-challenges.check.ts): ids are unique (also against the circuit challenges, since both
 * are recorded as LessonProgress kind "challenge"), every starting size fails, and a search over widths finds a
 * passing answer for each one, so none is impossible. No answers are stored.
 */
import assert from "node:assert/strict";
import { CHALLENGES } from "../lib/studio/circuit-challenges";
import { TRANSISTOR_CHALLENGES, W_MAX, W_MIN, gradeTransistor, snapWidths } from "../lib/studio/transistor-challenges";

const ids = [...CHALLENGES.map((c) => c.id), ...TRANSISTOR_CHALLENGES.map((c) => c.id)];
assert.equal(new Set(ids).size, ids.length, "challenge ids are unique across both lists");
for (const c of TRANSISTOR_CHALLENGES) assert.ok(c.id.startsWith("mos-"), `${c.id}: prefixed mos-`);

// the grader's input is snapped and bounded
assert.deepEqual(snapWidths({ wn: 0.873, wp: 99 }), { wn: 0.87, wp: W_MAX });
assert.deepEqual(snapWidths({ wn: 0, wp: 1 }), { wn: W_MIN, wp: 1 });
assert.equal(snapWidths({ wn: "1", wp: 1 }), null);
assert.equal(snapWidths({ wn: NaN, wp: 1 }), null);
assert.equal(snapWidths(null), null);

// widths to try: dense where answers live, coarser further out
const grid: number[] = [];
for (let w = W_MIN; w <= 3 + 1e-9; w += 0.06) grid.push(Math.round(w * 100) / 100);
for (const c of TRANSISTOR_CHALLENGES) {
  assert.ok(!gradeTransistor(c, c.start).ok, `${c.id}: the starting sizes must not pass`);
  let found: { wn: number; wp: number } | null = null;
  outer: for (const wn of grid) for (const wp of grid) {
    if (gradeTransistor(c, { wn, wp }).ok) { found = { wn, wp }; break outer; }
  }
  assert.ok(found, `${c.id}: no widths up to 3 µm pass`);
  console.log(`  ${c.id}: solvable (e.g. wn ${found!.wn}, wp ${found!.wp})`);
}
console.log("transistor-challenges.check: ok");
