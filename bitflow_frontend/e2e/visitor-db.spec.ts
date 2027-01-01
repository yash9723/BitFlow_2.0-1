/**
 * e2e/visitor-db.spec.ts — a visitor who isn't signed in must not wake the database by opening a page they, or a
 * crawler, has already seen (lib/public-cache.ts says why). Opens every public page twice and counts the queries the
 * site's Prisma client sends the second time; then checks that a change still shows at once.
 *
 * Needs the site's log: start it with DEBUG=prisma:client:libraryEngine, its output going to SITE_LOG.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const LOG = process.env.SITE_LOG;
const queries = () => (readFileSync(LOG!, "utf8").match(/sending request/g) ?? []).length;
const settle = () => new Promise((r) => setTimeout(r, 400));   // the log is written a moment after the answer

/** Pages that must always be current: a profile or a design made private has to vanish at once. */
const LIVE = /^\/(u|s|verify|replay|search)(\/|\?|$)/;
/** Public, but not in the sitemap; and what the pages above ask for once they are open. */
const MORE = ["/arena", "/interview", "/leagues", "/core/league", "/explore?sort=new", "/announcements", "/achievements", "/ip",
              "/api/notice", "/api/problems?level=Verilog%20Beginner", "/api/leaderboard", "/api/leaderboard?period=week", "/api/chip", "/api/sumo", "/api/core/league", "/api/heist", "/api/auth/me"];

test.skip(!LOG, "SITE_LOG isn't set");
test.setTimeout(900_000);

test("the second visit to a public page runs no database query", async ({ request }) => {
  const map = await (await request.get("/sitemap.xml")).text();
  const pages = [...new Set([...[...map.matchAll(/<loc>https?:\/\/[^/<]+([^<]*)/g)].map((m) => m[1] || "/"), ...MORE])].filter((p) => !LIVE.test(p));
  expect(pages.length).toBeGreaterThan(200);
  const open = async (path: string) => { const res = await request.get(path); expect(res.status(), path).toBeLessThan(400); };
  for (let i = 0; i < pages.length; i += 8) await Promise.all(pages.slice(i, i + 8).map(open));
  await settle();
  expect(queries(), "the log shows no queries at all: is DEBUG set?").toBeGreaterThan(0);

  const woke: string[] = [];
  const before = queries();
  for (let i = 0; i < pages.length; i += 8) await Promise.all(pages.slice(i, i + 8).map(open));
  await settle();
  // Only when something did ask: go through them one at a time to name the pages.
  if (queries() > before) for (const path of pages) {
    // A page another test left open may be asking for itself, so a page only counts when every try finds a query.
    let asked = 0;
    for (let i = 0; i < 3; i++) { const was = queries(); await open(path); await settle(); if (queries() === was) { asked = 0; break; } asked = queries() - was; }
    if (asked) woke.push(`${path} (${asked})`);
  }
  expect(woke, "these pages asked the database again").toEqual([]);
});

/** Straight into the test database, as admin.spec.ts does: staff roles and XP can't be handed out through the site. */
function sql(input: string) {
  execSync("npx prisma db execute --stdin --schema prisma/schema.prisma", {
    cwd: path.resolve(__dirname, ".."), input, stdio: ["pipe", "ignore", "inherit"],
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" },
  });
}
async function register(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?mode=register&next=/dashboard", { waitUntil: "networkidle" });
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`${username}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("Visitor-check-2026");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("1995");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 90_000 });
  return page;
}
const call = (page: Page, method: string, url: string, body: unknown) => page.evaluate(async ([m, u, b]) => {
  const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, url, body] as const);

test("a hidden profile, a takedown and a ban show on a visitor's next load", async ({ browser, request }) => {
  const tag = Math.random().toString(36).slice(2, 8), name = `seen_${tag}`, staffName = `staff_${tag}`, title = `Adder ${tag}`, slug = `adder-${tag}`;
  const person = await register(browser, name), staff = await register(browser, staffName);
  sql(`UPDATE "User" SET "role" = 'ADMIN' WHERE "username" = '${staffName}';
       UPDATE "UserXp" SET "totalXp" = 999999 WHERE "userId" = (SELECT "id" FROM "User" WHERE "username" = '${name}');`);
  type Entry = { username: string; profile: boolean };
  const onBoard = async () => ((await (await request.get("/api/leaderboard")).json()).entries as Entry[]).find((e) => e.username === name);
  const onExplore = async () => (await (await request.get("/explore?sort=new")).text()).includes(slug);

  expect((await call(person, "PATCH", "/api/profile", { publicProfile: true })).status).toBe(200);
  const shared = await call(person, "POST", "/api/share", { title, designCode: "module s(input a, output y);\n  assign y = a;\nendmodule\n", testbenchCode: "module tb; endmodule\n" });
  expect((await call(person, "PATCH", `/api/share/${shared.body.id}`, { slug, public: true })).status).toBe(200);
  for (let i = 0; i < 2; i++) { expect((await onBoard())?.profile).toBe(true); expect(await onExplore()).toBe(true); }   // the second time from the cache

  expect((await call(person, "PATCH", "/api/profile", { publicProfile: false })).status).toBe(200);
  expect((await onBoard())?.profile).toBe(false);
  expect((await call(person, "PATCH", "/api/profile", { publicProfile: true })).status).toBe(200);
  expect((await onBoard())?.profile).toBe(true);

  expect(await onExplore()).toBe(true);
  const down = await call(staff, "PATCH", "/api/admin/content", { kind: "repo", id: shared.body.id, action: "hide", reason: "checking that it shows at once" });
  expect(down.status, JSON.stringify(down.body)).toBe(200);
  expect(await onExplore()).toBe(false);

  const found = await staff.evaluate(async (q) => (await (await fetch(`/api/admin/users?q=${q}`)).json()) as { users: { id: string; username: string }[] }, name);
  const id = found.users.find((u) => u.username === name)!.id;
  const ban = await call(staff, "PATCH", `/api/admin/users/${id}`, { action: "ban", reason: "checking that it shows at once", days: 1 });
  expect(ban.status, JSON.stringify(ban.body)).toBe(200);
  expect(await onBoard()).toBeUndefined();
});
