/**
 * e2e/equivalence.spec.ts — the sandbox's equivalence checker (components/EquivalencePanel.tsx). The
 * check itself runs on the simulator server (tests/test_api.py TestEquivalence covers it), so here
 * /api/equivalence answers with each kind of result the server gives, and the panel must say the
 * right thing: proven, bounded but not proven, or different, with the counterexample's waveform.
 */
import { expect, test, type Page } from "@playwright/test";

const username = `eq_${Date.now().toString(36)}`;
const password = "equivalence-test-pass-1";

const VCD = `$timescale 1ns $end
$scope module miter $end
$var wire 1 ! in_a $end
$var wire 1 " in_b $end
$var wire 1 # gold_y $end
$var wire 1 $ gate_y $end
$upscope $end
$enddefinitions $end
#0
1!
0"
0#
1$
#10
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

test("the equivalence panel reports proven, bounded and different results", async ({ page }) => {
  test.setTimeout(240_000);
  const answers = [
    { status: "no_difference", cycles: 16, proven: true },
    { status: "no_difference", cycles: 16, proven: false },
    { status: "differs", cycles: 1, vcd_base64: Buffer.from(VCD).toString("base64") },
  ];
  const sent: unknown[] = [];
  await page.route("**/api/equivalence", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: answers[sent.length - 1] });
  });
  await register(page);
  await page.goto("/sandbox");
  await page.locator(".monaco-editor").first().waitFor({ timeout: 90_000 });

  await page.getByRole("button", { name: "Equiv", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Equivalence check" });
  await expect(panel.getByRole("button", { name: "Check equivalence" })).toBeDisabled();   // nothing to compare against yet
  await panel.getByLabel("Reference design code").fill("module g(input a, input b, output y); assign y = a & b; endmodule");
  const check = panel.getByRole("button", { name: "Check equivalence" });

  await check.click();
  await expect(panel.getByRole("status")).toContainText("Proven equivalent");
  expect(sent[0]).toMatchObject({ goldCode: expect.stringContaining("assign y = a & b"), cycles: 16 });

  await check.click();
  await expect(panel.getByRole("status")).toContainText("No difference in the first 16 cycles after reset, but not proven");

  await check.click();
  await expect(panel.getByRole("status")).toContainText("Not equivalent: the outputs differ 1 clock cycle after reset");
  await expect(panel.getByText("gold_y").first()).toBeVisible();   // the counterexample's waveform
  await page.screenshot({ path: "test-results/equivalence.png" });
});
