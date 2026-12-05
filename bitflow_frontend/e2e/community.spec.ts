/**
 * e2e/community.spec.ts — profiles (lib/identity.ts, lib/avatar.ts): draw and save a pixel avatar, write a bio and
 * a link, and see them on the public page /u/<username> and in the header; bad links are refused.
 * API calls go through the page's fetch (the session cookie is Secure on CI's http production build).
 */
import { expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);

async function register(page: Page, username: string) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/profile", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByPlaceholder("••••••••").first().fill("community-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("2000");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/profile"), { timeout: 90_000 });
}

async function api(page: Page, method: string, url: string, body?: unknown) {
  return page.evaluate(async ([m, u, b]) => {
    const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [method, url, body] as const);
}

test("a learner draws an avatar, writes a bio and a link, and the public profile shows them", async ({ page }) => {
  test.setTimeout(180_000);
  const name = `prof_${stamp}`;
  await register(page, name);

  await page.goto("/profile#settings");
  await page.getByRole("tab", { name: "settings" }).click();
  // Paint: clear, then three pixels with ink 1 (mirrored), and save.
  await page.getByRole("button", { name: "Clear" }).click();
  for (const p of ["Pixel 3,3", "Pixel 4,4", "Pixel 5,5"]) await page.getByRole("button", { name: p, exact: true }).click();
  await page.getByRole("button", { name: "Save avatar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" }).first()).toBeVisible();
  const me = (await api(page, "GET", "/api/auth/me")).body.user;
  expect(me.avatar).toMatch(/^a1\.[0-9a-f]{24}\.[A-Za-z0-9_-]{48}$/);

  await page.getByPlaceholder("RTL designer, learning timing closure.").fill("Pipelines and FIFOs.");
  await page.getByLabel("Link 1").fill("https://github.com/example-user");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/profile") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Save profile" }).click();
  expect((await saved).status()).toBe(200);

  // Refused: a non-https link, a script URL, pinning work that isn't yours.
  expect((await api(page, "PATCH", "/api/profile", { links: ["javascript:alert(1)"] })).status).toBe(400);
  expect((await api(page, "PATCH", "/api/profile", { links: ["http://example.com"] })).status).toBe(400);
  expect((await api(page, "PATCH", "/api/profile", { pinned: ["ip:not-mine-xyz"] })).status).toBe(400);

  // Private until switched on; then the page shows the bio, the link (nofollow) and the avatar.
  expect((await page.goto(`/u/${name}`))?.status()).toBe(200);
  await expect(page.getByText("Your profile is private")).toBeVisible();
  expect((await api(page, "PATCH", "/api/profile", { publicProfile: true })).status).toBe(200);
  await page.goto(`/u/${name}`);
  await expect(page.getByText("Pipelines and FIFOs.")).toBeVisible();
  const link = page.getByRole("link", { name: "github.com/example-user" });
  await expect(link).toHaveAttribute("rel", /nofollow/);
  await expect(page.getByRole("img", { name: `${name}'s avatar` })).toBeVisible();

  // Back to the default drawing.
  expect((await api(page, "PATCH", "/api/profile", { avatar: null })).status).toBe(200);
  expect((await api(page, "GET", "/api/auth/me")).body.user.avatar).toBeNull();
});
