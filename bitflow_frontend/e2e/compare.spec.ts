/** e2e/compare.spec.ts — /compare for a visitor: every fact about another site links to that site, our own column is live, and it fits a phone. The facts themselves: scripts/compare.check.ts. */
import { expect, test } from "@playwright/test";

test("the comparison links every fact to where it came from, and says where others are ahead", async ({ page, request }) => {
  await page.goto("/compare"); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which Verilog site is right for you?");
  const table = page.getByRole("table"), names = await table.getByRole("columnheader").allInnerTexts(); expect(names).toEqual(["BitFlow", "HDLBits", "Codiode", "QuickSilicon", "HDL2Chips", "EDA Playground"]);
  const cells = await table.locator("tbody tr").evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll("td")].map((c) => c.querySelector("a")?.getAttribute("href") ?? null))); expect(cells).toHaveLength(6);
  for (const row of cells) { expect(row).toHaveLength(6); expect(row[0]).toMatch(/^\//); for (const from of row.slice(1)) expect(from).toMatch(/^https:\/\//); }
  for (const path of new Set(cells.map((r) => r[0]!))) expect((await request.get(path)).status(), path).toBe(200);
  await expect(table.getByRole("row", { name: /^Problems/ }).getByRole("cell").first()).toHaveText(/^\d+$/);
  await expect(page.getByRole("heading", { name: "Where the others are ahead of us" })).toBeVisible(); await expect(page.getByRole("link", { name: "ChipDev has shut down." })).toHaveAttribute("href", "https://chipdev.io/");
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/compare</loc>");
});

test("on a phone only the table scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 }); await page.goto("/compare");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375); const box = page.getByRole("region", { name: "Comparison table" }); await box.focus(); await expect(box).toBeFocused(); expect(await box.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
});
