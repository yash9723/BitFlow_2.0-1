/**
 * lib/regression.ts — regression suites (components/TestsPanel.tsx): a project's named testbenches,
 * run together, and their results across runs. Pure, so scripts/regression.check.ts tests it and the
 * browser can use it (lib/grading.ts, which imports server-only modules, re-exports sentinelPassed).
 */

/** Single-testbench verdict: "ALL TESTS PASSED", or no FAIL lines. */
export function sentinelPassed(success: boolean, stdout: string): boolean {
  return (
    success &&
    (stdout.includes("ALL TESTS PASSED") ||
      (!stdout.includes("FAIL") && !stdout.includes("TESTS FAILED")))
  );
}

/** A short reason for a failing run: the first FAIL / error line, else the run's status. */
export function failureSummary(success: boolean, stdout: string): string {
  const line = stdout.split("\n").map((l) => l.trim()).find((l) => /\bFAIL|TESTS FAILED|\[ERROR\]|error:/i.test(l));
  return (line ?? (success ? "Failed" : "Didn't compile or run")).slice(0, 200);
}

export interface RunRow { testCaseId: string; batchId: string; passed: boolean; createdAt: string; versionId: string | null; summary?: string | null }
export interface Batch { id: string; at: string; versionId: string | null }
export interface Matrix {
  /** Oldest first: one column per "Run all". */
  batches: Batch[];
  /** testCaseId → batchId → the run. */
  cells: Map<string, Map<string, RunRow>>;
}

/** The last `limit` runs-of-all, oldest first, and each test's result in each. */
export function buildMatrix(runs: RunRow[], limit = 8): Matrix {
  const byBatch = new Map<string, Batch>();
  for (const r of runs) {
    const b = byBatch.get(r.batchId);
    if (!b || r.createdAt < b.at) byBatch.set(r.batchId, { id: r.batchId, at: r.createdAt, versionId: r.versionId });
  }
  const batches = [...byBatch.values()].sort((a, b) => a.at.localeCompare(b.at)).slice(-limit);
  const keep = new Set(batches.map((b) => b.id));
  const cells = new Map<string, Map<string, RunRow>>();
  for (const r of runs) {
    if (!keep.has(r.batchId)) continue;
    if (!cells.has(r.testCaseId)) cells.set(r.testCaseId, new Map());
    cells.get(r.testCaseId)!.set(r.batchId, r);
  }
  return { batches, cells };
}

/**
 * Where a test broke: the first run of the failing streak it's in now, if it passed before that.
 * "never" if it has failed every time it ran; null if its latest run passed (or it never ran).
 */
export function firstBreak(m: Matrix, testCaseId: string): Batch | "never" | null {
  const row = m.cells.get(testCaseId);
  const ran = m.batches.filter((b) => row?.has(b.id));
  if (!ran.length || row!.get(ran[ran.length - 1].id)!.passed) return null;
  let i = ran.length - 1;
  while (i > 0 && !row!.get(ran[i - 1].id)!.passed) i--;
  return i === 0 ? "never" : ran[i];
}
