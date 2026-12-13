/**
 * scripts/checks.check.ts — self-check for lib/checks.ts, lib/api-tokens.ts's pure helpers and the CLI's
 * formatting (cli/format.mjs) (npx tsx scripts/checks.check.ts).
 */
import assert from "node:assert/strict";
import { checkFiles, combineSources, compareMetrics, locate, metricsOf, neededFiles, overall, parseManifest, safePath, type CheckReport, type Finding, type Step } from "../lib/checks";
import { bearer, hashToken, looksLikeToken, newToken, tokenPrefix } from "../lib/api-tokens";
import { badgeSvg } from "../lib/badge";
import { parseScopes } from "../lib/token-scopes";
import { COMMENT_MARKER, exitCode, filesOf, github, junit, markdown, text } from "../../cli/format.mjs";
import { ourComment } from "../../action/comment.mjs";

// Manifests.
const ok = (raw: unknown) => { const r = parseManifest(raw); assert.ok("manifest" in r, JSON.stringify(r)); return r.manifest; };
const err = (raw: unknown) => { const r = parseManifest(raw); assert.ok("error" in r, `expected an error for ${JSON.stringify(raw)}`); return r.error; };
const m = ok({ sources: ["rtl/a.v", "rtl/b.sv"], tests: [{ name: "basic", testbench: "tb/a_tb.v" }, { name: "py", testbench: "tb/test_a.py", language: "python" }],
               checks: { sta: { clockPeriodNs: 10, clock: "clk" }, equivalence: { reference: "ref/a.v" }, cdc: false } });
assert.deepEqual(m.checks, { lint: true, cdc: false, synth: true, sta: { clockPeriodNs: 10, clock: "clk" }, equivalence: { reference: "ref/a.v", cycles: 16 } });
assert.deepEqual(m.tests.map((t) => t.language), ["verilog", "python"]);
assert.deepEqual(neededFiles(m), ["rtl/a.v", "rtl/b.sv", "tb/a_tb.v", "tb/test_a.py", "ref/a.v"]);
assert.deepEqual(ok({ sources: ["a.v"] }).checks, { lint: true, cdc: true, synth: true, sta: null, equivalence: null });
assert.match(err(null), /object/);
assert.match(err({ sources: [] }), /at least one/);
assert.match(err({ sources: ["../etc/passwd.v"] }), /isn't a project path/);
assert.match(err({ sources: ["/abs.v"] }), /isn't a project path/);
assert.match(err({ sources: ["a.txt"] }), /isn't a project path/);
assert.match(err({ sources: ["a.v", "a.v"] }), /twice/);
assert.match(err({ sources: ["a.v"], tests: [{ name: "", testbench: "t.v" }] }), /name/);
assert.match(err({ sources: ["a.v"], tests: [{ name: "x", testbench: "t.py" }] }), /verilog testbench/);
assert.match(err({ sources: ["a.v"], tests: [{ name: "x", testbench: "t.v" }, { name: "x", testbench: "u.v" }] }), /two tests/);
assert.match(err({ sources: ["a.v"], checks: { sta: { clockPeriodNs: 0.1 } } }), /clock period/);
assert.match(err({ sources: ["a.v"], checks: { sta: { clockPeriodNs: 5, clock: "a b" } } }), /port name/);
assert.match(err({ sources: ["a.v"], checks: { equivalence: { reference: "r.v", cycles: 0 } } }), /cycles/);
for (const p of ["a.v", "rtl/sub/a.v", "a-b_c.sv"]) assert.ok(safePath(p), p);
for (const p of ["", "a/../b.v", "./a.v", "a//b.v", "a\\b.v", "a b.v", "/a.v", 5]) assert.ok(!safePath(p), String(p));

// Files: exactly what's needed, within limits.
const one = ok({ sources: ["a.v"], tests: [{ name: "t", testbench: "t.v" }] });
assert.equal(checkFiles(one, { "a.v": "x", "t.v": "y" }), null);
assert.match(checkFiles(one, { "a.v": "x" })!, /t\.v is missing/);
assert.match(checkFiles(one, { "a.v": "x", "t.v": "y", "extra.v": "z" })!, /doesn't use extra\.v/);
assert.match(checkFiles(one, { "a.v": "x".repeat(600 * 1024), "t.v": "y" })!, /over 512 KB/);
assert.match(checkFiles(one, [])!, /object/);

// Joined sources and line mapping, with and without trailing newlines, and CRLF.
const two = ok({ sources: ["a.v", "b.v", "c.v"] });
const { text: joined, origin } = combineSources(two, { "a.v": "l1\nl2\n", "b.v": "m1\r\nm2\r\nm3", "c.v": "" });
assert.equal(joined, "l1\nl2\nm1\nm2\nm3\n\n");
assert.deepEqual(origin, [{ file: "a.v", start: 1, lines: 2 }, { file: "b.v", start: 3, lines: 3 }, { file: "c.v", start: 6, lines: 1 }]);
assert.deepEqual(locate(origin, 1), { file: "a.v", line: 1 });
assert.deepEqual(locate(origin, 4), { file: "b.v", line: 2 });
assert.deepEqual(locate(origin, 6), { file: "c.v", line: 1 });
assert.equal(locate(origin, 7), null);
assert.equal(locate(origin, 0), null);

// Overall status.
const step = (status: Step["status"]): Step => ({ id: "lint", name: "Lint", status, summary: status, findings: [], durationMs: 5 });
assert.equal(overall([step("pass"), step("skip")]), "pass");
assert.equal(overall([step("pass"), step("error")]), "error");
assert.equal(overall([step("error"), step("fail")]), "fail");
assert.equal(overall([]), "pass");

// Tokens.
const t = newToken();
assert.ok(looksLikeToken(t), t);
assert.notEqual(newToken(), t);
assert.equal(hashToken(t).length, 64);
assert.equal(tokenPrefix(t), t.slice(0, 9));
assert.ok(!looksLikeToken("bf_short") && !looksLikeToken(t + "x") && !looksLikeToken("gh_" + t.slice(3)));
const req = (h?: string) => new Request("https://x.test/api/checks", { headers: h ? { authorization: h } : {} });
assert.equal(bearer(req(`Bearer ${t}`)), t);
assert.equal(bearer(req(`bearer ${t}`)), t);
assert.equal(bearer(req(`Basic ${t}`)), null);
assert.equal(bearer(req("Bearer nope")), null);
assert.equal(bearer(req()), null);

// CLI output.
const report = { status: "fail", steps: [
  { id: "lint", name: "Lint (Verilator)", status: "pass", summary: "1 warning, no errors.", durationMs: 1200,
    findings: [{ file: "rtl/a.v", line: 3, severity: "warning", message: "Signal is not used: x, y" }] },
  { id: "tests", name: "Testbenches", status: "fail", summary: "1 of 2 failed.", durationMs: 3000, findings: [{ file: "tb/a_tb.v", line: null, severity: "error", message: "basic: FAIL at 40ns\n2 more" }],
    tests: [{ name: "basic", passed: false, summary: "FAIL at 40ns" }, { name: "edge <&>", passed: true, summary: null }] },
  { id: "sta", name: "Sky130 timing and area", status: "skip", summary: "No clock period.", durationMs: 0, findings: [] },
  { id: "equivalence", name: "Equivalence to the reference", status: "error", summary: "Couldn't decide: timeout.", durationMs: 9000, findings: [] },
] };
const out = text(report, "https://x.test/checks/abc");
assert.match(out, /^✓ Lint \(Verilator\): 1 warning, no errors\./m);
assert.match(out, /rtl\/a\.v:3: warning: Signal is not used/);
assert.match(out, /✗ basic — FAIL at 40ns/);
assert.match(out, /FAIL  https:\/\/x\.test\/checks\/abc$/);
assert.equal(github(report).split("\n").join("|"),
  "::warning file=rtl/a.v,line=3,title=BitFlow Lint (Verilator)::Signal is not used: x, y" +
  "|::error file=tb/a_tb.v,title=BitFlow Testbenches::basic: FAIL at 40ns%0A2 more" +
  "|::error title=BitFlow Equivalence to the reference::Couldn't decide: timeout.");
const xml = junit(report);
assert.match(xml, /tests="5" failures="1" errors="1" skipped="1"/);
assert.match(xml, /name="edge &lt;&amp;&gt;"/);
assert.match(xml, /<failure message="FAIL at 40ns"\/>/);
assert.equal(exitCode(report), 1);
assert.equal(exitCode({ ...report, status: "pass" }), 0);
assert.equal(exitCode({ ...report, status: "error" }), 2);
assert.deepEqual(filesOf({ sources: ["a.v"], tests: [{ testbench: "t.v" }, { testbench: "t.v" }], checks: { equivalence: { reference: "r.v" } } }), ["a.v", "t.v", "r.v"]);

// Metrics and the change against a baseline run.
const run = (gates: number, area: number, fmax: number, wns: number, passed: number, lintErrors: number): CheckReport => ({ status: "pass", steps: [
  { id: "lint", name: "Lint", status: lintErrors ? "fail" : "pass", summary: "", durationMs: 1,
    findings: [...[...Array(lintErrors)].map((): Finding => ({ file: "a.v", line: 1, severity: "error", message: "e" })), { file: "a.v", line: 2, severity: "warning", message: "w" }] },
  { id: "tests", name: "Tests", status: "pass", summary: "", durationMs: 1, findings: [],
    tests: [...Array(3)].map((_, i) => ({ name: `t${i}`, passed: i < passed, summary: null })) },
  { id: "cdc", name: "CDC", status: "error", summary: "", durationMs: 1, findings: [] },   // couldn't run: no number
  { id: "synth", name: "Synth", status: "pass", summary: "", durationMs: 1, findings: [], metrics: { gates, ffBits: 8, depth: 4, areaUm2: null } },
  { id: "sta", name: "STA", status: "pass", summary: "", durationMs: 1, findings: [], metrics: { areaUm2: area, fmaxMhz: fmax, wnsNs: wns, powerMw: 0.42 } },
] });
const base = metricsOf(run(120, 1000, 200, 0.5, 3, 0));
assert.deepEqual(base, { testsPassed: 3, lintErrors: 0, lintWarnings: 1, cdcErrors: null, gates: 120, ffBits: 8, depth: 4, areaUm2: 1000, fmaxMhz: 200, wnsNs: 0.5, powerMw: 0.42 });
const changes = compareMetrics(base, metricsOf(run(132, 950, 180, -0.25, 2, 1)));
const by = Object.fromEntries(changes.map((c) => [c.key, c]));
assert.equal(by.cdcErrors, undefined, "a metric neither run has is left out");
assert.deepEqual([by.gates.change, by.gates.percent, by.gates.better], [12, 10, false]);
assert.deepEqual([by.areaUm2.change, by.areaUm2.better], [-50, true]);
assert.deepEqual([by.fmaxMhz.change, by.fmaxMhz.percent, by.fmaxMhz.better], [-20, -10, false]);
assert.deepEqual([by.wnsNs.change, by.wnsNs.better], [-0.75, false]);
assert.deepEqual([by.testsPassed.change, by.testsPassed.better], [-1, false]);
assert.deepEqual([by.lintErrors.change, by.lintErrors.percent, by.lintErrors.better], [1, null, false]);   // no percent from 0
assert.deepEqual([by.ffBits.change, by.ffBits.better], [0, null]);
assert.equal(compareMetrics({ gates: null }, { gates: 5 })[0].change, null);

// The pull-request comment.
const md = markdown(run(132, 950, 180, -0.25, 2, 1), { baseline: { id: "b", commit: "abcdef1234", url: "/checks/b" }, changes }, "https://x.test/checks/h", "github:o/r@main");
assert.ok(md.startsWith(COMMENT_MARKER));
assert.match(md, /\*\*Compared with `github:o\/r@main` \(abcdef1\)\*\*/);
assert.match(md, /\| Gates \| 120 \| 132 \| \+12 \(\+10%\) 🔴 \|/);
assert.match(md, /\| Sky130 area \(µm²\) \| 1000 \| 950 \| -50 \(-5%\) 🟢 \|/);
assert.match(md, /\| Flip-flop bits \| 8 \| 8 \| 0 \|/);
assert.match(md, /\[Full report\]\(https:\/\/x\.test\/checks\/h\)/);
assert.match(markdown(run(1, 1, 1, 1, 3, 0), { baseline: null, changes: [] }, null, "github:o/r@main"), /No earlier run of `github:o\/r@main`/);
assert.doesNotMatch(markdown(run(1, 1, 1, 1, 3, 0), null, null), /Compared with|No earlier run/);
assert.match(markdown(run(1, 1, 1, 1, 3, 0), { baseline: { id: "b", commit: null, url: "/checks/b" }, changes: [] }, null, "x"), /has no numbers to compare/);
// A table cell can't be broken by a pipe or a newline in a message.
const piped = markdown({ status: "fail", steps: [{ id: "lint", name: "Lint", status: "fail", summary: "a|b", durationMs: 1, findings: [{ file: null, line: null, severity: "error", message: "x|y" + String.fromCharCode(10) + "z" }] }] }, null, null);
assert.match(piped, /\| a\\\|b \|/);
assert.match(piped, /x\\\|y z/);

// Badge and the Action's own comment.
assert.match(badgeSvg("pass"), /passing/);
assert.match(badgeSvg("fail"), /#cf222e/);
assert.match(badgeSvg("nonsense"), /unknown/);
assert.ok(badgeSvg("error").startsWith("<svg") && badgeSvg("error").includes("couldn&apos;t run") === false);
assert.equal(ourComment([{ id: 1, body: "hi" }, { id: 2, body: `${COMMENT_MARKER}\n### BitFlow` }]), 2);
assert.equal(ourComment([{ id: 1, body: `quoted ${COMMENT_MARKER}` }]), null);
assert.equal(ourComment([]), null);

// Scopes picked on the token form: unknown ones dropped, duplicates once, none means the old default.
assert.equal(parseScopes(["learn", "submit", "root", "learn"]), "learn submit");
assert.equal(parseScopes([]), "checks ip");
assert.equal(parseScopes("submit"), "checks ip");

console.log("checks: all checks passed");
