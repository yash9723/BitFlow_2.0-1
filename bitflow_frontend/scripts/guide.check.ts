/**
 * scripts/guide.check.ts — the user guide (content/guide): names are unique, every page it starts on exists, every picture is there with
 * its size and none is left over; every page people can open has a task, or a reason here why not; and on the reference page
 * (content/guide/reference.ts) every limit is the one the code enforces and every error message is really printed by its example.
 * e2e/guide.spec.ts does the steps themselves.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { CHAPTERS } from "@/content/guide";
import SHOTS from "@/content/guide/shots.json";
import { LIMITS, MESSAGES, WORDS } from "@/content/guide/reference";
import { GRADED, shotOf } from "@/lib/guide/types";
import { EXTENSIONS } from "@/lib/downloads";
import { SCOPE_LABEL } from "@/lib/token-scopes";
import PDF from "@/content/guide/pdf.json";
import { guideHash } from "./guide-hash";
import { runIcarus, type Factories, type Factory } from "@/lib/sim/icarus";

const root = join(__dirname, ".."), wanted = new Set<string>(), seen = new Set<string>(), sizes = SHOTS as Record<string, number[]>;
/** Is there a page.tsx for this address? A folder in [brackets] stands for anything. */
const page = (dir: string, parts: string[]): boolean => !parts.length ? existsSync(join(dir, "page.tsx")) : readdirSync(dir, { withFileTypes: true }).some((d) => d.isDirectory() && (d.name === parts[0] ? page(join(dir, d.name), parts.slice(1)) : /^\[/.test(d.name) ? page(join(dir, d.name), parts.slice(1)) : /^\(/.test(d.name) && page(join(dir, d.name), parts)));

for (const c of CHAPTERS) {
  assert.match(c.slug, /^[a-z-]+$/); assert.ok(!seen.has(c.slug), `two chapters are called ${c.slug}`); seen.add(c.slug);
  for (const t of c.tasks) {
    const id = `${c.slug}.${t.id}`; assert.match(t.id, /^[a-z0-9-]+$/, id); assert.ok(!seen.has(id), `two tasks are called ${id}`); seen.add(id);
    const path = t.page.split("?")[0]; assert.ok(page(join(root, "app"), path.split("/").filter(Boolean)), `${id} starts on ${path}, which isn't a page`); assert.ok(!GRADED.test(path), `${id} is on a graded page, where there are no tours`);
    assert.ok(t.steps.length > 0, `${id} has no steps`);
    for (const x of t.trouble ?? []) for (const words of [x.q, x.a]) { assert.equal(words.split("**").length % 2, 1, `${id}: a ** isn't closed in "${x.q}"`); assert.equal(words.split("`").length % 2, 1, `${id}: a \` isn't closed in "${x.q}"`); }
    for (const [i, s] of t.steps.entries()) {
      const where = `${id} step ${i + 1}`; assert.ok(s.say.trim(), `${where} says nothing`); assert.ok(!s.do || s.at, `${where} has something to do but nowhere to do it`); assert.ok(!s.shot || s.at, `${where} has a picture of nothing`); assert.ok(s.run || (s.prints === undefined && s.exit === undefined), `${where} says what a command answers, but not which`);
      assert.equal(s.say.split("**").length % 2, 1, `${where}: a ** isn't closed`); assert.equal(s.say.split("`").length % 2, 1, `${where}: a \` isn't closed`);
      if (s.get) assert.ok(existsSync(join(root, "public/downloads", s.get)), `${where}: there's no ${s.get} to download`);
      if (s.shot) wanted.add(shotOf(c.slug, t.id, i));
    }
  }
}
/** Pages with no task yet, and why. A new page needs a task or a line here. */
const NO_TASK: [page: RegExp, why: string][] = [
  [/^\/(privacy|terms|about|socials|contact|announcements|compare|lab\/credits)$/, "pages to read, with nothing to do"],
  [/^\/admin(\/|$)/, "only for our own team"],
  [/^\/visitor\//, "the same pages, built ahead of time for people who aren't signed in"],
  [/^\/checks\//, "a report: a task in Checks for your repository opens one"],
  [/^\/embed\//, "only inside other people's pages"],
  [/^\/import$/, "opened by the browser extension's button, and by a famous bug's link"],
  [/^\/core\/teach$/, "for teachers, who the guide isn't for yet"],
  [/^\/(email\/confirm|unsubscribe|reset-password|guardian\/)/, "opened from a link we send; Settings and privacy says what happens there"],
  [/^\/guide\//, "the guide itself"],
  [/^\/(settings|studio|learn\/roadmap|famous-bugs|catch)$/, "a way in to pages that have tasks"],
  [/^\/(achievements|notifications)$/, "opened by a task in XP, streaks and leagues, and in Profile and community"],
  [/^\/(skills|interview\/mock\/|replay\/)/, "answers count against a clock there, or did: told in words in Interviews and credentials"],
  [/^\/(c|s|u|verify)\//, "somebody's own page: tasks lead to it from the profile, Explore and the Sandbox"],
];
const pages: string[] = []; (function walk(dir: string, at: string) { for (const d of readdirSync(dir, { withFileTypes: true })) if (d.isDirectory() && d.name !== "api") walk(join(dir, d.name), /^\(/.test(d.name) ? at : `${at}/${d.name}`); else if (d.name === "page.tsx") pages.push(at || "/"); })(join(root, "app"), "");
const covered = new Set(CHAPTERS.flatMap((c) => c.tasks.map((t) => t.page.split("?")[0]))), bare = pages.filter((p) => { if (p.includes("/[") && covered.has(p.slice(0, p.indexOf("/[")))) return false;      // one of a list that has a task
  const re = new RegExp(`^${p.replace(/\[[^\]]+\]/g, "[^/]+")}$`); return ![...covered].some((c) => re.test(c)) && !NO_TASK.some(([r]) => r.test(p)); });
if (process.env.GUIDE_PAGES) { console.log("no task:", bare.join(" ")); process.exit(0); }
for (const [r, why] of NO_TASK) assert.ok(pages.some((p) => r.test(p)), `no page is left out because "${why}" any more`);
assert.deepEqual(bare, [], "pages with no task in the guide and no reason in NO_TASK");

for (const src of wanted) { const file = join(root, "public", src); assert.ok(existsSync(file), `no picture at public${src}: run e2e/guide.spec.ts with GUIDE_SHOTS=1`); assert.equal(sizes[src]?.length, 2, `${src} has no size in shots.json`); assert.ok(statSync(file).size < 90_000, `${src} is too heavy`); }
for (const dir of readdirSync(join(root, "public/guide"))) for (const f of readdirSync(join(root, "public/guide", dir))) assert.ok(wanted.has(`/guide/${dir}/${f}`), `public/guide/${dir}/${f} isn't used`);
for (const src of Object.keys(sizes)) assert.ok(wanted.has(src), `shots.json has ${src}, which isn't used`);

const text = JSON.stringify(CHAPTERS), daily = /DAILY_LAYOUTS = (\d+)/.exec(readFileSync(join(root, "lib/layout-start.ts"), "utf8"))![1];
assert.deepEqual([...text.matchAll(/(\d+) layouts a day/g)].map((m) => m[1]), [daily], "the guide's daily layouts and the code's differ");
/** Where each limit is enforced, and what to multiply the number there by. */
const CODE: Record<string, [file: string, find: RegExp, times?: number]> = {
  projects: ["lib/projects.ts", /MAX_PROJECTS = (\d+)/], versions: ["lib/projects.ts", /MAX_VERSIONS = (\d+)/], files: ["lib/projects.ts", /MAX_FILES = (\d+)/], "data-files": ["lib/project-files.ts", /MAX_DATA_FILES = (\d+)/],
  "file-size": ["lib/projects.ts", /MAX_SOURCE_CHARS = (\d+) \* 1024/], "project-size": ["lib/projects.ts", /MAX_TOTAL_CHARS = (\d+) \* 1024/], run: ["lib/sim/browser-sim.ts", /RUN_LIMIT_MS\s+= ([\d_]+)/, 1 / 1000], pair: ["lib/pair.ts", /PAIR_INVITE_HOURS = (\d+)/],
  layouts: ["lib/layout-start.ts", /DAILY_LAYOUTS = (\d+)/], "layouts-all": ["lib/layout-start.ts", /MONTHLY_LAYOUTS = (\d+)/], tile: ["lib/chip/rules.ts", /MAX_WEIGHT = (\d+)/],
  submits: ["app/api/problems/[slug]/submit/route.ts", /limit: (\d+), anonymousLimit: \d+, windowMs: 60_000, prefix: "submit"/], penalty: ["lib/contests.ts", /PENALTY_MINUTES = (\d+)/], comment: ["lib/discussion.ts", /MAX_COMMENT_CHARS = (\d+)/],
  mock: ["lib/interview.ts", /MOCK_MINUTES = (\d+)/], strikes: ["lib/lock.ts", /STRIKES_TO_END = (\d+)/], "locked-submits": ["lib/lock.ts", /MAX_SUBMITS_PER_PROBLEM = (\d+)/], retake: ["lib/skills.ts", /RETAKE_HOURS = (\d+)/],
  daily: ["lib/daily.ts", /DAILY_BONUS_XP = (\d+)/], freezes: ["lib/daily.ts", /MAX_FREEZES = (\d+)/], league: ["lib/leagues.ts", /COHORT = (\d+)/], wave: ["lib/wave/game.ts", /TRIES = (\d+)/], invite: ["lib/invites.ts", /INVITE_XP = (\d+)/], invites: ["lib/invites.ts", /MAX_CREDITED = (\d+)/],
  tokens: ["lib/api-tokens.ts", /MAX_ACTIVE_TOKENS = (\d+)/], "check-runs": ["app/api/checks/route.ts", /limit: (\d+), windowMs: 60 \* 60_000, prefix: "check-run"/], "check-sources": ["lib/checks.ts", /MAX_SOURCES = (\d+)/], "check-tests": ["lib/checks.ts", /MAX_TESTS = (\d+)/],
  "check-file": ["lib/checks.ts", /MAX_FILE_BYTES = (\d+) \* 1024/], "check-size": ["lib/checks.ts", /MAX_TOTAL_BYTES = (\d+) \* 1024 \* 1024/], publishes: ["app/api/ip/route.ts", /limit: (\d+), windowMs: 24 \* 60 \* 60_000, prefix: "ip-publish"/],
  ai: ["lib/ai-gate.ts", /MAX_PER_DAY = (\d+)/], "ai-minute": ["lib/ai-gate.ts", /limit: (\d+), windowMs: 60_000, prefix: "ai"/], password: ["lib/auth-utils.ts", /MIN_PASSWORD_LENGTH = (\d+)/],
};
const rows = LIMITS.flatMap((g) => g.rows); assert.deepEqual(rows.map((r) => r.id).sort(), Object.keys(CODE).sort(), "every limit in the guide says where its code is");
for (const r of rows) { const [file, find, times = 1] = CODE[r.id], m = find.exec(readFileSync(join(root, file), "utf8")); assert.ok(m, `${r.id}: ${file} no longer has ${find}`); assert.equal(Number(/[\d,]+/.exec(r.limit)![0].replace(/,/g, "")), Math.round(Number(m[1].replace(/_/g, "")) * times), `the guide says ${r.what}: ${r.limit}`); }
assert.deepEqual(WORDS.map((w) => w[0].toLowerCase()), WORDS.map((w) => w[0].toLowerCase()).sort(), "words are in alphabetical order");

// What isn't ours to test, the editors and GitHub: every **name** in "Your editor and browser" is one the extension really has, a kind of
// token, or listed here as the editor's own; and the workflow gives our Action what it asks for.
const THEIRS = new Set(["Extensions", "Install from VSIX…", "Settings", "Plugins", "Install Plugin from Disk…", "Tools", "Developer mode", "Load unpacked", "This Firefox", "Load Temporary Add-on"]);
const SOURCE: Record<string, string[]> = { vscode: ["vscode/package.json"], jetbrains: ["jetbrains/src/main/resources/META-INF/plugin.xml"], neovim: ["nvim/lua/bitflow/init.lua"], browser: ["browser/src/content.js", "browser/src/popup.js"] }, repo = join(root, "..");
for (const t of CHAPTERS.find((c) => c.slug === "editors")!.tasks) {
  const source = SOURCE[t.id].map((f) => readFileSync(join(repo, "extensions", f), "utf8")).join("\n"), said = [...t.steps.map((s) => s.say), ...(t.trouble ?? []).map((x) => x.a)].join("\n");
  for (const [, name] of said.matchAll(/\*\*([^*]+)\*\*/g)) assert.ok(THEIRS.has(name) || Object.values(SCOPE_LABEL).some((l) => l.startsWith(name)) || source.includes(name.replace(/^BitFlow: /, "")), `editors.${t.id}: nothing is called "${name}"`);
  for (const [, name] of said.matchAll(/`:(Bitflow\w+)`/g)) assert.ok(source.includes(`"${name.replace("Bitflow", "")}"`) || source.includes(name), `editors.${t.id}: there's no :${name}`);
}
for (const x of EXTENSIONS) assert.ok(CHAPTERS.find((c) => c.slug === "editors")!.tasks.some((t) => t.steps.some((s) => s.get === x.file)), `no task downloads ${x.name}`);
const action = readFileSync(join(repo, "action/action.yml"), "utf8"), workflow = CHAPTERS.find((c) => c.slug === "checks")!.tasks.find((t) => t.id === "github")!.steps.find((s) => s.file)!.file![1]!;
for (const [, input] of workflow.split("with:")[1].matchAll(/^\s+([\w-]+):/gm)) assert.match(action, new RegExp(`^  ${input}:`, "m"), `the Action has no input called ${input}`);

assert.equal(PDF.made, guideHash(), "the PDF is older than the guide: run scripts/make-guide-pdf.ts"); assert.ok(statSync(join(root, "public/downloads/BitFlow-User-Guide.pdf")).size > 3e6, "the PDF has no pictures");

(async () => {
  const dir = join(root, "public/iverilog"), load = async (n: string) => (await import(pathToFileURL(join(dir, `${n}.js`)).href)).default as Factory;
  const f: Factories = { ivlpp: await load("ivlpp"), ivl: await load("ivl"), vvp: await load("vvp"), locateFile: (p) => join(dir, p) };
  for (const m of MESSAGES) { const r = await runIcarus(f, { design: m.example, testbench: "module tb; m dut(); initial $finish; endmodule" }); assert.ok(r.stdout.includes(m.says), `the example for "${m.says}" prints:\n${r.stdout.slice(0, 400)}`); }
  console.log(`guide: ${CHAPTERS.length} chapters, ${CHAPTERS.flatMap((c) => c.tasks).length} tasks, ${wanted.size} pictures, ${rows.length} limits, ${MESSAGES.length} messages, ${WORDS.length} words: ok`);
})().catch((e) => { console.error(e); process.exit(1); });
