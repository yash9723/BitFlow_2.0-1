/** scripts/fsrs.check.ts — self-check for lib/fsrs.ts (npx tsx scripts/fsrs.check.ts). */
import assert from "node:assert/strict";
import { intervalDays, isGrade, preview, retrievability, review, type Grade } from "../lib/fsrs";

const DAY = 86_400_000;
const t0 = new Date("2026-01-01T00:00:00Z");
const days = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY);

// Retrievability is exactly 0.9 after `stability` days, and the interval then equals the stability.
assert.ok(Math.abs(retrievability(10, 10) - 0.9) < 1e-9);
assert.equal(intervalDays(10), 10);
assert.equal(intervalDays(0.2), 1, "never less than a day");
assert.equal(intervalDays(1e6), 365 * 3, "capped at three years");

// First review: FSRS-5 default initial stabilities 0.40, 1.18, 3.17, 15.69 days.
const first = Object.fromEntries(([1, 2, 3, 4] as Grade[]).map((g) => [g, review(null, g, t0)]));
assert.equal(first[1].due.getTime() - t0.getTime(), 10 * 60_000, "Again: back in 10 minutes");
assert.equal(days(t0, first[2].due), 1);
assert.equal(days(t0, first[3].due), 3);
assert.equal(days(t0, first[4].due), 16);
assert.ok(first[1].difficulty > first[3].difficulty && first[3].difficulty > first[4].difficulty);
for (const g of [1, 2, 3, 4]) assert.equal(first[g].reps, 1);
assert.equal(first[1].lapses, 0, "a first Again isn't a lapse");

// Reviewing on time: Easy > Good > Hard, and remembering grows stability.
const onTime = new Date(first[3].due);
const next = Object.fromEntries(([1, 2, 3, 4] as Grade[]).map((g) => [g, review(first[3], g, onTime)]));
assert.ok(next[4].stability > next[3].stability && next[3].stability > next[2].stability);
assert.ok(next[3].stability > first[3].stability, "Good on time grows stability");
assert.ok(next[1].stability <= first[3].stability, "forgetting never raises stability");
assert.equal(next[1].lapses, 1);
assert.ok(days(onTime, next[3].due) >= 8, `Good after 3 days schedules ${days(onTime, next[3].due)} d`);

// A long Good streak keeps spacing out and stays bounded.
let s = first[3];
let last = 0;
for (let i = 0; i < 12; i++) {
  s = review(s, 3, s.due);
  const gap = days(s.lastReview, s.due);
  assert.ok(gap >= last, "intervals never shrink on Good");
  last = gap;
}
assert.ok(last <= 365 * 3);
assert.ok(s.difficulty >= 1 && s.difficulty <= 10);

// Same-day repeat doesn't explode stability.
const again = review(first[3], 3, new Date(t0.getTime() + 60_000));
assert.ok(again.stability < first[3].stability * 2);

// Labels and guard.
const p = preview(null, t0);
assert.equal(p[1], "10 min");
assert.equal(p[3], "3 d");
assert.ok(isGrade(3) && !isGrade(0) && !isGrade("3"));

console.log("fsrs ok");
