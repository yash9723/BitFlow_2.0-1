/**
 * scripts/catch.check.ts — Catch the AI's list (lib/catch): the AI's design passes the test shown with it, the kept answer is right and nothing shorter
 * turns up, what a visitor gets holds no answer, and numbers never move. With YOWASP_YOSYS set, both designs are built again from their Verilog.
 * BUGS_SIM=1 runs the AI's own Verilog in Icarus: it builds there too (many answers don't), and it does what the page shows.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { MOST, play, readClaim, readRows, signed } from "@/lib/catch/game";
import { CATCHES, FIRST, answer, isOut, judge, latest, next, view } from "@/lib/catch/list";
import { compile } from "@/lib/core/compile";
import { unpackNet } from "@/lib/sumo/robot";
import type { RunYosys } from "@/lib/synth/run";
import { differ, gates, maker } from "./make-catch";

/** What's been out, in order: an entry may be corrected, but it keeps its place. */
const ORDER = ["lead-zeros", "run-max", "chaser", "shift-arith", "bcd-add", "mailbox", "window", "sum4", "sum3-sat", "bcd-count", "apart", "ones-sum", "updown-sat", "lap", "people"];
assert.deepEqual(CATCHES.map((c) => c.id), ORDER, "new ones go at the end, here too"); assert.equal(new Set(ORDER).size, ORDER.length);
for (const [i, c] of CATCHES.entries()) {
  const n = i + 1, ai = compile(unpackNet(c.net)), right = compile(unpackNet(c.right)), { rows, claim } = c.show;
  assert.ok(readRows(c.test, c.inputs) && readRows(rows, c.inputs) && readClaim(claim, rows.length, c.outputs), `${c.id}: the test and the answer can be typed in`);
  assert.equal(differ(ai, right, c, c.test), null, `${c.id}: it passes the test it's shown with`); assert.ok(c.test.length <= MOST);
  const v = judge(n, rows, claim); assert.ok(v.right && v.value !== v.should, `${c.id}: the answer is right`); assert.equal(claim.cycle, rows.length - 1, `${c.id}: and stops at the mistake`);
  assert.equal(judge(n, c.test, { cycle: 0, output: 0 }).right, false, `${c.id}: pointing at something right is refused`);
  const make = maker(99 + n); for (let k = 0; k < 4_000 && rows.length > 1; k++) assert.equal(differ(ai, right, c, make(c.inputs, 1 + (k % (rows.length - 1)))), null, `${c.id}: there's a shorter way`);
  const lines = c.code.split("\n"); assert.ok(c.lines[0] >= 1 && c.lines[1] >= c.lines[0] && c.lines[1] <= lines.length, `${c.id}: the lines to blame are there`);
  assert.ok(c.why.length > 60 && c.ask.length > 60 && !/\bmodule\b/.test(c.ask) && /^[a-z]/.test(c.title), `${c.id}: it's written up`);
  const seen = JSON.stringify(view(n)); for (const secret of [c.why, c.right, c.rightCode, JSON.stringify(c.show)]) assert.ok(!seen.includes(JSON.stringify(secret).slice(1, -1)) && !seen.includes(secret), `${c.id}: a visitor gets no answer`);
}
// ── One a week ────────────────────────────────────────────────────────────────
assert.equal(new Date(FIRST).getUTCDay(), 1, "a Monday"); const at = (d: string) => Date.parse(`${d}T12:00:00Z`);
assert.equal(latest(at(FIRST)), 1); assert.equal(latest(at("2099-01-01")), CATCHES.length, "the newest stays when they run out"); assert.equal(next(at("2099-01-01")), null);
if (CATCHES.length > 1) { assert.equal(next(at(FIRST)), "2026-12-14"); assert.ok(!isOut(2, at(FIRST))); assert.equal(answer(1, at(FIRST)), null, "no answer while it's the newest"); assert.ok(answer(1, at("2026-12-15"))?.right); }
for (const bad of [0, 1.5, "1", null, CATCHES.length + 1]) assert.ok(!isOut(bad, at("2099-01-01")));
assert.equal(readRows([[2]], [["a", 1]]), null); assert.equal(readRows([], [["a", 1]]), null); assert.equal(readClaim({ cycle: 3, output: 0 }, 3, [["y", 1]]), null); assert.equal(signed(251, 8), -5);
console.log(`catch: ${CATCHES.length} mistakes, each found by its answer and by nothing shorter`);

if (process.env.BUGS_SIM === "1") {
  const shell = process.platform === "win32", dir = mkdtempSync(join(tmpdir(), "catch-"));
  try {
    for (const c of CATCHES) {
      const name = /\bmodule\s+(\w+)/.exec(c.code)![1], ports = [...c.inputs, ...c.outputs], rows = [...c.test, ...c.show.rows], wide = (w: number) => (w > 1 ? `[${w - 1}:0] ` : "");
      const start = c.clocked ? `rst = 1; ${c.inputs.map(([n]) => `${n} = 0;`).join(" ")} repeat (2) begin #5 clk = 1; #5 clk = 0; end rst = 0;` : "", step = (r: number[]) => `${c.inputs.map(([n], i) => `${n} = ${r[i]};`).join(" ")} #4 $display("${c.outputs.map(() => "%0d").join(" ")}", ${c.outputs.map(([n]) => n).join(", ")}); #1${c.clocked ? " clk = 1; #5 clk = 0;" : ""}`;
      writeFileSync(join(dir, "d.v"), c.code); writeFileSync(join(dir, "t.v"), `module tb; reg clk = 0, rst = 0; ${c.inputs.map(([n, w]) => `reg ${wide(w)}${n};`).join(" ")} ${c.outputs.map(([n, w]) => `wire ${wide(w)}${n};`).join(" ")}\n${name} dut(${[...(c.clocked ? ["clk", "rst"] : []), ...ports.map(([n]) => n)].map((n) => `.${n}(${n})`).join(", ")});\ninitial begin ${[c.test, c.show.rows].map((t) => `${start}\n${t.map(step).join("\n")}`).join("\n")}\n$finish(0); end endmodule\n`);
      const b = spawnSync(process.env.BUGS_IVERILOG || "iverilog", ["-g2012", "-o", "sim", "d.v", "t.v"], { cwd: dir, encoding: "utf8", shell }); assert.equal(b.status, 0, `${c.id} doesn't build in Icarus: ${b.error ?? b.stderr}`);
      const r = spawnSync(process.env.BUGS_VVP || "vvp", ["sim"], { cwd: dir, encoding: "utf8", shell }), ai = compile(unpackNet(c.net)); assert.equal(r.status, 0, `${c.id}: ${r.error ?? r.stderr}`);
      assert.deepEqual(r.stdout.trim().split(/\r?\n/).slice(0, rows.length), [...play(ai, c, c.test), ...play(ai, c, c.show.rows)].map((o) => o.join(" ")), `${c.id}: Icarus and the page agree`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  console.log("catch: the AI's Verilog builds in Icarus and does the same there");
}
if (process.env.YOWASP_YOSYS) void (async () => {
  const { runYosys } = (await import(pathToFileURL(process.env.YOWASP_YOSYS!).href)) as { runYosys: RunYosys };
  for (const c of CATCHES) for (const [code, net] of [[c.code, c.net], [c.rightCode, c.right]] as const) { const a = compile(await gates(runYosys, code, c.inputs, c.outputs, c.clocked)), b = compile(unpackNet(net)), make = maker(5); for (let k = 0; k < 300; k++) assert.equal(differ(a, b, c, make(c.inputs, 20)), null, `${c.id}: its gates do what its Verilog says`); }
  console.log("catch: built again from their Verilog, all the same");
})();
