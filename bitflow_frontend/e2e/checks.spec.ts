/**
 * e2e/checks.spec.ts — check runs end to end (lib/checks.ts, app/api/checks, cli/bitflow.mjs): a token made on
 * /tokens lets the real CLI run a fixture project's checks on the server; a failing testbench gives exit code 1,
 * a GitHub annotation on its file and a JUnit report; the run shows on /checks/<id>; a revoked token stops working.
 * Needs the simulator (CI starts it). API calls go through the page's fetch (Secure cookie over http in CI).
 */
import { expect, test, type Page } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const stamp = Date.now().toString(36);
const CLI = join(__dirname, "..", "..", "cli", "bitflow.mjs");
const PROJECT = join(__dirname, "fixtures", "checks-project", "bitflow.json");

async function register(page: Page, username: string) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/tokens", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("checks-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("2000");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/tokens"), { timeout: 90_000 });
}

async function api(page: Page, method: string, url: string, body?: unknown) {
  return page.evaluate(async ([m, u, b]) => {
    const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [method, url, body] as const);
}

function cli(args: string[], token: string, baseURL: string) {
  const env = { ...process.env, BITFLOW_TOKEN: token, BITFLOW_URL: baseURL };
  delete env.GITHUB_ACTIONS;   // the format is chosen explicitly below
  return spawnSync(process.execPath, [CLI, ...args], { env, encoding: "utf8", timeout: 240_000 });
}

test("the CLI runs a project's checks with a token, and a revoked token stops working", async ({ page, baseURL }, info) => {
  test.setTimeout(300_000);
  await register(page, `chk_${stamp}`);
  await expect(page.getByRole("heading", { name: "Tokens and the CLI" })).toBeVisible({ timeout: 60_000 });

  const made = await api(page, "POST", "/api/tokens", { name: "e2e" });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  const token = made.body.token as string;
  expect(token).toMatch(/^bf_[A-Za-z0-9_-]{43}$/);
  // The list never shows the token itself.
  const list = await api(page, "GET", "/api/tokens");
  expect(JSON.stringify(list.body)).not.toContain(token);

  const junitPath = info.outputPath("bitflow-junit.xml");
  const run = cli(["check", "--manifest", PROJECT, "--format", "github", "--junit", junitPath, "--label", "github:e2e/demo@main"], token, baseURL!);
  const out = run.stdout + run.stderr;
  expect(run.status, out).toBe(1);                                         // a test fails
  expect(out).toContain("✗ Testbenches: 1 of 2 failed.");
  expect(out).toContain("✓ Synthesis:");
  expect(out).toMatch(/::error file=tb\/or_tb\.v,title=BitFlow Testbenches::wants or:/);
  expect(existsSync(junitPath)).toBe(true);
  expect(readFileSync(junitPath, "utf8")).toMatch(/failures="1"/);

  // The run's page, for its owner.
  const url = /FAIL {2}(\S+)/.exec(out)?.[1];
  expect(url, out).toBeTruthy();
  await page.goto(new URL(url!).pathname);
  await expect(page.getByRole("status").filter({ hasText: /\S/ })).toHaveText("FAIL", { timeout: 30_000 });   // the site's empty live region is a status too
  await expect(page.getByText("wants or", { exact: false }).first()).toBeVisible();

  // A pull request's run against the branch's: the summary (the PR comment) has the change table.
  const summaryPath = info.outputPath("bitflow-summary.md");
  const pr = cli(["check", "--manifest", PROJECT, "--label", "github:e2e/demo#pr-1", "--baseline", "github:e2e/demo@main", "--summary", summaryPath], token, baseURL!);
  expect(pr.status, pr.stdout + pr.stderr).toBe(1);
  const summary = readFileSync(summaryPath, "utf8");
  expect(summary).toContain("<!-- bitflow-check -->");
  expect(summary).toContain("Compared with `github:e2e/demo@main`");
  expect(summary).toMatch(/\| Gates \| \d+ \| \d+ \| 0 \|/);   // same design: no change

  // The badge says nothing about a learner whose profile is private.
  const badge = await page.request.get(`/api/badge?user=chk_${stamp}&label=${encodeURIComponent("github:e2e/demo@main")}`);
  expect(badge.headers()["content-type"]).toContain("image/svg+xml");
  expect(await badge.text()).toContain("unknown");

  // Revoked: the next run is refused before anything runs.
  const id = list.body.tokens[0].id as string;
  expect((await api(page, "DELETE", `/api/tokens/${id}`)).status).toBe(200);
  const refused = cli(["check", "--manifest", PROJECT], token, baseURL!);
  expect(refused.status).toBe(2);
  expect(refused.stderr).toContain("send a BitFlow token");
});
