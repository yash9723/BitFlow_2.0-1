/** e2e/home.spec.ts — the landing page as a stranger meets it: the chip on it really runs, and nothing they're invited to open asks for an account. */
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => { await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } }); });

test("the chip beside the code runs, and answers its inputs", async ({ page }) => {
  await page.goto("/");
  const step = page.getByRole("button", { name: "One clock cycle" }), out = page.getByTestId("tile-out");
  await expect(step).toBeVisible({ timeout: 30_000 });
  await step.click();                                          // stops it, and steps once
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeVisible();
  const add = async (by: number) => { const was = Number(await out.textContent()); await step.click(); await expect(out).toHaveText(String((was + by) & 255)); };
  await add(1);
  await page.getByRole("switch", { name: "in[3]" }).click();
  await add(9); await add(9);
  await page.getByRole("button", { name: "Fibonacci" }).click();
  await expect(page.getByText(/wire \[16:0\] next|next = a \+ b/).first()).toBeVisible();
  await step.click();
  const seen: number[] = []; for (let i = 0; i < 6; i++) { seen.push(Number(await out.textContent())); await step.click(); }
  // Each number is the sum of the two before it, in the lower eight bits, unless it has just started again.
  expect(seen.slice(2).filter((v, i) => v === ((seen[i] + seen[i + 1]) & 255)).length).toBeGreaterThanOrEqual(2);
});

test("everything a visitor is invited to open is open", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Write some Verilog without one" })).toBeVisible();
  const links = await page.locator("main > nav a, main section a").evaluateAll((all) => [...new Set(all.map((a) => a.getAttribute("href")!))].filter((h) => h.startsWith("/") && !h.startsWith("/login")));
  for (const need of ["/chip", "/sumo", "/core", "/wave", "/lab/bench", "/learn", "/problems"]) expect(links).toContain(need);
  for (const href of links) { const r = await request.get(href); expect(r.status(), href).toBe(200); expect(new URL(r.url()).pathname, href).not.toBe("/login"); }
});

test("a visitor reads a problem as text and tables, with no formatting marks", async ({ page }) => {
  await page.goto("/problems/the-first-wire"); await expect(page.getByRole("heading", { name: "The First Wire" })).toHaveCount(1);
  await expect(page.getByRole("cell", { name: "Input signal" })).toBeVisible(); expect(await page.locator("main").innerText()).not.toMatch(/\*\*|`|\|---/);
});
