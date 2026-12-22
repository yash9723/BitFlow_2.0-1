/**
 * scripts/bench.check.ts — BitFlow Bench without a simulator: prompts never hold an answer, a twin keeps no name, code is
 * taken from a reply by the published rule, an answer can't reach into its testbench, the margin of error is Wilson's,
 * and the task file can't be read without its key. scripts/build-bench.ts checks the tasks themselves on a simulator.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buggy, extract, interval, lockstep, moduleOf, portsOf, prompt, twin, type BenchTask } from "../lib/bench/bench";
import { SAMPLES } from "../lib/bench/samples";
import { designPolicyViolation } from "../lib/grading";

const key = join(__dirname, "..", "private", "bench", "key.txt");
if (existsSync(key)) process.env.BENCH_KEY = readFileSync(key, "utf8").trim(); else delete process.env.BENCH_KEY;

(async () => {
  const { bench, totals } = await import("../lib/bench/server"), real = bench();
  if (process.env.BENCH_KEY) assert.deepEqual([real.version, totals()], [1, { write: 20, twin: 20, test: 10, debug: 10 }]);
  else assert.deepEqual([real.version, totals()], [0, { write: 1, twin: 1, test: 1, debug: 1 }]);
  const raw = readFileSync(join(__dirname, "..", "lib", "bench", "tasks.enc.json"), "utf8");
  assert.ok(!/module|endmodule|assign/.test(raw) && raw.length > 50_000, "encrypted");

  const all: BenchTask[] = [...SAMPLES, ...SAMPLES.map(twin), ...real.tasks];
  for (const t of all) {
    const asked = prompt(t), body = t.ref.slice(t.ref.indexOf(");") + 2).trim(), ports = portsOf(t.ref);
    assert.ok(ports.some((p) => p.out) && ports.length >= 3, t.id);
    if (t.group !== "test") assert.ok(!asked.includes(body), `${t.id}: the answer is in the question`);
    if (t.group === "write") assert.equal(asked.includes("`rst` is synchronous"), ports.some((p) => p.name === "rst"), t.id);
    if (t.group === "debug") assert.notEqual(buggy(t), t.ref, t.id);
    if (t.group === "test") assert.ok(t.mutants!.length >= 2 && t.mutants!.every((m) => m.code !== t.ref), t.id);
    const tb = lockstep(t, 10, "tag");
    assert.ok(tb.includes(`${moduleOf(t.ref)} answer (`) && !/\bSELF\b|\bg\./.test(tb), t.id);
  }
  // A twin: every name but clk and rst is gone, from the description and from the code.
  const [write] = SAMPLES, other = twin(write), names = [moduleOf(write.ref), ...portsOf(write.ref).map((p) => p.name)].filter((n) => n !== "clk" && n !== "rst");
  for (const n of names) assert.ok(!new RegExp(`\\b${n}\\b`).test(other.ref) && !other.spec.includes(`\`${n}\``), n);
  assert.deepEqual(portsOf(other.ref).map((p) => p.name), ["clk", "rst", "io_1", "io_2"]);

  // Taking code from a reply.
  const m = (n: string, more = "") => `module ${n}(input a, output b);${more} endmodule`, block = (c: string) => `\`\`\`verilog\n${c}\n\`\`\``;
  assert.equal(extract(`Sure!\n${block(m("x"))}\nAn example:\n${block("x u(.a(1));")}`), m("x"));
  assert.equal(extract(`<think>${block(m("draft", " // long, long, long"))}</think>${block(m("x"))}`), m("x"));
  assert.equal(extract(`Thinking...\n${block(m("draft", " // long, long, long"))}\n...done thinking.\n\n${block(m("x"))}`), m("x"));
  assert.equal(extract(m("x")), m("x"));
  assert.equal(extract("<think>never finished module"), "");
  assert.equal(extract(`${"```"}verilog\n${m("cut off")}`), m("cut off"));

  // An answer can't name its testbench or the solution inside it, and those names are new every time.
  const tb = lockstep(write), gold = /module (bench_gold_\w+)/.exec(tb)![1];
  assert.ok(designPolicyViolation(`${m("five")} ${gold} g();`, [tb]) && !designPolicyViolation(write.ref, [tb]));
  assert.notEqual(lockstep(write).match(/bench_gold_\w+/)![0], gold);
  assert.ok(gold.length >= 18);

  assert.deepEqual(interval(20, 40).map((x) => x.toFixed(1)), ["35.2", "64.8"]);
  assert.deepEqual(interval(0, 40).map((x) => x.toFixed(1)), ["0.0", "8.8"]);
  assert.equal(interval(40, 40)[1], 100);
  console.log("bench ok");
})().catch((e) => { console.error(e); process.exit(1); });
