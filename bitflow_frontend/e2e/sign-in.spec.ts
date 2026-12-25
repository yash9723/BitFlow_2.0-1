/**
 * e2e/sign-in.spec.ts — a page such as a problem is one thing to a visitor and another to a learner, and the app keeps pages in memory while
 * you move around: someone who has just signed up must not be shown the visitor's page again. Signing out brings it back.
 */
import { expect, test } from "@playwright/test";

test("signing up from a problem opens its editor, and signing out closes it", async ({ page }) => {
  test.slow();
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  const join = page.locator('a[href*="mode=register"]').first(), editor = page.locator(".monaco-editor").first(), name = `signin_${Date.now().toString(36)}`;
  await page.goto("/problems/the-first-wire");
  await expect(editor).toHaveCount(0);
  await join.click();
  await page.getByPlaceholder("e.g. system_operator").fill(name);
  await page.getByLabel("Email", { exact: true }).fill(`${name}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("sign-in-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("2000");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/problems\/the-first-wire$/, { timeout: 60_000 });
  await expect(editor).toBeVisible({ timeout: 60_000 });
  await expect(join).toHaveCount(0);

  await page.goto("/guide");
  await page.getByRole("button", { name }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/problems/the-first-wire");
  await expect(join).toBeVisible();
  await expect(editor).toHaveCount(0);
});
