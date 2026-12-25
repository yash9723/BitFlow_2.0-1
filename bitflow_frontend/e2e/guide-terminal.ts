/**
 * e2e/guide-terminal.ts — the terminal of the user guide's test (e2e/guide.spec.ts): really types a step's commands. Every task gets an
 * empty folder, and settings of its own, so nobody's saved token is read or replaced. `bitflow` is installed from the same file
 * people download (public/downloads), and talks to the site under test.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { CLI_FILE } from "../lib/site";
import type { Step } from "../lib/guide/types";

const temp = (what: string) => realpathSync(mkdtempSync(join(tmpdir(), `guide-${what}-`))), windows = process.platform === "win32";
const here = join(__dirname, "../public/downloads", CLI_FILE.split("/").pop()!);
let prefix: string | null = null;      // where npm puts what's installed "for everyone": one folder for the whole run

export function terminal(base: string, token: string | null) {
  prefix ??= temp("npm"); let cwd = temp("task"); const settings = temp("settings");
  const env: NodeJS.ProcessEnv = { ...process.env, BITFLOW_URL: base, APPDATA: settings, XDG_CONFIG_HOME: settings, npm_config_prefix: prefix, npm_config_audit: "false", npm_config_fund: "false", npm_config_update_notifier: "false" };
  for (const k of ["BITFLOW_TOKEN", "GITHUB_ACTIONS", "FORCE_COLOR", "NODE_OPTIONS"]) delete env[k];
  const path = Object.keys(env).find((k) => k.toUpperCase() === "PATH")!; env[path] = (windows ? prefix : join(prefix, "bin")) + delimiter + env[path];
  const type = (command: string) => spawnSync(command.replaceAll(CLI_FILE, here), { cwd, env, shell: true, encoding: "utf8", timeout: 100_000, input: command === "bitflow login" ? `${token}\n` : "" });
  if (!existsSync(windows ? join(prefix, "bitflow.cmd") : join(prefix, "bin/bitflow"))) { const r = type(`npm install -g ${CLI_FILE}`); if (r.status) throw new Error(`npm install: ${r.stderr}`); }
  if (token) { mkdirSync(join(settings, "bitflow"), { recursive: true }); writeFileSync(join(settings, "bitflow/token"), `${token}\n`); }
  return {
    /** Makes the step's file, or does the reader's own work in it: `from` is what's there already. */
    file([name, text]: NonNullable<Step["file"]>, code: () => [from: string, to: string]) {
      const f = join(cwd, name); mkdirSync(dirname(f), { recursive: true });
      if (text !== undefined) { writeFileSync(f, text); return; }
      const [from, to] = code(), was = readFileSync(f, "utf8"); if (!was.includes(from)) throw new Error(`${name} doesn't have "${from}" in it:\n${was}`);
      writeFileSync(f, was.replace(from, () => to));
    },
    /** What's wrong with what the commands answered, or null. */
    run(step: Step): string | null {
      let said = "", status: number | null = 0;
      for (const line of step.run!.split("\n")) {
        const cd = /^cd (.+)$/.exec(line); if (cd) { cwd = resolve(cwd, cd[1]); if (!existsSync(cwd)) return `there's no folder ${cd[1]}`; continue; }
        const r = type(line); said += (r.stdout ?? "") + (r.stderr ?? ""); status = r.status; if (r.error) return `${line}: ${r.error.message}`;
      }
      const answer = `\n\n$ ${step.run}\n${token ? said.replaceAll(token, "<token>") : said}`;
      if (status !== (step.exit ?? 0)) return `it ended with ${status}, not ${step.exit ?? 0}${answer}`;
      for (const line of (step.prints ?? "").split("\n").map((l) => l.trim()).filter((l) => l && l !== "…")) if (!new RegExp(line.split("…").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")).test(said)) return `it doesn't answer "${line}"${answer}`;
      return null;
    },
  };
}
