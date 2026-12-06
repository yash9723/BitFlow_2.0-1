/**
 * e2e/search.spec.ts — community search (lib/search-server.ts): a public adult is found by part of their bio on
 * /search, in Ctrl+K and through the hover card; a private profile and an under-18 never are.
 * API calls go through the page's fetch (the session cookie is Secure on CI's http production build).
 */
import { expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);

async function register(page: Page, username: string, birthYear: string) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/profile", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("search-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption(birthYear);
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/profile") || url.pathname.startsWith("/dashboard"), { timeout: 90_000 });
}

async function api(page: Page, method: string, url: string, body?: unknown) {
  return page.evaluate(async ([m, u, b]) => {
    const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [method, url, body] as const);
}

test("people search finds a public adult by their bio, never a private profile or an under-18", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const adult = `srch_${stamp}`;
  const token = `qz${stamp}`;                       // a word only these bios contain
  await register(page, adult, "1995");
  expect((await api(page, "PATCH", "/api/profile", { bio: `Builds ${token} pipelines.` })).status).toBe(200);

  // Private: not found yet.
  let r = await api(page, "GET", `/api/search?q=${token}`);
  expect(r.status).toBe(200);
  expect(r.body.items.map((u: { username: string }) => u.username)).not.toContain(adult);

  expect((await api(page, "PATCH", "/api/profile", { publicProfile: true })).status).toBe(200);
  r = await api(page, "GET", `/api/search?q=${token.toUpperCase()}`);   // case doesn't matter
  expect(r.body.items.map((u: { username: string }) => u.username)).toContain(adult);

  // An under-18 with the same word in their bio: can't go public, and is never returned.
  const kidCtx = await browser.newContext();
  const kid = await kidCtx.newPage();
  await register(kid, `kid_${stamp}`, String(new Date().getUTCFullYear() - 13));
  await api(kid, "PATCH", "/api/profile", { bio: `Also ${token}.` });
  expect((await api(kid, "PATCH", "/api/profile", { publicProfile: true })).status).toBeGreaterThanOrEqual(400);
  await kidCtx.close();
  r = await api(page, "GET", `/api/search?q=${token}`);
  expect(r.body.items.map((u: { username: string }) => u.username)).toEqual([adult]);
  expect((await api(page, "GET", `/api/u/kid_${stamp}/card`)).status).toBe(404);

  // The search page lists them; hovering the name shows the card.
  await page.goto(`/search?q=${token}`);
  const name = page.getByRole("main").getByRole("link", { name: adult, exact: true });
  await expect(name).toBeVisible();
  await name.hover();
  await expect(page.getByRole("tooltip")).toContainText(`Builds ${token} pipelines.`);

  // Ctrl+K: people come from the server once typing pauses.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: "Search" }).fill(token);
  await expect(page.getByRole("option").filter({ hasText: adult })).toBeVisible();
});
