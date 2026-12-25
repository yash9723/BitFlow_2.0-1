/** e2e/home.spec.ts — the landing page as a stranger meets it: the line on it can be changed and everything follows, and nothing
 * they're invited to open asks for an account. */
import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => { await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } }); });

/** The big picture, as one number. */
const picture = (page: Page) => page.locator("canvas").first().evaluate((c) => { const d = (c as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, 160, 90).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (Math.imul(h, 31) + d[i] + d[i + 1]) | 0; return h; });
const ready = async (page: Page) => { await page.goto("/"); await expect(page.getByTestId("gates")).toHaveText(/\d+/, { timeout: 30_000 }); };

test("changing the line changes the picture and every section under it", async ({ page }) => {
  await ready(page); await page.getByRole("button", { name: "Pause" }).first().click(); await page.waitForTimeout(150);
  const line = page.locator("#line"), first = await picture(page); await page.waitForTimeout(400); expect(await picture(page), "paused").toBe(first);
  await page.getByRole("button", { name: "x AND y" }).click(); await expect(line).toHaveValue("(x & y) + t"); await expect.poll(() => picture(page)).not.toBe(first);
  const and = await picture(page); await line.fill("(x > y ? x - y : y - x) + t"); await expect.poll(() => picture(page)).not.toBe(and);
  await page.getByRole("button", { name: "See the whole file" }).click(); await expect(page.locator("pre").first()).toContainText("out <= (x > y ? x - y : y - x) + t;");
  // The sections: the wave of the picked pixel, the line's gates, the chip, the board.
  const typed = Number(await page.getByTestId("line-gates").innerText()); expect(typed).toBeGreaterThan(42);
  await page.getByRole("heading", { name: "Every pixel is one tick of the clock" }).scrollIntoViewIfNeeded(); await page.getByRole("group", { name: /Pick a pixel/ }).focus(); await page.keyboard.press("ArrowLeft"); await expect(page.getByText("x 100, y 37")).toBeVisible();
  await expect(page.getByRole("img", { name: /^16 clock ticks from x 100\./ })).toBeVisible();
  await page.getByRole("heading", { name: /logic gates$/ }).scrollIntoViewIfNeeded(); await expect(page.getByRole("img", { name: new RegExp(`^${typed} gates\\. At x 100, y 37`) })).toBeVisible();
  await page.getByRole("heading", { name: "And as a chip" }).scrollIntoViewIfNeeded(); await expect(page.getByText("Nobody has laid your own line out yet")).toBeVisible();
  await page.locator("#line-bar").fill("(x - y) + t"); await expect(line).toHaveValue("(x - y) + t"); await expect(page.getByText("Nobody has laid your own line out yet")).toHaveCount(0); await expect(page.getByRole("img", { name: /^The finished layout of out <= \(x - y\) \+ t/ })).toBeVisible();
});

test("the finished chip draws what the line says", async ({ page }) => {
  await ready(page); await page.getByRole("heading", { name: "And this is it as a chip" }).scrollIntoViewIfNeeded(); await page.getByRole("button", { name: "One clock tick" }).click();
  const at = page.getByText(/^x\s+\d+\s+y\s+\d+\s+out\s+\d+$/); const read = async () => (await at.innerText()).match(/\d+/g)!.map(Number);
  for (let i = 0; i < 4; i++) { await page.getByRole("button", { name: "One clock tick" }).click(); const [x, y, out] = await read(); expect(out, `x ${x} y ${y}`).toBe(x ^ y); }   // t is 0 on this chip
});

test("a wrong line says why, and the last picture keeps going", async ({ page }) => {
  await ready(page); const gates = await page.getByTestId("gates").innerText(); await page.locator("#line").fill("(x ^ z) + t");
  await expect(page.locator("#line-says")).toHaveText("There's no z here. Use x, y and t."); await expect(page.locator("#line")).toHaveAttribute("aria-invalid", "true"); expect(await page.getByTestId("gates").innerText()).toBe(gates);
  const was = await picture(page); await expect.poll(() => picture(page)).not.toBe(was);
});

test("with reduced motion the picture stands still until the line changes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); await ready(page); await expect(page.getByRole("button", { name: "Play" }).first()).toBeVisible();
  const was = await picture(page); await page.waitForTimeout(600); expect(await picture(page)).toBe(was); await page.getByRole("button", { name: "x plus y" }).click(); await expect.poll(() => picture(page)).not.toBe(was);
});

test("the line opens on the Bench, and a draft left there stays", async ({ page }) => {
  const drafts = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /bench/i.test(k)).sort()));
  await page.goto("/lab/bench"); await expect.poll(drafts).toContain("Rings"); const draft = await drafts();
  await page.goto("/"); await page.locator("#line").fill("(x | y) - t"); await page.getByRole("link", { name: "Open it on the Bench without one" }).click();
  await expect(page).toHaveURL(/\/lab\/bench\?line=/); await expect(page.locator(".view-lines")).toContainText(/front.page/, { timeout: 30_000 }); await expect(page.getByRole("button", { name: "Keep a copy on my bench" })).toBeVisible();
  await page.waitForTimeout(900); expect(await drafts()).toBe(draft);
});

test("everything a visitor is invited to open is open", async ({ page, request }) => {
  await page.goto("/");
  const links = await page.locator("main > nav a, main section a").evaluateAll((all) => [...new Set(all.map((a) => a.getAttribute("href")!))].filter((h) => h.startsWith("/") && !h.startsWith("/login")));
  for (const need of ["/chip", "/chip/how", "/sumo", "/core", "/wave", "/lab", "/learn", "/problems", "/academy", "/studio"]) expect(links).toContain(need);
  expect(links.some((h) => h.startsWith("/lab/bench?line="))).toBe(true);
  for (const href of links) { const r = await request.get(href); expect(r.status(), href).toBe(200); expect(new URL(r.url()).pathname, href).not.toBe("/login"); }
});

test("a visitor reads a problem as text and tables, with no formatting marks", async ({ page }) => {
  await page.goto("/problems/the-first-wire"); await expect(page.getByRole("heading", { name: "The First Wire" })).toHaveCount(1);
  await expect(page.getByRole("cell", { name: "Input signal" })).toBeVisible(); expect(await page.locator("main").innerText()).not.toMatch(/\*\*|`|\|---/);
});
