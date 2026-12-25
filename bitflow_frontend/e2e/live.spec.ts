/**
 * e2e/live.spec.ts — the live chip (/live, the Sandbox's right-hand pane, and the front page's own line). Yosys is downloaded in these, as it is
 * for a visitor. The layouts themselves are checked by scripts/live-chip.check.ts.
 */
import { expect, test, type Page } from "@playwright/test";

const remote = !/localhost|127\.0\.0\.1/.test(process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100");
const box = (page: Page) => page.locator("textarea[aria-label='Your Verilog']"), left = "without an account";
test.beforeEach(({ page }) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } }));

async function signUp(page: Page, name: string) {
  await page.getByPlaceholder("e.g. system_operator").fill(name); await page.getByLabel("Email", { exact: true }).fill(`${name}@example.com`); await page.getByPlaceholder("••••••••").first().fill("live-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1"); await page.getByLabel("Birth year").selectOption("2000"); await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
}

test("a visitor changes the code and the chip follows; a mistake points at its line, and an endless loop is stopped", async ({ page }) => {
  test.setTimeout(180_000); const yosys: string[] = []; page.on("request", (r) => { if (/yosys/.test(r.url())) yosys.push(r.url()); });
  await page.goto("/live"); await expect(page.getByRole("img", { name: /^The chip of fibonacci: \d+ cells, running$/ })).toBeVisible();
  await page.waitForTimeout(1000); expect(yosys).toEqual([]); await expect(page.getByText(left)).toHaveCount(0);      // nothing to download, and no clock, until something changes
  await box(page).fill("module wide(\n  input clk, rst,\n  input up,\n  output reg [15:0] q\n);\n  always @(posedge clk)\n    if (rst) q <= 0;\n    else if (up) q <= q + 5;\n    else q <= q ^ 16'h00ff;\nendmodule\n");
  await expect(page.getByRole("img", { name: /^The chip of wide: \d+ cells, running$/ })).toBeVisible({ timeout: 90_000 }); await expect(page.getByText(left)).toBeVisible();
  await page.getByRole("button", { name: "Stop", exact: true }).click(); const q = () => page.getByLabel("Outputs").innerText().then((t) => Number(/q = (\d+)/.exec(t.replace(/\s+/g, " "))![1])), was = await q();
  await page.getByRole("button", { name: "One clock tick" }).click(); await expect.poll(q).toBe((was + 5) % 65536);
  await page.getByRole("button", { name: "up = 1" }).click(); await page.getByRole("button", { name: "One clock tick" }).click(); await expect.poll(q).toBe(((was + 5) % 65536) ^ 0xff);
  await box(page).fill((await box(page).inputValue()).replace("q + 5", "q + ")); await expect(page.getByText(/^Line 8: /)).toBeVisible({ timeout: 20_000 }); await expect(page.getByRole("img", { name: /^The chip of wide/ })).toBeVisible(); await expect(page.getByText("Still showing wide")).toBeVisible();
  await box(page).fill("module endless(input [7:0] a, output reg [7:0] y);\n  integer i;\n  always @* begin y = a; for (i = 0; i < 8; i = i - 1) y = y + 1; end\nendmodule\n"); await expect(page.getByText(/loop that never ends/)).toBeVisible({ timeout: 30_000 });
  await box(page).fill("module again(input a, b, output y);\n  assign y = a & ~b;\nendmodule\n"); await expect(page.getByRole("img", { name: /^The chip of again/ })).toBeVisible({ timeout: 90_000 });
});

test("a link opens with the code in it, and never sends it to the server", async ({ page, context }) => {
  test.setTimeout(120_000); await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  await page.goto("/live"); await page.getByLabel("Start from").selectOption({ label: "Distance, no clock" }); await page.getByRole("button", { name: "Copy a link to this" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible(); const url = await page.evaluate(() => navigator.clipboard.readText()); expect(url).toMatch(/\/live#v=[\w-]+$/);
  const other = await context.browser()!.newContext(), p = await other.newPage(), asked: string[] = []; p.on("request", (r) => asked.push(r.url())); await p.goto(url);
  await expect(box(p)).toHaveValue(/module distance/); await expect(p.getByRole("img", { name: /^The chip of distance/ })).toBeVisible({ timeout: 90_000 }); expect(asked.filter((u) => u.replace(/#.*/, "").includes(url.split("#v=")[1]))).toEqual([]); await other.close();
});

test("a visitor's five minutes end; their code waits, and arrives in the Sandbox once they've signed up", async ({ page }) => {
  test.skip(remote, "makes an account"); test.setTimeout(240_000);
  await page.goto("/live"); await page.getByLabel("Start from").selectOption({ label: "Collatz" }); await expect(page.getByText(left)).toBeVisible();
  await page.evaluate(() => localStorage.setItem("bitflow_live_from", String(Date.now() - 5 * 60_000 + 3000))); await page.reload();
  await expect(page.getByText("That's your five minutes")).toBeVisible({ timeout: 15_000 }); await expect(box(page)).toHaveJSProperty("readOnly", true); await expect(box(page)).toHaveValue(/module collatz/);
  await page.getByRole("link", { name: "Create a free account" }).click(); await expect(page).toHaveURL(/\/login\?mode=register&next=%2Fimport%3Ffrom%3Dlive/);
  const name = `live_${Date.now().toString(36)}`; await signUp(page, name);
  await expect(page).toHaveURL(/\/sandbox$/, { timeout: 60_000 }); await page.waitForFunction(() => (window as any).monaco?.editor.getEditors().length > 1, undefined, { timeout: 60_000 });
  const texts = await page.evaluate(() => (window as any).monaco.editor.getEditors().map((e: any) => e.getValue()) as string[]); expect(texts.some((t) => /module collatz/.test(t))).toBe(true); expect(texts.some((t) => /collatz\s+\w+\s*\(/.test(t))).toBe(true);      // and a testbench for it
  // the live chip beside the code: no clock here
  await page.getByRole("button", { name: "Live chip" }).click(); await expect(page.getByRole("img", { name: /^The chip of collatz/ })).toBeVisible({ timeout: 90_000 }); await expect(page.getByText(left)).toHaveCount(0);
  await page.evaluate(() => { const e = (window as any).monaco.editor.getEditors().find((x: any) => /module collatz/.test(x.getValue()) && !/collatz\s+dut/.test(x.getValue())); e.setValue(e.getValue().replace("module collatz", "module mine")); });
  await expect(page.getByRole("img", { name: /^The chip of mine/ })).toBeVisible({ timeout: 60_000 }); await page.getByRole("button", { name: "Back to the testbench" }).click(); await expect(page.getByRole("button", { name: "Generate testbench" })).toBeVisible();
  // coming back with work in the Sandbox: it asks first
  await page.waitForTimeout(1200); await page.goto("/import?from=live"); await expect(page.getByText(/It replaces what.s in the Sandbox/)).toBeVisible();
  await page.goto("/live"); await expect(page.getByRole("link", { name: "Open it in the Sandbox" })).toBeVisible(); await expect(box(page)).toHaveJSProperty("readOnly", false);
});

test("the front page lays out a visitor's own line", async ({ page }) => {
  test.setTimeout(150_000); await page.goto("/"); await page.locator("#line-bar").fill("(x & ~y) ^ t"); await page.getByRole("heading", { name: "And as a chip" }).scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Lay out my line" }).click(); await expect(page.getByText("laid out just now in your browser")).toBeVisible({ timeout: 90_000 }); await expect(page.getByRole("img", { name: /^The finished layout of out <= \(x & ~y\) \^ t/ })).toBeVisible();
  await page.locator("#line-bar").fill("(x | ~y) - t"); await expect(page.getByRole("img", { name: /^The finished layout of out <= \(x \| ~y\) - t/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /See its wires/ }).click(); await expect(page).toHaveURL(/\/live$/); await expect(box(page)).toHaveValue(/out <= \(x \| ~y\) - t;/); await expect(page.getByRole("img", { name: /^The chip of tile/ })).toBeVisible({ timeout: 60_000 });      // it fits, without an account
});
