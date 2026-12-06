/**
 * e2e/regression.spec.ts — regression suites (components/TestsPanel.tsx, app/api/projects/[id]/tests/**):
 * a project with an AND gate gets two tests, one that holds and one that expects OR, "Run all" runs
 * both in the browser and the table shows one pass and one fail. Another user can't see the suite.
 */
import { expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const DESIGN = "module g(input a, input b, output y);\n  assign y = a & b;\nendmodule\n";
const tb = (want: string) => `module tb;
  reg a, b; wire y; integer e = 0;
  g dut(.a(a), .b(b), .y(y));
  initial begin
    $dumpfile("w.vcd"); $dumpvars(0, tb);
    a = 1; b = 0; #1; if (y !== ${want}) begin e = e + 1; $display("FAIL: y=%b", y); end
    if (e == 0) $display("ALL TESTS PASSED");
    $finish;
  end
endmodule
`;

async function register(page: Page, username: string) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/learn", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("regression-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("2000");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => /^\/(learn|dashboard)/.test(url.pathname), { timeout: 90_000 });
}

// API calls go through the page's fetch: CI serves a production build over http, where the session
// cookie is Secure, and page.request (Node) won't send a Secure cookie to http://127.0.0.1.
async function api(page: Page, method: string, url: string, body?: unknown) {
  return page.evaluate(async ([m, u, b]) => {
    const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [method, url, body] as const);
}

test("a test suite runs every testbench and shows what passes and what broke", async ({ page, browser }) => {
  test.setTimeout(300_000);
  await register(page, `reg_${stamp}`);
  const created = await api(page, "POST", "/api/projects", { name: "and gate", designCode: DESIGN, testbenchCode: tb("0"), designLanguage: "verilog", testbenchLanguage: "verilog" });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const projectId = created.body.project?.id;
  expect(projectId).toBeTruthy();
  for (const [name, want] of [["holds for 1,0", "0"], ["behaves like OR", "1"]]) {
    const r = await api(page, "POST", `/api/projects/${projectId}/tests`, { name, testbenchCode: tb(want) });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  }

  // Open the project in the sandbox and run the suite there.
  await page.addInitScript((id) => { localStorage.setItem("bitflow_project", JSON.stringify({ id })); }, projectId);
  await page.goto("/sandbox");
  const editor = page.locator(".monaco-editor").first();
  await editor.waitFor({ timeout: 90_000 });
  await editor.click();                                   // the suite tests the design in the editor
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(DESIGN);
  await page.getByRole("button", { name: "Tests", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Regression tests" });
  await expect(panel.getByRole("cell", { name: /holds for 1,0/ })).toBeVisible();
  await panel.getByRole("button", { name: "Run all 2" }).click();
  await expect(panel.getByRole("status")).toContainText("1 of 2 failing", { timeout: 120_000 });
  await expect(panel.getByLabel("passed")).toHaveCount(1);
  await expect(panel.getByLabel("failed")).toHaveCount(1);
  await expect(panel.getByText("Has failed every run shown.")).toBeVisible();
  await page.screenshot({ path: "test-results/regression.png" });

  // Someone else can't read it.
  const other = await browser.newPage();
  await register(other, `reg2_${stamp}`);
  expect((await api(other, "GET", `/api/projects/${projectId}/tests`)).status).toBe(404);
  await other.close();
});
