/**
 * scripts/build-bench.ts — checks the private Bench tasks on a simulator and writes them, encrypted, to lib/bench/tasks.enc.json.
 *   BACKEND_URL=... JWT_SECRET=... npx tsx scripts/build-bench.ts [--write]
 * Every reference must pass and every empty or broken answer must fail, twins included; testbench tasks get three to five mistakes
 * that show within 200 cycles. Without --write it only checks. The key goes to private/bench/key.txt and is never printed.
 */
import { createCipheriv, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buggy, header as interfaceOf, lockstep, twin, type BenchTask } from "@/lib/bench/bench";
import { designPolicyViolation, sentinelPassed, simulate } from "@/lib/grading";
import { generateMutants, pickMutants } from "@/lib/mutants";

const DIR = join(__dirname, "..", "private", "bench"), OUT = join(__dirname, "..", "lib", "bench", "tasks.enc.json");
const run = async (code: string, tb: string) => { for (let i = 0; ; i++) try { return await simulate(code, tb); } catch (e) { if (i === 2) throw e; } };

(async () => {
  const { TASKS } = await import(pathToFileURL(join(DIR, "tasks.mjs")).href) as { TASKS: BenchTask[] };
  const bad: string[] = [], out: BenchTask[] = [];
  for (const base of TASKS) for (const t of base.group === "write" ? [base, twin(base)] : [base]) {
    const tb = lockstep(t), passes = async (code: string) => { const r = await run(code, tb); return { ok: sentinelPassed(r.success, r.stdout ?? ""), r }; };
    const ref = await passes(t.ref), policy = designPolicyViolation(t.ref, [tb]), empty = await passes(`${interfaceOf(t.ref)}\nendmodule`);
    if (!ref.ok || policy) bad.push(`${t.id}: the reference fails (${policy ?? (ref.r.stderr || ref.r.stdout || ref.r.status).trim().slice(-300)})`);
    if (empty.ok) bad.push(`${t.id}: an empty answer passes`);
    if (t.group === "debug" && (await passes(buggy(t))).ok) bad.push(`${t.id}: the broken version passes`);
    if (t.group === "test") {
      const early = [];
      for (const m of generateMutants(t.ref)) { const r = await run(m.code, tb), at = /FAIL at cycle (\d+)/.exec(r.stdout ?? ""); if (r.success && at && Number(at[1]) < 200) early.push(m); }
      t.mutants = pickMutants(early, 5);
      if (t.mutants.length < 3) bad.push(`${t.id}: only ${t.mutants.length} usable mistakes`);
    }
    out.push(t); process.stdout.write(bad.some((b) => b.startsWith(`${t.id}:`)) ? "x" : ".");
  }
  console.log(`\n${out.length} tasks with twins, ${bad.length} problems${bad.length ? `\n${bad.join("\n")}` : ""}`);
  if (bad.length) process.exit(1);
  if (!process.argv.includes("--write")) return;
  const keyFile = join(DIR, "key.txt");
  if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32).toString("base64url"), { mode: 0o600 });
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", Buffer.from(readFileSync(keyFile, "utf8").trim(), "base64url"), iv), data = Buffer.concat([c.update(JSON.stringify(out), "utf8"), c.final()]);
  writeFileSync(OUT, `${JSON.stringify({ version: 1, iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") })}\n`);
  console.log(`Wrote ${OUT}. Its key is in private/bench/key.txt: set it as BENCH_KEY on the server.`);
})();
