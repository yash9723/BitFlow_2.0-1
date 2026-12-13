/**
 * e2e/extensions.spec.ts — the API the editor extensions use (cli/api.mjs), through the real CLI on the real backend:
 * a token made on /tokens with the learn, simulate, submit and formal scopes opens a problem, simulates it (waveform
 * included), submits an accepted answer that counts like the website, runs a formal check with a counterexample, and
 * reads today's streak and league. A token without those scopes gets 401 on the private routes. Fails, never skips.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const CLI = join(__dirname, "..", "..", "cli", "bitflow.mjs");

async function register(page: Page, username: string) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/tokens", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("ext-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("1998");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/tokens"), { timeout: 90_000 });
}

function cli(args: string[], token: string, baseURL: string, cwd: string) {
  const env = { ...process.env, BITFLOW_TOKEN: token, BITFLOW_URL: baseURL };
  return spawnSync(process.execPath, [CLI, ...args], { env, cwd, encoding: "utf8", timeout: 240_000 });
}

const COUNTER = `module counter(input clk, input rst, output reg [3:0] q);
  always @(posedge clk) if (rst) q <= 0; else q <= q + 1;
\`ifdef FORMAL
  always @(posedge clk) if (!rst) assert(q != 4'd5);
\`endif
endmodule
`;

test("editor API: scoped token opens, simulates, submits, proves and reads today; other tokens are refused", async ({ page, baseURL }) => {
  test.setTimeout(420_000);
  await register(page, `ext_${stamp}`);

  // The token form: pick the editor scopes, not the CI ones.
  await page.getByLabel("Token name").fill("editor");
  await page.getByLabel(/Run check runs/).uncheck();
  await page.getByLabel(/Publish IP packages/).uncheck();
  for (const label of [/Read your problems/, /Run simulations/, /Submit answers/, /Run formal checks/]) await page.getByLabel(label).check();
  await page.getByRole("button", { name: "Make a token" }).click();
  const token = await page.getByLabel("Your new token").inputValue();
  expect(token).toMatch(/^bf_[A-Za-z0-9_-]{43}$/);
  await expect(page.getByText("learn, simulate, submit, formal")).toBeVisible();

  const dir = mkdtempSync(join(tmpdir(), "bitflow-ext-"));
  const open = cli(["open", "the-first-wire"], token, baseURL!, dir);
  expect(open.status, open.stderr).toBe(0);
  const folder = join(dir, "the-first-wire");
  for (const f of ["design.v", "tb.v", "README.md", ".bitflow-problem"]) expect(existsSync(join(folder, f)), f).toBe(true);
  expect(readFileSync(join(folder, ".bitflow-problem"), "utf8")).toBe("the-first-wire\ndesign\n");

  // The starter does nothing: it simulates, but the hidden tests fail and the exit code says so.
  const design = join(folder, "design.v");
  const sim = cli(["sim", "--json"], token, baseURL!, folder);
  expect(sim.status, sim.stderr).toBe(0);
  const simOut = JSON.parse(sim.stdout);
  expect(simOut.waveFile).toBeTruthy();
  expect(readFileSync(simOut.waveFile, "utf8")).toContain("$enddefinitions");
  const miss = cli(["submit", "--json"], token, baseURL!, folder);
  expect(miss.status, miss.stderr).toBe(1);
  expect(JSON.parse(miss.stdout).accepted).toBe(false);

  writeFileSync(design, readFileSync(design, "utf8").replace("// assign out = ...;", "assign out = in;"));
  const hit = cli(["submit", "--json"], token, baseURL!, folder);
  expect(hit.status, hit.stderr + hit.stdout).toBe(0);
  const graded = JSON.parse(hit.stdout);
  expect(graded).toMatchObject({ accepted: true });
  expect(graded.passed).toBe(graded.total);
  expect(graded.xpEarned).toBeGreaterThan(0);   // counts like the website
  const human = cli(["submit"], token, baseURL!, folder);
  expect(human.stdout).toMatch(/Accepted \(\d+\/\d+\)/);

  // Formal: the counter reaches 5, so the assertion fails with a trace.
  writeFileSync(join(dir, "counter.v"), COUNTER);
  const proof = cli(["formal", "counter.v", "--depth", "12", "--json"], token, baseURL!, dir);
  expect(proof.status, proof.stderr + proof.stdout).toBe(1);
  const formal = JSON.parse(proof.stdout);
  expect(formal.status).toBe("failed");
  expect(readFileSync(formal.waveFile, "utf8")).toContain("$enddefinitions");
  const wave = cli(["wave", formal.waveFile], token, baseURL!, dir);
  expect(wave.status, wave.stderr).toBe(0);
  expect(wave.stdout).toMatch(/q/);

  const today = cli(["today", "--json"], token, baseURL!, dir);
  expect(today.status, today.stderr).toBe(0);
  expect(JSON.parse(today.stdout)).toMatchObject({ daily: { streak: expect.any(Number) }, dueCards: expect.any(Number) });

  // A CI token (the default checks + ip scopes) can't act as the learner.
  const made = await page.evaluate(() => fetch("/api/tokens", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "ci" }) }).then((r) => r.json()));
  const statusWith = (tok: string, url: string, body?: object) => page.evaluate(async ([t, u, b]) => (await fetch(u as string, {
    credentials: "omit", method: b ? "POST" : "GET",
    headers: { Authorization: `Bearer ${t}`, ...(b ? { "Content-Type": "application/json" } : {}) }, body: b ? JSON.stringify(b) : undefined,
  })).status, [tok, url, body ?? null] as const);
  for (const [url, body] of [["/api/review?count=1"], ["/api/leagues"], ["/api/simulate", { design_v: "module m; endmodule", testbench_v: "module t; endmodule" }], ["/api/formal", { designCode: COUNTER }]] as const) {
    expect(await statusWith(made.token, url, body), url).toBe(401);
  }
  // ...and a submit with it is graded as nobody's: no XP for the user.
  const anon = await page.evaluate(async ([t, d]) => (await fetch("/api/problems/the-first-wire/submit", {
    credentials: "omit", method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify({ designCode: d }),
  })).json(), [made.token, readFileSync(design, "utf8")] as const);
  expect(anon.submission?.xpEarned ?? 0).toBe(0);
});

/** Chrome's ID for an unpacked extension: SHA-256 of its path (UTF-16 with an upper-case drive on Windows), 0-f as a-p. */
function extensionId(dir: string) {
  const path = process.platform === "win32" ? Buffer.from(dir.replace(/^[a-z]:/, (d) => d.toUpperCase()), "utf16le") : dir;
  return createHash("sha256").update(path).digest("hex").slice(0, 32).replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));
}

test("browser extension: Open in BitFlow on a GitHub file lands in the Sandbox after a yes; the popup shows today", async ({ baseURL }) => {
  const ext = realpathSync(mkdtempSync(join(tmpdir(), "bitflow-ext-")));
  const built = spawnSync(process.execPath, [join(__dirname, "..", "..", "extensions", "browser", "build.mjs"), "--origin", baseURL!, "--out", ext], { encoding: "utf8" });
  expect(built.status, built.stderr).toBe(0);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "bitflow-profile-")), {
    channel: "chromium", baseURL, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  try {
    // GitHub, stubbed: a blob page and its raw file.
    const BLINKY = "module blinky(input clk, output reg led);\n  always @(posedge clk) led <= ~led;\nendmodule\n";
    await context.route("https://github.com/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/acme/cores/raw/main/rtl/blinky.v") return route.fulfill({ body: BLINKY, contentType: "text/plain", headers: { "Access-Control-Allow-Origin": "*" } });
      if (path === "/acme/cores/blob/main/rtl/blinky.v") return route.fulfill({ body: "<!doctype html><title>blinky.v</title><h1>blinky.v</h1>", contentType: "text/html" });
      return route.fulfill({ status: 404, body: "" });
    });
    const gh = await context.newPage();
    await gh.goto("https://github.com/acme/cores/blob/main/rtl/blinky.v");
    const [opened] = await Promise.all([context.waitForEvent("page"), gh.getByRole("button", { name: "Open in BitFlow" }).click()]);
    await expect(opened.getByText("blinky.v", { exact: true })).toBeVisible();
    expect(new URL(opened.url()).hash).toBe("");   // the file left the address bar once read
    await expect(opened.getByText("github.com", { exact: true })).toBeVisible();
    await expect(opened.getByLabel("The file")).toContainText("always @(posedge clk)");
    expect(await opened.evaluate(() => localStorage.getItem("bitflow_design_v"))).toBeNull();   // nothing written before the yes
    await opened.getByRole("button", { name: "Open in the Sandbox" }).click();
    await opened.waitForURL((u) => !u.pathname.startsWith("/import"));
    expect(await opened.evaluate(() => JSON.parse(localStorage.getItem("bitflow_design_v") ?? "null"))).toBe(BLINKY);

    // A damaged link opens nothing.
    await opened.goto("/import#bitflow-import=%%%");
    await expect(opened.getByText(/no file in this link/)).toBeVisible();

    // The popup: a wrong token is refused before any request; a learn token shows today.
    const page = await context.newPage();
    await register(page, `bx_${stamp}`);
    await page.getByLabel("Token name").fill("browser");
    await page.getByLabel(/Run check runs/).uncheck();
    await page.getByLabel(/Publish IP packages/).uncheck();
    await page.getByLabel(/Read your problems/).check();
    await page.getByRole("button", { name: "Make a token" }).click();
    const token = await page.getByLabel("Your new token").inputValue();
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId(ext)}/popup.html`);
    await popup.getByLabel("Personal access token").fill("bf_nope");
    await popup.getByRole("button", { name: "Sign in" }).click();
    await expect(popup.getByRole("alert")).toContainText("isn't a BitFlow token");
    await popup.getByLabel("Personal access token").fill(token);
    await popup.getByRole("button", { name: "Sign in" }).click();
    await expect(popup.getByText(/days? streak/)).toBeVisible();
    await expect(popup.getByRole("link", { name: /^Flashcards due: \d+$/ })).toHaveAttribute("href", `${new URL(baseURL!).origin}/review`);
    await popup.getByRole("button", { name: "Sign out" }).click();
    await expect(popup.getByLabel("Personal access token")).toBeVisible();
  } finally {
    await context.close();
  }
});
