/**
 * scripts/checks.check.ts — self-check for lib/checks.ts, lib/api-tokens.ts's pure helpers and the CLI's
 * formatting (cli/format.mjs) (npx tsx scripts/checks.check.ts).
 */
import assert from "node:assert/strict";
import { checkFiles, combineSources, locate, neededFiles, overall, parseManifest, safePath, type Step } from "../lib/checks";
import { bearer, hashToken, looksLikeToken, newToken, tokenPrefix } from "../lib/api-tokens";
import { exitCode, filesOf, github, junit, text } from "../../cli/format.mjs";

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

console.log("checks: all checks passed");
