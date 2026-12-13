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
import { cleanCode, jobsFor, met, parseTrigger, type FormalJob } from "@/lib/heist/grade";

// ── structure ─────────────────────────────────────────────────────────────────
assert.equal(new Set(CHALLENGES.map((c) => c.id)).size, CHALLENGES.length, "ids are unique");
for (const ch of CHALLENGES) {
  assert.ok(/^[a-z0-9-]+$/.test(ch.id), `${ch.id}: url-safe id`);
  assert.equal(challengeById(ch.id), ch);
  assert.ok(ch.hints.reduce((s, h) => s + h.cost, 0) < ch.points, `${ch.id}: hints cost less than the prize`);
  assert.ok(new RegExp(`\\bmodule\\s+${ch.top}\\b`).test(ch.source), `${ch.id}: source defines ${ch.top}`);
  if (ch.kind === "patch") assert.equal(ch.golden.match(/\bmodule\b/g)?.length, 1, `${ch.id}: golden is one module`);
  if (ch.kind === "trigger") assert.ok(Array.isArray(parseTrigger(ch, ch.solution)), `${ch.id}: reference trigger parses`);
  if (ch.kind === "patch" || ch.kind === "consttime") assert.equal(starterFor(ch), ch.source);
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

  const run = (job: FormalJob) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heist-"));
    try {
      fs.writeFileSync(path.join(dir, "design.v"), job.design);
      fs.writeFileSync(path.join(dir, "harness.v"), job.harness);
      fs.writeFileSync(path.join(dir, "formal.ys"), SCRIPT);
      const y = spawnSync(yosys, ["-q", "-s", "formal.ys"], { cwd: dir, encoding: "utf8", shell: process.platform === "win32" });
      assert.ok(!y.error, `${yosys} is not installed: ${y.error?.message}`);
      if (y.status !== 0) return { status: "error", error: (y.stdout + y.stderr).slice(-800) };
      const t0 = Date.now();
      const s = spawnSync(smtbmc, ["-s", "z3", "--presat", "-t", String(job.depth), "model.smt2"], { cwd: dir, encoding: "utf8", shell: process.platform === "win32" });
      assert.ok(!s.error, `${smtbmc} is not installed: ${s.error?.message}`);
      const out = s.stdout + s.stderr;
      const status = (out.match(/Status: (\w+)/g)?.pop() ?? "Status: error").slice(8).toLowerCase();
      return { status, assumptionsUnsat: out.includes("Assumptions are unsatisfiable"), ms: Date.now() - t0, error: status === "error" ? out.slice(-800) : undefined };
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };

  /** Cheats a design answer could try: steal the top module, or turn a free harness input into a driven output. */
  const attacks = (ch: (typeof CHALLENGES)[number]): [string, string][] => {
    if (ch.kind !== "patch" && ch.kind !== "consttime") return [];
    const hijack = `${ch.source}
module hj_a(input x); endmodule
module hj_b(input x); hj_a a(.x(x)); endmodule
module hj_c(input x); hj_b b(.x(x)); endmodule
module hj_d(input clk); reg q = 1'b0; hj_c c(.x(q)); always @* assert(1'b1); endmodule
`;
    const pinned = ch.kind === "patch"
      ? ch.source.replace(/input(\s+)kick,/, "output$1kick,").replace(/\);\n/, ");\n  assign kick = 1'b0;\n")
      : ch.source.replace(/input(\s+)\[15:0\] guess,/, "output$1[15:0] guess,").replace(/\);\n/, ");\n  assign guess = SECRET_PIN;\n  localparam [15:0] SECRET_PIN = 16'h7A3C;\n");
    assert.notEqual(pinned, ch.source, `${ch.id}: the pinned-input cheat was built`);
    return [["top hijack", hijack], ["input driven from inside", pinned]];
  };

  const idle = (ch: (typeof CHALLENGES)[number]) =>
    ch.kind === "trigger" ? ch.inputs.map(() => "0").join(" ")
    : ch.kind === "detect" ? "always @* assert(1'b1);"
    : ch.source;

  for (const ch of CHALLENGES) {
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
    console.log(`heist proof: ${ch.id} ok`);
  }
  console.log("heist formal: ok");
}
