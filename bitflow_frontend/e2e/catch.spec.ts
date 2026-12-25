/**
 * e2e/catch.spec.ts — Catch the AI (/catch). A visitor gets no answers, a wrong try costs one and survives a reload, the right one explains itself and
 * marks the line; this week's gives XP once; an older one shows its answer when the tries are gone, and this week's doesn't.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";

type Kept = { id: string; title: string; why: string; rightCode: string; right: string; clocked: boolean; inputs: [string, number][]; outputs: [string, number][]; test: number[][]; show: { rows: number[][]; claim: { cycle: number; output: number } } };
const LIST: Kept[] = JSON.parse(readFileSync(join(__dirname, "../lib/catch/catches.json"), "utf8"));
const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
const post = (page: Page, body: unknown) => page.evaluate((b) => fetch("/api/catch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() })), body);
const newest = (page: Page) => page.evaluate(() => fetch("/api/catch").then((r) => r.json())).then((c) => c.n as number);

/** Types a whole test in, the way a person would. */
async function enter(page: Page, c: Kept, rows: number[][]) {
  const word = c.clocked ? "cycle" : "case";
  await page.getByRole("button", { name: "All zero" }).click();
  const have = c.test.length; for (let k = have; k < rows.length; k++) await page.getByRole("button", { name: `Add a ${word}` }).click(); for (let k = have; k > rows.length; k--) await page.getByRole("button", { name: "Remove the last" }).click();
  for (const [t, row] of rows.entries()) for (const [i, v] of row.entries()) if (v) { const name = `${c.inputs[i][0]} in ${word} ${t + 1}`; if (c.inputs[i][1] === 1) await page.getByRole("button", { name, exact: true }).click(); else { await page.getByRole("textbox", { name, exact: true }).fill(String(v)); await page.keyboard.press("Enter"); } }
}
const point = async (page: Page, c: Kept, at: { cycle: number; output: number }) => { await page.getByRole("button", { name: new RegExp(`^${c.outputs[at.output][0]} in (cycle|case) ${at.cycle + 1} is `) }).click(); await page.getByRole("button", { name: "That's wrong" }).click(); };

test("a visitor finds this week's, and nothing gives it away before that", async ({ page }) => {
  await quiet(page); const errors: string[] = [], seen: string[] = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("response", async (r) => { if (/catch/.test(r.url())) seen.push(await r.text().catch(() => "")); });
  await page.goto("/catch", { waitUntil: "networkidle" }); const n = await newest(page), c = LIST[n - 1];
  await expect(page.getByRole("heading", { level: 1, name: "Catch the AI" })).toBeVisible(); await expect(page.getByText(`An AI was asked for ${c.title}.`)).toBeVisible(); await expect(page.getByText("5 of 5 tries left")).toBeVisible();
  // It passes the test it comes with, so pointing at anything there is wrong. That costs a try, also after a reload.
  await point(page, c, { cycle: 0, output: 0 }); await expect(page.getByText(/is right there\. And so is everything else in this test/)).toBeVisible(); await expect(page.getByText("4 of 5 tries left")).toBeVisible();
  await page.reload({ waitUntil: "networkidle" }); await expect(page.getByText("4 of 5 tries left")).toBeVisible();
  expect(seen.length).toBeGreaterThan(1); const plain = (s: string) => s.replace(/\\+(n|")/g, "").replace(/\s+/g, "");
  for (const s of seen) for (const [what, secret] of [["why", c.why], ["code", c.rightCode], ["net", c.right], ["show", JSON.stringify(c.show.rows)]]) expect(plain(s).includes(plain(secret)), what).toBe(false);
  expect(await post(page, { n, show: true })).toMatchObject({ status: 403 }); expect((await page.request.get(`/api/catch?n=${n + 1}`)).status()).toBe(404); expect(await post(page, { n: n + 1, rows: c.show.rows, claim: c.show.claim })).toMatchObject({ status: 400 });

  await enter(page, c, c.show.rows); await point(page, c, c.show.claim);
  await expect(page.getByText(/^Caught it\./)).toBeVisible(); await expect(page.getByRole("heading", { name: "What went wrong" })).toBeVisible(); await expect(page.getByText(c.why)).toBeVisible();
  await expect(page.locator("pre code .text-bright").first()).toBeVisible(); await expect(page.getByText("We don't know a shorter way.")).toBeVisible();
  await page.reload({ waitUntil: "networkidle" }); await expect(page.getByText(c.why)).toBeVisible(); await expect(page.getByText("Caught", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("an older one: five wrong tries, and then the answer for whoever asks", async ({ page }) => {
  await quiet(page); const c = LIST[0]; await page.goto("/catch/1", { waitUntil: "networkidle" });
  for (let k = 0; k < 5; k++) { await point(page, c, { cycle: k % c.test.length, output: 0 }); await expect(page.getByText(k < 4 ? `${4 - k} of 5 tries left` : "No tries left")).toBeVisible(); }
  await page.getByRole("button", { name: "Show me what went wrong" }).click(); await expect(page.getByText(c.why)).toBeVisible();
});

test("a phone shows it without scrolling sideways", async ({ page }) => {
  await quiet(page); await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/catch", "/catch/1"]) { await page.goto(path); expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390); }
});

const stamp = Date.now().toString(36);
async function register(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage(); await quiet(page);
  await page.goto("/login?next=/catch", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("catch-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1"); await page.getByLabel("Birth year").selectOption("1995");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 90_000 });
  return page;
}
test("this week's gives a learner XP once, and an older one none", async ({ browser }) => {
  test.setTimeout(150_000); const page = await register(browser, `catch_${stamp}`), n = await newest(page), at = (k: number) => ({ n: k, ...LIST[k - 1].show });
  expect(await post(page, at(n))).toMatchObject({ status: 200, body: { right: true, xp: 40 } });
  expect(await post(page, at(n))).toMatchObject({ status: 200, body: { right: true, xp: 0 } });
  if (n > 1) expect(await post(page, at(1))).toMatchObject({ status: 200, body: { right: true, xp: 0 } });
  await page.context().close();
});
