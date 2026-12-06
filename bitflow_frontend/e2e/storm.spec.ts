/**
 * e2e/storm.spec.ts — BitStorm saving (app/api/storm, lib/storm.ts): the server rebuilds every variant from the spec,
 * keeps only browser-measured fields, re-tests a finalist on the simulator itself, refuses a finalist that failed,
 * and the run shows on /storm/<id>. The in-browser sweep itself (Icarus and Yosys from a CDN) isn't run here.
 * Needs the simulator (CI starts it). API calls go through the page's fetch (Secure cookie over http in CI).
 */
import { expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);

async function register(page: Page, username: string) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/storm", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("storm-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("2000");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/storm"), { timeout: 90_000 });
}

async function api(page: Page, method: string, url: string, body?: unknown) {
  return page.evaluate(async ([m, u, b]) => {
    const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [method, url, body] as const);
}

const spec = {
  designs: [{ name: "inc.v", code: "module inc #(parameter W = 4) (input wire [W-1:0] a, output wire [W:0] y);\n  assign y = a + 1'b1;\nendmodule\n" }],
  testbench: [
    "module inc_tb;",
    "  parameter W = 4;",
    "  reg [W-1:0] a; wire [W:0] y; integer i, errors = 0;",
    "  inc #(.W(W)) dut (.a(a), .y(y));",
    "  initial begin",
    "    for (i = 0; i < (1 << W); i = i + 1) begin a = i; #1; if (y !== i + 1) errors = errors + 1; end",
    "    if (errors == 0) $display(\"ALL TESTS PASSED\"); else $display(\"FAIL: %0d\", errors);",
    "    $finish;",
    "  end",
    "endmodule",
  ].join("\n"),
  params: [{ name: "W", values: [3, 6] }],
  periodNs: 10, clock: null,
};

test("a BitStorm run is saved with server-checked finalists and only browser-measured fields from the client", async ({ page }) => {
  test.setTimeout(300_000);
  await register(page, `storm_${stamp}`);
  await expect(page.getByRole("button", { name: /Run 5 variants/ })).toBeVisible({ timeout: 60_000 });

  // A finalist must be a variant that passed.
  const bad = await api(page, "POST", "/api/storm", { spec, finalists: [1], points: [{ passed: true, metrics: {} }, { passed: false, metrics: {} }] });
  expect(bad.status).toBe(400);

  const saved = await api(page, "POST", "/api/storm", {
    title: "e2e inc", spec, finalists: [0],
    points: [{ passed: true, metrics: { gates: 7, depth: 3, areaUm2: 1, fmaxMhz: 9999 }, params: { W: 99 } }, { passed: true, metrics: { gates: 12, depth: 5 } }],
  });
  expect(saved.status, JSON.stringify(saved.body)).toBe(200);
  expect(saved.body.url).toMatch(/^\/storm\/[\w-]{12}$/);

  await page.goto(saved.body.url);
  await expect(page.getByRole("heading", { name: "e2e inc" })).toBeVisible();
  const rows = page.locator("table tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("server pass");      // re-tested by the simulator, not taken from the client
  await expect(page.locator("body")).not.toContainText("9999");  // a client can't send server-measured numbers
  await expect(page.locator("body")).not.toContainText("W=99");
});
