/**
 * e2e/wave.spec.ts — Wave of the Day (/wave): a try goes as far as its first wrong cycle, tries survive a reload, solving earns XP
 * once, sharing gives nothing away, and neither the page nor its replies hold the answer or cycles nobody has reached.
 */
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const root = join(__dirname, ".."), stamp = Date.now().toString(36), base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";
const setup = () => JSON.parse(execFileSync("npx", ["tsx", "e2e/wave-setup.ts", stamp], { cwd: root, encoding: "utf8", shell: true, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" } }).trim().split("\n").pop()!) as { token: string; n: number; answer: string; par: number; y: number[]; wrong: string };

test("today's wave: a wrong try, a reload, the answer, and nothing given away", async ({ page, context }) => {
  test.slow();
  const { token, n, answer, par, y, wrong } = setup();
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await context.addCookies([{ name: "bitflow_session", value: token, url: base }]);
  const seen: string[] = []; page.on("response", async (r) => { if (/\/wave/.test(r.url())) seen.push(await r.text().catch(() => "")); });

  await page.goto("/wave");
  await expect(page.getByRole("heading", { name: "Wave of the Day" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);
  const line = page.getByLabel("Your line of Verilog"), run = page.getByRole("button", { name: "Run it" });
  await line.fill("nope & 1"); await expect(page.getByText(/There's no nope\. Use /)).toBeVisible(); await expect(run).toBeDisabled();

  await line.fill(wrong); await expect(page.getByText(/It fits everything you can see\./)).toBeVisible();
  const [reply] = await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/wave")), run.click()]), told = await reply.json();
  expect(told.right).toBeGreaterThanOrEqual(4); expect(told.right).toBeLessThan(15); expect(told.y).toEqual(y.slice(0, told.right + 1));
  await expect(page.getByRole("img", { name: `right for ${told.right} of 16 cycles` })).toBeVisible();
  await expect(page.getByText("Try 2 of 6.")).toBeVisible();
  await expect(page.getByText(`Right for ${told.right} cycles. In cycle ${told.right}, y is really ${y[told.right]}.`)).toBeVisible();
  // The same line again would only waste a try. The keyboard is back in the box.
  await expect(run).toBeDisabled(); await expect(line).toBeFocused();
  await page.reload(); await expect(page.getByText("Try 2 of 6.")).toBeVisible();

  // Up to here nothing sent to the browser held the whole output: not in the page, its data, or a reply.
  expect(seen.length).toBeGreaterThan(1);
  for (const s of seen) { expect(s).not.toContain(y.join(",")); expect(s).not.toContain(y.map((v) => v.toString(16)).join("")); }
  expect((await page.request.get(`/api/wave?n=${n + 1}`)).status()).toBe(404);
  // A missing page answers 200 here (the loading screen goes out first), so look for the puzzle itself. Today's page has one.
  const html = async (k: number) => (await page.request.get(`/wave/${k}`)).text();
  expect(await html(n)).toMatch(/\\"shown\\":\[/); expect(await html(n + 1)).not.toMatch(/\\"shown\\":\[/);
  expect((await page.request.post("/api/wave", { data: { n: n + 1, line: "1" } })).status()).toBe(400);
  expect(Object.keys(await (await page.request.get("/api/wave")).json()).sort()).toEqual(["day", "inputs", "kind", "n", "par", "shown", "width"]);

  await line.fill(`assign y = ${answer};`); await run.click();
  await expect(page.getByRole("heading", { name: `Solved in 2, with ${par} gate${par === 1 ? "" : "s"}: par` })).toBeVisible();
  await expect(page.getByText("+20 XP.")).toBeVisible();
  await page.getByRole("button", { name: "Share the squares" }).click(); await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const shared = await page.evaluate(() => navigator.clipboard.readText().then((t) => t.replace(/\r/g, "")));   // Windows puts \r\n on its clipboard
  expect(shared).toMatch(new RegExp(`^BitFlow Wave ${n}: 2/6, ${par} gates? \\(par\\)\\n(🟩)+🟥(⬛)+\\n(🟩){16}\\nhttp`, "u")); expect(shared).not.toContain(answer);
  // Once a day: the same answer from another browser earns nothing more.
  expect(await (await page.request.post("/api/wave", { data: { n, line: answer } })).json()).toMatchObject({ ok: true, right: 16, xp: 0 });
});
