/**
 * e2e/scripts.spec.ts — Python for chip engineers (/scripts). A visitor runs the example, breaks it, sees the line, stops a script that never ends, and gets a task right for the files they see,
 * but can't have it checked. A learner's script that only fits the sample is refused, the right one earns XP once, and a ticket is no use to anybody else. The hidden files never arrive with a page.
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { RIGHT } from "../scripts/python/answers";

const remote = !!process.env.E2E_BASE_URL && !/127\.0\.0\.1|localhost/.test(process.env.E2E_BASE_URL), base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";
const learner = () => (JSON.parse(execSync(`npx tsx e2e/firmware-setup.ts ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, { cwd: path.resolve(__dirname, ".."), env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" } }).toString().trim().split("\n").pop()!) as { token: string }).token;
const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }), out = (page: Page) => page.getByRole("log", { name: "Output" }), code = (page: Page) => page.getByRole("textbox", { name: "Your Python" }), LONG = { timeout: 90_000 };      // Python is 5.6 MB the first time

test("scripts: a visitor runs Python on a real report, and sees what went wrong and where", async ({ page }) => {
  test.setTimeout(180_000); await quiet(page); const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message)); await page.goto("/scripts"); await expect(page.getByLabel("The file setup.rpt")).toContainText("report_checks -path_delay max (Setup)");
  await button(page, "Run").click(); await expect(out(page)).toContainText(/-0\.40 ns\s+#+\s+too slow/, LONG);
  await code(page).fill('x = 1\nprint("a")\nprint(open("nothing.rpt").read())\n'); await code(page).press("Control+Enter"); await expect(out(page)).toContainText(/a\s*Line 3: FileNotFoundError: .*nothing\.rpt/);
  await code(page).fill("for i in range(3)\n    print(i)\n"); await button(page, "Run").click(); await expect(out(page)).toContainText("Line 1: SyntaxError: expected ':'");
  await code(page).fill("while True:\n    pass\n"); await button(page, "Run").click(); await button(page, "Stop").click(); await expect(out(page)).toContainText("Stopped."); await code(page).fill("print(6 * 7)"); await button(page, "Run").click(); await expect(out(page)).toContainText("42", LONG);
  // Enter keeps the indent and adds one after a colon; Tab makes one, and after Escape it moves on.
  await code(page).fill(""); await code(page).pressSequentially("for i in range(2):"); await code(page).press("Enter"); await code(page).pressSequentially("if i:"); await code(page).press("Enter"); await code(page).pressSequentially("print(i)"); await expect(code(page)).toHaveValue("for i in range(2):\n    if i:\n        print(i)"); await code(page).press("Backspace"); await code(page).press("Tab"); await expect(code(page)).toHaveValue("for i in range(2):\n    if i:\n        print(i    "); await code(page).press("Escape"); await code(page).press("Tab"); await expect(code(page)).not.toBeFocused(); expect(errors).toEqual([]);
});

test("scripts: a path of the report runs through the chip it's about, and can be found in the report", async ({ page }) => {
  await quiet(page); await page.goto("/scripts"); const chip = page.getByRole("region", { name: "The chip behind the report" }), which = chip.getByRole("slider", { name: "Which path" }); await expect(chip.getByRole("heading", { name: "Path 1 of 60" })).toBeVisible({ timeout: 40_000 }); await expect(chip).toContainText("0.36 ns too late"); await expect(chip.getByRole("listitem").filter({ hasText: "fanout29" })).toContainText("0.99");
  await which.focus(); await page.keyboard.press("End"); await expect(chip.getByRole("heading", { name: "Path 60 of 60" })).toBeVisible(); await expect(chip).toContainText("to spare"); await page.keyboard.press("Home"); await button(page, "Show it in the report").click(); const mark = page.getByLabel("The file setup.rpt").locator("mark"); await expect(mark).toContainText("Startpoint: rst"); await expect(mark).toContainText("-0.364563"); await expect(mark).toBeInViewport();
  await page.goto("/scripts/where"); await expect(chip.getByRole("heading", { name: "The path in this report" })).toBeVisible({ timeout: 40_000 }); await expect(chip.getByRole("slider")).toHaveCount(0); await page.goto("/scripts/uart"); await expect(button(page, "Run")).toBeVisible(); await expect(chip).toHaveCount(0);
});

test("scripts: a visitor solves a task for the files on the page, and can't have it checked", async ({ page, request }) => {
  test.setTimeout(180_000); await quiet(page); const seen: string[] = []; page.on("response", async (r) => { if (/_next|scripts/.test(r.url())) seen.push(await r.text().catch(() => "")); });
  await page.goto("/scripts"); await page.getByRole("link", { name: /Nine corners/ }).click(); await expect(page.getByRole("heading", { level: 1, name: "Nine corners" })).toBeVisible(); await expect(page.getByText("18 files")).toBeVisible(); await page.getByRole("combobox").selectOption("sta/nom_ss_100C_1v60/hold.rpt"); await expect(page.getByLabel("The file sta/nom_ss_100C_1v60/hold.rpt")).toContainText("(Hold)");
  await button(page, "What it should print for these files").click(); await expect(page.getByText(/^setup max_ss_100C_1v60 rd_data\[0\] -1\.236/)).toBeVisible(); await code(page).fill(RIGHT.corners); await button(page, "Run").click(); await expect(page.getByText("Right for these files.")).toBeVisible(LONG); await expect(button(page, "Check my answer")).toHaveCount(0); await expect(page.getByRole("link", { name: "Sign in", exact: true }).last()).toHaveAttribute("href", /next=%2Fscripts%2Fcorners/);
  expect(seen.length).toBeGreaterThan(0); for (const s of [...seen, await page.content()]) expect(/H4sIA[A-Za-z0-9+/]{200}/.test(s)).toBe(false); for (const p of ["draw", "check"]) expect((await request.post(`${base}/api/scripts/${p}`, { data: { id: "corners" } })).status()).toBe(401);
});

test("scripts: an answer that only fits the sample is refused, the right one earns XP once", async ({ page, context, browser }) => {
  test.skip(remote, "needs the e2e database for a learner"); test.setTimeout(240_000); await quiet(page); await context.addCookies([{ name: "bitflow_session", value: learner(), url: base }]); await page.goto("/scripts/failing");
  await code(page).fill('print("paths 60\\nfailing 24\\nworst -0.365")'); await button(page, "Run").click(); await expect(page.getByText(/^Right for these files\. Now have it checked on other chips\./)).toBeVisible(LONG); await button(page, "Check my answer").click(); await expect(page.getByText("Not yet")).toBeVisible(LONG); await expect(page.getByText(/chip, line \d is ".+"\. It should be ".+"\./)).toBeVisible();
  await code(page).fill(RIGHT.failing.replace("float(line.split()[0])", 'float(line.split()[0]) if "MET" not in line else float(line.split()[9])')); await button(page, "Check my answer").click(); await expect(page.getByRole("log", { name: "Output" })).toContainText(/Line 4: IndexError/, LONG);
  await code(page).fill(RIGHT.failing); await button(page, "Check my answer").click(); await expect(page.getByText("That's it")).toBeVisible(LONG); await expect(page.getByText("Right on 5 sets of files that you haven't seen.")).toBeVisible(); await expect(page.getByText("+15 XP")).toBeVisible(); await button(page, "Check my answer").click(); await expect(page.getByText("+15 XP")).toHaveCount(0); await expect(page.getByText("That's it")).toBeVisible(LONG);
  await page.goto("/scripts"); await expect(page.getByRole("link", { name: /How bad is it/ })).toContainText("Solved"); await page.goto("/scripts/failing"); await expect(code(page)).toHaveValue(RIGHT.failing);
  const call = (p: Page, path: string, body: unknown) => p.evaluate(([u, b]) => fetch(u as string, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() })), [`/api/scripts/${path}`, body] as const), { ticket } = (await call(page, "draw", { id: "wave" })).body as { ticket: string }, other = await browser.newContext(); await other.addCookies([{ name: "bitflow_session", value: learner(), url: base }]); const them = await other.newPage(); await them.goto(`${base}/scripts`);
  for (const [who, b, status] of [[them, { id: "wave", ticket, outputs: [], source: "" }, 409], [page, { id: "area", ticket, outputs: [], source: "" }, 409], [page, { id: "wave", ticket: `${ticket}x`, outputs: [], source: "" }, 409], [page, { id: "wave", ticket, outputs: "no", source: "" }, 400], [page, { id: "nothing", ticket, outputs: [], source: "" }, 404]] as const) expect(await call(who, "check", b)).toMatchObject({ status }); expect(await call(page, "check", { id: "wave", ticket, outputs: [], source: "" })).toMatchObject({ status: 200, body: { right: false, xp: 0 } }); await other.close();
});

test("scripts: every task can be solved on its page", async ({ page }) => {
  test.setTimeout(240_000); await quiet(page); await page.goto("/scripts"); const tasks = await page.locator('main a[href^="/scripts/"]').evaluateAll((l) => l.map((a) => a.getAttribute("href")!.split("/")[2])); expect([...tasks].sort()).toEqual(Object.keys(RIGHT).sort());
  for (const id of tasks) await test.step(id, async () => { await page.goto(`/scripts/${id}`); await code(page).fill(RIGHT[id]); await button(page, "Run").click(); await expect(page.getByText("Right for these files."), id).toBeVisible(LONG); });
});

test("scripts: a phone shows it all without scrolling sideways", async ({ page }) => {
  await quiet(page); await page.setViewportSize({ width: 390, height: 844 }); for (const p of ["/scripts", "/scripts/corners", "/scripts/wave", "/scripts/fanout", "/scripts/bugs"]) { await page.goto(p); await expect(button(page, "Run")).toBeEnabled(); expect(await page.evaluate(() => document.documentElement.scrollWidth), p).toBeLessThanOrEqual(390); }
});
