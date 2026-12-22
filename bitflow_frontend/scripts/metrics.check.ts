/**
 * scripts/metrics.check.ts — the optimization scores measure the graded module (lib/grading.ts gradedModules,
 * measureDesign): what the hidden tests instantiate, with their parameters. npx tsx scripts/metrics.check.ts
 */
import assert from "node:assert/strict";
import { gradedModules, measureDesign, type GradableQuestion } from "../lib/grading";
import { metricsScript } from "../lib/synth/yosys";
import { LEARNING_PATH } from "../lib/problems/index";
import { ALL_ARENA_PROBLEMS } from "../lib/arena/index";

const question = (hidden: string[], rest: Partial<GradableQuestion> = {}): GradableQuestion => ({
  learningLevel: "Arena", expectedOutputMode: "stdout_compare", publicTestbench: "module tb; other u(); endmodule", hiddenTestbench: null,
  hiddenTestcases: JSON.stringify(hidden.map((testbench, i) => ({ id: `${i}`, description: "", testbench, expected: "" }))), ...rest,
});
const design = "module helper(input a); endmodule\nmodule dut #(parameter N = 1)(input a); helper h(a); endmodule\nmodule other(input a); endmodule\n";
const graded = (tb: string | string[], code = design) => gradedModules(question([tb].flat()), code);
const dut = (parameters: Record<string, number> = {}) => ({ top: "dut", parameters });

// What the hidden tests instantiate
assert.deepEqual(graded("module tb; reg a; dut u1(.a(a)); endmodule"), [dut()]);
assert.deepEqual(graded("module tb; dut u1[3:0] (a); dut u2 (a); endmodule"), [dut()], "each module once");
assert.deepEqual(graded("module tb; dut #(.N(6)) u1(a); dut u2(a); dut #(.N(W)) u3(a); endmodule"), [dut()], "at its defaults when it's graded so");
assert.deepEqual(graded(["module tb; dut #(.N(6)) u1(a); endmodule", "module tb; dut #(.N(7)) u1(a); endmodule"]), [dut({ N: 6 })], "else as first graded");
assert.deepEqual(graded('module tb; // other x(a);\n initial $display("other x("); dut u(a); endmodule'), [dut()], "not comments or strings");
assert.deepEqual(graded("module tb; dut #(.N(6)) u(a); endmodule"), [dut({ N: 6 })]);
assert.deepEqual(graded(["module tb; dut #( .N (1_6), .M(2) ) u(a); endmodule", "module tb; dut #(.M(2), .N(16)) u(a); endmodule"]), [dut({ N: 16, M: 2 })]);
assert.deepEqual(graded("module tb; dut a1(a); other a2(a); endmodule"), [dut(), { top: "other", parameters: {} }], "two graded modules");
assert.deepEqual(graded("module tb; dut u(a); endmodule", "module \\dut (input a); endmodule"), [dut()], "an escaped name is the same name");
assert.deepEqual(gradedModules(question([], { hiddenTestbench: "module tb; dut u(a); endmodule" }), design), [dut()]);
assert.deepEqual(gradedModules(question([]), design), [{ top: "other", parameters: {} }], "the public testbench when there is no hidden one");
// Can't tell: no scores rather than a guess
assert.equal(graded("module tb; missing u(a); endmodule"), null);
assert.equal(graded(["module tb; dut u(a); endmodule", "module tb; missing u(a); endmodule"]), null);
assert.equal(graded("module tb; dut #(W) u(a); endmodule"), null);
assert.equal(graded("module tb; dut #(.N(W + 1)) u(a); endmodule"), null);
assert.equal(graded("module tb; dut u(a); endmodule", "module dut(input a); wire \\other.a ; endmodule"), null, "a name that reads as a path");
assert.deepEqual(graded("module tb; dut u(a); endmodule", 'module dut(input a); // C:\\rtl\\dut.v\n wire \\a+b ; endmodule'), [dut()]);

// Every design problem: its hidden tests grade a module of the starter code
const problems = [...LEARNING_PATH.levels.flatMap((l) => l.modules.flatMap((m) => m.problems)), ...ALL_ARENA_PROBLEMS] as any[];
const designs = problems.filter((p) => (p.problemType ?? "design") === "design");
assert.ok(designs.length > 100);
for (const p of designs) {
  const q = question([], { publicTestbench: p.publicTestbench ?? "", hiddenTestbench: p.hiddenTestbench ?? null, hiddenTestcases: JSON.stringify(p.hiddenTestcases ?? []) });
  assert.ok(gradedModules(q, p.starterCode), `${p.slug}: can't tell which module its hidden tests grade`);
}

// The browser's script is the server's (api/routes/synthesize.py)
assert.match(metricsScript(), /^read_verilog -sv design\.v\nsynth -auto-top -flatten -noabc\nabc /);
assert.match(metricsScript(dut({ N: 6 })), /^read_verilog -sv design\.v\nhierarchy -top dut\nchparam -set N 6 dut\nsynth -top dut -flatten -noabc\nabc /);

async function scores() {
  process.env.BACKEND_URL = "http://simulator.test";
  process.env.JWT_SECRET ??= "check-secret-0123456789abcdef0123456789abcdef";
  const sent: any[] = [];
  const measured = async (tb: string, reply: (body: any) => unknown) => {
    sent.length = 0;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      sent.push(body);
      return new Response(JSON.stringify(reply(body)), { status: 200 });
    }) as typeof fetch;
    return measureDesign(question([tb]), design);
  };
  const one = "module tb; dut #(.N(6)) u(a); endmodule", two = "module tb; dut a1(a); other a2(a); endmodule";
  const reply = { ok: true, gates: 10, ffBits: 4, depth: 3, areaUm2: 100.25 };

  assert.deepEqual(await measured(one, (b) => ({ ...reply, top: b.top })), { gates: 10, ffBits: 4, depth: 3, areaUm2: 100.25 });
  assert.deepEqual(sent, [{ design_v: design, top: "dut", parameters: { N: 6 } }]);
  assert.equal(await measured(one, () => reply), null, "a simulator that doesn't know `top` gives no scores");
  assert.equal(await measured(one, () => ({ ...reply, top: "other" })), null);
  assert.equal(await measured(one, () => ({ ok: false, error: "x" })), null);
  assert.equal(await measured("module tb; missing u(a); endmodule", (b) => ({ ...reply, top: b.top })), null);
  assert.equal(sent.length, 0, "nothing is measured when the graded module is unknown");
  // Both graded modules count: sizes add up, depth is the deeper one's
  assert.deepEqual(await measured(two, (b) => (b.top === "dut" ? { ...reply, top: "dut" } : { ok: true, top: "other", gates: 5, ffBits: 1, depth: 7, areaUm2: 50.5 })),
    { gates: 15, ffBits: 5, depth: 7, areaUm2: 150.75 });
  assert.equal((await measured(two, (b) => ({ ...reply, top: b.top, areaUm2: b.top === "dut" ? 100 : null })))?.areaUm2, null, "no area for half of it");
}

scores().then(() => console.log(`metrics: all checks passed (${designs.length} problems)`));
