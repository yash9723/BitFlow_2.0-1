/**
 * e2e/guide.spec.ts — does what the user guide says, step by step, on the real pages (content/guide). For every step: the thing it's about
 * is there, the tour's own finder (lib/guide/find.ts) picks the same one, and what it promises happens.
 * Steps in a terminal are really typed (e2e/guide-terminal.ts).
 * What a chapter needs beforehand is in e2e/guide/<chapter>.setup.ts, and code the reader works out alone in e2e/guide/<chapter>.code.ts.
 * GUIDE_SHOTS=1 also takes the screenshots, into public/guide. GUIDE_TOURS=all follows every tour to its end, as a person would; otherwise one.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, type BrowserContext, type Dialog, type Locator, type Page } from "@playwright/test";
import { CHAPTERS } from "../content/guide";
import { findTarget } from "../lib/guide/find";
import { SCOPES } from "../lib/token-scopes";
import { terminal } from "./guide-terminal";
import { GRADED, hasTour, shotOf, tourOf, type Step, type Target, type Task } from "../lib/guide/types";

const root = join(__dirname, ".."), base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100", SHOTS = process.env.GUIDE_SHOTS === "1", LIST = join(root, "content/guide/shots.json"), OUT = process.env.GUIDE_OUT;      // GUIDE_OUT=<folder>: pictures for looking at, not for the site
const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
const locate = (page: Page, t: Target): Locator => ("text" in t ? page.getByText(t.text, { exact: t.exact }).first() : page.getByRole(t.role, { name: t.name, exact: t.exact }).first());
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const people = (...names: string[]): string[] => JSON.parse(execFileSync("npx", ["tsx", "e2e/guide-setup.ts", ...names], { cwd: root, encoding: "utf8", shell: true, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" } }).trim().split("\n").pop()!);
/** A new learner every time, made a dozen at once. In the pictures it's always the same made-up one. */
const spare: { name: string; token: string }[] = []; let made = 0;
const learner = () => {
  if (SHOTS) { const name = process.env.GUIDE_ME ?? "ada_lovelace"; return { name, token: people(name)[0] }; }
  if (!spare.length) { const names = Array.from({ length: 12 }, () => `guide_${stamp}_${made++}`); people(...names).forEach((token, i) => spare.push({ name: names[i], token })); }
  return spare.pop()!;
};
/** Signs a new learner in if the task needs one, and makes whatever it needs to be there. */
async function begin(context: BrowserContext, slug: string, task: Task) {
  const me = task.who === "learner" ? learner() : null; if (me) await context.addCookies([{ name: "bitflow_session", value: me.token, url: base }]);
  if (task.setup) execFileSync("npx", ["tsx", `e2e/guide/${slug}.setup.ts`, task.id, me?.name ?? ""], { cwd: root, encoding: "utf8", shell: true, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" } });
}
/** The code for a step that says `do: "code"`: "<task>.<step number>" to [what's there, what to put in its place]; nothing there means the whole box. */
const codeFor = (slug: string, key: string): [string, string] => { const file = join(__dirname, "guide", `${slug}.code.ts`); const all = existsSync(file) ? require(file).default : {}; if (!all[key]) throw new Error(`no code for ${key} in e2e/guide/${slug}.code.ts`); return all[key]; };
/** A terminal for a task that has steps in one, signed in with a token of this learner's. Made through the page, which has their session. */
async function shell(page: Page, task: Task) {
  if (!task.steps.some((s) => s.run || s.file)) return null;
  const token = task.who !== "learner" ? null : await page.evaluate(async (scopes) => { const r = await fetch("/api/tokens", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "my laptop", scopes }) }); return (await r.json()).token as string; }, SCOPES);
  return terminal(base, token);
}
/** The step's file and commands. */
function typed(t: ReturnType<typeof terminal> | null, step: Step, code: () => [string, string]) {
  if (step.file) t!.file(step.file, code);
  if (step.run && !step.untested) expect(t!.run(step)).toBeNull();
}
/** Does a step the way the reader would, and answers the browser if it asks something. */
async function perform(page: Page, step: Step, fresh: string, code: () => [string, string]) {
  const at = locate(page, step.at!), d = step.do; let asked: string | null = null;
  if (step.browser) page.once("dialog", (b: Dialog) => { asked = b.message(); void b.accept(step.browser!.answer ?? (b.type() === "prompt" ? b.defaultValue() : undefined)); });
  if (page.url().includes("/login") && d === "click" && "role" in step.at! && step.at.role === "button") await page.waitForTimeout(3_500);      // the sign-up form turns away anyone quicker than a person (lib/bot-check.ts)
  if (d === "click") await at.click(); else if (d === "code") { const [from, to] = code(); if (from) await edit(page, [from, to]); else await at.fill(to); } else if (d && "fill" in d) await at.fill(d.fill.replace("{name}", fresh).replace("{email}", `${fresh}@example.com`)); else if (d && "choose" in d) await at.selectOption({ label: d.choose }); else if (d && "press" in d) await at.press(d.press); else if (d) await edit(page, d.edit);
  if (step.browser) await expect.poll(() => asked).toContain(step.browser.asks);
}
const simulator = async () => { try { return (await fetch(process.env.BACKEND_URL ? `${process.env.BACKEND_URL}/health` : "http://127.0.0.1:8100/health")).ok; } catch { return false; } };
/** Replaces some code in whichever editor has it, as someone typing would: not before the page has had a moment to start listening. */
const edit = async (page: Page, [from, to]: [string, string]) => {
  for (const box of await page.locator("textarea:visible").all()) { const now = await box.inputValue(); if (now.includes(from)) return box.fill(now.replace(from, () => to)); }      // the lighter editor (components/CodeBox.tsx)
  const has = (from: string) => !!(window as any).monaco?.editor.getEditors().some((e: any) => e.getModel()?.getValue().includes(from));
  await page.waitForFunction(has, from); await page.waitForTimeout(1_000);
  await page.evaluate(([from, to]) => {
    const ed = (window as any).monaco.editor.getEditors().find((e: any) => e.getModel()?.getValue().includes(from));
    ed.executeEdits("guide", [{ range: ed.getModel().findMatches(from, false, false, true, null, false).pop().range, text: to }]);
  }, [from, to] as const);
};

/** Somewhere a person can see it: "visible" is also true of a box that opened above the top of the page. */
const onScreen = async (page: Page, el: Locator) => {
  await el.scrollIntoViewIfNeeded(); const h = page.viewportSize()!.height;
  await expect.poll(async () => { const b = await el.boundingBox(); return !!b && (b.height > h || (b.y >= -2 && b.y + b.height / 2 <= h)); }, "it's on the screen").toBe(true);
};

/** The control with a ring round it and the page about it, as WebP. Only written when it looks different. */
async function photograph(page: Page, at: Locator, src: string, wide = 860, tall = 400) {
  await expect(page.locator("[role=status]:visible", { hasText: /Loading/ })).toHaveCount(0, { timeout: 60_000 }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
  await at.scrollIntoViewIfNeeded(); await page.waitForTimeout(100); await expect(page.locator("canvas[data-settling]")).toHaveCount(0, { timeout: 45_000 });      // the fab's 3D pictures get better while they stand still
  for (let was = "", i = 0; i < 20; i++) { const now = JSON.stringify(await at.boundingBox()); if (now === was) break; was = now; await page.waitForTimeout(250); }      // things slide in
  const r = (await at.boundingBox())!, v = page.viewportSize()!, w = Math.min(v.width, Math.max(wide, r.width + 120)), h = Math.min(v.height, Math.max(tall, r.height + 160));
  const clip = { x: Math.max(0, Math.min(v.width - w, r.x + r.width / 2 - w / 2)), y: Math.max(0, Math.min(v.height - h, r.y + r.height / 2 - h / 2)), width: w, height: h };
  await page.evaluate((r) => { const d = document.createElement("div"); d.id = "guide-ring"; d.style.cssText = `position:fixed;z-index:9999;pointer-events:none;left:${r.x - 7}px;top:${r.y - 7}px;width:${r.width + 14}px;height:${r.height + 14}px;border:3px solid #ff4d8d;border-radius:10px;box-shadow:0 0 0 4px rgba(255,77,141,.25)`; document.body.append(d); }, r);
  // Links in the pictures are the real site's, not the test copy's.
  await page.evaluate((site) => {
    for (const i of Array.from(document.querySelectorAll<HTMLInputElement>("input, textarea"))) if (i.value.includes(location.origin)) i.value = i.value.replaceAll(location.origin, site);
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue!.includes(location.host)) n.nodeValue = n.nodeValue!.replaceAll(location.origin, site).replaceAll(location.host, new URL(site).host);
  }, "https://bitflowvlsi.com");
  const png = (await page.screenshot({ clip, animations: "disabled" })).toString("base64"); await page.evaluate(() => document.getElementById("guide-ring")?.remove());
  const file = join(OUT ?? join(root, "public"), src), old = existsSync(file) ? readFileSync(file).toString("base64") : null, blank = await page.context().newPage();
  const out = await blank.evaluate(async ([png, old]) => {
    const load = async (u: string) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d")!; g.drawImage(i, 0, 0); return { c, d: g.getImageData(0, 0, c.width, c.height).data }; };
    const a = await load(`data:image/png;base64,${png}`);
    if (old) { const b = await load(`data:image/webp;base64,${old}`); if (b.c.width === a.c.width && b.c.height === a.c.height) { let far = 0; for (let i = 0; i < a.d.length; i += 4) if (Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2]) > 90) far++; if (far < a.d.length / 4 / 400) return null; } }
    return { size: [a.c.width, a.c.height], data: a.c.toDataURL("image/webp", 0.82).split(",")[1] };
  }, [png, old] as const); await blank.close();
  if (!out) return; mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, Buffer.from(out.data, "base64"));
  if (OUT) return;
  const list = JSON.parse(readFileSync(LIST, "utf8")); list[src] = out.size; writeFileSync(LIST, JSON.stringify(Object.fromEntries(Object.entries(list).sort(([a], [b]) => a.localeCompare(b))), null, 1) + "\n");
}

/** GUIDE_CHAPTERS=sandbox,xp does only those (a pull request does the ones it could affect: e2e/guide-chapters.ts). */
const ONLY = process.env.GUIDE_CHAPTERS?.split(",");
for (const chapter of CHAPTERS) if (!ONLY || ONLY.includes(chapter.slug)) test.describe(chapter.title, () => {
  for (const task of chapter.tasks) test(task.title, async ({ page, context }) => {
    await quiet(page); if (SHOTS) await page.emulateMedia({ reducedMotion: "reduce" }); 
    test.skip(!!task.server && !process.env.CI && !(await simulator()), "needs the simulation server");
    await begin(context, chapter.slug, task); await page.goto(task.page); const fresh = `guide_${stamp}_${made++}`, term = await shell(page, task);
    for (const [i, step] of task.steps.entries()) if (step.at || step.run || step.file) await test.step(`${i + 1}. ${step.say}`, async () => {
      const own = () => codeFor(chapter.slug, `${task.id}.${i + 1}`); typed(term, step, own); if (!step.at) return;
      const at = locate(page, step.at!); await expect(at).toBeVisible({ timeout: 60_000 });
      expect(await at.evaluate((el, [find, target]) => { const found = (0, eval)(`(${find})`)(target) as Element | null; return !!found && (found === el || found.contains(el) || el.contains(found)); }, [findTarget.toString(), step.at!] as const), "the tour points at the same thing").toBe(true);
      if (SHOTS && step.shot === true) await photograph(page, at, shotOf(chapter.slug, task.id, i), step.wide, step.tall);
      if (step.untested) return;
      // What a step promises mustn't be there already, or the step would "work" whatever happened.
      if (step.see) expect(await locate(page, step.see).isVisible(), "what the step promises isn't there beforehand").toBe(false);
      await perform(page, step, fresh, own);
      if (step.see) { await expect(locate(page, step.see)).toBeVisible({ timeout: 90_000 }); await onScreen(page, locate(page, step.see)); }
      if (SHOTS && step.shot === "after") await photograph(page, locate(page, step.see ?? step.at!), shotOf(chapter.slug, task.id, i), step.wide, step.tall);
    });
  });
});

test("the tour points, waits, and moves on when the person has done it", async ({ page, context }) => {
  const chapter = CHAPTERS.find((c) => c.slug === "sandbox")!, task = chapter.tasks[0]; await quiet(page); await context.addCookies([{ name: "bitflow_session", value: learner().token, url: base }]);
  await page.goto(`/guide/${chapter.slug}`); await page.getByRole("link", { name: "Show me on the page" }).first().click();
  const card = page.getByRole("dialog", { name: `Guide: ${task.title}` }), count = (n: number) => expect(card.getByText(`${n} of ${task.steps.length}`)).toBeVisible({ timeout: 60_000 });
  /** The card never covers what it points at. */
  const clear = async () => { await expect.poll(async () => { const [a, b] = [await card.boundingBox(), await page.locator("[data-guide-tour] > [aria-hidden]").boundingBox()]; return !!a && !!b && (a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height); }, { timeout: 10_000 }).toBe(true); };
  await count(1); await clear(); await expect.poll(() => page.url()).not.toContain("guide="); await card.getByRole("button", { name: "Next" }).click(); await count(2);
  await page.waitForTimeout(1500); await count(2); await clear();                                 // it waits for the person
  await page.getByRole("button", { name: "Run simulation" }).click(); await count(3);      // and moves on once the simulation has finished
  await page.reload(); await count(3);                                                     // where it was is kept in this tab
  await card.getByRole("button", { name: "Back" }).click(); await count(2); await card.getByRole("button", { name: "Skip this step" }).click();
  // The rest of it, as a person would.
  await page.getByRole("button", { name: "Run simulation" }).click();
  for (const [i, step] of task.steps.entries()) if (i > 1) {
    await count(i + 1); await expect(locate(page, step.at!)).toBeVisible({ timeout: 60_000 }); await clear();
    if (step.do === "click") await locate(page, step.at!).click(); else await card.getByRole("button", { name: "Next" }).click();
  }
  await expect(card.getByText("That's the whole task.")).toBeVisible(); await clear(); await card.getByRole("button", { name: "Back" }).click();
  await page.keyboard.press("Escape"); await expect(card).toHaveCount(0); await page.reload(); await page.waitForTimeout(1500); await expect(card).toHaveCount(0);
});

test("the tour goes after its control when the page grows above it", async ({ page }) => {
  const task = CHAPTERS.find((c) => c.slug === "games")!.tasks.find((t) => t.id === "storm-sweep")!; await quiet(page); await page.emulateMedia({ reducedMotion: "reduce" }); await page.goto(tourOf("games", task));
  const ring = page.locator("[data-guide-tour] > [aria-hidden]"), inView = () => expect.poll(async () => { const b = await ring.boundingBox(); return !!b && b.y >= 0 && b.y < page.viewportSize()!.height; }).toBe(true);
  await inView(); await page.waitForTimeout(800); await page.evaluate(() => { const d = document.createElement("div"); d.style.height = "1500px"; document.querySelector("main")!.prepend(d); }); await page.waitForTimeout(300); await inView();
  // Once they scroll themselves it leaves the page alone, and the card stays on the screen.
  await page.mouse.move(683, 430); await page.mouse.wheel(0, -5000);
  await expect.poll(async () => { const [c, r] = [await page.getByRole("dialog", { name: /^Guide: / }).boundingBox(), await ring.boundingBox()], h = page.viewportSize()!.height; return !!c && !!r && (r.y > h || r.y + r.height < 0) && c.y >= 0 && c.y + c.height <= h; }).toBe(true);
});

test("someone signed out is asked to sign in, and the tour carries on afterwards", async ({ page, context }) => {
  const { slug, tasks: [task] } = CHAPTERS.find((c) => c.slug === "sandbox")!; await quiet(page); await page.goto(tourOf(slug, task)); await page.waitForURL(/\/login/);
  const card = page.getByRole("dialog", { name: `Guide: ${task.title}` }); await expect(card).toContainText("Then this carries on from here");
  await context.addCookies([{ name: "bitflow_session", value: learner().token, url: base }]); await page.goto(task.page);
  await expect(card.getByRole("button", { name: "Next" })).toBeVisible({ timeout: 60_000 }); await expect(page.locator("[data-guide-tour] > [aria-hidden]")).toBeVisible();
});

test("the guide's search finds tasks by other words for them, and says so when there's nothing", async ({ page }) => {
  await quiet(page); await page.goto("/guide"); const box = page.getByRole("searchbox", { name: "Search the guide" }), results = page.getByRole("list", { name: "Results" });
  await box.fill("vhdl"); await expect(results.getByRole("link")).toHaveCount(1); await expect(results.getByRole("link")).toContainText("Use SystemVerilog, VHDL or Python");
  await box.fill("make tea"); await expect(results).toContainText("Nothing about that yet");
});

// Every tour before a release (GUIDE_TOURS=all). Always this one: its search loads the page again in the middle.
for (const chapter of CHAPTERS) for (const task of chapter.tasks) if (hasTour(task) && (process.env.GUIDE_TOURS === "all" || task.id === "use-a-block")) test(`tour: ${chapter.title}: ${task.title}`, async ({ page, context }) => {
  test.skip(!!task.server && !(await simulator()), "needs the simulation server"); await quiet(page);
  await begin(context, chapter.slug, task); await page.goto(tourOf(chapter.slug, task)); const card = page.getByRole("dialog", { name: `Guide: ${task.title}` }), ring = page.locator("[data-guide-tour] > [aria-hidden]"), fresh = `guide_${stamp}_${made++}`, term = await shell(page, task);
  for (const [i, step] of task.steps.entries()) await test.step(`${i + 1}. ${step.say}`, async () => {
    typed(term, step, () => codeFor(chapter.slug, `${task.id}.${i + 1}`));
    await expect(card.getByText(`${i + 1} of ${task.steps.length}`)).toBeVisible({ timeout: 90_000 }); const last = i === task.steps.length - 1, typing = step.do === "code" || (typeof step.do === "object" && ("fill" in step.do || "edit" in step.do));
    if (step.at) { await expect(ring).toBeVisible({ timeout: 30_000 }); await expect.poll(async () => { const [a, b] = [await card.boundingBox(), await ring.boundingBox()]; return !!a && !!b && (a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height); }, { timeout: 30_000, message: "the card is clear of the control" }).toBe(true); }
    if (step.do && !step.untested) await perform(page, step, fresh, () => codeFor(chapter.slug, `${task.id}.${i + 1}`));
    if (!last && (!step.do || step.untested || (typing && !step.see))) await card.getByRole("button", { name: /^(Next|Skip this step)$/ }).click();
  });
  // A tour that ends on a contest or an assessment closes by itself there.
  const end = task.steps.at(-1)!; if (end.do && end.see && !end.untested) await expect(locate(page, end.see)).toBeVisible({ timeout: 60_000 });
  if (!GRADED.test(new URL(page.url()).pathname)) await card.getByRole("button", { name: "Done" }).click();
  await expect(card).toHaveCount(0);
});
