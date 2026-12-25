/** npx tsx scripts/grade-message.check.ts — what a learner is told when a submission isn't accepted (lib/grade-message.ts, SubmissionReceipt). The logs are real ones. */
import assert from "node:assert/strict";
import { receiptText } from "../components/SubmissionReceipt";
import { gradeMessage } from "../lib/grade-message";
import type { SubmissionResult } from "../lib/problem-types";

const NOISE = "--- Compiling ---\n[OK] Compilation successful → a.out\n\n--- Simulating (limit: 30s) ---\n", END = "/tmp/verilog_962971423172_jhiytw3t/tb.v:22: $finish called at 286000 (1ps)\n\n[OK] Simulation finished\n";
const wrong = gradeMessage({ status: "success", stdout: `${NOISE}FAIL hold0: exp 0 got 3\nFAIL wrap: exp 0 got 3\nTESTS FAILED: 2 error(s)\n${END}` });
assert.equal(wrong, "FAIL hold0: exp 0 got 3\nFAIL wrap: exp 0 got 3");
const many = gradeMessage({ status: "success", stdout: NOISE + Array.from({ length: 9 }, (_, i) => `FAIL t${i}: exp 1 got 0`).join("\n") + `\n${END}` });
assert.equal(many.split("\n").length, 4); assert.match(many, /…and 6 more failed checks\.$/);

const typo = gradeMessage({ status: "compile_error", stderr: "--- Compiling ---\ndesign.v:3: syntax error\ntb.v:2: error: Malformed statement\ntb.v:3: error: 'clk' has already been declared in this scope.\ndesign.v:1:      : It was declared here as a net.\n" });
assert.equal(typo, "design.v:3: syntax error");
assert.equal(gradeMessage({ status: "compile_error", stderr: "tb.v:6: error: port ``en'' is not a port of dut.\n1 error(s) during elaboration.\n" }), "Your module has no port called en. Keep the ports you were given.");
assert.equal(gradeMessage({ status: "compile_error", stderr: "tb.v:3: error: Unknown module type: counter\n2 error(s) during elaboration.\n*** These modules were missing:\n        counter referenced 1 times.\n***\n" }), "There's no module called counter in your design. Keep the module name you were given.");
assert.equal(gradeMessage({ status: "compile_error", stderr: "design.v:4: syntax error\ntb.v:1: error: Malformed statement\ntb.v:2: syntax error\n" }), "design.v:4: syntax error");
assert.equal(gradeMessage({ status: "compile_error", stderr: "" }), "Your design doesn't compile.");

// A test bench that only counts, one that never ends, and one that says nothing: still a reason, never the whole log.
assert.equal(gradeMessage({ status: "success", stdout: `${NOISE}TESTS FAILED: 2 error(s)\n${END}` }), "TESTS FAILED: 2 error(s)");
assert.match(gradeMessage({ status: "timeout", stdout: NOISE }), /didn't finish/);
assert.match(gradeMessage({ status: "success", stdout: NOISE + END }), /don't match/);
for (const m of [wrong, many, typo]) assert.ok(!m.includes("/tmp/") && !m.includes("[OK]") && m.length < 700, m);

const base = { id: "abcdef", timestamp: 0, verdicts: [], passed: 0, total: 1, accepted: false, totalDurationMs: 9, xpEarned: 0, submittedCode: "", problemId: "p" } as unknown as SubmissionResult;
const paper = (r: Partial<SubmissionResult>) => receiptText({ ...base, ...r }, "Counter");
assert.match(paper({ errorMessage: wrong }), /WRONG ANSWER[\s\S]*FAIL hold0: exp 0 got 3/);
assert.match(paper({ errorMessage: typo, compileError: true }), /DOESN'T COMPILE[\s\S]*design\.v:3: syntax error/);
assert.match(paper({ passed: 1, errorMessage: "Every result is correct, but…", timing: { fmaxMhz: 80, targetMhz: 120 } }), /TOO SLOW[\s\S]*Every result is correct/);
const listed = [{ testcaseId: "a", description: "adds", passed: true, durationMs: 1, actualOutput: "", expectedOutput: "" }];
assert.match(paper({ verdicts: listed, passed: 1, errorMessage: "Every result is correct, but the design reaches 80 MHz", timing: { fmaxMhz: 80, targetMhz: 120 } }), /TOO SLOW[\s\S]*reaches 80 MHz/);
assert.doesNotMatch(paper({ verdicts: [{ ...listed[0], passed: false }], errorMessage: "twice" }), /twice/);
assert.match(paper({}), /WRONG ANSWER/);      // a locked test says no more than that
assert.doesNotMatch(paper({ accepted: true, passed: 1, errorMessage: "x" }), /WRONG|x$/m);
console.log("grade message: wrong answers, typing mistakes, timeouts and slow designs each say why: ok");
