/**
 * scripts/ip.check.ts — self-check for lib/ip.ts (npx tsx scripts/ip.check.ts).
 */
import assert from "node:assert/strict";
import { badgesFrom, compareSemver, importNames, publishProblem, semverParts, topModule } from "../lib/ip";
import type { CheckReport } from "../lib/checks";

// Names, versions, licences.
const ok = { name: "sync-fifo", version: "1.2.0", license: "MIT", description: "A synchronous FIFO with full and empty flags." };
assert.equal(publishProblem(ok, null), null);
assert.equal(publishProblem(ok, "1.1.9"), null);
assert.match(publishProblem(ok, "1.2.0")!, /higher than 1\.2\.0/);
assert.match(publishProblem(ok, "1.10.0")!, /higher/);
for (const name of ["Sync", "9fifo", "fi", "fifo-", "a_b", "x".repeat(41)]) assert.match(publishProblem({ ...ok, name }, null)!, /name/, name);
for (const version of ["1.0", "01.0.0", "1.0.0-beta", "v1.0.0"]) assert.match(publishProblem({ ...ok, version }, null)!, /version/, version);
assert.match(publishProblem({ ...ok, license: "Proprietary" }, null)!, /license/);
assert.match(publishProblem({ ...ok, description: "short" }, null)!, /description/);
assert.deepEqual(semverParts("10.0.3"), [10, 0, 3]);
assert.ok(compareSemver("1.10.0", "1.9.9") > 0 && compareSemver("2.0.0", "2.0.0") === 0 && compareSemver("0.0.1", "0.1.0") < 0);

// Badges: only what the run shows.
const report: CheckReport = { status: "pass", steps: [
  { id: "lint", name: "Lint", status: "pass", summary: "", durationMs: 1, findings: [{ file: "a.v", line: 1, severity: "warning", message: "w" }] },
  { id: "tests", name: "Tests", status: "pass", summary: "", durationMs: 1, findings: [], tests: [{ name: "a", passed: true, summary: null }, { name: "b", passed: true, summary: null }] },
  { id: "cdc", name: "CDC", status: "pass", summary: "", durationMs: 1, findings: [], metrics: { domains: 2 } },
  { id: "synth", name: "Synth", status: "pass", summary: "", durationMs: 1, findings: [], metrics: { gates: 42, ffBits: 8, depth: 3, areaUm2: null } },
  { id: "sta", name: "STA", status: "skip", summary: "", durationMs: 0, findings: [] },
  { id: "equivalence", name: "Eq", status: "pass", summary: "", durationMs: 1, findings: [], metrics: { cycles: 16, proven: "yes" } },
] };
assert.deepEqual(badgesFrom(report).map((b) => `${b.id}=${b.value}`), ["tests=2/2 passing", "lint=1 warning", "cdc=2 clocks, safe", "equivalence=proven", "gates=42"]);
assert.ok(badgesFrom(report).every((b) => b.ok));
assert.deepEqual(badgesFrom({ status: "pass", steps: [] }), []);

// The top module: the one nobody instantiates, with its ports.
const top = topModule([
  { name: "rtl/sync.v", text: "module sync2 #(parameter W=1) (input clk, input [W-1:0] d, output [W-1:0] q);\n  reg [W-1:0] a, b; always @(posedge clk) begin a <= d; b <= a; end assign q = b;\nendmodule\n" },
  { name: "rtl/top.v", text: "// module fake in a comment\nmodule cdc_top(input clk_a, input clk_b, input x, output y);\n  sync2 #(.W(1)) u (.clk(clk_b), .d(x), .q(y));\nendmodule\n" },
])!;
assert.equal(top.name, "cdc_top");
assert.deepEqual(top.ports.map((p) => `${p.dir} ${p.name}`), ["input clk_a", "input clk_b", "input x", "output y"]);
assert.equal(topModule([{ name: "a.v", text: "// nothing" }]), null);
assert.equal(topModule([{ name: "a.v", text: "module only(input a, output b); assign b = a; endmodule" }])!.name, "only");

// Import names: flat, prefixed, unique.
assert.deepEqual(importNames("sync-fifo", ["rtl/fifo.v", "rtl/sub/fifo.v", "pkg.sv"]),
  { "rtl/fifo.v": "sync_fifo__fifo.v", "rtl/sub/fifo.v": "sync_fifo__2_fifo.v", "pkg.sv": "sync_fifo__pkg.sv" });

console.log("ip: all checks passed");
