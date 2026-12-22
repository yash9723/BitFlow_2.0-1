/**
 * e2e/bench.spec.ts — BitFlow Bench end to end with the public sample tasks and a stand-in model: `bitflow bench run` answers
 * them, the first answer counts, nobody learns which task was wrong, and the board shows the result with who reported it.
 */
import { exec, execSync } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";

const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100", root = path.resolve(__dirname, "..");
test("bench: a model's run, from the command to the board", async ({ page, request }) => {
  test.skip(!/127\.0\.0\.1|localhost/.test(base), "needs the e2e database");
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36), model = `stand-in ${stamp}`;
  const { name, token, plain } = JSON.parse(execSync(`npx tsx e2e/bench-setup.ts ${stamp}`, {
    cwd: root, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" },
  }).toString().trim().split("\n").pop()!) as Record<string, string>;
  const post = (url: string, data: object, t = token) => request.post(url, { data, headers: { Authorization: `Bearer ${t}` } });

  expect((await post("/api/bench/runs", { model }, plain)).status()).toBe(401);
  expect((await post("/api/bench/runs", { model: "<b>" })).status()).toBe(400);
  const run = await (await post("/api/bench/runs", { model })).json();
  expect(run.left).toHaveLength(4);
  expect(JSON.stringify(run)).not.toContain("mutants");
  // A wrong first answer to the debugging task, then a right one: only the first counts, and neither is told which it was.
  const debug = run.left.find((t: { prompt: string }) => t.prompt.startsWith("This Verilog"));
  const said = [];
  for (const q of ["~d", "d"]) said.push(await (await post(`/api/bench/runs/${run.id}`, { task: debug.id, answer: `module keep (input wire clk, input wire rst, input wire [3:0] d, output reg [3:0] q); always @(posedge clk) q <= rst ? 0 : ${q}; endmodule` })).json());
  expect(said[0]).toEqual({ answered: 1, total: 4, scores: null, of: { write: 1, twin: 1, test: 1, debug: 1 } });
  expect(said[1]).toEqual(said[0]);

  const { stdout } = await promisify(exec)(`node ../cli/bitflow.mjs bench run --model "${model}" --cmd "node e2e/fixtures/bench-model.mjs"`, { cwd: root, env: { ...process.env, BITFLOW_URL: base, BITFLOW_TOKEN: token } });
  expect(stdout).toContain("write 1/1, renamed 0/1, test 1/1, debug 0/1");

  await page.goto("/bench");
  const row = page.getByRole("row", { name: new RegExp(model) });
  await expect(row).toContainText(`Reported by ${name}`);
  await expect(row).toContainText("67%, between 21% and 94%");
  await expect(row.getByRole("cell").nth(2)).toHaveText("2");
  await expect(page.getByRole("button", { name: "Take off" })).toHaveCount(0);
  expect((await request.delete(`/api/bench/runs/${run.id}`)).status()).toBe(404);
  await page.getByText("Fix a bug", { exact: true }).click();
  await expect(page.getByText("This Verilog module has a mistake")).toBeVisible();
});
