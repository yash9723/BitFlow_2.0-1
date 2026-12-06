/**
 * e2e/cdc.spec.ts — the sandbox's clock-domain-crossing check (components/CdcPanel.tsx): Yosys runs in
 * the browser, one crossing is used unsynchronised and one goes through two flip-flops, and the panel
 * says so and links to the lines.
 */
import { expect, test, type Page } from "@playwright/test";

const username = `cdc_${Date.now().toString(36)}`;
const password = "cdc-check-test-pass-1";

const DESIGN = `module top(input clk_a, input clk_b, input d, output reg y, output q);
  reg a; always @(posedge clk_a) a <= d;
  always @(posedge clk_b) y <= a;
  reg s1, s2;
  always @(posedge clk_b) begin
    s1 <= a;
    s2 <= s1;
  end
  assign q = s2;
endmodule
`;

async function register(page: Page) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/learn", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill(password);
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("2000");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => /^\/(learn|dashboard)/.test(url.pathname), { timeout: 90_000 });
}

test("the CDC check finds the unsynchronised crossing and passes the synchroniser", async ({ page }) => {
  test.setTimeout(300_000);
  await register(page);
  await page.goto("/sandbox");
  const editor = page.locator(".monaco-editor").first();
  await editor.waitFor({ timeout: 90_000 });
  await editor.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(DESIGN);

  await page.getByRole("button", { name: "CDC", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Clock-domain crossings" });
  await expect(panel.getByRole("status")).toHaveText("1 error, 0 warnings, 1 synchronised correctly.", { timeout: 180_000 });   // first run downloads Yosys
  await expect(panel).toContainText("clk_a · 1 flip-flop");
  await expect(panel).toContainText("clk_b · 3 flip-flops");
  const bad = panel.getByRole("listitem").filter({ hasText: "Unsynchronised" });
  await expect(bad).toContainText("a (clk_a) → y (clk_b)");
  await expect(bad.getByRole("button", { name: "design.v:3" })).toBeVisible();
  await expect(panel.getByRole("listitem").filter({ hasText: "Synchronised" }).filter({ hasText: "a (clk_a) → s1 (clk_b)" })).toBeVisible();
  await page.screenshot({ path: "test-results/cdc.png" });
});
