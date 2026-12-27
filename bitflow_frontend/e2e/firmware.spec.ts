/**
 * e2e/firmware.spec.ts — C on the CPU you built (/firmware). A visitor runs the ready-made programs, types to one, presses a button of another, stops it and goes on by a line, but can't
 * compile. A learner's mistake is shown on its line, a wrong answer is told what the board did, the right one earns XP once; on their own CPU (wrong on purpose here) the first wrong
 * step is named. No page holds how a task is judged. (No "networkidle": Playwright never counts a page with a running worker as idle.)
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { RIGHT } from "../scripts/firmware/programs";

const remote = !!process.env.E2E_BASE_URL && !/127\.0\.0\.1|localhost/.test(process.env.E2E_BASE_URL), base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";
const setup = () => (JSON.parse(execSync(`npx tsx e2e/firmware-setup.ts ${Date.now().toString(36)}`, { cwd: path.resolve(__dirname, ".."), env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" } }).toString().trim().split("\n").pop()!) as { token: string }).token;
const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }), log = (page: Page) => page.getByRole("log", { name: "What the board sends" }), leds = (page: Page) => page.getByRole("img", { name: /^(LEDs on: |All LEDs off)/ });

test("firmware: a visitor runs the programs, types to one and steps through it", async ({ page }) => {
  await quiet(page); const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/firmware"); await expect(log(page)).toContainText("Look at the LEDs.", { timeout: 30_000 }); await expect(leds(page)).toHaveAccessibleName(/LEDs on: \d/);
  await button(page, "Type to it").click(); await expect(log(page)).toContainText("Type something and press Enter."); await page.getByRole("textbox", { name: "Send to the board" }).fill("hello, board"); await button(page, "Send").click(); await expect(log(page)).toContainText("HELLO, BOARD");
  await button(page, "Pause").click(); await expect(page.getByText(/^Paused/)).toBeVisible(); const where = page.getByText(/^Paused at line \d+$/); await button(page, "Next line").click(); await expect(where).toBeVisible(); const was = await where.innerText(); await button(page, "Next line").click(); await expect(where).not.toHaveText(was);
  await button(page, "Go on").click(); await expect(page.getByText(/^Running/)).toBeVisible();
  await button(page, "How fast are you?").click(); await expect(leds(page)).toHaveAccessibleName("LEDs on: 0, 1, 2, 3, 4, 5, 6, 7", { timeout: 30_000 }); await button(page, "Button 1, F2").focus(); await page.keyboard.down("Space"); await expect(log(page)).toContainText(/\d+ ms\. Best: \d+ ms\./); await page.keyboard.up("Space");
  await expect(page.getByRole("textbox", { name: "Your C" })).toHaveAttribute("readonly", ""); await expect(page.getByRole("link", { name: "Sign in", exact: true }).last()).toHaveAttribute("href", /\/login\?next=%2Ffirmware/); expect(errors).toEqual([]);
});

test("firmware: the board's own button works in the picture, and the pins show what the program did", async ({ page }) => {
  await quiet(page); await page.goto("/firmware"); await expect(leds(page)).toHaveAccessibleName(/LEDs on: \d/, { timeout: 30_000 }); for (const name of ["10 ms", "100 ms", "1 s"]) { await button(page, name).click(); await expect(button(page, name)).toHaveAttribute("aria-pressed", "true"); }
  const ink = () => page.evaluate(() => { const c = [...document.querySelectorAll("canvas")].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).pop()!, d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n; }); await expect.poll(ink).toBeGreaterThan(400);
  await button(page, "How fast are you?").click(); await expect(leds(page)).toHaveAccessibleName("LEDs on: 0, 1, 2, 3, 4, 5, 6, 7", { timeout: 30_000 }); const b = (await page.locator("button[aria-hidden]").nth(1).boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await expect(button(page, "Button 1, F2")).toHaveAttribute("aria-pressed", "true"); await expect(page.locator("button[aria-hidden]").nth(1)).toHaveCSS("background-image", /pressed\.webp/); await page.mouse.up(); await expect(log(page)).toContainText(/ms/);
});

test("firmware: a visitor can read a task but not compile, and no page says how it's judged", async ({ page, request }) => {
  await quiet(page); await page.goto("/firmware"); const seen: string[] = []; page.on("response", async (r) => { if (/_next|firmware/.test(r.url())) seen.push(await r.text().catch(() => "")); });
  await page.getByRole("link", { name: /Buttons bounce/ }).click(); await expect(page.getByRole("heading", { level: 1, name: "Buttons bounce" })).toBeVisible(); await expect(button(page, "Compile and run")).toBeDisabled(); await expect(button(page, "Check my answer")).toHaveCount(0);
  await button(page, "Give me a hint").click(); await expect(page.getByText(/Counting every change from 0 to 1/)).toBeVisible(); expect(seen.length).toBeGreaterThan(0); for (const s of [...seen, await page.content()]) expect(s.includes("Some bounces were counted")).toBe(false);
  for (const [path, data] of [["compile", { source: "int main(void){}" }], ["check", { id: "blink", source: "int main(void){}" }]] as const) expect((await request.post(`${base}/api/firmware/${path}`, { data })).status()).toBe(401);
});

test("firmware: a learner's mistake, wrong answer and right answer, and their own CPU", async ({ page, context }) => {
  test.skip(remote, "needs the e2e database to give a learner a CPU"); test.setTimeout(240_000); await quiet(page);
  await context.addCookies([{ name: "bitflow_session", value: setup(), url: base }]); await page.goto("/firmware/light"); const code = page.getByRole("textbox", { name: "Your C" }), c = (line: string) => code.fill(`#include "board.h"\n\nint main(void) {\n  ${line}\n  while (1) {}\n}\n`);
  await expect(code).toHaveValue(/LED 3 on, all the others off/); await expect(code).not.toHaveAttribute("readonly", "");
  await c("LEDS = 8"); await button(page, "Compile and run").click(); await expect(page.getByRole("alert").filter({ hasText: /Line 4|expected/ })).toBeVisible({ timeout: 30_000 });
  await c("LEDS = 3;"); await code.press("Control+Enter"); await expect(leds(page)).toHaveAccessibleName("LEDs on: 0, 1", { timeout: 30_000 }); await button(page, "Check my answer").click(); await expect(page.getByText("Not yet")).toBeVisible({ timeout: 30_000 }); await expect(page.getByText(/The LEDs show 0b00000011/)).toBeVisible();
  await c("LEDS = 1 << 3;"); await code.press("Control+Enter"); await expect(leds(page)).toHaveAccessibleName("LEDs on: 3", { timeout: 30_000 }); await expect(page.locator("[data-led='3']")).toHaveCSS("opacity", "1"); await expect(page.locator("[data-led='2']")).toHaveCSS("opacity", "0.15");      // fully lit, though the program is over at once
  await button(page, "Check my answer").click(); await expect(page.getByText("That's it")).toBeVisible({ timeout: 30_000 }); await expect(page.getByText("+15 XP")).toBeVisible();
  await button(page, "Check my answer").click(); await expect(page.getByText("That's it")).toBeVisible({ timeout: 30_000 }); await expect(page.getByText("+15 XP")).toHaveCount(0);
  await page.goto("/firmware"); await expect(page.getByRole("link", { name: /Light one LED/ })).toContainText("Solved");
  await button(page, "The one you built").click(); await expect(page.getByText(/Every instruction goes through the \d+ gates of your CPU/)).toBeVisible({ timeout: 150_000 }); await expect(page.getByRole("alert").filter({ hasText: /^Your CPU's first mistake is in .+: it says -?[\d,]+, and it should be -?[\d,]+\./ })).toBeVisible();
  await button(page, "Ours, in software").click(); await expect(log(page)).toContainText("Look at the LEDs."); await expect(page.getByText(/^Your CPU's first mistake/)).toHaveCount(0);
});

test("firmware: the last task, a program that takes turns between two others, runs and is right", async ({ page, context }) => {
  test.skip(remote, "needs the e2e database for a learner"); test.setTimeout(120_000); await quiet(page); await context.addCookies([{ name: "bitflow_session", value: setup(), url: base }]);
  await page.goto("/firmware"); for (const part of ["Registers and time", "The serial line", "Interrupts", "A small system"]) await expect(page.getByRole("heading", { level: 3, name: part })).toBeVisible(); await page.getByRole("link", { name: /Take turns/ }).click(); await expect(page.getByRole("heading", { level: 1, name: "Take turns" })).toBeVisible();
  const code = page.getByRole("textbox", { name: "Your C" }); await button(page, "Check my answer").click(); await expect(page.getByText(/LED 1 0 times\. Both programs should get on/)).toBeVisible({ timeout: 30_000 });
  await code.fill(RIGHT.turns); await code.press("Control+Enter"); await expect(page.locator("[data-led='1']")).not.toHaveCSS("opacity", "0.15", { timeout: 30_000 }); await page.waitForTimeout(2500); await expect(page.getByText(/^Running/)).toBeVisible(); await expect(page.getByRole("alert").filter({ hasText: /stack|memory/ })).toHaveCount(0);      // its second stack is among the variables, and that's no mistake
  await button(page, "Check my answer").click(); await expect(page.getByText("That's it")).toBeVisible({ timeout: 30_000 }); await expect(page.getByText("+80 XP")).toBeVisible();
});

test("firmware: a phone shows it all without scrolling sideways", async ({ page }) => {
  await quiet(page); await page.setViewportSize({ width: 390, height: 844 }); for (const p of ["/firmware", "/firmware/light", "/firmware/bounce", "/firmware/turns"]) { await page.goto(p); await expect(button(page, "Reset the board")).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth), p).toBeLessThanOrEqual(390); }
});
