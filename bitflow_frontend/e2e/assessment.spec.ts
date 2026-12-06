/**
 * e2e/assessment.spec.ts — verified skills (app/skills, lib/skills.ts): a timed assessment starts only after the
 * recording notice is acknowledged, its problem page says it's recording and the editor timeline reaches the
 * server, and the public key route answers. It runs in locked mode (lib/lock.ts): the problem shows only after
 * "Enter locked mode", leaving the page is a warned strike, the test opened elsewhere takes the lease (a strike) and
 * the old tab says so, Submits without the lease are refused, and the third strike ends it as "not passed".
 * API calls go through the page's fetch: CI serves a production build over http, where the session cookie is
 * Secure, and page.request won't send it.
 */
import { expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);

async function register(page: Page, username: string) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/skills", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("assessment-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("2000");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/skills"), { timeout: 90_000 });
}

async function api(page: Page, method: string, url: string, body?: unknown) {
  return page.evaluate(async ([m, u, b]) => {
    const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [method, url, body] as const);
}

test("an assessment records its timeline, and a failed one gets no credential", async ({ page }) => {
  test.setTimeout(240_000);
  await register(page, `asm_${stamp}`);
  await expect(page.getByRole("heading", { name: "Verified skills" })).toBeVisible({ timeout: 60_000 });

  // Not without acknowledging how it's recorded; then it starts.
  expect((await api(page, "POST", "/api/assessments", { skill: "combinational", level: "Foundation" })).status).toBe(400);
  // Nor in a browser that can't go fullscreen.
  expect((await api(page, "POST", "/api/assessments", { skill: "combinational", level: "Foundation", acknowledged: true })).status).toBe(400);
  const started = await api(page, "POST", "/api/assessments", { skill: "combinational", level: "Foundation", acknowledged: true, fullscreen: true });
  expect(started.status, JSON.stringify(started.body)).toBe(201);
  const id = started.body.id as string;
  // One at a time, like mock interviews.
  expect((await api(page, "POST", "/api/assessments", { skill: "sequential", level: "Foundation", acknowledged: true, fullscreen: true })).status).toBe(409);

  const report = (await api(page, "GET", `/api/interview/mock/${id}`)).body.mock;
  expect(report.skill).toBe("combinational");
  expect(report.locked).toBe(true);
  expect(report.problems).toHaveLength(2);
  const first = report.problems[0];

  // Nothing of the problem until locked mode is on; then it says it records, and an edit reaches the server.
  await page.goto(first.href);
  await page.getByRole("button", { name: "Enter locked mode" }).click({ timeout: 60_000 });
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  const editor = page.locator(".monaco-editor").first();
  await editor.waitFor({ timeout: 90_000 });
  await expect(page.getByText("● recording")).toBeVisible({ timeout: 30_000 });
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\n// assessment edit");
  await expect.poll(async () => (await api(page, "GET", `/api/interview/mock/${id}`)).body.mock.problems[0].events, { timeout: 40_000 }).toBeGreaterThan(1);
  // A batch for a problem that isn't in the assessment is refused.
  expect((await api(page, "POST", `/api/interview/mock/${id}/timeline`, { slug: "not-in-it", events: [{ t: 1, k: "b" }] })).status).toBe(400);

  // Leaving the page is a strike, with a warning.
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(page.getByRole("alertdialog")).toContainText("Strike 1 of 3", { timeout: 15_000 });
  await page.getByRole("button", { name: "Back to the assessment" }).click();

  // Opened somewhere else (a made-up tab claiming the lease): a strike, and this tab is told it lost the test.
  const other = "f".repeat(24);
  await page.waitForTimeout(3_500);   // past the strike debounce (lib/lock.ts)
  const claim = await api(page, "POST", `/api/interview/mock/${id}/lock`, { action: "claim", tab: other });
  expect(claim.status, JSON.stringify(claim.body)).toBe(200);
  expect(claim.body).toMatchObject({ struck: true, strikes: 2 });
  await expect(page.getByRole("heading", { name: /open somewhere else/ })).toBeVisible({ timeout: 20_000 });

  // Without a live lease, Submits for its problems are refused.
  await api(page, "POST", `/api/interview/mock/${id}/lock`, { action: "release", tab: other });
  const refused = await api(page, "POST", `/api/problems/${first.slug}/submit`, { designCode: "module m; endmodule" });
  expect(refused.status, JSON.stringify(refused.body)).toBe(423);

  // The third strike ends it: not passed, whatever was solved, no credential, not listed with mock interviews.
  expect((await api(page, "POST", `/api/interview/mock/${id}/lock`, { action: "claim", tab: other })).body.struck).toBe(false);
  await page.waitForTimeout(3_500);
  const third = await api(page, "POST", `/api/interview/mock/${id}/lock`, { action: "strike", tab: other, kind: "left" });
  expect(third.body).toMatchObject({ strikes: 3, ended: true, endReason: "strikes" });
  const ended = (await api(page, "GET", `/api/interview/mock/${id}`)).body.mock;
  expect(ended.running).toBe(false);
  expect(ended.passed).toBe(false);
  expect(ended.endReason).toBe("strikes");
  expect(ended.strikeLog.map((s: { kind: string }) => s.kind)).toEqual(["left", "second-tab", "left"]);
  expect((await api(page, "POST", "/api/credentials", { kind: "assessment", ref: id })).status).toBe(403);
  expect((await api(page, "GET", "/api/interview/mock")).body.history.some((m: { id: string }) => m.id === id)).toBe(false);
  const skills = (await api(page, "GET", "/api/assessments")).body;
  expect(skills.attempts[0].id).toBe(id);
  expect(skills.retakeAt["combinational:Foundation"]).toBeTruthy();

  await page.goto(`/interview/mock/${id}`);
  await expect(page.getByText("Not passed")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Ended after 3 strikes", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Replay the timeline" }).click();
  await expect(page.getByRole("heading", { name: "Assessment replay" })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: "test-results/assessment-replay.png" });

  // The key set answers from any origin (empty where no signing key is configured, as in CI).
  const jwks = await api(page, "GET", "/.well-known/jwks.json");
  expect(jwks.status).toBe(200);
  expect(Array.isArray(jwks.body.keys)).toBe(true);
});
