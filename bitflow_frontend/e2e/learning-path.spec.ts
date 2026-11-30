/**
 * e2e/learning-path.spec.ts — the Learning path (/learn) through the real UI, as a new learner:
 * "Continue learning" opens the first chapter, passing its quiz ticks it off, the way back lands on
 * its node with the path moved on, and a reload keeps it. Also: locked modules say why, direct
 * links still work, keyboard and phone layouts, reduced motion, and a failed progress load.
 *
 * Runs against a local stack (E2E_BASE_URL, default :3100). SHOTS=<dir> saves screenshots there.
 */
import { expect, test, type Page } from "@playwright/test";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const username = `lp${crypto.randomBytes(4).toString("hex")}`;
const password = `Pw!${crypto.randomBytes(9).toString("hex")}`;
const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };

/** The right answer to each quiz question of a chapter, read from its content file. */
function quizAnswers(slug: string): number[] {
  const src = fs.readFileSync(path.join(__dirname, "..", "content", slug, "chapter.ts"), "utf8");
  const quiz = src.slice(src.indexOf("quiz: ["));
  return [...quiz.matchAll(/\{ id: "q\d+",[^\n]*?correctIndex: (\d+)/g)].map((m) => Number(m[1]));
}

async function quiet(page: Page) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
}

async function signIn(page: Page, register: boolean) {
  await page.goto("/login?next=/learn", { waitUntil: "networkidle" });
  if (register) {
    await page.getByRole("link", { name: "Register", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  }
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByPlaceholder("••••••••").first().fill(password);
  if (register) {
    await page.getByLabel("Birth month").selectOption("1");
    await page.getByLabel("Birth year").selectOption("2000");
    await page.getByLabel(/I have read the privacy notice/).check();
    await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  }
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => /^\/(learn|dashboard)/.test(url.pathname), { timeout: 90_000 });   // a dev server compiles on first visit
}

const node = (page: Page, key: string) => page.locator(`button[data-lesson="${key}"]`);
const continueBar = (page: Page) => page.getByRole("region", { name: /Up next|Your next lesson|finished the path/ });
const side = (page: Page) => page.getByRole("complementary", { name: "Selected lesson" });

async function openPath(page: Page, query = "") {
  await page.goto(`/learn${query}`);
  await expect(page.getByRole("heading", { name: "Learning path", level: 1 })).toBeVisible();
  await expect(page.getByText("Loading problems…")).toHaveCount(0, { timeout: 30_000 });
}

test.describe.configure({ mode: "serial" });

test("a new learner sees where to start, and why later modules are locked", async ({ page }) => {
  await quiet(page);
  await signIn(page, true);
  await openPath(page);

  // Continue learning is in the first screen and points at chapter 1.
  const bar = continueBar(page);
  await expect(bar).toBeInViewport();
  await expect(bar.getByText("What Is Digital?")).toBeVisible();
  const go = bar.getByRole("link", { name: "Continue learning" });
  await expect(go).toBeInViewport();
  await expect(go).toHaveAttribute("href", "/academy/what-is-digital");

  // The current lesson is marked as the step, and selected in the side panel.
  const first = node(page, "academy:what-is-digital");
  await expect(first).toHaveAttribute("aria-current", "step");
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(side(page).getByRole("heading", { name: "What Is Digital?" })).toBeVisible();

  // Modules state their outcome; a locked one says why (XP), and its chapters stay open.
  await expect(page.getByText("Read a truth table, simplify it, and write every basic gate in Verilog.", { exact: true })).toBeVisible();
  const comb = page.locator("#module-mod_combinational");
  await expect(comb.getByText(/Practice is locked\. Needs 50 XP \(you have 0\)\./)).toBeVisible();
  await expect(comb.locator('button[data-lesson^="problem:"]').first()).toHaveAttribute("aria-label", /Locked\. Needs 50 XP/);
  await expect(node(page, "academy:karnaugh-maps")).toHaveAttribute("aria-label", /Not started\./);
  await shot(page, "desktop-new-learner");

  // Keyboard: arrows move along the path, Enter selects, and the details follow.
  await first.focus();
  await page.keyboard.press("ArrowDown");
  await expect(node(page, "academy:number-systems")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(node(page, "academy:number-systems")).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/\?lesson=academy%3Anumber-systems$/);
  await expect(side(page).getByRole("link", { name: "Start reading" })).toHaveAttribute("href", "/academy/number-systems");
  await page.keyboard.press("End");
  await expect(page.locator("button[data-lesson]").last()).toBeFocused();
  await page.keyboard.press("Home");
  await expect(first).toBeFocused();
  expect(await page.locator('button[data-lesson][tabindex="0"]').count()).toBe(1);   // one node in the tab order
});

test("continue, pass the quiz, return: the path moves on and keeps it after a reload", async ({ page }) => {
  await quiet(page);
  await signIn(page, false);
  await openPath(page);
  // The path notes what was done when it was seen, so it can mark what's new on the way back.
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith("bitflow_path_seen_v1:")));
  await continueBar(page).getByRole("link", { name: "Continue learning" }).click();
  await expect(page).toHaveURL(/\/academy\/what-is-digital$/);

  await page.getByRole("button", { name: /^Quiz/ }).click();
  const answers = quizAnswers("what-is-digital");
  expect(answers.length).toBeGreaterThan(4);
  // Each question's options are one group, in question order.
  const groups = page.locator("main .space-y-1\\.5");
  await expect(groups).toHaveCount(answers.length);
  for (let q = 0; q < answers.length; q++) await groups.nth(q).locator("button").nth(answers[q]).click();
  await page.getByRole("button", { name: "Check Answers" }).click();
  await expect(page.getByText(/Score: \d+ \/ \d+/)).toBeVisible();
  const back = page.getByRole("link", { name: "Back to your path" });
  await expect(back).toBeVisible();
  await back.click();

  await expect(page).toHaveURL(/\/learn\?lesson=academy%3Awhat-is-digital$/);
  await expect(page.getByText("Loading problems…")).toHaveCount(0, { timeout: 30_000 });
  const done = node(page, "academy:what-is-digital");
  await expect(done).toHaveAttribute("aria-label", /Completed\./);
  await expect(done).toHaveAttribute("aria-pressed", "true");
  await expect(done).toHaveAttribute("data-just-done", "true");   // finished since the last visit: its node pulsed
  await expect(node(page, "academy:number-systems")).toHaveAttribute("aria-current", "step");
  // The wire is lit out of the finished lesson and into the next one, nowhere past it.
  const lit = (key: string) => page.locator(`li:has(> button[data-lesson="${key}"]) > span.bg-phosphor`);
  await expect(lit("academy:what-is-digital")).toHaveCount(1);
  await expect(lit("academy:number-systems")).toHaveCount(1);
  await expect(lit("academy:gates")).toHaveCount(0);
  await expect(continueBar(page).getByText("Number Systems")).toBeVisible();
  await shot(page, "desktop-after-quiz");

  await page.reload();
  await expect(page.getByText("Loading problems…")).toHaveCount(0, { timeout: 30_000 });
  await expect(node(page, "academy:what-is-digital")).toHaveAttribute("aria-label", /Completed\./);
  await expect(node(page, "academy:what-is-digital")).not.toHaveAttribute("data-just-done", "true");   // seen now: no replay
  await expect(continueBar(page).getByRole("link", { name: "Continue learning" })).toHaveAttribute("href", "/academy/number-systems");
  await expect(page.getByText(/^1 of \d+ lessons done$/)).toBeVisible();
});

test("direct links: chapters, problems, and a lesson's place on the path", async ({ page }) => {
  await quiet(page);
  await signIn(page, false);
  await page.goto("/academy/gates");
  await expect(page.getByRole("heading", { name: "Logic Gates", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Your learning path" })).toHaveAttribute("href", "/learn?lesson=academy%3Agates");

  const problems = (await (await page.request.get("/api/problems")).json()).problems as { id: string; slug: string; moduleId: string; learningLevel: string }[];
  const p = problems.find((x) => x.moduleId === "mod_logic_gates" && x.learningLevel === "Verilog Beginner")!;
  const res = await page.goto(`/problems/${p.slug}`);
  expect(res?.status()).toBe(200);

  await openPath(page, `?lesson=${encodeURIComponent(`problem:${p.id}`)}`);
  const n = node(page, `problem:${p.id}`);
  await expect(n).toHaveAttribute("aria-pressed", "true");
  await expect(n).toBeInViewport();
  await expect(side(page).getByRole("link", { name: "Start problem" })).toHaveAttribute("href", `/problems/${p.slug}`);
});

test("phones: one column, readable, big enough to tap, details under the node", async ({ page }) => {
  await quiet(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, false);
  await openPath(page);
  await expect(continueBar(page).getByRole("link", { name: "Continue learning" })).toBeInViewport();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const heights = await page.locator("button[data-lesson]").evaluateAll((els) => els.slice(0, 20).map((e) => e.getBoundingClientRect().height));
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  await expect(side(page)).toBeHidden();
  await shot(page, "mobile-path");
  await node(page, "academy:gates").click();
  await expect(page.locator("#inline-detail-h")).toHaveText("Logic Gates");
  await expect(page.locator("#inline-detail-h")).toBeVisible();
  await page.waitForTimeout(400);   // let the details finish opening
  await shot(page, "mobile-detail");
});

test("reduced motion: state changes are instant", async ({ page }) => {
  await quiet(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, false);
  await openPath(page);
  const anims = await page.evaluate(() => Array.from(document.querySelectorAll(".path-wire-draw, .path-settle, .path-detail-in")).map((e) => getComputedStyle(e).animationName));
  expect(anims.length).toBeGreaterThan(0);
  expect(new Set(anims)).toEqual(new Set(["none"]));
});

test("a failed progress load locks nothing and offers a retry", async ({ page }) => {
  await quiet(page);
  await signIn(page, false);
  let fail = true;
  await page.route("**/api/progress", (r) => (fail ? r.fulfill({ status: 500, body: "{}" }) : r.continue()));
  await page.goto("/learn");
  const alert = page.getByRole("alert").filter({ hasText: "Your progress didn't load" });
  await expect(alert).toBeVisible();
  await expect(page.locator('button[data-lesson][aria-label*="Locked."]')).toHaveCount(0);
  fail = false;
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.locator('button[data-lesson][aria-label*="Locked."]').first()).toBeAttached();
});

test("the 3D drawing in a chapter: words first, then play, pause, step, scrub, and pause when hidden", async ({ page }) => {
  await quiet(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/academy/gates");
  const card = page.locator('[data-ink="ink-cmos-inverter"]');
  await card.scrollIntoViewIfNeeded();
  // Before it's opened: a schematic and every phase in words, nothing heavy loaded.
  await expect(card).toHaveAttribute("data-ink-state", "closed");
  await expect(card.getByRole("img", { name: /Schematic: a PMOS transistor/ })).toBeVisible();
  for (const p of ["Output high", "Switching down", "Output low", "Switching up"]) await expect(card.getByText(`${p}.`, { exact: true })).toBeVisible();
  expect(await page.locator("iframe").count()).toBe(0);
  await shot(page, "ink-fallback");

  await card.getByRole("button", { name: "Open the 3D drawing" }).click();
  await expect(card).toHaveAttribute("data-ink-state", "ready", { timeout: 30_000 });
  const frame = page.frameLocator('iframe[title="3D drawing: a CMOS inverter switching"]');
  const sheet = () => page.frames().find((f) => f.url().includes("/ink/index.html"))!;
  const playing = () => sheet().evaluate(() => (window as unknown as { __sheet: { state: { playing: boolean } } }).__sheet.state.playing);

  // Pause, then step: the caption says what changes in each phase.
  const play = frame.locator("#playBtn");
  if (await playing()) await play.click();
  expect(await playing()).toBe(false);
  const caption = frame.locator("#phaseCaption");
  await expect(caption).toHaveAttribute("role", "status");
  await sheet().evaluate(() => { const s = (window as unknown as { __sheet: { state: { theta: number } } }).__sheet; s.state.theta = 60; });
  await expect(caption).toContainText("Output high.");
  await frame.getByRole("button", { name: "Forward one phase" }).click();
  await expect(caption).toContainText("Switching down.");
  await frame.getByRole("button", { name: "Forward one phase" }).click();
  await expect(caption).toContainText("Output low.");
  await frame.getByRole("button", { name: "Back one phase" }).click();
  await expect(caption).toContainText("Switching down.");
  // Scrub to the middle of "switching up" (300° to 360°).
  await frame.locator("#scrub").fill("330");
  await expect(caption).toContainText("Switching up.");
  await expect(frame.locator("#readout")).toContainText("both");
  // Play.
  await play.click();
  expect(await playing()).toBe(true);
  await shot(page, "ink-open-paper");

  // Scrolled out of view it pauses; back in view it carries on.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(playing).toBe(false);
  await card.scrollIntoViewIfNeeded();
  await expect.poll(playing).toBe(true);

  // Blueprint: the same drawing, restyled, and remembered.
  await card.getByRole("button", { name: "Blueprint" }).click();
  await expect(card.getByRole("button", { name: "Blueprint" })).toHaveAttribute("aria-pressed", "true");
  await expect(card).toHaveAttribute("data-ink-state", "ready", { timeout: 30_000 });
  expect(await sheet().evaluate(() => document.documentElement.dataset.theme)).toBe("blueprint");
  expect(await page.evaluate(() => localStorage.getItem("bitflow_ink_theme"))).toBe("blueprint");
  await shot(page, "ink-open-blueprint");

  // Closing brings the words back and focus to the button that opens it.
  await card.getByRole("button", { name: "Close the drawing" }).click();
  await expect(card.getByRole("button", { name: "Open the 3D drawing" })).toBeFocused();
  expect(errors).toEqual([]);
});

test("the other 3D drawings start too", async ({ page }) => {
  await quiet(page);
  for (const [slug, id] of [["memory", "ink-dram-cell"], ["registers", "ink-shift-register"], ["sequential", "ink-master-slave"], ["counters", "ink-ripple-counter"], ["logic-families", "ink-cmos-nand"]]) {
    await page.goto(`/academy/${slug}`);
    const card = page.locator(`[data-ink="${id}"]`);
    await card.scrollIntoViewIfNeeded();
    await card.getByRole("button", { name: "Open the 3D drawing" }).click();
    await expect(card).toHaveAttribute("data-ink-state", "ready", { timeout: 30_000 });
  }
});

test("the drawing page can't be framed by another site", async ({ request }) => {
  const res = await request.get("/ink/index.html");
  expect(res.status()).toBe(200);
  expect(res.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
});

test("the 3D drawing under reduced motion starts paused, and still steps", async ({ page }) => {
  await quiet(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/academy/gates");
  const card = page.locator('[data-ink="ink-cmos-inverter"]');
  await card.scrollIntoViewIfNeeded();
  await card.getByRole("button", { name: "Open the 3D drawing" }).click();
  await expect(card).toHaveAttribute("data-ink-state", "ready", { timeout: 30_000 });
  const sheet = page.frames().find((f) => f.url().includes("/ink/index.html"))!;
  expect(await sheet.evaluate(() => (window as unknown as { __sheet: { state: { playing: boolean } } }).__sheet.state.playing)).toBe(false);
  const frame = page.frameLocator('iframe[title="3D drawing: a CMOS inverter switching"]');
  const before = await frame.locator("#phaseCaption").innerText();
  await frame.getByRole("button", { name: "Forward one phase" }).click();
  await expect(frame.locator("#phaseCaption")).not.toHaveText(before);
});

test("a drawing that can't start falls back to the words", async ({ page }) => {
  await quiet(page);
  await page.route("**/ink/js/main.js", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));   // the page loads, the model never does
  await page.goto("/academy/registers");
  const card = page.locator('[data-ink="ink-shift-register"]');
  await card.scrollIntoViewIfNeeded();
  await card.getByRole("button", { name: "Open the 3D drawing" }).click();
  await expect(card).toHaveAttribute("data-ink-state", "failed", { timeout: 20_000 });
  await expect(card.getByRole("status")).toContainText("couldn't start");
  await expect(card.getByText("Rising edge.", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Try the 3D drawing again" })).toBeVisible();
});
