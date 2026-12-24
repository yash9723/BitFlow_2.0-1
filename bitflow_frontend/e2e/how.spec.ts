/** e2e/how.spec.ts — /chip/how: a visitor breaks cells and is told the truth about each, by the same comparison that guards the chip. */
import { expect, test } from "@playwright/test";

test("a broken cell is noticed, and the clock's own cells are explained", async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/chip"); await page.getByRole("link", { name: "How it works" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /nine lines of Verilog/ })).toBeVisible();
  await expect(page.locator("pre").first()).toContainText("out <= out + in + 1;"); expect((await page.locator("pre").first().innerText()).trim().split("\n").length).toBe(9);
  await expect(page.getByText("4,058")).toBeVisible();
  const verdict = page.getByTestId("verdict"), random = page.getByRole("button", { name: "Break one at random" });
  await random.scrollIntoViewIfNeeded(); await expect(verdict).toHaveText("Nothing is broken yet.");
  // Every fault in this tile is noticed (scripts/chip-faults.check.ts), so every pick has to say when, and what the output was.
  for (let i = 0; i < 6; i++) { await random.click(); await expect(verdict).toHaveText(/^Noticed in cycle [\d,]+\. The output should be [01]{8} and is [01]{8}\.$/); const [a, b] = (await verdict.innerText()).match(/[01]{8}/g)!; expect(a).not.toBe(b); }
  // A click on the drawing breaks what's under it: the middle of the tile is the clock tree's first buffer.
  const box = (await page.getByRole("img", { name: /finished layout of the counter/ }).boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.449, box.y + box.height * 0.49);
  await expect(verdict).toHaveText(/belongs to the clock/);
});
