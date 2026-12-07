/**
 * e2e/settings.spec.ts — /settings (components/settings): old /profile#… links land on the right section, the
 * sidebar marks where you are, "Find a setting" jumps to a setting, the profile form holds unsaved changes behind a
 * save bar (Discard restores, Save survives a reload), and "View as visitor" on /profile hides the owner's prompts.
 */
import { expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);

async function register(page: Page, username: string) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/dashboard", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("settings-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("1995");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/profile") || url.pathname.startsWith("/dashboard"), { timeout: 90_000 });
}

test("settings: old links, sections, find a setting, unsaved changes, view as visitor", async ({ page }) => {
  test.setTimeout(240_000);
  await register(page, `set_${stamp}`);
  const nav = page.getByRole("navigation", { name: "Settings sections" });

  // An old link from an email or the dashboard lands on its new section.
  await page.goto("/profile#security", { waitUntil: "networkidle" });
  await page.waitForURL((u) => u.pathname === "/settings/account");
  await expect(nav.getByRole("link", { name: /Account and security/ })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: /Appearance/ }).click();
  await page.waitForURL((u) => u.pathname === "/settings/appearance");
  await expect(page.getByRole("radiogroup", { name: "Site theme" })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Appearance/ })).toHaveAttribute("aria-current", "page");

  // Find a setting: Enter goes to the first match.
  await page.getByRole("combobox", { name: "Find a setting" }).fill("password");
  await page.keyboard.press("Enter");
  await page.waitForURL((u) => u.pathname === "/settings/account" && u.hash === "#password");
  await expect(page.getByLabel("Current password")).toBeVisible();

  // Unsaved changes: the save bar appears; Discard restores; Save survives a reload.
  await page.goto("/settings/profile", { waitUntil: "networkidle" });
  const bio = page.getByLabel("Bio");
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await bio.fill("A draft");
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "Discard" }).click();
  await expect(bio).toHaveValue("");
  await expect(bar).toHaveCount(0);
  await bio.fill("Kept: async FIFOs.");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/profile") && r.request().method() === "PATCH");
  await bar.getByRole("button", { name: "Save profile" }).click();
  expect((await saved).status()).toBe(200);
  await expect(bar).toHaveCount(0);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByLabel("Bio")).toHaveValue("Kept: async FIFOs.");

  // View as visitor hides what only the owner sees.
  await page.goto("/profile", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: `set_${stamp}` })).toBeVisible();
  await expect(page.locator("[data-owner-prompt]").first()).toBeVisible();
  await page.getByRole("button", { name: "View as visitor" }).click();
  await expect(page.locator("[data-owner-prompt]")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to your view" }).click();
  await expect(page.locator("[data-owner-prompt]").first()).toBeVisible();
});
