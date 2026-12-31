/**
 * e2e/sumo.spec.ts — Gate Sumo (/sumo): the ring works out the same bouts in a browser as on the server, anyone can practise,
 * mistakes are explained, a robot is entered and ranked, and nobody is ever sent someone else's code or gates.
 * CI draws 3D without a graphics card, so nothing here depends on what the canvas shows.
 */
import { changeThroughSite } from "./site-write";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { transformSync } from "esbuild";

const root = join(__dirname, ".."), stamp = Date.now().toString(36);
const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
const setCode = async (page: Page, text: string) => {
  await page.waitForFunction(() => (window as any).monaco?.editor.getEditors().length > 0);
  await page.evaluate((t) => { const ed = (window as any).monaco.editor.getEditors()[0]; ed.executeEdits("e2e", [{ range: ed.getModel().getFullModelRange(), text: t }]); }, text);
};
const js = (file: string) => transformSync(readFileSync(join(root, file), "utf8"), { loader: "ts", format: "cjs" }).code;

test("a browser works out the same 1,002 bouts as the server", async ({ page }) => {
  await page.goto("/robots.txt");   // any page of the site without scripts of its own
  const got = await page.evaluate(async ([ring, bouts]) => {
    const load = (code: string) => { const m = { exports: {} as any }; new Function("module", "exports", code)(m, m.exports); return m.exports; };
    const b = load(bouts); return [await b.fingerprint(load(ring)), b.BOUTS];
  }, [js("lib/sumo/ring.ts"), js("scripts/sumo-bouts.ts")]);
  expect(got[0]).toBe(got[1]);
});

test("anyone can practise, and mistakes are explained", async ({ page }) => {
  test.slow();   // the first fight downloads Yosys (~6 MB)
  await quiet(page);
  await page.goto("/sumo");
  const player = page.getByTestId("bout-player");
  await expect(player.getByText("Yokozuna", { exact: true })).toBeVisible();
  // The page scrolls inside <body>: a taller <html> could be scrolled into nothing.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);
  await page.getByRole("button", { name: "Fight", exact: true }).click();
  await expect(page.getByText(/You take 9 of 9 points against Pushover/)).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText(/^About \d+ gates: Feather\.$/)).toBeVisible();
  await expect(player.getByText("Your robot", { exact: true })).toBeVisible();
  // To the end of the bout: who won, in words.
  await player.getByLabel("Time in this bout").focus();
  await page.keyboard.press("End");
  await expect(player.getByRole("status")).toHaveText(/Pushover is out after [\d.]+ s\. 3 points to Your robot\./);

  await setCode(page, "module sumo (input clk, output [2:0] motor_l, output [3:0] motor_r);\n  assign motor_l = 1, motor_r = 1;\nendmodule\n");
  await page.getByRole("button", { name: "Fight", exact: true }).click();
  await expect(page.getByText(/Check motor_l \(output, 4 bits\)/)).toBeVisible({ timeout: 60_000 });
  await setCode(page, "module sumo (input clk, output reg [3:0] motor_l = 5, output [3:0] motor_r);\n  assign motor_r = 1;\nendmodule\n");
  await page.getByRole("button", { name: "Fight", exact: true }).click();
  await expect(page.getByText(/motor_l starts at 5\. Registers start at 0 here/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" }).last()).toHaveAttribute("href", "/login?next=/sumo");
});

test("a robot is entered, ranked and watched, and nobody gets its code", async ({ page, context }) => {
  test.setTimeout(240_000);
  const { token, ids } = JSON.parse(execFileSync("npx", ["tsx", "e2e/sumo-setup.ts", stamp], { cwd: root, encoding: "utf8", shell: true, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" } }).trim().split("\n").pop()!) as { token: string; ids: string[] };
  const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";
  await changeThroughSite(base, token);   // the robots were put straight into the database
  await quiet(page);

  // As a guest: robots and records, never code or gates. A 15-year-old's name stays out of it.
  const open = await (await page.request.get("/api/sumo")).text();
  expect(open).toContain(ids[0]);
  expect(open).not.toContain("secret"); expect(open).not.toContain("$_AND_"); expect(open).not.toContain(`sumo4_${stamp}`);
  expect((await page.request.post("/api/sumo", { data: { code: "module sumo; endmodule" } })).status()).toBe(401);
  const seen: string[] = []; page.on("response", async (r) => { if (/\/sumo/.test(r.url()) && !r.url().includes("/_next/")) seen.push(await r.text().catch(() => "")); });
  await page.goto(`/sumo/watch/${ids[0]}/${ids[4]}`);
  await expect(page.getByTestId("bout-player").getByText(/^Student /)).toBeVisible();
  expect(seen.length).toBeGreaterThan(0);
  for (const s of seen) { expect(s).not.toContain("$_"); expect(s).not.toContain("secret"); }

  await context.addCookies([{ name: "bitflow_session", value: token, url: base }]);
  await page.goto("/sumo");
  await page.getByRole("button", { name: "Enter the ring" }).click();
  await expect(page.getByText(/\d+(st|nd|rd|th) of \d+ in Feather/)).toBeVisible({ timeout: 120_000 });
  await expect(page.getByRole("heading", { name: "Your robots" })).toBeVisible();
  // The same robot again, and one too heavy for the class it asks for.
  await page.getByRole("button", { name: "Enter the ring" }).click();
  await expect(page.getByText("You've already entered this one.")).toBeVisible({ timeout: 60_000 });
  const heavy = await page.evaluate(async () => (await fetch("/api/sumo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "feather", code: "module sumo (input clk, input [3:0] rim, output reg [3:0] motor_l, output reg [3:0] motor_r); reg [31:0] m; always @(posedge clk) begin m <= {m[30:0], ^m ^ rim[0]}; motor_l <= m[3:0]; motor_r <= m[31:28]; end endmodule" }) })).json());
  expect(heavy).toMatchObject({ ok: false }); expect(heavy.message).toMatch(/weighs \d+ gates, and Feather stops at 100/);
});
