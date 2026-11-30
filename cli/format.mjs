/**
 * cli/format.mjs — how the `bitflow` CLI prints a check report (bitflow_frontend/lib/checks.ts CheckReport):
 * plain text for people, GitHub workflow commands for annotations on a pull request, and JUnit XML for CI test
 * views. Pure; self-check: bitflow_frontend/scripts/cli.check.ts.
 */

const MARK = { pass: "✓", fail: "✗", error: "!", skip: "-" };

export function text(report, url) {
  const out = [];
  for (const s of report.steps) {
    out.push(`${MARK[s.status] ?? "?"} ${s.name}: ${s.summary}`);
    for (const t of s.tests ?? []) out.push(`    ${t.passed ? "✓" : "✗"} ${t.name}${t.summary ? ` — ${t.summary}` : ""}`);
    for (const f of s.findings) out.push(`    ${where(f)}${f.severity}: ${f.message}`);
    if (s.metrics) out.push(`    ${Object.entries(s.metrics).filter(([, v]) => v != null).map(([k, v]) => `${k}=${v}`).join("  ")}`);
  }
  out.push("", `${report.status.toUpperCase()}${url ? `  ${url}` : ""}`);
  return out.join("\n");
}

const where = (f) => (f.file ? `${f.file}${f.line ? `:${f.line}` : ""}: ` : "");

// GitHub workflow commands: data escapes %, CR and LF; property values also escape ":" and ",".
const escData = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escProp = (s) => escData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
const LEVEL = { error: "error", warning: "warning", note: "notice" };

export function github(report) {
  const out = [];
  for (const s of report.steps) {
    for (const f of s.findings) {
      const props = [f.file && `file=${escProp(f.file)}`, f.file && f.line && `line=${f.line}`, `title=${escProp(`BitFlow ${s.name}`)}`].filter(Boolean);
      out.push(`::${LEVEL[f.severity] ?? "notice"} ${props.join(",")}::${escData(f.message)}`);
    }
    if ((s.status === "error") && !s.findings.length) out.push(`::error title=${escProp(`BitFlow ${s.name}`)}::${escData(s.summary)}`);
  }
  return out.join("\n");
}

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** One testcase per step, and one per testbench within the tests step. */
export function junit(report) {
  const cases = [];
  for (const s of report.steps) {
    const time = (s.durationMs / 1000).toFixed(3);
    if (s.id === "tests" && s.tests?.length) {
      for (const t of s.tests) {
        cases.push(`    <testcase classname="bitflow.tests" name="${xml(t.name)}">${t.passed ? "" : `<failure message="${xml(t.summary ?? "failed")}"/>`}</testcase>`);
      }
      continue;
    }
    const detail = s.findings.map((f) => `${where(f)}${f.severity}: ${f.message}`).join("\n");
    const body = s.status === "fail" ? `<failure message="${xml(s.summary)}">${xml(detail)}</failure>`
      : s.status === "error" ? `<error message="${xml(s.summary)}"/>`
      : s.status === "skip" ? `<skipped message="${xml(s.summary)}"/>` : "";
    cases.push(`    <testcase classname="bitflow" name="${xml(s.name)}" time="${time}">${body}</testcase>`);
  }
  const count = (re) => cases.filter((c) => re.test(c)).length;
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<testsuites>`,
    `  <testsuite name="bitflow" tests="${cases.length}" failures="${count(/<failure/)}" errors="${count(/<error/)}" skipped="${count(/<skipped/)}">`,
    ...cases,
    `  </testsuite>`,
    `</testsuites>`,
    "",
  ].join("\n");
}

/** The process exit code for a report: 0 pass, 1 fail, 2 couldn't run. */
export const exitCode = (report) => (report.status === "pass" ? 0 : report.status === "fail" ? 1 : 2);

/** Every file a manifest names, as lib/checks.ts neededFiles does (the server checks the manifest itself). */
export function filesOf(manifest) {
  const list = [...(manifest.sources ?? []), ...(manifest.tests ?? []).map((t) => t.testbench)];
  if (manifest.checks?.equivalence?.reference) list.push(manifest.checks.equivalence.reference);
  return [...new Set(list.filter((p) => typeof p === "string"))];
}

export const COMMENT_MARKER = "<!-- bitflow-check -->";
const HEAD = { pass: "✅ All checks passed", fail: "❌ Checks failed", error: "⚠️ Some checks couldn't run" };
const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const num = (v) => (v === null || v === undefined ? "–" : String(v));
const signed = (v) => (v > 0 ? `+${v}` : String(v));

/**
 * Markdown for a job summary or a pull-request comment: each step, the change from the baseline run
 * (comparison from POST /api/checks), and the first findings. Starts with COMMENT_MARKER so the Action can find
 * and update its own comment instead of adding one per push.
 */
export function markdown(report, comparison, url, baselineName) {
  const out = [COMMENT_MARKER, `### BitFlow: ${HEAD[report.status] ?? report.status}`, "", "| Check | Result |", "|---|---|"];
  for (const s of report.steps) out.push(`| ${MARK[s.status] ?? "?"} ${cell(s.name)} | ${cell(s.summary)} |`);
  if (comparison?.baseline && comparison.changes.length) {
    const b = comparison.baseline;
    out.push("", `**Compared with ${baselineName ? `\`${cell(baselineName)}\`` : "the baseline"}${b.commit ? ` (${b.commit.slice(0, 7)})` : ""}**`, "",
      "| Metric | Base | Now | Change |", "|---|---:|---:|---:|");
    for (const c of comparison.changes) {
      const mark = c.better === true ? " 🟢" : c.better === false ? " 🔴" : "";
      const change = c.change === null ? "–" : `${signed(c.change)}${c.percent !== null && c.change !== 0 ? ` (${signed(c.percent)}%)` : ""}${mark}`;
      out.push(`| ${cell(c.label)} | ${num(c.base)} | ${num(c.head)} | ${change} |`);
    }
  } else if (comparison?.baseline) {
    out.push("", `_The last run of ${baselineName ? `\`${cell(baselineName)}\`` : "the baseline"} has no numbers to compare with (its checks didn't run)._`);
  } else if (comparison) {
    out.push("", `_No earlier run of ${baselineName ? `\`${cell(baselineName)}\`` : "the baseline"} to compare with yet: it appears once that branch has been checked._`);
  }
  const findings = report.steps.flatMap((s) => s.findings.filter((f) => f.severity !== "note").map((f) => ({ ...f, step: s.name })));
  if (findings.length) {
    out.push("", "<details><summary>Findings</summary>", "");
    for (const f of findings.slice(0, 20)) out.push(`- **${f.severity}** ${f.file ? `\`${f.file}${f.line ? `:${f.line}` : ""}\` ` : ""}${cell(f.message)} _(${cell(f.step)})_`);
    if (findings.length > 20) out.push(`- …and ${findings.length - 20} more in the full report.`);
    out.push("", "</details>");
  }
  if (url) out.push("", `[Full report](${url})`);
  return out.join("\n") + "\n";
}

