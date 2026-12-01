/**
 * scripts/storm.check.ts — self-check for lib/storm.ts (npx tsx scripts/storm.check.ts).
 */
import assert from "node:assert/strict";
import {
  OBJECTIVES, applyParams, declaredParams, dominates, expand, measuredObjectives, paretoFront, parseValues, pointLabel,
  specProblem, pinnedParams, toCsv, variantSource, variantsOf, MAX_POINTS, type StormPoint, type StormSpec,
} from "../lib/storm";

// Values.
assert.deepEqual(parseValues("4, 8, 16"), [4, 8, 16]);
assert.deepEqual(parseValues("8 8 4"), [8, 4]);
assert.deepEqual(parseValues("2..5"), [2, 3, 4, 5]);
assert.deepEqual(parseValues("2..10 step 4"), [2, 6, 10]);
for (const bad of ["", "4.5", "x", "5..2", "1..2 step 0", `1..${MAX_POINTS + 5}`]) assert.equal(typeof parseValues(bad), "string", bad);

// Expansion.
assert.deepEqual(expand([]), [{}]);
const pts = expand([{ name: "W", values: [4, 8] }, { name: "D", values: [1, 2, 3] }]);
assert.ok(Array.isArray(pts) && pts.length === 6);
assert.deepEqual((pts as Record<string, number>[])[5], { W: 8, D: 3 });
assert.equal(typeof expand([{ name: "A", values: [...Array(9).keys()] }, { name: "B", values: [...Array(9).keys()] }]), "string");

// Parameters: every declaration form, defaults with parens, comments and localparams left alone.
const design = `module add #(parameter WIDTH = 8, STAGES = 2, parameter int unsigned K = (1<<4)) (input [WIDTH-1:0] a);
  localparam HALF = WIDTH / 2; // parameter FAKE = 1
  /* parameter GONE = 3; */
  parameter [3:0] MODE = 4'd1, signed_ok = -1;
  wire x = 1, y = 2;
endmodule
module sub #(parameter WIDTH = 16) ();
endmodule`;
assert.deepEqual(declaredParams(design).map((p) => `${p.name}=${p.value}`), ["WIDTH=8", "STAGES=2", "K=(1<<4)", "MODE=4'd1", "signed_ok=-1"]);
const v = applyParams(design, { WIDTH: 32, STAGES: 5, K: 3 });
assert.match(v, /#\(parameter WIDTH = 32, STAGES = 5, parameter int unsigned K = 3\) \(input \[WIDTH-1:0\] a\);/);
assert.match(v, /module sub #\(parameter WIDTH = 32\)/);
assert.match(v, /localparam HALF = WIDTH \/ 2; \/\/ parameter FAKE = 1/);
assert.match(v, /parameter \[3:0\] MODE = 4'd1, signed_ok = -1;/);
assert.match(v, /wire x = 1, y = 2;/);

// The testbench follows the sweep through its own parameter; anything else pins it.
const names = ["WIDTH", "STAGES"];
assert.deepEqual(pinnedParams("parameter WIDTH = 8; add #(.WIDTH(WIDTH)) dut (.a(a));", names), []);
assert.deepEqual(pinnedParams("add #(.WIDTH(4)) dut (.a(a));", names), ["WIDTH"]);
assert.deepEqual(pinnedParams("localparam WIDTH = 8; add #(.WIDTH(WIDTH)) dut ();", names), ["WIDTH"]);
assert.deepEqual(pinnedParams("defparam dut.STAGES = 3;", names), ["STAGES"]);
assert.deepEqual(pinnedParams("add dut (.a(a));", names), []);
assert.deepEqual(pinnedParams("module top #(parameter WIDTH = 8) (); add #(.WIDTH(WIDTH), .STAGES(WIDTH / 2)) u (); endmodule // .STAGES(4)", names), ["STAGES"]);

// Specs and variants.
const spec: StormSpec = {
  designs: [{ name: "a.v", code: "module m #(parameter W = 4) (); endmodule" }, { name: "b.v", code: "module m #(parameter W = 4, X = 1) (); endmodule" }],
  testbench: "module tb; parameter W = 4; m #(.W(W)) dut (); endmodule", params: [{ name: "W", values: [2, 8] }], periodNs: 10, clock: "clk",
};
assert.equal(specProblem(spec), null);
assert.match(specProblem({ ...spec, params: [], designs: spec.designs.slice(0, 1) })!, /Sweep/);
assert.match(specProblem({ ...spec, periodNs: 0.1 })!, /period/);
assert.match(specProblem({ ...spec, designs: [spec.designs[0], spec.designs[0]] })!, /differ/);
assert.match(specProblem({ ...spec, params: [{ name: "W", values: [...Array(40).keys()] }] })!, /more than/);
const vs = variantsOf(spec);
assert.deepEqual(vs.map(pointLabel), ["a.v W=2", "a.v W=8", "b.v W=2", "b.v W=8"]);
const src = variantSource(spec, vs[3]);
assert.ok(typeof src !== "string" && src.design.includes("parameter W = 8, X = 1") && src.testbench.includes("parameter W = 8;"));
assert.match(variantSource({ ...spec, params: [{ name: "X", values: [3] }] }, { variant: "a.v", params: { X: 3 } }) as string, /no parameter X/);
assert.deepEqual(variantsOf({ ...spec, designs: spec.designs.slice(0, 1) })[0], { params: { W: 2 } });

// Pareto: gates (min) vs fmax (max); failing, server-failed and unmeasured points never count.
const objs = [OBJECTIVES.find((o) => o.key === "gates")!, OBJECTIVES.find((o) => o.key === "fmaxMhz")!];
const p = (n: number, gates: number | null, fmaxMhz: number | null, passed: boolean | null = true): StormPoint => ({ params: { N: n }, metrics: { gates, fmaxMhz }, passed });
const all = [p(1, 100, 200), p(2, 150, 300), p(3, 150, 250), p(4, 200, 300), p(5, 50, 900, false), p(6, null, 999), p(7, 100, 200), { ...p(8, 10, 999), serverPassed: false }];
assert.ok(dominates(all[1], all[2], objs) && !dominates(all[0], all[1], objs) && !dominates(all[0], all[6], objs));
assert.deepEqual(paretoFront(all, objs).map((x) => x.params.N), [1, 2, 7]);
assert.deepEqual(measuredObjectives([p(1, 5, null), p(2, 6, 100)], objs).map((o) => o.key), ["gates"]);   // one unclocked point: no Fmax axis

// CSV.
const csv = toCsv([{ params: { W: 4 }, metrics: { gates: 10, depth: null }, passed: true }, { params: { W: 8 }, metrics: { gates: null }, passed: false, note: 'failed: "x", y' }]);
assert.equal(csv, `W,passed,gates,note\n4,true,10,\n8,false,,"failed: ""x"", y"\n`);
assert.equal(toCsv([{ variant: "a.v", params: {}, metrics: { areaUm2: 1.5 }, passed: true, serverPassed: null }]), `variant,passed,serverPassed,areaUm2,note\na.v,true,,1.5,\n`);

assert.equal(toCsv([{ variant: "-x.v", params: {}, metrics: { wnsNs: -0.5 }, passed: true, note: "=HYPERLINK(1)" }]),
  `variant,passed,wnsNs,note\n'-x.v,true,-0.5,'=HYPERLINK(1)\n`);   // text can't be a formula; numbers stay numbers

// A parameter pinned by an instance inside a design (ripple #(.N(CHUNK))) is refused, like one the testbench pins.
const nested: StormSpec = { ...spec, designs: [{ name: "top.v", code: "module r #(parameter N = 4) (); endmodule\nmodule top #(parameter C = 2) (); r #(.N(C)) u (); endmodule" }],
                            testbench: "module tb; top dut (); endmodule", params: [{ name: "N", values: [2, 8] }] };
assert.match(specProblem(nested)!, /top\.v sets N itself/);
assert.match(specProblem({ ...spec, testbench: "module tb; m #(.W(4)) d (); endmodule" })!, /The testbench sets W/);
assert.equal(specProblem({ ...nested, params: [{ name: "C", values: [2, 8] }] }), null);

console.log("storm.check: ok");
