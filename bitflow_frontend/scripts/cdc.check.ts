/**
 * scripts/cdc.check.ts — the clock-domain-crossing check (lib/cdc.ts) on real Yosys netlists
 * (scripts/fixtures/cdc-netlists.json: RTL_SCRIPT output from Yosys 0.52 for each design there).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { checkCdc } from "../lib/cdc";

const FX: Record<string, { design: string; netlist: never }> = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "cdc-netlists.json"), "utf8"));
const run = (k: string) => checkCdc(FX[k].netlist, [{ name: "design.v", text: FX[k].design }]);
const brief = (k: string) => run(k).issues.map((i) => [i.severity, i.kind, i.from, i.to, i.fromDomain, i.toDomain, i.bits, i.line, i.waived]);

// A two-flip-flop synchroniser is fine, and names the line of the first flop.
assert.deepEqual(brief("sync2"), [["ok", "synchronised", "a", "s1", "clk_a", "clk_b", 1, 5, null]]);
assert.deepEqual(run("sync2").domains, [{ name: "clk_b", flops: 2 }, { name: "clk_a", flops: 1 }]);
// One flip-flop and straight out: unsynchronised.
assert.deepEqual(brief("nosync"), [["error", "unsynchronised", "a", "y", "clk_a", "clk_b", 1, 3, null]]);
// Logic before the synchroniser.
const logic = run("logic").issues;
assert.equal(logic.length, 1);
assert.equal(logic[0].kind, "logic");
assert.equal(logic[0].to, "s1");
assert.deepEqual(logic[0].from.split(", ").sort(), ["a", "b"]);
assert.equal(logic[0].line, 5);
// A bus through per-bit synchronisers: a warning, unless waived with a reason.
assert.deepEqual(brief("bus"), [["warning", "bus", "cnt", "s1", "clk_a", "clk_b", 4, 5, null]]);
assert.deepEqual(brief("waived"), [["warning", "bus", "cnt", "s1", "clk_a", "clk_b", 4, 5, "gray"]]);
// One clock: nothing to report.
assert.deepEqual(run("single"), { domains: [{ name: "clk", flops: 1 }], issues: [] });
// Two clocks and an async reset straight from a pin.
assert.deepEqual(brief("areset").map((r) => r.slice(0, 6)), [
  ["warning", "reset", "rst_n", "flops on clk_b", "asynchronous", "clk_b"],
  ["ok", "synchronised", "a", "s1", "clk_a", "clk_b"],
]);
// A synchroniser inside a submodule, found through the flattened hierarchy.
assert.deepEqual(brief("hier"), [["ok", "synchronised", "a", "u_sync.s1", "clk_a", "clk_b", 1, 3, null]]);

console.log("cdc: ok");
