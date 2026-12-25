#!/usr/bin/env node
/**
 * bitflow — run a hardware project's checks on BitFlow's servers (lint, testbenches, clock-domain crossings,
 * synthesis, Sky130 timing, equivalence) from a terminal or CI. No dependencies; Node 18 or newer.
 *
 *   bitflow login                 save a token (make one at https://bitflowvlsi.com/tokens)
 *   bitflow logout                forget it
 *   bitflow check [options]       run the checks in ./bitflow.json
 *     --manifest <file>           another manifest (paths in it are relative to its folder)
 *     --format text|github|json   github: annotations on a pull request (the default inside GitHub Actions)
 *     --junit <file>              also write a JUnit XML report
 *     --url <origin>              another BitFlow (default https://bitflowvlsi.com, or BITFLOW_URL)
 *     --label <name>              where this run happened, e.g. github:owner/repo@main (kept with the run)
 *     --baseline <label>          compare with that label's latest run (tests, lint, gates, area, Fmax, slack, power)
 *     --commit <sha>              the commit checked
 *     --summary <file>            also write the report as Markdown (job summary, pull-request comment)
 *   bitflow publish --name <n> --version <x.y.z> --license <SPDX> --description <text> [--readme <file>]
 *                                 publish ./bitflow.json's block to the IP library; every check must pass first
 *   bitflow add <name>[@<x.y.z>] [--dir ip]
 *                                 fetch a block's sources from the IP library into ip/<name>/
 *
 * Learning (the editor extensions use these too; the token needs the learn, simulate, submit or formal scope):
 *   bitflow problems              list the problems
 *   bitflow open <slug>           make ./<slug>/ with design.v (starter), tb.v (public testbench) and README.md
 *   bitflow sim [design.v] [--tb tb.v] [--wave]
 *                                 simulate (in an opened problem folder the defaults are its files); --wave shows it
 *   bitflow submit [design.v]     grade the opened problem's answer on the hidden tests (counts like the website)
 *   bitflow formal <design.v> [--harness h.v] [--mode bmc|prove|cover] [--depth n]
 *   bitflow today                 your streak, the daily challenge, flashcards due and your league
 *   bitflow wave <file.vcd>       waveforms in the terminal (← → pan, + - zoom, [ ] cursor, q quit)
 *   bitflow bench run --model <name> --cmd "<command>"
 *                                 run a model on BitFlow Bench (https://bitflowvlsi.com/bench; token scope: bench). The command
 *                                 gets a task on its standard input and prints the answer, e.g. "ollama run qwen3.5:4b". Your AI
 *                                 key stays with you. Stop any time; the same line carries on where it left off.
 *   Add --json to problems, sim, submit, formal and today for machine-readable output (the Neovim plugin uses it).
 *
 * The token comes from BITFLOW_TOKEN, else the file `bitflow login` wrote. Exit code: 0 pass, 1 fail, 2 couldn't run.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { exitCode, filesOf, github, junit, markdown, text } from "./format.mjs";
import { client } from "./api.mjs";
import { view } from "./wave.mjs";

const VERSION = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;
const tokenFile = () => join(process.env.APPDATA ?? process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "bitflow", "token");

function arg(name, args) {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : undefined;
}
const fail = (msg, code = 2) => { console.error(`bitflow: ${msg}`); process.exit(code); };

async function login() {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const token = (await new Promise((r) => rl.question("Paste a token from https://bitflowvlsi.com/tokens: ", r))).trim();
  rl.close();
  if (!/^bf_[A-Za-z0-9_-]{43}$/.test(token)) fail("that doesn't look like a BitFlow token (bf_…).");
  mkdirSync(dirname(tokenFile()), { recursive: true });
  writeFileSync(tokenFile(), token + "\n", { mode: 0o600 });
  console.error(`Saved to ${tokenFile()}.`);
}

function token() {
  const t = process.env.BITFLOW_TOKEN?.trim() || (existsSync(tokenFile()) ? readFileSync(tokenFile(), "utf8").trim() : "");
  if (!t) fail("no token. Run `bitflow login`, or set BITFLOW_TOKEN.");
  return t;
}

/** The manifest and every file it names, read from the project folder. */
function readProject(args) {
  const manifestPath = resolve(arg("--manifest", args) ?? "bitflow.json");
  if (!existsSync(manifestPath)) fail(`no ${manifestPath}. A bitflow.json lists your sources, tests and checks.`);
  let manifest;
  try { manifest = JSON.parse(readFileSync(manifestPath, "utf8")); } catch (e) { fail(`${manifestPath} isn't valid JSON: ${e.message}`); }
  const root = dirname(manifestPath);
  const files = {};
  for (const p of filesOf(manifest)) {
    const full = resolve(root, p);
    if (!full.startsWith(root + sep)) fail(`${p} is outside the project folder.`);
    if (!existsSync(full)) fail(`${p} (named in the manifest) doesn't exist.`);
    files[p] = readFileSync(full, "utf8");
  }
  return { manifest, files, root };
}
const originOf = (args) => (arg("--url", args) ?? process.env.BITFLOW_URL ?? "https://bitflowvlsi.com").replace(/\/+$/, "");

async function publish(args) {
  const { manifest, files, root } = readProject(args);
  const need = (k) => arg(`--${k}`, args) ?? fail(`publish needs --${k}.`);
  const readmePath = arg("--readme", args) ?? (existsSync(join(root, "README.md")) ? join(root, "README.md") : null);
  const body = { name: need("name"), version: need("version"), license: need("license"), description: need("description"),
                 readme: readmePath ? readFileSync(readmePath, "utf8") : undefined, manifest, files };
  const origin = originOf(args);
  console.error(`Checking ${body.name}@${body.version} on ${origin} before publishing…`);
  let res, out;
  try {
    res = await fetch(`${origin}/api/ip`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}`, "User-Agent": `bitflow-cli/${VERSION}` }, body: JSON.stringify(body) });
    out = await res.json().catch(() => ({}));
  } catch (e) { fail(`couldn't reach ${origin}: ${e.message}`); }
  if (res.ok) { console.log(`Published ${out.name}@${out.version}: ${origin}${out.url}`); process.exit(0); }
  if (out.report) console.log(text(out.report, out.checkRun ? `${origin}${out.checkRun}` : undefined));
  fail(out.error ?? `the server answered ${res.status}.`, res.status === 422 ? 1 : 2);
}

async function add(args) {
  const spec = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--dir" && args[args.indexOf(a) - 1] !== "--url");
  const m = /^([a-z][a-z0-9-]+)(?:@(\d+\.\d+\.\d+))?$/.exec(spec ?? "");
  if (!m) fail("add takes a block, e.g. `bitflow add sync-fifo` or `bitflow add sync-fifo@1.0.0`.");
  const origin = originOf(args);
  let res, out;
  try {
    res = await fetch(`${origin}/api/ip/${m[1]}${m[2] ? `?version=${m[2]}` : ""}`, { headers: { "User-Agent": `bitflow-cli/${VERSION}` } });
    out = await res.json().catch(() => ({}));
  } catch (e) { fail(`couldn't reach ${origin}: ${e.message}`); }
  if (!res.ok || !out.version) fail(out.error ?? `the server answered ${res.status}.`);
  const dir = resolve(arg("--dir", args) ?? "ip", m[1]);
  const written = [];
  for (const src of out.version.manifest.sources) {
    const full = resolve(dir, src);
    if (!full.startsWith(dir + sep)) fail(`the block names a file outside its folder: ${src}`);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, out.version.files[src]);
    written.push(full);
  }
  console.log(`Added ${out.name}@${out.version.version} (${out.license}):`);
  for (const w of written) console.log(`  ${w}`);
  console.log("Add these paths to \"sources\" in your bitflow.json.");
}

async function check(args) {
  const { manifest, files } = readProject(args);
  const origin = originOf(args);
  const format = arg("--format", args) ?? (process.env.GITHUB_ACTIONS === "true" ? "github" : "text");
  if (!["text", "github", "json"].includes(format)) fail("--format is text, github or json.");
  if (format !== "json") console.error(`Running checks on ${origin}…`);
  let res, body;
  try {
    res = await fetch(`${origin}/api/checks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}`, "User-Agent": `bitflow-cli/${VERSION}` },
      body: JSON.stringify({ manifest, files, source: process.env.GITHUB_ACTIONS === "true" ? "github" : "cli",
                             label: arg("--label", args), baseline: arg("--baseline", args), commit: arg("--commit", args) }),
    });
    body = await res.json().catch(() => ({}));
  } catch (e) {
    fail(`couldn't reach ${origin}: ${e.message}`);
  }
  if (!res.ok) fail(body.error ?? `the server answered ${res.status}.`);

  const report = body.report;
  const url = `${origin}${body.url}`;
  if (format === "json") console.log(JSON.stringify({ ...body, url }, null, 2));
  else {
    if (format === "github") { const a = github(report); if (a) console.log(a); }
    console.log(text(report, url));
  }
  const junitPath = arg("--junit", args);
  if (junitPath) writeFileSync(junitPath, junit(report));
  const summaryPath = arg("--summary", args);
  if (summaryPath) writeFileSync(summaryPath, markdown(report, body.comparison, url, arg("--baseline", args)));
  process.exit(exitCode(report));
}

// ── learning: problems, sim, submit, formal, today, wave (cli/api.mjs) ─────────────────────────────────────────────
const MARK = ".bitflow-problem";
const api = (args) => client({ origin: originOf(args), token: token(), userAgent: `bitflow-cli/${VERSION}` });
const json = (args) => args.includes("--json");
const out = (args, data, human) => (json(args) ? console.log(JSON.stringify(data)) : human());
const readText = (p) => (existsSync(p) ? readFileSync(p, "utf8") : fail(`${p} doesn't exist.`));
/** The problem this folder was opened for (`bitflow open`), looking up from the current folder. */
function openedSlug() {
  for (let d = resolve("."); ; d = dirname(d)) {
    if (existsSync(join(d, MARK))) {   // line 1 the slug, line 2 the problem type (design, testbench or formal)
      const [slug, type = "design"] = readFileSync(join(d, MARK), "utf8").trim().split(/\r?\n/).map((l) => l.trim());
      return { slug, type, dir: d, tb: join(d, type === "formal" ? "harness.v" : "tb.v") };
    }
    if (dirname(d) === d) return null;
  }
}
const VALUE_FLAGS = new Set(["--tb", "--harness", "--mode", "--depth", "--url"]);
/** The arguments that aren't flags or flag values. */
const positional = (args) => args.filter((a, i) => !a.startsWith("--") && !VALUE_FLAGS.has(args[i - 1]));

async function learn(cmd, args) {
  const bf = api(args);
  try {
    if (cmd === "problems") {
      const list = await bf.problems();
      return out(args, list, () => list.forEach((p) => console.log(`${p.slug.padEnd(36)} ${String(p.difficulty).padEnd(7)} ${p.title}`)));
    }
    if (cmd === "open") {
      const slug = positional(args)[0] ?? fail("which problem? `bitflow problems` lists them.");
      const p = await bf.problem(slug);
      const dir = resolve(slug);
      if (existsSync(join(dir, "design.v"))) fail(`${dir} already has a design.v; not overwriting it.`);
      mkdirSync(dir, { recursive: true });
      // Testbench and formal problems give the design; you write tb.v (harness.v for formal), as on the website.
      const type = p.problemType ?? "design";
      writeFileSync(join(dir, MARK), `${slug}\n${type}\n`);
      writeFileSync(join(dir, "design.v"), p.starterCode ?? "");
      const tb = type === "design" ? p.publicTestbench : p.testbenchSkeleton ?? p.publicTestbench;
      if (tb) writeFileSync(join(dir, type === "formal" ? "harness.v" : "tb.v"), tb);
      writeFileSync(join(dir, "README.md"), `# ${p.title}\n\n${p.statement ?? ""}\n`);
      return console.error(`Opened ${p.title} in ${dir}. Edit design.v, then \`bitflow sim\` and \`bitflow submit\` there.`);
    }
    const here = openedSlug();
    const [design = here ? join(here.dir, "design.v") : undefined] = positional(args);
    if (cmd === "sim") {
      if (!design) fail("which design? `bitflow sim design.v --tb tb.v`, or run it in a folder made by `bitflow open`.");
      const tb = arg("--tb", args) ?? (here ? here.tb : fail("which testbench? Add --tb tb.v."));
      if (!existsSync(tb)) fail(here ? "this problem has no public testbench: write your own tb.v, or go straight to `bitflow submit`." : `${tb} doesn't exist.`);
      const r = await bf.simulate(readText(design), readText(tb));
      if (r.vcd) writeFileSync(resolve("wave.vcd"), r.vcd);
      if (json(args)) return console.log(JSON.stringify({ ...r, vcd: undefined, waveFile: r.vcd ? resolve("wave.vcd") : null }));
      process.stdout.write((r.stdout ?? "") + (r.stderr ? `\n${r.stderr}` : ""));
      console.error(`\n${r.success ? "Finished" : `Didn't finish (${r.status})`}${r.vcd ? "; waveform in wave.vcd" : ""}.`);
      if (r.vcd && args.includes("--wave")) await view(r.vcd);
      return process.exit(r.success ? 0 : 1);
    }
    if (cmd === "submit") {
      if (!here) fail("submit from a folder made by `bitflow open <slug>`.");
      // Testbench and formal problems grade the tb.v or harness.v you wrote; design problems only the design.
      const tb = arg("--tb", args) ?? (here.type === "design" ? undefined : here.tb);
      const r = await bf.submit(here.slug, readText(design), tb ? readText(tb) : undefined);
      out(args, r, () => {
        for (const v of r.verdicts ?? []) {
          console.log(`${v.passed ? "pass" : "FAIL"}  ${v.description}`);
          if (!v.passed && (v.error || v.expectedOutput)) console.log(`      ${v.error ?? `expected ${v.expectedOutput.trim()}, got ${v.actualOutput.trim() || "nothing"}`}`);
        }
        if (r.errorMessage) console.log(r.errorMessage);
        console.log(r.accepted ? `\nAccepted (${r.passed}/${r.total})${r.xpEarned ? `, +${r.xpEarned} XP` : ""}.` : `\nNot accepted yet: ${r.passed}/${r.total} passed.`);
      });
      return process.exit(r.accepted ? 0 : 1);
    }
    if (cmd === "formal") {
      if (!design) fail("which design? `bitflow formal design.v [--harness h.v]`.");
      const h = arg("--harness", args) ?? (here?.type === "formal" && existsSync(here.tb) ? here.tb : undefined);
      const r = await bf.formal(readText(design), h ? readText(h) : null, arg("--mode", args) ?? "bmc", Number(arg("--depth", args) ?? 20));
      if (r.vcd) writeFileSync(resolve("counterexample.vcd"), r.vcd);
      if (json(args)) console.log(JSON.stringify({ ...r, vcd: undefined, vcd_base64: undefined, waveFile: r.vcd ? resolve("counterexample.vcd") : null }));
      else {
        console.log(r.status === "error" ? r.error : `Formal (${r.mode ?? "bmc"}, depth ${r.depth ?? "?"}): ${r.status}`);
        if (r.failed?.length) console.log(`Failed: ${JSON.stringify(r.failed)}`);
        if (r.vcd) console.error("Counterexample trace in counterexample.vcd (`bitflow wave counterexample.vcd`).");
      }
      return process.exit(r.status === "passed" ? 0 : r.status === "error" ? 2 : 1);
    }
    if (cmd === "today") {
      const t = await bf.today();
      return out(args, t, () => {
        const d = t.daily;
        console.log(`Streak: ${d.streak ?? 0} day${d.streak === 1 ? "" : "s"}${d.freezes ? ` (${d.freezes} freeze${d.freezes === 1 ? "" : "s"})` : ""}`);
        if (d.problem) console.log(`Daily: ${d.problem.title} (${d.problem.slug})${d.claimedToday ? ", done" : `, +${d.bonusXp} XP`}`);
        if (t.dueCards != null) console.log(`Flashcards due: ${t.dueCards}`);
        if (t.league) console.log(`League: ${t.league.tierName}, #${t.league.rank} of ${t.league.of} with ${t.league.xp} XP this week`);
      });
    }
  } catch (e) { fail(e.message); }
}

/** Run the user's own command with `input` on its standard input; what it printed. */
const ask = (command, input) => new Promise((done, broke) => {
  const p = spawn(command, { shell: true, stdio: ["pipe", "pipe", "ignore"] }), out = [], timer = setTimeout(() => p.kill(), 15 * 60_000);
  p.stdout.on("data", (d) => out.push(d));
  p.stdin.on("error", () => {});
  p.on("error", broke);
  p.on("close", (code) => { clearTimeout(timer); const text = Buffer.concat(out).toString("utf8"); code && !text.trim() ? broke(new Error(`the command ended with code ${code} and no answer`)) : done(text); });
  p.stdin.end(input);
});

async function bench(args) {
  const model = arg("--model", args), command = arg("--cmd", args);
  if (args[0] !== "run" || !model || !command) fail('use it like this: bitflow bench run --model qwen3.5:4b --cmd "ollama run qwen3.5:4b"');
  const bf = api(args), show = (r) => console.log(`\nDone. Right answers: write ${r.scores.write}/${r.of.write}, renamed ${r.scores.twin}/${r.of.twin}, test ${r.scores.test}/${r.of.test}, debug ${r.scores.debug}/${r.of.debug}.\n${originOf(args)}/bench`);
  try {
    const run = await bf.benchStart(model);
    if (run.scores) return show(run);
    console.error(`${run.model}: ${run.left.length} of ${run.total} tasks to go.`);
    for (const [i, t] of run.left.entries()) {
      const t0 = Date.now(), reply = await ask(command, t.prompt);
      for (let tries = 1; ; tries++) {
        try {
          const r = await bf.benchAnswer(run.id, t.id, reply);
          console.error(`  ${r.answered}/${r.total} answered (${Math.round((Date.now() - t0) / 1000)} s)`);
          if (r.scores) show(r);
          break;
        } catch (e) { if (tries === 5 || ![429, 502, 503, 504].includes(e.status)) throw e; await new Promise((r) => setTimeout(r, tries * 8000)); }
      }
      if (!reply.trim() && i === 0) fail("the first answer was empty. Check the command, then run this again under another --model name.");
    }
  } catch (e) { fail(e.message); }
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === "login") await login();
else if (cmd === "logout") { rmSync(tokenFile(), { force: true }); console.error("Token removed."); }
else if (cmd === "check") await check(rest);
else if (cmd === "publish") await publish(rest);
else if (cmd === "add") await add(rest);
else if (["problems", "open", "sim", "submit", "formal", "today"].includes(cmd)) await learn(cmd, rest);
else if (cmd === "bench") await bench(rest);
else if (cmd === "wave") {
  const f = rest[0] ?? fail("which file? `bitflow wave wave.vcd`.");
  try { await view(readText(f)); } catch (e) { fail(e.message); }
}
else if (cmd === "--version" || cmd === "-v") console.log(VERSION);
else {
  const doc = readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(2);
  console.log(doc.slice(0, doc.findIndex((l) => l.startsWith(" */"))).map((l) => l.replace(/^ \*\s?/, "")).join("\n"));
  process.exit(cmd && cmd !== "--help" && cmd !== "-h" ? 2 : 0);
}
