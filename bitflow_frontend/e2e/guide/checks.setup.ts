/**
 * e2e/guide/checks.setup.ts — run by e2e/guide.spec.ts against the e2e database, before a "Checks for your repository" task that says
 * setup: true. Usage: npx tsx e2e/guide/checks.setup.ts <taskId> <username>.
 */
import { prisma } from "@/lib/prisma";
import { hashToken, newToken, tokenPrefix } from "@/lib/api-tokens";

const step = (id: string, name: string, status: string, summary: string, more: object = {}) => ({ id, name, status, summary, findings: [], ...more });
const SETUPS: Record<string, (userId: string) => Promise<unknown>> = {
  /** What a run of the chapter's own project gave, with one of its two tests failing. */
  "read-a-run": (userId) => prisma.checkRun.create({ data: {
    id: `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, userId, inputsSha: "4f0c2a91b7de", status: "fail", finishedAt: new Date(), source: "cli",
    manifest: JSON.stringify({ sources: ["counter.v"], tests: [{ name: "counts", testbench: "counter_tb.v", language: "verilog" }, { name: "wraps", testbench: "wrap_tb.v", language: "verilog" }], checks: { lint: true, cdc: true, synth: true, sta: { clockPeriodNs: 10, clock: "clk" }, equivalence: null } }),
    report: JSON.stringify({ status: "fail", steps: [
      step("lint", "Lint (Verilator)", "pass", "Clean."),
      step("tests", "Testbenches", "fail", "1 of 2 failed.", { tests: [{ name: "counts", passed: true }, { name: "wraps", passed: false, summary: "FAIL: q is 15, not 0" }], findings: [{ file: "wrap_tb.v", severity: "error", message: "wraps: FAIL: q is 15, not 0" }] }),
      step("cdc", "Clock-domain crossings", "pass", "One clock domain: nothing crosses.", { metrics: { domains: 1 } }),
      step("synth", "Synthesis", "pass", "13 gates, 4 flip-flop bits, logic depth 4.", { metrics: { gates: 13, ffBits: 4, depth: 4 } }),
    ] }),
  } }),
  "revoke-a-token": (userId) => prisma.apiToken.create({ data: ((t) => ({ userId, name: "old laptop", hash: hashToken(t), prefix: tokenPrefix(t), scopes: "learn simulate" }))(newToken()) }),
};

(async () => {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
  const [taskId, username] = process.argv.slice(2); if (!SETUPS[taskId]) throw new Error(`Nothing to set up for ${taskId}.`);
  await SETUPS[taskId]((await prisma.user.findUniqueOrThrow({ where: { username }, select: { id: true } })).id);
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
