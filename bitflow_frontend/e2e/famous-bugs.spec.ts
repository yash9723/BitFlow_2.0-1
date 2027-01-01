/**
 * e2e/famous-bugs.spec.ts — /famous-bugs on the real formal backend. A visitor breaks both and reads the stories, and gets no answers; a learner's
 * wrong table comes back with the row that lets the remainder out, a right one solves, and none of it counts as Silicon Heist; a design
 * opens in the Sandbox with its testbench. Fails, never skips, without the backend.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";

const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });

test("a visitor watches the Pentium's table fail, and random numbers come out right", async ({ page }) => {
  await quiet(page); const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/famous-bugs"); await page.getByRole("link", { name: /The \$475 million division/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "The $475 million division" })).toBeVisible();
  await page.getByRole("button", { name: "Divide", exact: true }).click();
  await expect(page.getByText("Step 9. The remainder is in row 3.875, and the table holds 0 there. It should hold +2.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("1.33373906890203759")).toBeVisible(); await expect(page.getByText("1.33382044913624100")).toBeVisible();
  await page.getByRole("button", { name: "One step on" }).click(); await expect(page.getByText("The remainder is out of reach now")).toBeVisible();
  await page.getByRole("button", { name: "Two random numbers" }).click(); await expect(page.getByText("It got this one right")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("textbox", { name: "by" }).fill("0"); await page.getByRole("button", { name: "Divide", exact: true }).click(); await expect(page.getByRole("alert").filter({ hasText: "It can't be zero" })).toBeVisible();
  for (const a of await page.locator("#story ~ div a").all()) expect(await a.getAttribute("href")).toMatch(/^https:/);
  // Nothing that answers a step reaches a visitor.
  for (const id of ["bug-pentium-find", "bug-pentium-fix", "bug-pentium-check", "bug-wire-reset", "bug-wire-board", "bug-wire-check"]) { const text = await page.evaluate((i) => fetch(`/api/heist/${i}`).then((r) => r.text()), id); expect(text).not.toMatch(/"(solution|checks|refuse)":/); expect(JSON.parse(text)).toMatchObject({ writeup: null, hints: [] }); }
  await page.goto("/famous-bugs/pentium-division?step=2"); await page.getByRole("heading", { name: "Now mend it" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("link", { name: "Sign in to submit" })).toHaveAttribute("href", "/login?next=%2Ffamous-bugs%2Fpentium-division%3Fstep%3D2", { timeout: 30_000 });
  await page.goto("/heist/bug-wire-board"); await expect(page).toHaveURL(/\/famous-bugs\/wire-telescope\?step=2$/);
  expect(errors).toEqual([]);
});

test("a visitor switches the telescope's box on: about one cover in four, and never straight after switching off", async ({ page }) => {
  await quiet(page); await page.goto("/famous-bugs/wire-telescope", { waitUntil: "networkidle" });
  for (let k = 0; k < 4; k++) await page.getByRole("button", { name: "Switch it on 100 times" }).click();
  const said = await page.getByText(/After a day off, switched on 400 times\./).innerText(), gone = Number(/The cover went (\d+) times/.exec(said)![1]);
  expect(gone, said).toBeGreaterThan(60); expect(gone, said).toBeLessThan(145);      // 100 expected; either end is over four deviations away
  await page.getByRole("button", { name: "a few seconds" }).click();
  for (let k = 0; k < 3; k++) { await page.getByRole("button", { name: "Switch it on", exact: true }).click(); await expect(page.getByText("This time the cover stayed on.")).toBeVisible({ timeout: 10_000 }); }
  await page.getByRole("slider", { name: /The power takes/ }).fill("7"); await expect(page.getByText("first tick: 215 ms")).toBeVisible(); await expect(page.getByText(/43,000 ticks/)).toBeVisible();
});

test("a phone shows both without scrolling sideways", async ({ page }) => {
  await quiet(page); await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/famous-bugs", "/famous-bugs/pentium-division", "/famous-bugs/wire-telescope"]) { await page.goto(path); expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390); }
});

test("the design opens in the Sandbox with a testbench that shows the bug", async ({ page }) => {
  await quiet(page); await page.goto("/famous-bugs/pentium-division?step=2");
  await page.getByRole("link", { name: "Open it in the Sandbox" }).click();
  await expect(page.getByText("srt_div.v")).toBeVisible(); await expect(page.getByText(/design and testbench editors/)).toBeVisible();
  await page.getByRole("button", { name: "Open in the Sandbox" }).click(); await page.waitForURL(/\/(sandbox|login)/);
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage })); expect(kept).toContain("module srt_div("); expect(kept).toContain("it had to be 2");
});

const stamp = Date.now().toString(36);
async function register(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage(); await quiet(page);
  await page.goto("/login?next=/famous-bugs", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("bugs-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1"); await page.getByLabel("Birth year").selectOption("1995");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 90_000 });
  return page;
}
const post = (page: Page, id: string, answer: string) => page.evaluate(([i, a]) => fetch(`/api/heist/${i}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answer: a }) }).then(async (r) => ({ status: r.status, body: await r.json() })), [id, answer] as const);

test("a learner finds, mends and proves; the solver says where a wrong answer breaks; the Heist doesn't count it", async ({ browser }) => {
  test.setTimeout(300_000);
  const page = await register(browser, `bugs_${stamp}`);

  // Find another one, on the page.
  await page.goto("/famous-bugs/pentium-division"); const box = page.getByRole("textbox", { name: "A division, like 22 / 7" }); await page.getByRole("heading", { name: "Now mend it" }).scrollIntoViewIfNeeded();
  const answer = async (text: string) => { await box.fill(text); await page.getByRole("button", { name: "Submit for grading" }).click(); };
  await answer("22 / 7"); await expect(page.getByText("This chip gets that one right: 3.14285714285714286.")).toBeVisible({ timeout: 30_000 });
  await answer("8391670 / 3145727"); await expect(page.getByRole("status").filter({ hasText: /one of the three on this page/ })).toBeVisible();   // the puzzle's own text says it too
  await answer("1 / 824633702443"); await expect(page.getByText("Solved. +50 points.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Writeup" })).toBeVisible();

  // Mend the table: the Pentium's own fails at a row, its line drawn right passes, and so does what Intel did.
  const source: string = (await page.evaluate(() => fetch("/api/heist/bug-pentium-fix").then((r) => r.json()))).starter;
  const same = await post(page, "bug-pentium-fix", source); expect(same.body, JSON.stringify(same.body)).toMatchObject({ solved: false, message: expect.stringMatching(/remainder in row \d[\d.]*, your table says 0\. That digit lets the remainder out of reach/) });
  expect((await post(page, "bug-pentium-fix", source.replace("3*(p + 1) < 4*n", "3*p < 4*n"))).body).toMatchObject({ solved: true, points: 150, writeup: expect.stringContaining("That's what Intel did") });
  expect((await post(page, "bug-pentium-fix", source.replace(/wire used = .*;/, "wire used = 1'b1;"))).body).toMatchObject({ solved: true, firstSolve: false });

  // The missing check, and the box.
  expect((await post(page, "bug-pentium-check", "always @(posedge clk) assert(3*next <= 8*d);")).body.error).toMatch(/no clock here/);
  expect((await post(page, "bug-pentium-check", "always @* assert(3*next <= 8*d && 3*next >= -8*d);")).body).toMatchObject({ solved: true, points: 200 });
  const box1: string = (await page.evaluate(() => fetch("/api/heist/bug-wire-reset").then((r) => r.json()))).starter;
  expect((await post(page, "bug-wire-reset", box1)).body).toMatchObject({ solved: false, message: expect.stringMatching(/the crystal hasn't ticked yet/) });
  expect((await post(page, "bug-wire-reset", box1.replace("  always", "  initial arm = 0;\n  always"))).body.error).toMatch(/in a simulator/);
  expect((await post(page, "bug-wire-reset", box1.replace("posedge clk)", "posedge clk or negedge por_n)"))).body).toMatchObject({ solved: true, points: 100 });

  // Kept beside the Heist's solves, and not among them.
  await page.goto("/famous-bugs/pentium-division"); await expect(page.getByRole("link", { name: /Mend the table/ })).toContainText("Solved, 150 points");
  const heist = await page.evaluate(() => fetch("/api/heist").then((r) => r.json())); expect(JSON.stringify(heist.board)).not.toContain(`bugs_${stamp}`); expect(heist.challenges.some((c: { id: string }) => c.id.startsWith("bug-"))).toBe(false);
  await page.goto("/achievements"); await expect(page.getByText("Ghost Hunter").first()).toBeVisible(); expect(await page.evaluate(() => fetch("/api/heist/debug-port").then((r) => r.json()))).toMatchObject({ you: null });
  await page.context().close();
});
