/**
 * lib/checks-server.ts — runs a check run's steps (lib/checks.ts) on the simulator backend, one after another,
 * and turns each answer into findings at file:line. Server only (lib/backend.ts signs every call).
 * A step that can't run (backend down, timeout) is "error", never "pass".
 */
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { asicOnBackend, equivalenceOnBackend, metricsOnBackend, rtlOnBackend, simulateOnBackend } from "@/lib/backend";
import { checkCdc } from "@/lib/cdc";
import { parseDiagnostics, type Diagnostic } from "@/lib/diagnostics";
import { failureSummary, sentinelPassed } from "@/lib/regression";
import { combineSources, locate, neededFiles, overall, STEP_NAMES, type CheckReport, type Finding, type Manifest, type Origin, type Step, type StepId } from "@/lib/checks";

/** sha256 of a manifest and every file it reads: the same inputs give the same hash (CheckRun.inputsSha, IpVersion.sha256). */
export function inputsSha(m: Manifest, files: Record<string, string>): string {
  const hash = crypto.createHash("sha256").update(JSON.stringify(m));
  for (const p of neededFiles(m)) hash.update(`\0${p}\0${files[p]}`);
  return hash.digest("hex");
}

/**
 * A check run, recorded: the row is written as "running" first (so one that outlives the function's time limit still
 * shows), then the checks run and the report is stored. Used by POST /api/checks and IP publishing (app/api/ip).
 */
export async function recordRun(userId: string, m: Manifest, files: Record<string, string>,
                                meta: { source: string; label: string | null; commitSha: string | null }) {
  const sha = inputsSha(m, files);
  const run = await prisma.checkRun.create({
    data: { id: crypto.randomBytes(9).toString("base64url"), userId, ...meta, manifest: JSON.stringify(m), inputsSha: sha },
    select: { id: true },
  });
  const report = await runChecks(m, files);
  await prisma.checkRun.update({ where: { id: run.id }, data: { status: report.status, report: JSON.stringify(report), finishedAt: new Date() } });
  return { id: run.id, report, sha };
}

/** design.v diagnostics as findings in the source files they came from. */
const designFindings = (diags: Diagnostic[], origin: Origin[]): Finding[] => diags.map((d) => {
  const at = locate(origin, d.line);
  return { file: at?.file ?? null, line: at?.line ?? null, severity: d.severity, message: d.message };
});

/** An empty top-level testbench: lint only needs design.v to compile. */
const LINT_TB = "module __bitflow_lint_tb;\nendmodule\n";

type StepOut = Omit<Step, "id" | "name" | "durationMs">;

async function timed(id: StepId, run: () => Promise<StepOut>): Promise<Step> {
  const t0 = Date.now();
  try {
    return { id, name: STEP_NAMES[id], ...(await run()), durationMs: Date.now() - t0 };
  } catch (e) {
    return { id, name: STEP_NAMES[id], status: "error", summary: `Couldn't run: ${e instanceof Error ? e.message : String(e)}`, findings: [], durationMs: Date.now() - t0 };
  }
}

const backendError = (r: { status: number; data: any }, what: string): StepOut | null =>
  r.status === 200 ? null : { status: "error", summary: `${what}: the simulator answered ${r.status}${r.data?.detail ? ` (${String(r.data.detail).slice(0, 160)})` : ""}.`, findings: [] };

export async function runChecks(m: Manifest, files: Record<string, string>): Promise<CheckReport> {
  const { text, origin } = combineSources(m, files);
  const steps: Step[] = [];
  const skip = (id: StepId, why: string) => steps.push({ id, name: STEP_NAMES[id], status: "skip", summary: why, findings: [], durationMs: 0 });

  if (m.checks.lint) steps.push(await timed("lint", async () => {
    const r = await simulateOnBackend({ design_v: text, testbench_v: LINT_TB, timeout: 10, lint: true });
    const err = backendError(r, "Lint"); if (err) return err;
    const findings = designFindings(parseDiagnostics(r.data?.stdout).design, origin);
    const errors = findings.filter((f) => f.severity === "error").length;
    const warnings = findings.length - errors;
    return { status: errors ? "fail" : "pass", findings,
             summary: errors ? `${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}.` : warnings ? `${warnings} warning${warnings === 1 ? "" : "s"}, no errors.` : "Clean." };
  }));

  if (!m.tests.length) skip("tests", "No tests in the manifest.");
  else steps.push(await timed("tests", async () => {
    const tests: NonNullable<Step["tests"]> = [];
    const findings: Finding[] = [];
    for (const t of m.tests) {
      const r = await simulateOnBackend({ design_v: text, testbench_v: files[t.testbench], timeout: 30, testbench_language: t.language });
      if (r.status !== 200) { tests.push({ name: t.name, passed: false, summary: `The simulator answered ${r.status}.` }); continue; }
      const stdout = String(r.data?.stdout ?? "");
      const passed = sentinelPassed(!!r.data?.success, stdout);
      const summary = passed ? null : failureSummary(!!r.data?.success, stdout);
      tests.push({ name: t.name, passed, summary });
      if (!passed) {
        const d = parseDiagnostics(stdout);
        findings.push(...designFindings(d.design, origin),
          ...d.tb.map((x) => ({ file: t.testbench, line: x.line, severity: x.severity, message: x.message })),
          { file: t.testbench, line: null, severity: "error", message: `${t.name}: ${summary ?? "failed"}` });
      }
    }
    const failed = tests.filter((t) => !t.passed).length;
    return { status: failed ? "fail" : "pass", tests, findings, summary: failed ? `${failed} of ${tests.length} failed.` : `All ${tests.length} passed.` };
  }));

  if (m.checks.cdc) steps.push(await timed("cdc", async () => {
    const r = await rtlOnBackend(text);
    const err = backendError(r, "RTL netlist"); if (err) return err;
    if (!r.data?.ok) return { status: "error", summary: `Couldn't read the design: ${String(r.data?.error ?? "").slice(0, 300)}`, findings: [] };
    const report = checkCdc(r.data.netlist, [{ name: "design.v", text }]);
    const findings: Finding[] = report.issues.filter((i) => i.severity !== "ok").map((i) => {
      const at = i.file === "design.v" && i.line ? locate(origin, i.line) : null;
      return { file: at?.file ?? null, line: at?.line ?? null, severity: i.waived ? "note" : i.severity === "error" ? "error" : "warning",
               message: `${i.kind} crossing ${i.from} (${i.fromDomain}) -> ${i.to} (${i.toDomain})${i.bits > 1 ? `, ${i.bits} bits` : ""}${i.waived ? `, waived: ${i.waived}` : ""}` };
    });
    const errors = findings.filter((f) => f.severity === "error").length;
    return { status: errors ? "fail" : "pass", findings, metrics: { domains: report.domains.length },
             summary: report.domains.length < 2 ? "One clock domain: nothing crosses." : errors ? `${errors} unsafe crossing${errors === 1 ? "" : "s"}.` : "Every crossing is synchronised or waived." };
  }));

  if (m.checks.synth) steps.push(await timed("synth", async () => {
    const r = await metricsOnBackend(text);
    const err = backendError(r, "Synthesis"); if (err) return err;
    if (!r.data?.ok) return { status: "fail", summary: "Doesn't synthesize.", findings: [{ file: null, line: null, severity: "error", message: String(r.data?.error ?? "").slice(0, 2000) }] };
    const { gates, ffBits, depth, areaUm2 } = r.data;
    return { status: "pass", findings: [], metrics: { gates, ffBits, depth, areaUm2: areaUm2 ?? null },
             summary: `${gates} gates, ${ffBits} flip-flop bits, logic depth ${depth}.` };
  }));

  if (!m.checks.sta) skip("sta", "No clock period in the manifest (checks.sta.clockPeriodNs).");
  else steps.push(await timed("sta", async () => {
    const sta = m.checks.sta!;
    const r = await asicOnBackend({ design_v: text, testbench_v: null, period_ns: sta.clockPeriodNs, clock: sta.clock });
    const err = backendError(r, "Timing"); if (err) return err;
    if (!r.data?.ok) return { status: "error", summary: String(r.data?.error ?? "Timing analysis failed.").slice(0, 300), findings: [] };
    const t = r.data.timing ?? {};
    const wns = typeof t.wnsNs === "number" ? t.wnsNs : null;
    const met = wns === null || wns >= 0;
    return {
      status: met ? "pass" : "fail", findings: met ? [] : [{ file: null, line: null, severity: "error", message: `Misses ${sta.clockPeriodNs} ns by ${(-wns!).toFixed(3)} ns (worst negative slack).` }],
      metrics: { areaUm2: r.data.areaUm2 ?? null, cells: r.data.cells ?? null, fmaxMhz: t.fmaxMhz ?? null, wnsNs: wns, powerMw: typeof r.data.power?.total === "number" ? +(r.data.power.total * 1000).toPrecision(4) : null },   // OpenSTA reports watts
      summary: `${r.data.areaUm2} µm², ${t.fmaxMhz ? `Fmax ${t.fmaxMhz} MHz` : "no clock path"}${met ? "" : `, misses ${sta.clockPeriodNs} ns`}.`,
    };
  }));

  if (m.checks.equivalence) steps.push(await timed("equivalence", async () => {
    const eq = m.checks.equivalence!;
    const r = await equivalenceOnBackend(files[eq.reference], text, eq.cycles);
    const err = backendError(r, "Equivalence"); if (err) return err;
    const d = r.data ?? {};
    if (d.status === "differs") return { status: "fail", summary: `Differs from ${eq.reference} at cycle ${d.cycles}.`,
      findings: [{ file: null, line: null, severity: "error", message: `The design and ${eq.reference} give different outputs ${d.cycles} cycle${d.cycles === 1 ? "" : "s"} after reset.` }] };
    if (d.status === "no_difference") return { status: "pass", findings: [], metrics: { cycles: d.cycles, proven: d.proven ? "yes" : "no" },
      summary: d.proven ? `Proven equivalent to ${eq.reference}.` : `No difference from ${eq.reference} in ${d.cycles} cycles (not proven for all).` };
    return { status: "error", summary: `Couldn't decide: ${String(d.reason ?? "unknown")}.`, findings: [] };
  }));

  return { status: overall(steps), steps };
}
