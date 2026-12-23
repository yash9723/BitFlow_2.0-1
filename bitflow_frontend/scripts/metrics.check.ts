/**
 * scripts/metrics.check.ts — the optimization scores measure the graded module (lib/grading.ts gradedModules,
 * measureDesign): what the hidden tests instantiate, with their parameters. npx tsx scripts/metrics.check.ts
 */
import assert from "node:assert/strict";
import { gradedModules, layoutTarget, measureDesign, type GradableQuestion } from "../lib/grading";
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

// What the after-layout boards lay out (layoutTarget)
async function layouts() {
  const port = (direction: string, width = 1) => ({ direction, bits: Array.from({ length: width }, (_, i) => i) });
  const ports: Record<string, any> = {
    dut: { clk: port("input"), a: port("input", 4), y: port("output", 8) },
    other: { clk: port("input"), a: port("input", 4), y: port("output") },
  };
  const asic = (b: any) => ({ ok: true, top: b.top, areaUm2: 9, timing: { clock: "clk" }, gates: { modules: { [b.top]: { ports: ports[b.top] } } } });
  const sent: any[] = [];
  const target = async (tb: string, replies: { asic?: (b: any) => unknown; metrics?: (b: any) => unknown } = {}, code = design) => {
    sent.length = 0;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      if (url.endsWith("/asic")) sent.push(body);
      const reply = url.endsWith("/asic") ? replies.asic ?? asic : replies.metrics ?? ((b: any) => ({ ok: true, top: b.top, gates: 1, ffBits: 1, depth: 1, areaUm2: 1 }));
      return new Response(JSON.stringify(reply(body)), { status: 200 });
    }) as typeof fetch;
    return layoutTarget(question([tb]), code, 10);
  };
  const plain = "module tb; dut u(a); endmodule", six = "module tb; dut #(.N(6), .M(2)) u(a); endmodule", two = "module tb; dut a1(a); other a2(a); endmodule";

  assert.deepEqual(await target(plain), { top: "dut", clock: "clk", wrapper: "" });
  assert.deepEqual(sent, [{ design_v: design, testbench_v: null, period_ns: 10, clock: null, top: "dut", parameters: {} }]);
  assert.deepEqual(await target(plain, { asic: (b) => ({ ...asic(b), timing: { clock: null } }) }), { top: "dut", clock: null, wrapper: "" }, "no clock");
  // Graded with overrides: laid out with them
  assert.deepEqual(await target(six), { top: "graded_design", clock: "clk", wrapper:
    "\nmodule graded_design(input wire clk, input wire [3:0] a, output wire [7:0] dut_y);\n  dut #(.N(6), .M(2)) u0(.clk(clk), .a(a), .y(dut_y));\nendmodule\n" });
  // Two graded modules: both, on the same inputs
  assert.deepEqual(await target(two), { top: "graded_design", clock: "clk", wrapper:
    "\nmodule graded_design(input wire clk, input wire [3:0] a, output wire [7:0] dut_y, output wire other_y);\n"
    + "  dut u0(.clk(clk), .a(a), .y(dut_y));\n  other u1(.clk(clk), .a(a), .y(other_y));\nendmodule\n" });
  // Otherwise nothing is laid out
  const refused = async (...args: Parameters<typeof target>) => assert.ok("error" in (await target(...args)), JSON.stringify(args));
  await refused("module tb; missing u(a); endmodule");
  await refused(plain, {}, `(* top *) ${design}`);
  await refused(plain, { metrics: () => ({ ok: true, gates: 1, ffBits: 1, depth: 1, areaUm2: 1 }) });
  await refused(plain, { asic: (b) => ({ ...asic(b), top: "other" }) });
  await refused(plain, { asic: () => ({ ok: false, error: "x" }) });
  await refused(two, { asic: (b) => (b.top === "dut" ? asic(b) : { ...asic(b), gates: { modules: { other: { ports: { clk: port("input"), a: port("input", 5), y: port("output") } } } } }) });
  await refused(six, { asic: (b) => ({ ...asic(b), gates: null }) });
  await refused(six, { asic: (b) => ({ ...asic(b), gates: { modules: { dut: { ports: { "a;b": port("input") } } } } }) });
  await refused(six, { asic: (b) => ({ ...asic(b), gates: { modules: { dut: { ports: { pad: port("inout") } } } } }) });
}

scores().then(layouts).then(() => console.log(`metrics: all checks passed (${designs.length} problems)`));
