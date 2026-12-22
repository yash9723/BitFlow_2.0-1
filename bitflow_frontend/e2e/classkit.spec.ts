/**
 * e2e/classkit.spec.ts — the six-week CPU lab: a teacher makes the class with one button and gets six assignments a week
 * apart; a student joins with the code; their race entries tick both milestones in the grid and the CSV; a browser can't
 * tick them; the teacher sees the student's username on the class board, and the student's public pseudonym stays public.
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { expect, test } from "@playwright/test";

const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";
test("class kit: from one button to a graded race", async ({ browser }) => {
  test.skip(!/127\.0\.0\.1|localhost/.test(base), "needs the e2e database");
  test.setTimeout(120_000);
  const { teacher, student, name } = JSON.parse(execSync(`npx tsx e2e/classkit-setup.ts ${Date.now().toString(36)}`, {
    cwd: path.resolve(__dirname, ".."), env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" },
  }).toString().trim().split("\n").pop()!) as Record<string, string>;
  const as = async (token: string) => { const c = await browser.newContext({ baseURL: base }); await c.addCookies([{ name: "bitflow_session", value: token, url: base }]); return c.newPage(); };

  const t = await as(teacher);
  await t.goto("/core/teach");
  await expect(t.getByRole("heading", { name: /^Week 6\. Make it better/ })).toBeVisible();
  await t.getByLabel("Class name").fill("CPU lab, e2e");
  await t.getByRole("button", { name: "Create this class" }).click();
  await t.waitForURL("**/classes/*");
  await expect(t.getByRole("heading", { level: 3 })).toHaveText([/^Week 1: The ALU/, /^Week 2/, /^Week 3/, /^Week 4/, /^Week 5: Race it/, /^Week 6: Make it better/]);
  const id = t.url().split("/").pop()!;
  const { classroom, progress } = await t.evaluate((x) => fetch(`/api/classes/${x}`).then((r) => r.json()), id);
  const due = progress.assignments.map((a: { dueAt: string }) => Date.parse(a.dueAt));
  for (let i = 1; i < 6; i++) expect(due[i] - due[i - 1]).toBe(7 * 86_400_000);
  expect(await t.evaluate(() => fetch("/api/classes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "x", kit: "core", start: "not a date" }) }).then((r) => r.status))).toBe(400);

  const s = await as(student);
  await s.goto("/classes");
  await s.getByLabel("Class code from your teacher").fill(classroom.joinCode);
  await s.getByRole("button", { name: "Join" }).click();
  await s.waitForURL("**/classes/*");
  await expect(s.getByText("Solved on time")).toHaveCount(2);
  await expect(s.getByRole("list", { name: "Top three" }).getByText("you", { exact: true })).toBeVisible();
  expect(await s.evaluate(() => fetch("/api/progress/lessons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: [{ kind: "core", slug: "race", done: true }] }) }).then((r) => r.status))).toBeGreaterThanOrEqual(400);

  await t.reload();
  await expect(t.getByRole("list", { name: "Top three" }).getByText(name)).toBeVisible();
  const csv = await t.evaluate((x) => fetch(`/api/classes/${x}?format=csv`).then((r) => r.text()), id);
  expect(csv.split("\r\n")[1]).toBe(`${name},not yet,not yet,not yet,not yet,not yet,not yet,on time,on time,2,0,0`);
  // The same child is "Student xxxx" to everyone else.
  const open = await t.evaluate(() => fetch("/api/core/league").then((r) => r.text()));
  expect(open).not.toContain(name);
});
