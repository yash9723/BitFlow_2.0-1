/**
 * e2e/admin.spec.ts — the staff console (app/admin, lib/admin-rules.ts): an admin's old /admin#hash link lands on its
 * section, the jump box finds an account, the account's timeline shows a page the student visited, a staff message
 * reaches the student as "From BitFlow staff", a 7-day suspension blocks sign-in with its reason and lifting it lets
 * them back in; a moderator reads activity but can't suspend or open System; a student gets 403; and the redesigned
 * /about, /socials and /search render without console errors.
 *
 * Staff roles can't be granted through the site without another admin, so the test promotes its own fresh accounts
 * straight in the e2e database (prisma db execute, DATABASE_URL as the site uses it). Skipped against a remote site.
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const PASSWORD = "admin-console-test-1";
// The page counter skips headless browsers (app/api/analytics), so look like a normal one.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const remote = !!process.env.E2E_BASE_URL && !/127\.0\.0\.1|localhost/.test(process.env.E2E_BASE_URL);

function setRole(username: string, role: "ADMIN" | "MODERATOR") {
  execSync("npx prisma db execute --stdin --schema prisma/schema.prisma", {
    cwd: path.resolve(__dirname, ".."),
    input: `UPDATE "User" SET "role" = '${role}' WHERE "username" = '${username}';`,
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" },
    stdio: ["pipe", "ignore", "inherit"],
  });
}

async function register(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext({ userAgent: UA })).newPage();
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/dashboard", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill(PASSWORD);
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("1995");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/profile") || url.pathname.startsWith("/dashboard"), { timeout: 90_000 });
  return page;
}

/** fetch from inside the page, so it carries the page's session cookie. */
const call = (page: Page, method: string, url: string, body?: unknown) =>
  page.evaluate(async ([m, u, b]) => {
    const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
    return { status: r.status, body: await r.json().catch(() => null) };
  }, [method, url, body] as const);

test.skip(remote, "promotes accounts directly in the local e2e database");

test("staff console: sections, jump box, timeline, message, suspend, moderator limits", async ({ browser }) => {
  test.setTimeout(300_000);
  const studentName = `stu_${stamp}`, adminName = `adm_${stamp}`, modName = `mod_${stamp}`;

  const student = await register(browser, studentName);
  await student.goto("/explore", { waitUntil: "networkidle" });            // a page visit for the timeline
  expect((await call(student, "GET", "/api/admin/activity")).status).toBe(403);

  const admin = await register(browser, adminName);
  setRole(adminName, "ADMIN");

  // An old hash link lands on its section, and the sidebar marks it.
  await admin.goto("/admin#reports", { waitUntil: "networkidle" });
  await admin.waitForURL((u) => u.pathname === "/admin/reports");
  const nav = admin.getByRole("navigation", { name: "Console sections" });
  await expect(nav.getByRole("link", { name: "Reports" })).toHaveAttribute("aria-current", "page");

  // Where newcomers stop: totals for staff who may export, nobody's name, and nothing for a student.
  expect((await call(student, "GET", "/api/admin/newcomers")).status).toBe(403);
  const steps = (await call(admin, "GET", "/api/admin/newcomers?days=7")).body; expect(steps.days).toBe(7); expect(steps.steps.map((s: { id: string }) => s.id)).toEqual(["joined", "tried", "submitted", "solved", "returned"]); expect(steps.steps[0].people).toBeGreaterThan(0); expect(JSON.stringify(steps)).not.toContain(studentName);
  await nav.getByRole("link", { name: "Analytics" }).click(); await expect(admin.getByText("Where newcomers stop")).toBeVisible(); await expect(admin.getByText("Made an account", { exact: true })).toBeVisible(); await admin.getByRole("button", { name: "90 days" }).or(admin.getByRole("radio", { name: "90 days" })).first().click(); await expect(admin.getByText("Came back another day")).toBeVisible();
  if (process.env.SHOT) await admin.screenshot({ path: process.env.SHOT });

  // The jump box finds the student; their timeline shows the visit.
  await admin.keyboard.press("/");
  await admin.getByRole("combobox", { name: "Jump to a section or an account" }).fill(studentName);
  await admin.getByRole("option", { name: new RegExp(`@${studentName}`) }).click();
  await admin.waitForURL((u) => u.pathname.startsWith("/admin/users/"));
  const studentId = admin.url().split("/").pop()!;
  await expect(admin.getByRole("heading", { name: `@${studentName}` })).toBeVisible();
  await expect(admin.getByRole("list", { name: "Activity" }).getByText("/explore").first()).toBeVisible();

  // A staff message reaches the student without naming the sender.
  await admin.getByRole("button", { name: "Message", exact: true }).click();
  const dialog = admin.getByRole("dialog");
  await dialog.getByLabel("Message").fill("Please read the contest rules before your next entry.");
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(admin.getByText("Message sent.")).toBeVisible();
  const notes = await call(student, "GET", "/api/notifications");
  expect(notes.body.items.map((n: { text: string }) => n.text)).toContain("From BitFlow staff: Please read the contest rules before your next entry.");

  // Suspend for 7 days with a reason: sign-in is refused with the date and reason; lifting it lets them back in.
  await admin.getByRole("button", { name: "Suspend…" }).click();
  await dialog.getByLabel("How long").selectOption("7");
  await dialog.getByLabel(/Reason/).fill("Sharing contest answers");
  await dialog.getByRole("button", { name: "Suspend", exact: true }).click();
  await expect(admin.getByText(/Suspended until .*Sharing contest answers/)).toBeVisible();
  const login = () => call(student, "POST", "/api/auth/login", { username: studentName, password: PASSWORD, role: "STUDENT" });
  const refused = await login();
  expect(refused.status).toBe(403);
  expect(refused.body.error).toMatch(/suspended until \d{4}-\d{2}-\d{2}: Sharing contest answers/);
  await admin.getByRole("button", { name: "Lift suspension" }).click();
  await dialog.getByRole("button", { name: "Lift suspension" }).click();
  await expect(admin.getByText("Suspension lifted.")).toBeVisible();
  expect((await login()).status).toBe(200);

  // The audit trail has all three, against the student.
  const audit = await call(admin, "GET", `/api/admin/audit?target=${studentId}`);
  const actions = audit.body.entries.map((e: { action: string }) => e.action);
  expect(actions).toEqual(expect.arrayContaining(["admin.user.message", "admin.user.ban", "admin.user.unban"]));

  // A moderator reads activity and messages, but can't suspend, and System sends them back to the console.
  const mod = await register(browser, modName);
  setRole(modName, "MODERATOR");
  expect((await call(mod, "GET", `/api/admin/activity?user=${studentId}`)).status).toBe(200);
  expect((await call(mod, "PATCH", `/api/admin/users/${studentId}`, { action: "ban", reason: "testing limits", days: 1 })).status).toBe(403);
  expect((await call(mod, "PATCH", `/api/admin/users/${studentId}`, { action: "message", text: "Hello from a moderator." })).status).toBe(200);
  await mod.goto("/admin/system", { waitUntil: "networkidle" });
  await mod.waitForURL((u) => u.pathname === "/admin");
  await expect(mod.getByRole("navigation", { name: "Console sections" }).getByRole("link", { name: "System" })).toHaveCount(0);
});

test("about, socials and search render cleanly", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/about", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("browser");
  await expect(page.getByRole("heading", { name: "Founders" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Open LinkedIn/ })).toHaveAttribute("href", /linkedin\.com\/company\/bitflow-vlsi-community/);
  await page.goto("/socials", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Follow BitFlow");
  await expect(page.getByRole("list", { name: "BitFlow on social media" }).first()).toBeVisible();   // the footer row
  await page.goto("/search", { waitUntil: "networkidle" });
  await expect(page.getByRole("search")).toBeVisible();
  expect(errors).toEqual([]);
});
