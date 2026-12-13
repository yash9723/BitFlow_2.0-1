/**
 * e2e/theme.spec.ts — the site theme and the dashboard layout (lib/prefs.ts siteTheme, siteAccent, dash). Picked in
 * the account menu, the theme is on <html> before the page hydrates after a reload (the inline script in
 * app/layout.tsx), and the layout editor's order and hidden sections survive a reload. Signing out goes back to dark.
 */
import { expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);

async function register(page: Page, username: string) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/dashboard", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("theme-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("1995");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/profile") || url.pathname.startsWith("/dashboard"), { timeout: 90_000 });
}

const htmlTheme = (page: Page) => page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.accent]);
const sectionTitles = async (page: Page) => (await page.locator("main h2").allTextContents()).map((t) => t.replace(/^>\s*/, "").trim());

test("site theme from the account menu, and a dashboard layout, survive a reload", async ({ page }) => {
  test.setTimeout(240_000);
  await register(page, `thm_${stamp}`);
  await page.goto("/dashboard", { waitUntil: "networkidle" });
  expect(await htmlTheme(page)).toEqual(["dark", "phosphor"]);

  // Theme and accent from the account menu apply at once.
  await page.locator('button[aria-haspopup="menu"]').click();
  await page.getByRole("menuitemradio", { name: "Light", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Cyan" }).click();
  await expect.poll(() => htmlTheme(page)).toEqual(["light", "cyan"]);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1_000);   // prefs are saved half a second after the last change

  // After a reload the theme is set by the inline script, before React runs.
  await page.reload({ waitUntil: "commit" });
  await page.waitForFunction(() => !!document.documentElement.dataset.theme);
  expect(await htmlTheme(page)).toEqual(["light", "cyan"]);

  // Layout: hide Design Studio, move Following to the top.
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Edit layout", exact: true }).click();
  await page.getByRole("checkbox", { name: "Design Studio" }).uncheck();
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Move Following up" }).click();   // past This week, Workspaces, Studio, Activity, Today
  await expect(page.getByRole("button", { name: "Move Following up" })).toBeDisabled();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.waitForTimeout(1_000);
  await page.reload({ waitUntil: "networkidle" });
  await expect.poll(() => sectionTitles(page)).toContain("Today");
  const titles = await sectionTitles(page);
  expect(titles).not.toContain("Design Studio");
  expect(titles.indexOf("Following")).toBeGreaterThanOrEqual(0);
  expect(titles.indexOf("Following")).toBeLessThan(titles.indexOf("Today"));

  // The prefs are the account's, not only this browser's.
  const saved = await page.evaluate(() => fetch("/api/prefs").then((r) => r.json()));
  expect(saved.siteTheme).toBe("light");
  expect(saved.dash.split(",")[0]).toBe("following");
  expect(saved.dash).toContain("-studio");

  // A named theme sets data-skin on top of its tone.
  await page.locator('button[aria-haspopup="menu"]').click();
  await page.getByRole("menuitemradio", { name: "Blueprint", exact: true }).click();
  await expect.poll(() => page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.skin])).toEqual(["dark", "blueprint"]);

  // Signing out leaves the next person on this browser the default look.
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForTimeout(1_000);
  await page.goto("/problems", { waitUntil: "networkidle" });
  expect(await htmlTheme(page)).toEqual(["dark", "phosphor"]);
  expect(await page.evaluate(() => document.documentElement.dataset.skin)).toBeUndefined();
});
