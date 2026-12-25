/**
 * e2e/sandbox.spec.ts — /sandbox for someone without an account (components/sandbox/SandboxWindow.tsx): it says what the Sandbox does, it can be
 * found by search engines, using it still needs an account, and signing up lands in the editor.
 */
import { expect, test } from "@playwright/test";

test.beforeEach(({ page }) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } }));

test("a visitor sees what the Sandbox does, not the Sandbox", async ({ page, request }) => {
  await page.goto("/sandbox");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("An online Verilog simulator that goes all the way to a chip");
  await expect(page).toHaveURL(/\/sandbox$/);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Run simulation" })).toHaveCount(0);
  for (const a of await page.getByRole("link", { name: /Create a free account|sign in/ }).all()) expect(await a.getAttribute("href")).toContain("next=%2Fsandbox");
  // Every picture is there, and every "how" link lands on its task.
  for (const src of await page.locator("main img").evaluateAll((all) => all.map((i) => (i as HTMLImageElement).src))) expect((await request.get(src)).status(), src).toBe(200);
  const tasks = await page.locator('main a[href^="/guide/sandbox#"]').evaluateAll((all) => all.map((a) => a.getAttribute("href")!.split("#")[1]));
  expect(tasks.length).toBeGreaterThan(10);
  await page.goto("/guide/sandbox");
  for (const id of tasks) await expect(page.locator(`[id="${id}"]`), id).toHaveCount(1);
});

test("a pairing invite or a guide's tour asks for the account, and keeps where it was going; a post's link gets the page", async ({ page }) => {
  await page.goto("/sandbox?pair=abc.def");
  await expect(page).toHaveURL(/\/login\?next=%2Fsandbox%3Fpair%3Dabc\.def$/);
  await page.goto("/sandbox?guide=sandbox.first-simulation");
  await expect(page).toHaveURL(/\/login\?next=%2Fsandbox%3Fguide%3Dsandbox\.first-simulation$/);
  await page.goto("/sandbox?utm_source=linkedin");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("online Verilog simulator");
  await page.waitForTimeout(1_000);
  await expect(page).toHaveURL(/\/sandbox\?utm_source=linkedin$/);
});

test("running a design still needs an account", async ({ request }) => {
  for (const path of ["/api/simulate", "/api/synthesize", "/api/formal", "/api/asic", "/api/layout"]) {
    const res = await request.post(path, { data: { verilog: "module a; endmodule", top: "a" } });
    expect([401, 403], `${path} answered ${res.status()}`).toContain(res.status());
  }
});

test("signing up from the page leads to the editor, not back to this page", async ({ page }) => {
  await page.goto("/sandbox");
  await page.getByRole("link", { name: "Create a free account" }).first().click();
  await expect(page).toHaveURL(/\/login\?mode=register&next=%2Fsandbox$/);
  const name = `sbx_${Date.now().toString(36)}`;
  await page.getByPlaceholder("e.g. system_operator").fill(name);
  await page.getByLabel("Email", { exact: true }).fill(`${name}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("sandbox-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("2000");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/sandbox$/, { timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Run simulation" })).toBeVisible({ timeout: 30_000 });
});
