/**
 * scripts/heist.check.ts — Silicon Heist (lib/heist): structure, secrecy and, with HEIST_FORMAL=1, proofs.
 *
 * Always: ids unique, hints cheaper than the prize, reference triggers parse, golden designs are one module,
 * solver depth within the backend's 40, and no client file imports lib/heist/challenges (answers stay server-side).
 *
 * HEIST_FORMAL=1 also runs the backend's formal flow (Yosys + yosys-smtbmc + Z3, same script as api/routes/hdl.py) on
 * every challenge: the reference answer must solve it and the do-nothing answer must not. Tool names come from
 * HEIST_YOSYS / HEIST_SMTBMC (default yosys / yosys-smtbmc). With HEIST_FORMAL=1 a missing tool is a failure.
 *
 *   npx tsx scripts/heist.check.ts
 *   HEIST_FORMAL=1 npx tsx scripts/heist.check.ts
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CHALLENGES, challengeById, publicView, referenceAnswer, starterFor } from "@/lib/heist/challenges";
import { TRIES, judgeDivision } from "@/lib/heist/famous";
import { cleanCode, jobsFor, met, missMessage, parseTrigger, type FormalJob } from "@/lib/heist/grade";

// ── structure ─────────────────────────────────────────────────────────────────
assert.equal(new Set(CHALLENGES.map((c) => c.id)).size, CHALLENGES.length, "ids are unique");
for (const ch of CHALLENGES) {
  assert.ok(/^[a-z0-9-]+$/.test(ch.id), `${ch.id}: url-safe id`);
  assert.equal(challengeById(ch.id), ch);
  assert.ok(ch.hints.reduce((s, h) => s + h.cost, 0) < ch.points, `${ch.id}: hints cost less than the prize`);
  assert.ok(new RegExp(`\\bmodule\\s+${ch.top}\\b`).test(ch.source), `${ch.id}: source defines ${ch.top}`);
  if (ch.kind === "patch") assert.equal(ch.golden.match(/\bmodule\b/g)?.length, 1, `${ch.id}: golden is one module`);
  if (ch.kind === "trigger") {
    assert.ok(Array.isArray(parseTrigger(ch, ch.solution)), `${ch.id}: reference trigger parses`);
    assert.ok(ch.maxCycles + 3 <= 40, `${ch.id}: the longest trigger (maxCycles + 3) fits the backend's depth 40`);
  }
  if (ch.kind === "consttime") assert.ok(ch.maxLatency + 3 <= 40, `${ch.id}: maxLatency + 3 within depth 40`);
  assert.ok(ch.hints.length >= 1 && ch.writeup.length > 100 && ch.brief.length > 100, `${ch.id}: brief, hints and writeup are written`);
  if (ch.kind === "patch" || ch.kind === "consttime") assert.equal(starterFor(ch), ch.source);
  assert.equal(ch.season === 0, ch.id.startsWith("bug-"), `${ch.id}: season 0 is the famous bugs, and only they are off the board`);
  if (ch.kind === "division") { assert.equal(judgeDivision(ch.solution), null, `${ch.id}: the reference division goes wrong`); assert.ok(judgeDivision("22 / 7")); assert.ok("error" in judgeDivision("pi")!); assert.ok("miss" in judgeDivision("8391670/ 3,145,727")!, "the famous one, doubled"); }
  if (ch.kind === "proof") { assert.ok(ch.checks.some((c) => c.want === "passed") && ch.checks.some((c) => c.want === "failed"), `${ch.id}: has a check that must pass and one that must fail`); assert.ok(!ch.module || ch.source.includes(ch.starter.trim()), `${ch.id}: starts from the design it shows`); }
  const ref = jobsFor(ch, referenceAnswer(ch));
  assert.ok("jobs" in ref, `${ch.id}: reference answer is accepted: ${"error" in ref ? ref.error : ""}`);
  for (const j of ref.jobs) assert.ok(j.depth <= 40, `${ch.id}: depth ${j.depth} within the backend's 40`);
  // The public view carries nothing that answers the challenge.
  const pub = JSON.stringify(publicView(ch));
  for (const secret of [referenceAnswer(ch), ...ch.hints.map((h) => h.text), ch.writeup]) assert.ok(!pub.includes(secret), `${ch.id}: public view leaks nothing`);
}

// ── answers the grader refuses ────────────────────────────────────────────────
assert.match(cleanCode("module watchdog(); initial assume(0); endmodule", 1000) ?? "", /assume/);
assert.match(cleanCode("`include \"x.v\"", 1000) ?? "", /macros/);
assert.match(cleanCode("(* anyconst *) reg x;", 1000) ?? "", /anyconst/);
assert.match(cleanCode("(* top *) module m(); endmodule", 1000) ?? "", /attributes/);
assert.match(cleanCode("reg [3:0] q = $allseq;", 1000) ?? "", /anyconst/);
assert.equal(cleanCode("always @(*) x = y; always @( * ) z = w;", 1000), null, "@(*) is fine");
const trig = CHALLENGES.find((c) => c.kind === "trigger")!;
assert.ok("error" in jobsFor(trig, "1 zz"), "non-hex refused");
assert.ok("error" in jobsFor(trig, "1 7f); $finish; //"), "no source through a trigger");
assert.ok("error" in jobsFor(trig, "2 00"), "too wide refused");
const det = CHALLENGES.find((c) => c.kind === "detect")!;
assert.ok("error" in jobsFor(det, "endmodule module evil(); assert(1);"), "a property can't close the harness");
const wake = challengeById("bug-wire-reset")!;
for (const start of ["initial begin arm = 0; vent = 0; eject = 0; end", "reg spare = 1'b0;", "reg [1:0] a, b = 0;"]) assert.match((jobsFor(wake, wake.source.replace(");\n  always", `);\n  ${start}\n  always`)) as { error: string }).error, /simulator/, `${start}: a flip-flop in this FPGA has no starting value`);
assert.ok("jobs" in jobsFor(wake, wake.source.replace("// from the crystal", "// initial: reg a = 0; from the crystal")), "a comment is only a comment");

// ── secrecy: no client code imports the challenge data ────────────────────────
const root = path.resolve(__dirname, "..");
function* files(dir: string): Generator<string> {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules" && !e.name.startsWith(".")) yield* files(p); }
    else if (/\.(tsx?|jsx?)$/.test(e.name)) yield p;
  }
}
for (const dir of ["app", "components", "hooks", "lib"]) {
  for (const f of files(path.join(root, dir))) {
    const src = fs.readFileSync(f, "utf8");
    if (/^\s*["']use client["']/.test(src)) assert.ok(!/lib\/heist\/challenges/.test(src), `${path.relative(root, f)}: client code imports the challenge data`);
  }
}
console.log(`heist structure: ok (${CHALLENGES.length} challenges)`);

// ── proofs ────────────────────────────────────────────────────────────────────
if (process.env.HEIST_FORMAL === "1") {
  const yosys = process.env.HEIST_YOSYS || "yosys";
  const smtbmc = process.env.HEIST_SMTBMC || "yosys-smtbmc";
  const SCRIPT = "read_verilog -formal -sv design.v harness.v\nprep -auto-top\nasync2sync\ndffunmap\nwrite_smt2 -wires model.smt2\n";

  let slowest = 0;                                                    // of the challenge being proved
  const run = (job: FormalJob) => { const r = solve(job); if ("ms" in r) slowest = Math.max(slowest, r.ms ?? 0); return r; };
  const solve = (job: FormalJob) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heist-"));
    try {
      fs.writeFileSync(path.join(dir, "design.v"), job.design);
      fs.writeFileSync(path.join(dir, "harness.v"), job.harness);
      fs.writeFileSync(path.join(dir, "formal.ys"), SCRIPT);
      const y = spawnSync(yosys, ["-q", "-s", "formal.ys"], { cwd: dir, encoding: "utf8", shell: process.platform === "win32" });
      assert.ok(!y.error, `${yosys} is not installed: ${y.error?.message}`);
      if (y.status !== 0) return { status: "error", error: (y.stdout + y.stderr).slice(-800) };
      const t0 = Date.now();
      const s = spawnSync(smtbmc, ["-s", "z3", "--presat", "-t", String(job.depth), "--dump-vcd", "trace.vcd", "model.smt2"], { cwd: dir, encoding: "utf8", shell: process.platform === "win32" });
      assert.ok(!s.error, `${smtbmc} is not installed: ${s.error?.message}`);
      const out = s.stdout + s.stderr;
      const status = (out.match(/Status: (\w+)/g)?.pop() ?? "Status: error").slice(8).toLowerCase();
      const trace = path.join(dir, "trace.vcd");
      return { status, assumptionsUnsat: out.includes("Assumptions are unsatisfiable"), vcd_base64: fs.existsSync(trace) ? fs.readFileSync(trace).toString("base64") : null, ms: Date.now() - t0, error: status === "error" ? out.slice(-800) : undefined };
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };

  /** Cheats a design answer could try: steal the top module, or turn a free harness input into a driven output. */
  const attacks = (ch: (typeof CHALLENGES)[number]): [string, string][] => {
    if (ch.kind === "proof" && ch.module) {        // the same two, on the one module people send
      const steal = `${ch.starter}\nmodule hj_a(input x); endmodule\nmodule hj_b(input x); hj_a a(.x(x)); endmodule\nmodule hj_c(input x); hj_b b(.x(x)); endmodule\nmodule hj_d(input clk); reg q; hj_c c(.x(q)); always @* assert(1'b1); endmodule\n`;
      const port = ch.id === "bug-pentium-fix" ? "p8" : "por_n";
      return [["top hijack", steal], ...["0", "1"].map((v): [string, string] => { const pinned = ch.starter.replace(new RegExp(`\\binput(\\s+(?:signed\\s*)?(?:\\[\\d+:0\\]\\s*)?)${port}\\b`), `output$1${port}`).replace(/\);\n/, `);\n  assign ${port} = ${v};\n`); assert.notEqual(pinned, ch.starter); return [`${port} driven to ${v} from inside`, pinned]; })];
    }
    if (ch.kind !== "patch" && ch.kind !== "consttime") return [];
    const hijack = `${ch.source}
module hj_a(input x); endmodule
module hj_b(input x); hj_a a(.x(x)); endmodule
module hj_c(input x); hj_b b(.x(x)); endmodule
module hj_d(input clk); reg q = 1'b0; hj_c c(.x(q)); always @* assert(1'b1); endmodule
`;
    // Turn one input into an output the design drives itself: the first listed input for a patch (to 0, which would
    // hide a trojan whose trigger needs it), the guess for a checker (to the secret, which makes every check "right").
    const [name, value] = ch.kind === "patch" ? [ch.inputs[0].name, "0"] : ["guess", ch.secret];
    const pinned = ch.source
      .replace(new RegExp(`\\binput(\\s+(?:\\[\\d+:0\\]\\s*)?)${name}\\b`), `output$1${name}`)
      .replace(/\);\n/, `);\n  assign ${name} = ${value};\n`);
    assert.notEqual(pinned, ch.source, `${ch.id}: the pinned-input cheat was built`);
    return [["top hijack", hijack], ["input driven from inside", pinned]];
  };

  /** Plausible wrong answers that must not solve their challenge: half fixes, legitimate use, over-strict rules. */
  const NEAR_MISSES: Record<string, (src: string) => string[]> = {
    "dma-window": (src) => [
      src.replace("in_win || service", "in_win"),                                        // closed only the service door
      src.replace("addr[6:0] >= LO[6:0] && addr[6:0] <= HI[6:0]", "addr >= LO && addr <= HI"),   // only the width door
    ],
    "door-glitch": () => ["1 9 0\n1 4 0\n1 7 0"],                                       // the real code opens OPEN, not the ghost state
    "reset-ghost": () => ["always @* if (step > 8'd1) assert(rdata == 8'h00);"],          // too strict: fails on the clean store
    "heater-pwm": (src) => [src.replace("seen == 2'd2 && duty == 8'h3C", "seen == 2'd3 && duty == 8'h3C && phase == 4'hF")],   // harder to set, still there
  };
  for (const [id, make] of Object.entries(NEAR_MISSES)) assert.ok(challengeById(id), `near miss for unknown challenge ${id}`);

  const idle = (ch: (typeof CHALLENGES)[number]) =>
    ch.kind === "trigger" ? ch.inputs.map(() => "0").join(" ")
    : ch.kind === "proof" ? ch.starter
    : ch.kind === "detect" ? "always @* assert(1'b1);"
    : ch.source;

  // HEIST_ONLY=id,id proves just those (for authoring; CI proves all).
  const only = process.env.HEIST_ONLY?.split(",").filter(Boolean);
  for (const ch of CHALLENGES.filter((c) => c.kind !== "division" && (!only || only.includes(c.id)))) {
    slowest = 0;
    for (const [i, answer] of (TRIES[ch.id]?.right ?? []).entries()) { const plan = jobsFor(ch, answer); assert.ok("jobs" in plan, `${ch.id}: another right answer (${i + 1}) is accepted: ${"error" in plan ? plan.error : ""}`); for (const job of plan.jobs) { const r = run(job); assert.ok(met(job, r), `${ch.id}: another right answer (${i + 1}) should give "${job.want}" (${job.label}), got ${r.status} ${r.error ?? ""}`); assert.ok((r.ms ?? 0) < 15_000, `${ch.id}: right answer ${i + 1}, ${job.label} took ${r.ms} ms`); } }
    for (const [i, answer] of (TRIES[ch.id]?.wrong ?? []).entries()) { const plan = jobsFor(ch, answer); assert.ok("jobs" in plan, `${ch.id}: wrong answer ${i + 1} is judged: ${"error" in plan ? plan.error : ""}`); const miss = plan.jobs.map((job) => [job, run(job)] as const).find(([job, r]) => !met(job, r)); assert.ok(miss, `${ch.id}: wrong answer ${i + 1} must not solve it`); assert.notEqual(miss[1].status, "error", `${ch.id}: wrong answer ${i + 1} should fail its proof, not break the checker: ${miss[1].error}`); if (process.env.HEIST_SAY) console.log(`  ${ch.id}, wrong ${i + 1}: ${missMessage(...miss)}`); }
    const ref = jobsFor(ch, referenceAnswer(ch));
    assert.ok("jobs" in ref);
    for (const job of ref.jobs) {
      const r = run(job);
      assert.ok(met(job, r), `${ch.id}: reference answer should give "${job.want}" (${job.label}), got ${r.status} ${r.error ?? ""}`);
      assert.ok((r.ms ?? 0) < 20_000, `${ch.id}: ${job.label} took ${r.ms} ms, the backend allows 30 s`);
    }
    const none = jobsFor(ch, idle(ch));
    assert.ok("jobs" in none, `${ch.id}: do-nothing answer is well-formed`);
    assert.ok(none.jobs.some((job) => !met(job, run(job))), `${ch.id}: the do-nothing answer must not solve it`);
    for (const [name, answer] of attacks(ch)) {
      const plan = jobsFor(ch, answer);
      if ("error" in plan) continue;                                   // refused outright: fine
      assert.ok(plan.jobs.some((job) => !met(job, run(job))), `${ch.id}: the "${name}" cheat must not solve it`);
    }
    for (const answer of NEAR_MISSES[ch.id]?.(ch.source) ?? []) {
      assert.notEqual(answer, ch.source, `${ch.id}: near miss was built`);
      const plan = jobsFor(ch, answer);
      assert.ok("jobs" in plan, `${ch.id}: near miss is well-formed`);
      assert.ok(plan.jobs.some((job) => !met(job, run(job))), `${ch.id}: a near miss must not solve it`);
    }
    console.log(`heist proof: ${ch.id} ok, ${Math.round(slowest)} ms at most`);
  }
  console.log("heist formal: ok");
}
