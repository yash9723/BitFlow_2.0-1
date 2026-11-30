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
 *
 * The token comes from BITFLOW_TOKEN, else the file `bitflow login` wrote. Exit code: 0 pass, 1 fail, 2 couldn't run.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { exitCode, filesOf, github, junit, markdown, text } from "./format.mjs";

const VERSION = "0.1.0";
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

async function check(args) {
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

  const origin = (arg("--url", args) ?? process.env.BITFLOW_URL ?? "https://bitflowvlsi.com").replace(/\/+$/, "");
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

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === "login") await login();
else if (cmd === "logout") { rmSync(tokenFile(), { force: true }); console.error("Token removed."); }
else if (cmd === "check") await check(rest);
else if (cmd === "--version" || cmd === "-v") console.log(VERSION);
else {
  const doc = readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(2);
  console.log(doc.slice(0, doc.findIndex((l) => l.startsWith(" */"))).map((l) => l.replace(/^ \*\s?/, "")).join("\n"));
  process.exit(cmd && cmd !== "--help" && cmd !== "-h" ? 2 : 0);
}
