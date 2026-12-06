/**
 * e2e/debug.spec.ts — the time-travel debugger (components/debug/TimeTravel.tsx) on a problem page:
 * a counter that adds 2 instead of 1 fails its testbench; the debugger lands on the first failure,
 * and asking why `count` has its value points at the wrong line and the value it read.
 */
import { expect, test, type Page } from "@playwright/test";

const username = `dbg_${Date.now().toString(36)}`;
const password = "debugger-test-pass-1";

const BUGGY = "`timescale 1ns / 1ps\nmodule counter (\n    input  wire        clk,\n    input  wire        rst,\n    input  wire        en,\n    output reg  [3:0]  count\n);\n  always @(posedge clk) begin\n    if (rst) count <= 0;\n    else if (en) count <= count + 2;\n  end\nendmodule\n";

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

test("the debugger finds the first failure and the line behind it", async ({ page }) => {
  test.setTimeout(240_000);
  await register(page);
  await page.goto("/problems/4-bit-counter");
  const editor = page.locator(".monaco-editor").first();
  await editor.waitFor({ timeout: 90_000 });
  await editor.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(BUGGY);

  await page.getByRole("button", { name: /^Run/ }).first().click();
  await page.getByRole("tab", { name: "Debugger" }).click({ timeout: 90_000 });
  await page.getByRole("button", { name: "Start debugging" }).click();

  const panel = page.getByLabel("Time-travel debugger");
  await expect(panel).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole("button", { name: /^First failure \(\d+\)$/ })).toBeEnabled();
  await expect(panel.getByRole("status")).toContainText("FAIL");   // it opens on the first failing cycle

  await panel.getByRole("button", { name: /^Why is count / }).click();
  const card = panel.locator("div.rounded-lg").first();
  await expect(card).toContainText("A register");
  await expect(card).toContainText("count <= count + 2");            // the wrong line
  await expect(card.getByRole("button", { name: /^Why was count / })).toBeVisible();   // and the value it read, to follow back

  // Stepping moves one cycle at a time.
  const where = panel.locator("span.tabular-nums").first();
  const before = await where.textContent();
  await panel.getByRole("button", { name: "Previous cycle" }).click();
  await expect(where).not.toHaveText(before ?? "");
  await page.screenshot({ path: "test-results/debugger.png" });
});
