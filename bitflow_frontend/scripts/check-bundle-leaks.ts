/**
 * scripts/check-bundle-leaks.ts — after `next build`, fail if the files a browser can download
 * (.next/static) hold anything that must stay on the server: hidden testbenches, reference
 * solutions, server-only code, source maps, private keys, or the values of server secrets
 * set in this environment. Run: npm run check-leaks
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { CATCHES } from "@/lib/catch/list";
import { CASES } from "@/lib/fab/cases";
import { CHALLENGES, referenceAnswer } from "@/lib/heist/challenges";
import benchFile from "@/lib/bench/tasks.enc.json";
import { BENCHES } from "@/lib/lab/benches";
import { LESSONS } from "@/lib/lab/lessons";
import { POOL } from "@/lib/scripts/judge";
import { STARTER } from "@/lib/sumo/robot";
import { PUZZLES } from "@/lib/wave/puzzles";

const ROOT = join(__dirname, "..", ".next", "static");

const PATTERNS: [string, RegExp][] = [
  ["hidden testbench module", /\bmodule\s+\w*_hidden\b/],
  ["hidden testbench source", /hiddenTestbench\s*:\s*["'`]\s*`timescale/],
  ["reference solution source", /referenceSolution\s*:\s*["'`]\s*(`timescale|module\b)/],
  ["Board Lab reference solution", /lab-solution/],
  ["Verilog for a part of the RISC-V CPU (/core runs only the learner's own)", /\bmodule\s+rv_(alu|regfile|immgen|branch|cpu)\b/],
  ["BitFlow Bench's tasks or grader (server only, even encrypted)", new RegExp(`module bench_(tb|gold)|${benchFile.data.slice(0, 40).replace(/[+/]/g, "\\$&")}`)],
  ["how a task of /firmware is judged", /Some bounces were counted|has to go on first\./],
  ["the reference answers of /scripts", /It was right /],
  ["server-only Prisma client", /PrismaClient/],
  ["source map reference", /sourceMappingURL=/],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
// Server secrets: their values (when set here, e.g. in CI or the local stack) must not be shipped.
const SECRETS = ["JWT_SECRET", "ADMIN_SECRET", "DATABASE_URL", "BACKEND_URL", "BACKEND_URLS", "CRON_SECRET", "ANTHROPIC_API_KEY", "BENCH_KEY"]
  .map((k) => [k, process.env[k] ?? ""] as const)
  .filter(([, v]) => v.length >= 8);

// Silicon Heist (lib/heist/challenges.ts): every line of a reference answer, hint or writeup that isn't also in the
// public brief or source must stay on the server.
const HEIST = CHALLENGES.flatMap((c) => {
  const pub = new Set(`${c.brief}\n${c.source}\n${c.kind === "proof" ? c.starter : ""}`.split("\n").map((l) => l.trim()));
  const secret = [referenceAnswer(c), c.writeup, ...c.hints.map((h) => h.text), ...(c.kind === "detect" ? [c.clean] : []), ...(c.kind === "proof" ? c.checks.map((k) => k.miss) : [])];
  return secret.flatMap((t) => t.split("\n")).map((l) => l.trim()).filter((l) => l.length >= 24 && !pub.has(l)).map((l) => [c.id, l] as const);
});

// Board Lab solutions, where they are at hand (private/, never committed): no line of one may ship unless a lesson shows it.
const LAB = (() => {
  const file = join(__dirname, "..", "private", "lab-solutions.ts");
  if (!existsSync(file)) return [];
  const shown = [...LESSONS.flatMap((l) => [l.starter, ...l.hints, ...l.intro]), ...BENCHES.map((b) => b.code)].join("\n");
  return Object.entries((require(file) as { SOLUTIONS: Record<string, string> }).SOLUTIONS)
    .flatMap(([slug, code]) => code.split("\n").map((l) => l.trim()).filter((l) => l.length >= 30 && !shown.includes(l)).map((l) => [slug, l] as const));
})();

// BitFlow's sumo robots ship as gates; their Verilog, where it is at hand, must not. The page shows the starter.
const SUMO = (() => {
  const dir = join(__dirname, "..", "private", "sumo", "robots");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n").map((l) => l.trim()).filter((l) => l.length >= 30 && !STARTER.includes(l)).map((l) => [f, l] as const));
})();

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else yield p;
  }
}

/** A piece from the middle of each hidden set of files, packed as it is. */
const HIDDEN = Object.values(POOL).flatMap((sets) => Object.values(sets).map((s) => s.z.slice(200, 260)));
const problems: string[] = [];
let scanned = 0;
for (const file of files(ROOT)) {
  if (file.endsWith(".map")) { problems.push(`${file}: source map shipped`); continue; }
  if (!/\.(js|css|json|txt|html)$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  scanned++;
  for (const [what, re] of PATTERNS) if (re.test(text)) problems.push(`${file}: ${what}`);
  for (const [name, value] of SECRETS) if (text.includes(value)) problems.push(`${file}: value of ${name}`);
  for (const [id, line] of HEIST) if (text.includes(line)) problems.push(`${file}: Silicon Heist answer material (${id})`);
  for (const [slug, line] of LAB) if (text.includes(line)) problems.push(`${file}: Board Lab solution (${slug}): ${line}`);
  for (const [robot, line] of SUMO) if (text.includes(line)) problems.push(`${file}: a sumo robot's Verilog (${robot})`);
  // Wave of the Day: sixteen cycles of an output, as the list stores them. Its answers are too short to look for (`a & b` is everywhere).
  for (const c of CATCHES) if ([c.why, c.right.slice(0, 200)].some((t) => text.includes(t) || text.includes(JSON.stringify(t).slice(1, -1)))) problems.push(`${file}: Catch the AI's answer (${c.id})`);
  if (HIDDEN.some((x) => text.includes(x))) problems.push(`${file}: a hidden file of /scripts`);
  for (const c of CASES) if (text.includes(c.why.slice(0, 60)) || text.includes(JSON.stringify(c.why.slice(0, 60)).slice(1, -1))) problems.push(`${file}: who did it in a case of the fab (${c.id})`);
  PUZZLES.forEach((p, i) => { if (text.includes(p[4])) problems.push(`${file}: wave ${i + 1}'s output`); });
}

if (scanned === 0) {
  console.error(`check-leaks: nothing to scan in ${ROOT}; run next build first.`);
  process.exit(1);
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`check-leaks: ${scanned} client files clean (${SECRETS.length} secret values, ${HEIST.length} Heist answer lines and ${LAB.length} Board Lab solution ${SUMO.length} sumo robot lines and ${PUZZLES.length} waves and ${CASES.length} cases of the fab and ${CATCHES.length} of the AI's mistakes and ${HIDDEN.length} hidden sets of files checked)`);
