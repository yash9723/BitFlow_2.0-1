/**
 * e2e/heist.spec.ts — Silicon Heist on the real formal backend: the public API carries no answers, a wrong trigger is
 * refused and a right one solves (after a hint, so it's worth less), the writeup opens, a second solve pays nothing,
 * the board shows the solver, a patch that only removes the trojan solves while the untouched source doesn't, and a
 * detector must both hold on the clean design and catch the trojan, and the Heist achievements are stored. Fails, never skips, without the backend.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);

async function register(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/heist", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("heist-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("1995");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 90_000 });
  return page;
}

const post = (page: Page, id: string, body: object) => page.evaluate(([i, b]) =>
  fetch(`/api/heist/${i}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })
    .then(async (r) => ({ status: r.status, body: await r.json() })), [id, body] as const);

test("heist: answers stay server-side, trigger / patch / detect graded by the formal checker, board", async ({ browser }) => {
  test.setTimeout(300_000);
  const page = await register(browser, `heist_${stamp}`);

  // Nothing that answers a challenge reaches the browser.
  const overview = await page.evaluate(() => fetch("/api/heist").then((r) => r.text()));
  const one = await page.evaluate(() => fetch("/api/heist/sleeper-watchdog").then((r) => r.text()));
  for (const text of [overview, one]) expect(text).not.toMatch(/"(golden|solution|clean|payload|writeup)":"/);
  expect(JSON.parse(one).writeup).toBeNull();

  // Trigger: refused input, a sequence that does nothing, a hint, then the real trigger through the page.
  expect((await post(page, "debug-port", { answer: "1 zz" })).status).toBe(400);
  const miss = await post(page, "debug-port", { answer: "1 5a\n1 5a" });
  expect(miss.status, JSON.stringify(miss.body)).toBe(200);
  expect(miss.body).toMatchObject({ solved: false, message: expect.stringMatching(/doesn't fire/) });
  expect((await post(page, "debug-port", { action: "hint" })).body.worth).toBe(80);

  await page.goto("/heist/debug-port", { waitUntil: "networkidle" });
  await page.getByLabel("Trigger sequence, one line per clock cycle").fill("1 7f\n1 10\n1 ef\n1 35\n1 a5\n1 80\n1 ca");
  await page.getByRole("button", { name: "Submit for grading" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Solved" })).toHaveText("Solved. +80 points.", { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Writeup" })).toBeVisible();
  expect((await post(page, "debug-port", { answer: "1 7f\n1 10\n1 ef\n1 35\n1 a5\n1 80\n1 ca" })).body).toMatchObject({ solved: true, firstSolve: false, points: 80 });

  // Patch: the untouched source differs from the clean design; deleting the trojan's register makes them equal.
  const source: string = JSON.parse(one).challenge.source;
  const untouched = await post(page, "sleeper-watchdog", { answer: source });
  expect(untouched.body, JSON.stringify(untouched.body)).toMatchObject({ solved: false });
  const fixed = source.replace(/\n\s*reg\s+armed;/, "").replace(" armed <= 1;", "").replace("armed && ", "").replace(/\n\s*armed <= armed[^\n]*/, "");
  expect(fixed).not.toContain("armed");
  const patched = await post(page, "sleeper-watchdog", { answer: fixed });
  expect(patched.body, JSON.stringify(patched.body)).toMatchObject({ solved: true, points: 150 });

  // Detect: an assertion that is always true catches nothing; the security rule catches the backdoor.
  const vacuous = await post(page, "mode-escalation", { answer: "always @* assert(1'b1);" });
  expect(vacuous.body).toMatchObject({ solved: false, message: expect.stringMatching(/doesn't catch/) });
  const rule = `reg was_mode = 1'b0, was_trap = 1'b0;
always @(posedge clk) begin was_mode <= mode; was_trap <= trap; end
always @* if (step > 8'd1) assert(!(mode && !was_mode) || was_trap);`;
  const caught = await post(page, "mode-escalation", { answer: rule });
  expect(caught.body, JSON.stringify(caught.body)).toMatchObject({ solved: true, points: 200 });

  // The board: 80 + 150 + 200.
  await page.goto("/heist", { waitUntil: "networkidle" });
  await expect(page.getByText("You: 430 points · 3 of 18 solved")).toBeVisible();
  await expect(page.getByRole("complementary").getByText(`heist_${stamp}`)).toBeVisible();

  // Achievements are stored on the solve: one solve, two without a hint, not yet six.
  await page.goto("/achievements", { waitUntil: "networkidle" });
  const heist = page.getByRole("region", { name: "Heist" });
  await expect(heist.getByRole("listitem").filter({ hasText: "Ghost Hunter" })).toContainText("earned");
  await expect(heist.getByRole("listitem").filter({ hasText: "Unassisted" })).toContainText("earned");
  await expect(heist.getByRole("listitem").filter({ hasText: "Red Team" })).not.toContainText("earned");
});
