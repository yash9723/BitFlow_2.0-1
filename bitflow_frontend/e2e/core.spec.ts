/**
 * e2e/core.spec.ts — /core: a guest watches Snake play itself, takes over, switches program and steps through it; a
 * learner swaps in their own branch unit, which is wrong, and the page names the first instruction it got wrong; the
 * part is still there after a reload, and going back to software plays on. (No "networkidle" here: Playwright never
 * counts a page with a running worker as idle.)
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const remote = !!process.env.E2E_BASE_URL && !/127\.0\.0\.1|localhost/.test(process.env.E2E_BASE_URL);
/** The picture on the 32 x 32 screen, as text. */
const picture = (page: Page) => page.evaluate(() => {
  const c = document.querySelector<HTMLCanvasElement>("canvas[role=img]")!, d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  return Array.from({ length: 1024 }, (_, i) => { const p = (((i >> 5) * 20 + 10) * c.width + (i & 31) * 20 + 10) * 4; return d[p] + d[p + 1] * 2 + d[p + 2] * 3; }).join();
});

test("core: a guest plays on the software CPU and looks inside it", async ({ page }) => {
  await page.goto("/core");
  await expect(page.getByRole("heading", { name: "Boot your CPU", level: 1 })).toBeVisible();
  await expect(page.getByText("Playing itself. Arrows take over.")).toBeVisible();
  await expect(page.getByText(/It can run [\d,]+ instructions a second/)).toBeVisible();
  const before = await picture(page);
  await expect.poll(() => picture(page)).not.toBe(before);
  await expect(page.getByRole("link", { name: "Sign in to use your own parts" })).toBeVisible();
  await expect(page.getByRole("button", { name: /ALU/ })).toBeDisabled();

  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("Playing itself. Arrows take over.")).toBeHidden();

  await page.getByRole("button", { name: "Game of Life" }).click();
  await expect(page.getByText(/Generation \d+/)).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const at = page.getByText(/after [\d,]+ instructions/);
  await expect(at).toBeVisible();
  const steps = async () => Number((await at.innerText()).match(/after ([\d,]+)/)![1].replace(/,/g, ""));
  const n = await steps();
  await page.getByRole("button", { name: "Step one instruction" }).click();
  await page.getByRole("button", { name: "Step one instruction" }).click();
  await expect.poll(steps).toBe(n + 2);
  await expect(page.locator("li[aria-current=step]")).toBeVisible();
});

test("core: a learner's own part goes in, and its first wrong answer is named", async ({ page, context }) => {
  test.skip(remote, "needs the e2e database to give a learner a part");
  test.setTimeout(240_000);
  const { token } = JSON.parse(execSync(`npx tsx e2e/core-setup.ts ${Date.now().toString(36)}`, {
    cwd: path.resolve(__dirname, ".."), env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" },
  }).toString().trim().split("\n").pop()!) as { token: string };
  await context.addCookies([{ name: "bitflow_session", value: token, url: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100" }]);
  await page.goto("/core");
  await page.getByRole("button", { name: "Swap in my branch unit" }).click();
  await expect(page.getByRole("heading", { name: "1 of 4 parts are yours" })).toBeVisible({ timeout: 150_000 });   // the tools download first
  await expect(page.getByRole("button", { name: /Branch unit yours, \d+ cells/ })).toHaveAttribute("aria-pressed", "true");
  const said = page.getByText(/Your branch unit says -?\d+ != -?\d+ is (true|false)\. It's (true|false)\./);
  await expect(said).toBeVisible();
  await expect(page.getByText(/First wrong answer at instruction [\d,]+:/)).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "1 of 4 parts are yours" })).toBeVisible();
  await page.getByRole("button", { name: "Back to software" }).click();
  await expect(page.getByRole("heading", { name: "The processor" })).toBeVisible();
  await expect(said).toBeHidden();
  const before = await picture(page);
  await expect.poll(() => picture(page)).not.toBe(before);
});
