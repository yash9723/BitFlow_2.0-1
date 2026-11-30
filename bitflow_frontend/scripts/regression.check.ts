/**
 * scripts/regression.check.ts — regression suites (lib/regression.ts): the verdict, the runs table,
 * and which run a test broke in.
 */
import assert from "node:assert/strict";
import { buildMatrix, failureSummary, firstBreak, sentinelPassed, type RunRow } from "../lib/regression";

assert.equal(sentinelPassed(true, "ALL TESTS PASSED"), true);
assert.equal(sentinelPassed(true, "ok\nFAIL: q=3"), false);
assert.equal(sentinelPassed(false, "ALL TESTS PASSED"), false, "a run that didn't finish never passes");
assert.equal(failureSummary(true, "PASS a\nFAIL: count got 10 exp 5\nFAIL: b"), "FAIL: count got 10 exp 5");
assert.equal(failureSummary(false, "nothing useful"), "Didn't compile or run");

const run = (t: string, b: number, passed: boolean, v: string | null = null): RunRow =>
  ({ testCaseId: t, batchId: `b${b}`, passed, createdAt: `2026-12-01T10:0${b}:00.000Z`, versionId: v });
const runs = [
  run("reset", 1, true), run("wrap", 1, true),
  run("reset", 2, true, "v2"), run("wrap", 2, false, "v2"),
  run("reset", 3, true, "v3"), run("wrap", 3, false, "v3"),
  run("hold", 3, false, "v3"),
];
const m = buildMatrix(runs);
assert.deepEqual(m.batches.map((b) => b.id), ["b1", "b2", "b3"], "oldest run first");
assert.equal(firstBreak(m, "reset"), null, "passing now: nothing broke");
assert.deepEqual(firstBreak(m, "wrap"), { id: "b2", at: "2026-12-01T10:02:00.000Z", versionId: "v2" }, "broke in the first run of its failing streak");
assert.equal(firstBreak(m, "hold"), "never", "added failing, never passed");
assert.equal(firstBreak(m, "missing"), null);
assert.deepEqual(buildMatrix(runs, 2).batches.map((b) => b.id), ["b2", "b3"], "only the latest runs are shown");

console.log("regression: ok");
