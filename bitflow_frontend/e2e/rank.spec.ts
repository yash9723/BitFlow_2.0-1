/**
 * e2e/rank.spec.ts — the animated rankings: the leaderboard ends in the server's order (after loading, after switching
 * period, and after replaying a climb), what it keeps in the browser holds no names, and last week's result opens once,
 * can be skipped and replayed, and stands still with reduced motion.
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const remote = !!process.env.E2E_BASE_URL && !/127\.0\.0\.1|localhost/.test(process.env.E2E_BASE_URL);
const setup = (args = "") => execSync(`npx tsx e2e/rank-setup.ts ${stamp} ${args}`, {
  cwd: path.resolve(__dirname, ".."),
  env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" },
}).toString().trim().split("\n").pop()!;

async function open(browser: Browser, token: string, reducedMotion: "reduce" | "no-preference"): Promise<Page> {
  const context = await browser.newContext({ reducedMotion });
  await context.addCookies([{ name: "bitflow_session", value: token, url: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100" }]);
  const page = await context.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  return page;
}

/** Once nothing is moving: the rows as they stand on screen, top to bottom. Yours may be stuck to the window's edge, so it's left out. */
async function onScreen(page: Page, me: string): Promise<string[]> {
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("li[data-key]")].flatMap((e) => e.getAnimations({ subtree: true })).length)).toBe(0);
  return page.evaluate((skip) => [...document.querySelectorAll<HTMLElement>("ol[aria-label^='Places'] > li")]
    .filter((e) => e.dataset.key !== skip).map((e) => ({ k: e.dataset.key!, y: e.getBoundingClientRect().top })).sort((a, b) => a.y - b.y).map((e) => e.k), me);
}
const fromServer = (page: Page, period: string) => page.evaluate(async (p) =>
  ((await (await fetch(`/api/leaderboard?period=${p}`)).json()).entries as { username: string }[]).map((e) => e.username), period);

test("rankings: the board's order, the climb since your last visit, and last week's result", async ({ browser }) => {
  test.skip(remote, "needs the e2e database to make learners with XP");
  test.setTimeout(240_000);
  const { username: me, token } = JSON.parse(setup()) as { username: string; token: string };
  const page = await open(browser, token, "no-preference");

  const matches = async (period: string) => {
    const want = await fromServer(page, period);
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("li[data-key]")].map((e) => e.dataset.key))).toEqual(want);
    expect(await onScreen(page, me)).toEqual(want.slice(3).filter((k) => k !== me));
  };
  await page.goto("/leaderboard", { waitUntil: "networkidle" });
  await matches("week");
  await page.getByRole("button", { name: "All time" }).click();
  await matches("all");
  await page.getByRole("button", { name: "This week" }).click();
  await matches("week");
  const kept = await page.evaluate(() => localStorage.getItem("bitflow_rank_week"));
  expect(kept).toBeTruthy();
  expect(kept).not.toContain("rank_");

  // Earn enough to pass people, come back: the page says so, and ends where the server says.
  setup("earn 400");
  await page.goto("/leaderboard", { waitUntil: "networkidle" });
  await expect(page.getByText(/You moved up \d+ places? since your last visit/)).toBeVisible();
  await matches("week");
  if (await page.getByRole("button", { name: "Show me" }).isVisible()) {   // not when the climb ended on the podium
    await page.getByRole("button", { name: "Show me" }).click();
    await page.waitForTimeout(2_500);
    expect(await onScreen(page, "")).toEqual((await fromServer(page, "week")).slice(3));   // yours included: it has reached its own place
  }

  // Last week's result opens by itself, once.
  await page.goto("/leagues", { waitUntil: "networkidle" });
  const result = page.getByRole("dialog", { name: "Your league result: 1st of 6. Promoted to Silicon." });
  await expect(result).toBeVisible();
  await result.getByRole("button", { name: "Skip" }).click({ timeout: 4_000 }).catch(() => { /* a slow machine: it has already finished */ });
  await expect(result.getByRole("heading", { name: "Promoted to Silicon" })).toBeVisible();
  await expect(result.getByRole("button", { name: "On to this week" })).toBeFocused();
  const picture = page.waitForEvent("download");
  await result.getByRole("button", { name: "Save picture" }).click();
  expect((await picture).suggestedFilename()).toBe("bitflow-silicon-league.png");
  await page.waitForTimeout(300);   // for its first quarter second that button ignores clicks, which were meant for Skip
  await result.getByRole("button", { name: "On to this week" }).click();
  await expect(result).toBeHidden();
  await expect(page.getByRole("listitem").filter({ hasText: "(you)" })).toContainText("550");
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(1_000);
  await expect(result).toBeHidden();
  await page.getByRole("button", { name: "Watch it again" }).click();
  await expect(result).toBeVisible();
  // A second click, meant for Skip, lands on the button that took its place: the result must stay.
  const skip = (await result.getByRole("button", { name: "Skip" }).boundingBox())!;
  await page.mouse.dblclick(skip.x + skip.width / 2, skip.y + skip.height / 2);
  await expect(result.getByRole("heading", { name: "Promoted to Silicon" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(result).toBeHidden();

  // Reduced motion: straight to the result, nothing drawn in 3D.
  const still = await open(browser, token, "reduce");
  await still.goto("/leagues", { waitUntil: "networkidle" });
  await expect(still.getByRole("dialog").getByRole("heading", { name: "Promoted to Silicon" })).toBeVisible();
  await expect(still.getByRole("button", { name: "Skip" })).toHaveCount(0);
  await expect(still.locator("canvas")).toHaveCount(0);
});
