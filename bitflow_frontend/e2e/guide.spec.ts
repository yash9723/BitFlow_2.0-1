/**
 * e2e/guide.spec.ts — does what the user guide says, step by step, on the real pages (content/guide). For every step: the thing it's about
 * is there, the tour's own finder (lib/guide/find.ts) picks the same one, and what it promises happens.
 * GUIDE_SHOTS=1 also takes the screenshots, into public/guide.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { CHAPTERS } from "../content/guide";
import { findTarget } from "../lib/guide/find";
import { shotOf, tourOf, type Target } from "../lib/guide/types";

const root = join(__dirname, ".."), base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100", SHOTS = process.env.GUIDE_SHOTS === "1", LIST = join(root, "content/guide/shots.json");
const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
const locate = (page: Page, t: Target): Locator => ("text" in t ? page.getByText(t.text).first() : page.getByRole(t.role, { name: t.name, exact: t.exact }).first());
let token: string | null = null;
const learner = () => (token ??= JSON.parse(execFileSync("npx", ["tsx", "e2e/layout-setup.ts", `guide${Date.now().toString(36)}`], { cwd: root, encoding: "utf8", shell: true, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" } }).trim().split("\n").pop()!).token as string);

/** The control with a ring round it and the page about it, as WebP. Only written when it looks different. */
async function photograph(page: Page, at: Locator, src: string) {
  await expect(page.locator("[role=status]:visible", { hasText: /Loading/ })).toHaveCount(0, { timeout: 60_000 }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
  await at.scrollIntoViewIfNeeded(); const r = (await at.boundingBox())!, v = page.viewportSize()!, w = Math.min(v.width, Math.max(860, r.width + 120)), h = Math.min(v.height, Math.max(400, r.height + 160));
  const clip = { x: Math.max(0, Math.min(v.width - w, r.x + r.width / 2 - w / 2)), y: Math.max(0, Math.min(v.height - h, r.y + r.height / 2 - h / 2)), width: w, height: h };
  await page.evaluate((r) => { const d = document.createElement("div"); d.id = "guide-ring"; d.style.cssText = `position:fixed;z-index:9999;pointer-events:none;left:${r.x - 7}px;top:${r.y - 7}px;width:${r.width + 14}px;height:${r.height + 14}px;border:3px solid #ff4d8d;border-radius:10px;box-shadow:0 0 0 4px rgba(255,77,141,.25)`; document.body.append(d); }, r);
  const png = (await page.screenshot({ clip, animations: "disabled" })).toString("base64"); await page.evaluate(() => document.getElementById("guide-ring")?.remove());
  const file = join(root, "public", src), old = existsSync(file) ? readFileSync(file).toString("base64") : null, blank = await page.context().newPage();
  const out = await blank.evaluate(async ([png, old]) => {
    const load = async (u: string) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d")!; g.drawImage(i, 0, 0); return { c, d: g.getImageData(0, 0, c.width, c.height).data }; };
    const a = await load(`data:image/png;base64,${png}`);
    if (old) { const b = await load(`data:image/webp;base64,${old}`); if (b.c.width === a.c.width && b.c.height === a.c.height) { let far = 0; for (let i = 0; i < a.d.length; i += 4) if (Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2]) > 90) far++; if (far < a.d.length / 4 / 400) return null; } }
    return { size: [a.c.width, a.c.height], data: a.c.toDataURL("image/webp", 0.82).split(",")[1] };
  }, [png, old] as const); await blank.close();
  if (!out) return; mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, Buffer.from(out.data, "base64"));
  const list = JSON.parse(readFileSync(LIST, "utf8")); list[src] = out.size; writeFileSync(LIST, JSON.stringify(Object.fromEntries(Object.entries(list).sort(([a], [b]) => a.localeCompare(b))), null, 1) + "\n");
}

for (const chapter of CHAPTERS) test.describe(chapter.title, () => {
  for (const task of chapter.tasks) test(task.title, async ({ page, context }) => {
    await quiet(page); if (task.who === "learner") await context.addCookies([{ name: "bitflow_session", value: learner(), url: base }]);
    await page.goto(task.page);
    for (const [i, step] of task.steps.entries()) await test.step(`${i + 1}. ${step.say}`, async () => {
      const at = locate(page, step.at); await expect(at).toBeVisible({ timeout: 60_000 });
      expect(await at.evaluate((el, [find, target]) => { const found = (0, eval)(`(${find})`)(target) as Element | null; return !!found && (found === el || found.contains(el) || el.contains(found)); }, [findTarget.toString(), step.at] as const), "the tour points at the same thing").toBe(true);
      if (SHOTS && step.shot === true) await photograph(page, at, shotOf(chapter.slug, task.id, i));
      if (step.do === "click") await at.click(); else if (step.do && "fill" in step.do) await at.fill(step.do.fill); else if (step.do) await at.selectOption(step.do.choose);
      if (step.see) await expect(locate(page, step.see)).toBeVisible({ timeout: 90_000 });
      if (SHOTS && step.shot === "after") await photograph(page, locate(page, step.see ?? step.at), shotOf(chapter.slug, task.id, i));
    });
  });
});

test("the tour points, waits, and moves on when the person has done it", async ({ page, context }) => {
  const [chapter] = CHAPTERS, task = chapter.tasks[0]; await quiet(page); await context.addCookies([{ name: "bitflow_session", value: learner(), url: base }]);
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
    await count(i + 1); await expect(locate(page, step.at)).toBeVisible({ timeout: 60_000 }); await clear();
    if (step.do === "click") await locate(page, step.at).click(); else await card.getByRole("button", { name: "Next" }).click();
  }
  await expect(card.getByText("That's the whole task.")).toBeVisible(); await clear(); await card.getByRole("button", { name: "Back" }).click();
  await page.keyboard.press("Escape"); await expect(card).toHaveCount(0); await page.reload(); await page.waitForTimeout(1500); await expect(card).toHaveCount(0);
});

test("someone signed out is asked to sign in, and the tour carries on afterwards", async ({ page, context }) => {
  const task = CHAPTERS[0].tasks[0]; await quiet(page); await page.goto(tourOf(CHAPTERS[0].slug, task)); await page.waitForURL(/\/login/);
  const card = page.getByRole("dialog", { name: `Guide: ${task.title}` }); await expect(card).toContainText("Then this carries on from here");
  await context.addCookies([{ name: "bitflow_session", value: learner(), url: base }]); await page.goto(task.page);
  await expect(card.getByRole("button", { name: "Next" })).toBeVisible({ timeout: 60_000 }); await expect(page.locator("[data-guide-tour] > [aria-hidden]")).toBeVisible();
});
