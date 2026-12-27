/**
 * e2e/analog.spec.ts — /analog: a visitor pulls a transistor into shape with the mouse and the keyboard, the curve follows, and the goals say when it's right; the drawing and the sliders do the
 * same without the 3D picture. A learner's wrong sizes are refused by our server, the right ones earn XP once, and what isn't a size is turned away.
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const remote = !!process.env.E2E_BASE_URL && !/127\.0\.0\.1|localhost/.test(process.env.E2E_BASE_URL), base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100", GOOD = { w: 3.38, l: 3.47 };
const learner = () => (JSON.parse(execSync(`npx tsx e2e/firmware-setup.ts ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, { cwd: path.resolve(__dirname, ".."), env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" } }).toString().trim().split("\n").pop()!) as { token: string }).token;
const quiet = (page: Page, kept?: [string, object]) => page.addInitScript((k) => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); if (k) localStorage.setItem(`bf-analog-${k[0]}`, JSON.stringify(k[1])); } catch { /* none */ } }, kept), button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }), curve = (page: Page) => page.getByRole("img", { name: /copied current/ }), LONG = { timeout: 40_000 };
const errorOf = async (page: Page) => Number(/error of the copy ([\d.]+)/.exec((await curve(page).getAttribute("aria-label"))!)![1]);

test("analog: a visitor pulls a transistor into shape, and the curve follows", async ({ page }) => {
  test.setTimeout(120_000); await quiet(page); const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message)); await page.goto("/analog"); await expect(curve(page)).toHaveAttribute("aria-label", /Worst error of the copy 75\.7 %, Silicon 0\.6 µm²/, LONG);
  const long = page.getByRole("slider", { name: "Length of M1 and M2" }).first(), wide = page.getByRole("slider", { name: "Width of M1 and M2" }).first(); await expect(long).toHaveAttribute("aria-valuenow", "0.15"); await expect(long).toHaveCSS("opacity", "1", LONG);
  await long.focus(); for (let i = 0; i < 14; i++) await page.keyboard.press("PageUp"); await expect.poll(() => errorOf(page)).toBeLessThan(30); const before = Number(await wide.getAttribute("aria-valuenow")); await page.waitForTimeout(900);
  // the mouse: along the line that shows the width, away from us
  const b = (await wide.boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 - 60, b.y + b.height / 2 - 60, { steps: 8 }); await page.mouse.up(); const after = Number(await wide.getAttribute("aria-valuenow")); expect(Math.abs(Math.log2(after / before))).toBeGreaterThan(0.4);
  await button(page, "Transistor M1").first().click(); await expect(page.getByRole("heading", { name: "What M1 is doing" })).toBeVisible(); await expect(page.getByText(/^(It holds its current|It's squeezed)/)).toBeVisible(); await button(page, "Cut M1 open").click(); await expect(button(page, "Cut M1 open")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Start over").click(); await expect.poll(() => errorOf(page)).toBeGreaterThan(75); await expect(button(page, "Check my answer")).toHaveCount(0); expect(errors).toEqual([]);
});

test("analog: every circuit shows what it does, and says when its goals are met", async ({ page }) => {
  test.setTimeout(120_000); await quiet(page, ["mirror", GOOD]); await page.goto("/analog/mirror"); await expect(page.getByText("Every goal is met.")).toBeVisible(LONG); await expect(page.getByText(/^23\.5 µm² of transistors$/)).toBeVisible();
  await page.goto("/analog/clock"); await expect(page.getByRole("img", { name: /Clock 1051 MHz, Power 118 µW, High for 48\.4 %/ })).toBeVisible(LONG); await page.goto("/analog/amplifier"); await expect(page.getByRole("img", { name: /Gain 17\.4 dB, Amplifies up to 12\.7 MHz/ })).toBeVisible(LONG); await page.locator('label:has-text("Length of M1 and M2") input').fill("600"); await expect(page.getByRole("img", { name: /Gain 17\.4 dB/ })).toHaveCount(0); await page.locator('label:has-text("Length of M3 and M4") input').fill("600"); await expect(page.getByRole("img", { name: /Gain [34]\d\.\d dB/ })).toBeVisible(); expect((await page.request.get("/analog/NOTICE.txt")).status()).toBe(200);
});

test("analog: our server works an answer out again, and pays once", async ({ page, context }) => {
  test.skip(remote, "needs the e2e database for a learner"); test.setTimeout(120_000); await quiet(page); await context.addCookies([{ name: "bitflow_session", value: learner(), url: base }]); await page.goto("/analog/mirror"); await expect(curve(page)).toBeVisible(LONG); await button(page, "Check my answer").click(); await expect(page.getByText("Not yet")).toBeVisible(LONG); await expect(page.getByText("Worst error of the copy: 75.7 %, and it should be below 4.")).toBeVisible();
  const call = (body: unknown) => page.evaluate((b) => fetch("/api/analog/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() })), body); for (const [b, status] of [[{ id: "mirror", sizes: { w: 1 } }, 400], [{ id: "mirror", sizes: { w: "1", l: 2 } }, 400], [{ id: "nothing", sizes: GOOD }, 404], [null, 404]] as const) expect(await call(b)).toMatchObject({ status });
  await page.evaluate((k) => localStorage.setItem("bf-analog-mirror", JSON.stringify(k)), GOOD); await page.reload(); await expect(page.getByText(/^23\.5 µm² of transistors$/)).toBeVisible(LONG); await button(page, "Check my answer").click(); await expect(page.getByText("+25 XP")).toBeVisible(LONG); expect(await call({ id: "mirror", sizes: GOOD })).toMatchObject({ status: 200, body: { right: true, xp: 0 } }); await page.goto("/analog"); await expect(page.getByRole("link", { name: /Copy a current/ })).toContainText("Solved");
});

test("analog: a phone shows it all without scrolling sideways, and strangers can't have answers checked", async ({ page, request }) => {
  await quiet(page); await page.setViewportSize({ width: 390, height: 844 }); for (const p of ["/analog", "/analog/clock", "/analog/amplifier"]) { await page.goto(p); await expect(page.getByText(/of transistors$/)).toBeVisible(LONG); expect(await page.evaluate(() => document.documentElement.scrollWidth), p).toBeLessThanOrEqual(390); } expect((await request.post(`${base}/api/analog/check`, { data: { id: "mirror", sizes: GOOD } })).status()).toBe(401);
});
