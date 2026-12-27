/**
 * e2e/fab.spec.ts — your own fab (/fab). A visitor makes the chip and stops it, cuts it elsewhere, runs wafers and looks at a broken chip; brings a chip along from /live; solves a
 * case from the evidence. Nothing on the pages says who did it. A learner gets the XP once.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";

const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
const post = (page: Page, body: unknown) => page.evaluate((b) => fetch("/api/fab/case", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() })), body);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const CASES = ["in-common", "every-second", "same-place", "since-when", "alibi", "together", "two-at-once", "worst-one"];

test("a visitor makes the chip step by step, and it stays stopped", async ({ page }) => {
  await quiet(page); const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/fab", { waitUntil: "networkidle" }); const slice = (n: number) => page.getByRole("img", { name: new RegExp(`^A slice through a 4-bit processor after step ${n} of 58:`) });
  await expect(slice(58)).toBeVisible(); await page.waitForTimeout(1500); await expect(slice(58)).toBeVisible();      // nothing moves until somebody asks
  await button(page, "Start from a bare wafer").click(); await expect(page.getByText(/^Step [2-9] of 58$/)).toBeVisible(); await button(page, "Stop").click();
  const at = page.getByText(/^Step \d+ of 58$/), was = await at.innerText(); await page.waitForTimeout(2500); expect(await at.innerText()).toBe(was);
  const n = Number(/\d+/.exec(was)![0]); await button(page, "One step on").click(); await expect(slice(n + 1)).toBeVisible(); await button(page, "One step back").click(); await expect(slice(n)).toBeVisible();
  const materials = page.getByRole("list", { name: "Materials in this slice" }); await expect(materials.getByText("Tungsten")).toHaveCount(0);
  await page.getByRole("slider", { name: /^Step/ }).focus(); await page.keyboard.press("End"); await expect(slice(58)).toBeVisible(); await expect(materials.getByText("Tungsten")).toBeVisible();
  const line = page.getByRole("slider", { name: "Where the line is" }), above = page.getByRole("img", { name: /from above, with a line/ }), shot = () => slice(58).locator("canvas").last().evaluate((c) => (c as HTMLCanvasElement).toDataURL()), before = await shot();
  await above.scrollIntoViewIfNeeded(); const b = (await above.boundingBox())!; await above.click({ position: { x: b.width * 0.25, y: b.height * 0.4 } }); await expect(line).not.toHaveValue("7.12"); await expect.poll(shot).not.toBe(before);
  await button(page, "Across").click(); await expect(button(page, "Across")).toHaveAttribute("aria-pressed", "true"); expect(errors).toEqual([]);
});

test("a visitor runs wafers, sees what a speck did, and brings a chip along from the live page", async ({ page }) => {
  test.setTimeout(120_000); await quiet(page); await page.goto("/fab#wafer");
  const wafer = page.getByRole("img", { name: /^A wafer with 256 chips: \d+ work, \d+ are broken and found, \d+ are broken and missed$/ }), said = async () => (await wafer.getAttribute("aria-label"))!;
  await expect(wafer).toBeVisible({ timeout: 30_000 }); const first = await said(), sum = first.match(/\d+/g)!.map(Number); expect(sum[1] + sum[2] + sum[3]).toBe(256); await expect(page.getByText(/The textbook formula says 92\.\d%/)).toBeVisible();
  await button(page, "Run another wafer").click(); await expect.poll(said).not.toBe(first);
  await button(page, "Look at a broken chip").click(); await expect(page.getByRole("heading", { name: "What happened to this one" })).toBeVisible(); await expect(page.getByText(/^A speck of dust, .+ across\.$/)).toBeVisible(); await expect(page.getByText(/while metal [1-4] was being made/).last()).toBeVisible();
  const dust = page.getByRole("slider", { name: /Dust in the air/ }); await dust.focus(); await page.keyboard.press("End"); await expect(page.getByText(/The textbook formula says [1-7]?\d\.\d%/)).toBeVisible();
  await page.goto("/live"); await page.getByRole("link", { name: "Make a wafer of it" }).click(); await expect(page).toHaveURL(/\/fab#wafer$/); await expect(page.getByRole("heading", { name: "The wires of fibonacci" })).toBeVisible({ timeout: 30_000 });
  await button(page, "Use ours instead").click(); await expect(page.getByRole("heading", { name: "The wires of a 4-bit processor" })).toBeVisible({ timeout: 30_000 });
});

test("a case: a wrong guess gives evidence and costs a try, and the page never says who did it", async ({ page }) => {
  await quiet(page); const seen: string[] = []; page.on("response", async (r) => { if (/fab/.test(r.url())) seen.push(await r.text().catch(() => "")); });
  await page.goto("/fab"); await page.getByRole("link", { name: /Two suspects, one alibi/ }).click(); await expect(page.getByRole("heading", { level: 1, name: "Two suspects, one alibi" })).toBeVisible();
  await page.getByRole("button", { name: /Mark every wafer that met Arm 2/ }).first().click(); await expect(page.getByText("Marked: every wafer that met Arm 2.")).toBeVisible();
  const { answer, why } = (await post(page, { id: "alibi", show: true })).body as { answer: string; why: string }, others = (await page.getByRole("radio").evaluateAll((l) => l.map((x) => (x as HTMLInputElement).value))).filter((o) => o !== answer); expect(others.length).toBeGreaterThan(3);
  seen.length = 0; await page.reload({ waitUntil: "networkidle" }); expect(seen.length).toBeGreaterThan(0); for (const s of [...seen, await page.content()]) expect(s.includes(why.slice(0, 60))).toBe(false);
  const guess = async (o: string) => { await page.getByRole("radio", { name: o, exact: true }).check(); await button(page, "That's it").click(); };
  await guess(others[0]); await expect(page.getByText(`Not ${others[0]}.`)).toBeVisible(); await expect(page.getByText("2 of 3 tries left")).toBeVisible(); await page.reload({ waitUntil: "networkidle" }); await expect(page.getByText("2 of 3 tries left")).toBeVisible();
  await guess(answer); await expect(page.getByRole("heading", { name: "Solved" })).toBeVisible(); await expect(page.getByText(why)).toBeVisible();
  await page.goto("/fab"); await expect(page.getByRole("link", { name: /Two suspects, one alibi/ })).toContainText(/solved/i);
  // Out of tries: the answer, for whoever asks.
  await page.goto("/fab/case/in-common", { waitUntil: "networkidle" }); const c = (await post(page, { id: "in-common", show: true })).body as { answer: string; why: string }, wrong = (await page.getByRole("radio").evaluateAll((l) => l.map((x) => (x as HTMLInputElement).value))).filter((o) => o !== c.answer);
  for (const o of wrong.slice(0, 3)) { await guess(o); await expect(page.getByText(`Not ${o}.`)).toBeVisible(); }
  await button(page, "Show me what it was").click(); await expect(page.getByRole("heading", { name: "What it was" })).toBeVisible(); await expect(page.getByText(c.why)).toBeVisible();
  expect(await post(page, { id: "alibi", option: "Somebody" })).toMatchObject({ status: 400 }); expect(await post(page, { id: "nothing", option: answer })).toMatchObject({ status: 404 });
});

test("a phone shows the fab and every case without scrolling sideways", async ({ page }) => {
  await quiet(page); await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/fab", ...CASES.map((c) => `/fab/case/${c}`)]) { await page.goto(path); expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390); }
});

async function register(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage(); await quiet(page);
  await page.goto("/login?next=/fab", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("fab-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1"); await page.getByLabel("Birth year").selectOption("1995");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 90_000 });
  return page;
}
test("a learner gets a case's XP once, and none for asking", async ({ browser }) => {
  test.setTimeout(150_000); const page = await register(browser, `fab_${Date.now().toString(36)}`), { answer } = (await post(page, { id: "since-when", show: true })).body as { answer: string };
  expect(await post(page, { id: "since-when", option: answer })).toMatchObject({ status: 200, body: { right: true, xp: 30 } });
  expect(await post(page, { id: "since-when", option: answer })).toMatchObject({ status: 200, body: { right: true, xp: 0 } });
  await page.context().close();
});
