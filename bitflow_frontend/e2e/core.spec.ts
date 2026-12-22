/**
 * e2e/core.spec.ts — /core: a guest watches Snake play itself, takes over, switches program and steps through it; a
 * learner swaps in their own branch unit, which is wrong, and the page names the first instruction it got wrong; the
 * part is still there after a reload, and going back to software plays on. (No "networkidle" here: Playwright never
 * counts a page with a running worker as idle.)
 * /core/league: two of BitFlow's CPUs race; the three boards are in the server's order; a CPU that does nothing is
 * turned away with the first instruction it missed; nobody's code is in the page.
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const remote = !!process.env.E2E_BASE_URL && !/127\.0\.0\.1|localhost/.test(process.env.E2E_BASE_URL);
const setup = (script: string) => JSON.parse(execSync(`npx tsx e2e/${script} ${Date.now().toString(36)}`, {
  cwd: path.resolve(__dirname, ".."), env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" },
}).toString().trim().split("\n").pop()!);
/** The picture on the 32 x 32 screen, as text. */
const picture = (page: Page) => page.evaluate(() => {
  const c = document.querySelector<HTMLCanvasElement>("canvas[role=img]")!, d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  return Array.from({ length: 1024 }, (_, i) => { const p = (((i >> 5) * 20 + 10) * c.width + (i & 31) * 20 + 10) * 4; return d[p] + d[p + 1] * 2 + d[p + 2] * 3; }).join();
});

test("core: a guest plays on the software CPU and looks inside it", async ({ page }) => {
  await page.goto("/core");
  await expect(page.getByRole("heading", { name: "Boot your CPU", level: 1 })).toBeVisible();
  await expect(page.getByText("Playing itself. Arrows take over.")).toBeVisible();
  await expect(page.getByText(/It can run [\d,]+ instructions a second/)).toBeVisible();
  const before = await picture(page);
  await expect.poll(() => picture(page)).not.toBe(before);
  await expect(page.getByRole("link", { name: "Sign in to use your own parts" })).toBeVisible();
  await expect(page.getByRole("button", { name: /ALU/ })).toBeDisabled();

  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("Playing itself. Arrows take over.")).toBeHidden();

  await page.getByRole("button", { name: "Game of Life" }).click();
  await expect(page.getByText(/Generation \d+/)).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const at = page.getByText(/after [\d,]+ instructions/);
  await expect(at).toBeVisible();
  const steps = async () => Number((await at.innerText()).match(/after ([\d,]+)/)![1].replace(/,/g, ""));
  const n = await steps();
  await page.getByRole("button", { name: "Step one instruction" }).click();
  await page.getByRole("button", { name: "Step one instruction" }).click();
  await expect.poll(steps).toBe(n + 2);
  await expect(page.locator("li[aria-current=step]")).toBeVisible();
});

test("core: a learner's own part goes in, and its first wrong answer is named", async ({ page, context }) => {
  test.skip(remote, "needs the e2e database to give a learner a part");
  test.setTimeout(240_000);
  const { token } = setup("core-setup.ts") as { token: string };
  await context.addCookies([{ name: "bitflow_session", value: token, url: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100" }]);
  await page.goto("/core");
  await page.getByRole("button", { name: "Swap in my branch unit" }).click();
  await expect(page.getByRole("heading", { name: "1 of 4 parts are yours" })).toBeVisible({ timeout: 150_000 });   // the tools download first
  await expect(page.getByRole("button", { name: /Branch unit yours, \d+ cells/ })).toHaveAttribute("aria-pressed", "true");
  const said = page.getByText(/Your branch unit says -?\d+ != -?\d+ is (true|false)\. It's (true|false)\./);
  await expect(said).toBeVisible();
  await expect(page.getByText(/First wrong answer at instruction [\d,]+:/)).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "1 of 4 parts are yours" })).toBeVisible();
  await page.getByRole("button", { name: "Back to software" }).click();
  await expect(page.getByRole("heading", { name: "The processor" })).toBeVisible();
  await expect(said).toBeHidden();
  const before = await picture(page);
  await expect.poll(() => picture(page)).not.toBe(before);
});

test("core league: BitFlow's CPUs race, and a guest is asked to sign in", async ({ page }) => {
  await page.goto("/core/league");
  await expect(page.getByRole("heading", { name: "Core League", level: 1 })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: /BitFlow pipeline/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in to enter" })).toBeVisible();
  await page.getByRole("link", { name: "Watch two of them race" }).click();
  await expect(page.getByRole("heading", { name: "BitFlow single-cycle against BitFlow pipeline" })).toBeVisible();
  await expect(page.getByText(/^BitFlow (single-cycle|pipeline) wins: [\d.]+% faster on /)).toBeVisible({ timeout: 20_000 });
  await page.goto("/core/race/house-single/no-such-entry");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Race again" })).toHaveCount(0);
});

test("core league: the boards are in the server's order, and a wrong CPU is turned away", async ({ page, context }) => {
  test.skip(remote, "needs the e2e database");
  test.setTimeout(120_000);
  const { token, code } = setup("league-setup.ts") as { token: string; code: string };
  await context.addCookies([{ name: "bitflow_session", value: token, url: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100" }]);
  await page.goto("/core/league");
  const boards = (await page.evaluate(() => fetch("/api/core/league").then((r) => r.json()))).boards as Record<string, { key: string; value: number; you: boolean }[]>;
  for (const [id, name] of [["time", "Fastest"], ["area", "Smallest"], ["balance", "Best balance"]]) {
    expect(boards[id].map((r) => r.value)).toEqual(boards[id].map((r) => r.value).sort((a, b) => a - b));
    expect(boards[id].filter((r) => r.you)).toHaveLength(1);
    await page.getByRole("button", { name, exact: true }).click();
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("li[data-key]")].map((e) => e.dataset.key))).toEqual(boards[id].map((r) => r.key));
  }
  // Nobody's code is ever sent, not even in the page itself.
  expect(await page.content()).not.toContain(code);

  const box = page.getByRole("textbox", { name: /Verilog for rv_cpu/ }), enter = page.getByRole("button", { name: "Enter it" }), said = page.getByRole("status").filter({ hasText: /entered/ });
  await box.fill("module cpu; endmodule");
  await enter.click();
  await expect(said).toContainText("The design needs a module called rv_cpu.");
  await box.fill(`module rv_cpu(input clk, input rst, output [31:0] imem_addr, input [31:0] imem_data, output [31:0] dmem_addr, output [31:0] dmem_wdata,
    output dmem_we, input [31:0] dmem_rdata, output wb_en, output [4:0] wb_rd, output [31:0] wb_data);
  assign imem_addr = 0; assign dmem_addr = 0; assign dmem_wdata = 0; assign dmem_we = 0; assign wb_en = 0; assign wb_rd = 0; assign wb_data = 0;
endmodule`);
  await enter.click();
  await expect(said).toContainText(/The far jumps test: `addi x9, x0, 0` at address 0x0 should give x9 = 0x00000000, and your CPU gave nothing\./, { timeout: 60_000 });
  await box.fill(code);
  await enter.click();
  await expect(said).toContainText(/You've already entered this one\..*on Fastest/s);
});
