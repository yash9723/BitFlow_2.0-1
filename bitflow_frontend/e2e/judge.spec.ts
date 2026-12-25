/**
 * e2e/judge.spec.ts — a submission that isn't accepted says why on its receipt (lib/grade-message.ts). Most problems have one hidden test
 * bench and no list of tests, so without this the learner has nothing to go on. Needs the simulator.
 */
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const root = join(__dirname, ".."), base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";
const COUNTER = (body: string) => `module counter (input wire clk, input wire rst, input wire en, output reg [3:0] count);\n${body}\nendmodule\n`;
async function submit(page: Page, code: string) {
  await page.evaluate((text) => { const e = (window as any).monaco.editor.getEditors()[0]; e.executeEdits("e2e", [{ range: e.getModel().getFullModelRange(), text }]); }, code);
  await Promise.all([page.waitForResponse((r) => r.url().endsWith("/submit"), { timeout: 60_000 }), page.getByRole("button", { name: /^submit/i }).first().click()]);
}

test("a typing mistake gives its line, and a wrong answer the checks it failed", async ({ page, context }) => {
  test.slow();
  const { token } = JSON.parse(execFileSync("npx", ["tsx", "e2e/layout-setup.ts", "j" + Date.now().toString(36)], { cwd: root, encoding: "utf8", shell: true, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./dev.db" } }));
  await context.addCookies([{ name: "bitflow_session", value: token, url: base }]);
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/problems/4-bit-counter");
  await page.waitForFunction(() => (window as any).monaco?.editor.getEditors().length > 1, undefined, { timeout: 60_000 });
  const receipt = page.getByRole("status").filter({ hasText: "BITFLOW JUDGE" });

  await submit(page, COUNTER("  always @(posedge clk) count <= count + 1"));
  await expect(receipt).toContainText("DOESN'T COMPILE");
  await expect(receipt).toContainText("design.v:3: syntax error");
  await expect(page.getByText("Doesn't compile", { exact: true })).toBeVisible();

  await submit(page, COUNTER("  always @(posedge clk) if (rst) count <= 0; else count <= count + 1;"));
  await expect(receipt).toContainText("WRONG ANSWER");
  await expect(receipt).toContainText(/FAIL hold\d*: exp \d+ got \d+/);
  await expect(receipt).not.toContainText("/tmp/");
});
