/**
 * e2e/engagement.spec.ts — Phase 1 engagement layer: a league week closes (the winner moves up once, even when
 * closed twice, and earns "Promoted"), flashcards review on FSRS (/review grades a card and schedules it), the league
 * board shows you in your new tier, leaving leagues takes you off the board, the achievements page and profile
 * catalogue, the settings rows, and the privacy notice lines.
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const remote = !!process.env.E2E_BASE_URL && !/127\.0\.0\.1|localhost/.test(process.env.E2E_BASE_URL);
const json = (page: Page, url: string) => page.evaluate((u) => fetch(u).then((r) => r.json()), url);

async function register(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/dashboard", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("engage-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("1995");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/profile") || url.pathname.startsWith("/dashboard"), { timeout: 90_000 });
  return page;
}

test("engagement: league close, flashcard review, standings, achievements, settings, privacy", async ({ browser }) => {
  test.skip(remote, "needs the e2e database to set up last week's league");
  test.setTimeout(300_000);
  const [ua, ub] = [`eng_a_${stamp}`, `eng_b_${stamp}`];
  const a = await register(browser, ua);
  await register(browser, ub);

  // Last week: both in one Germanium cohort, a far ahead. Closing twice must move a up exactly once.
  const out = execSync(`npx tsx e2e/league-close.ts ${ua} ${ub}`, {
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" },
  }).toString().trim().split("\n").pop()!;
  expect(JSON.parse(out)).toEqual({ a: 3, aBest: 3, b: 2, notesA: 1 });

  // Flashcards: flip the first card of today's queue, grade it Good: it's scheduled days out and earns 1 XP.
  await a.goto("/review", { waitUntil: "networkidle" });
  await expect(a.getByRole("heading", { name: "Review", level: 1 })).toBeVisible();
  await a.getByRole("button", { name: /Question/ }).click();
  const graded = a.waitForResponse((r) => r.url().endsWith("/api/review") && r.request().method() === "POST");
  await a.getByRole("group", { name: "How well did you know it?" }).getByRole("button", { name: /^Good/ }).click();
  const g = await (await graded).json();
  expect(g.schedule.reps).toBe(1);
  expect(Date.parse(g.schedule.due) - Date.now()).toBeGreaterThan(2 * 86_400_000);
  expect(g.xp).toBe(1);
  expect(await json(a, "/api/review?count")).toMatchObject({ seen: 1, dueCount: 0 });

  // That XP put a in this week's league, starting from the tier last week gave.
  await a.goto("/leagues", { waitUntil: "networkidle" });
  await expect(a.getByRole("dialog", { name: "Your league result: 1st of 2. Promoted to Gallium." })).toBeVisible();   // e2e/rank.spec.ts tests it
  await a.keyboard.press("Escape");
  await expect(a.getByRole("heading", { name: "Gallium league", level: 1 })).toBeVisible();
  await expect(a.getByText(/Last week: 1st of 2, promoted to Gallium/)).toBeVisible();
  await expect(a.getByRole("listitem").filter({ hasText: "(you)" })).toBeVisible();

  // The promotion earned "Promoted"; the profile carries the whole catalogue.
  const profile = await json(a, "/api/profile");
  expect(profile.badges.length).toBeGreaterThanOrEqual(60);
  expect(profile.badges.find((b: { id: string }) => b.id === "league-promoted")?.earned).toBe(true);
  await a.goto("/achievements", { waitUntil: "networkidle" });
  await expect(a.getByText(/You hold \d+ of \d+/)).toBeVisible();
  await expect(a.getByText("Promoted", { exact: true })).toBeVisible();

  // Leaving leagues takes you off this week's board; rejoining puts you back.
  await a.goto("/settings/privacy", { waitUntil: "networkidle" });
  const leagues = a.getByRole("switch", { name: "Weekly leagues" });
  await expect(leagues).toHaveAttribute("aria-checked", "true");
  await leagues.click();
  await expect(leagues).toHaveAttribute("aria-checked", "false");
  expect(await json(a, "/api/leagues")).toMatchObject({ optOut: true, playing: false });
  await leagues.click();
  await expect(leagues).toHaveAttribute("aria-checked", "true");
  expect(await json(a, "/api/leagues")).toMatchObject({ optOut: false, playing: true });

  // Device notifications: the row is there (dev servers explain they only work on the live site).
  await a.goto("/settings/notifications", { waitUntil: "networkidle" });
  await expect(a.getByRole("switch", { name: "Notifications on this device" })).toBeVisible();

  await a.goto("/privacy", { waitUntil: "networkidle" });
  await expect(a.getByText("Device notifications (optional):")).toBeVisible();
  await expect(a.getByText(/shown to the 29 others in your league/)).toBeVisible();
});
