/** scripts/api-client.check.ts — what a learner reads when a run or a submit fails, and when a run is sent again (lib/api.ts). Run: npx tsx scripts/api-client.check.ts */
import assert from "node:assert/strict";
import { checkHealth, runSimulation, submitSolution } from "@/lib/api";

const sent: { url: string; init: RequestInit }[] = [];
let answers: (Response | Error)[] = [];
globalThis.fetch = (async (url: string, init: RequestInit) => { sent.push({ url, init }); const a = answers.shift()!; if (a instanceof Error) throw a; return a; }) as typeof fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const page = (status: number, text: string, statusText = "") => new Response(text, { status, statusText });
const run = (retries = 0) => runSimulation({ design_v: "m", testbench_v: "t" } as never, retries);

void (async () => {
  answers = [json(200, { status: "success" })];
  assert.deepEqual(await run(), { status: "success" });
  assert.equal(sent[0].url, "/api/simulate"); assert.equal(sent[0].init.method, "POST"); assert.deepEqual(JSON.parse(String(sent[0].init.body)), { design_v: "m", testbench_v: "t" });

  for (const [answer, says] of [
    [new TypeError("Failed to fetch"), "Cannot reach the BitFlow server. Check your connection and try again."],
    [page(429, "Too Many Requests"), "Rate limit reached. Please wait a few seconds before retrying."],
    [json(429, { error: "Too Many Requests" }), "Rate limit reached. Please wait a few seconds before retrying."],
    [json(422, { detail: "design_v is too long" }), "design_v is too long"],
    [json(401, { error: "Please sign in." }), "Please sign in."],
    [page(503, "<html>"), "Simulation server is busy or restarting. Please try again in a few seconds."],
    [page(500, "", "Internal Server Error"), "Server error 500: Internal Server Error"],
    [page(500, ""), "Server error 500: Bad Gateway"],
  ] as [Response | Error, string][]) { answers = [answer]; await assert.rejects(run(), { message: says }); }

  // An outage is tried again, a refusal never.
  const wait = globalThis.setTimeout; globalThis.setTimeout = ((f: () => void, ms: number) => wait(f, ms > 60_000 ? ms : 0)) as typeof setTimeout;
  sent.length = 0; answers = [page(503, ""), new TypeError("dropped"), json(200, { status: "success" })];
  assert.deepEqual(await run(6), { status: "success" }); assert.equal(sent.length, 3);
  sent.length = 0; answers = [json(429, { error: "Slow down." })];
  await assert.rejects(run(6), { message: "Slow down." }); assert.equal(sent.length, 1);

  answers = [json(200, { submission: { accepted: true } })]; sent.length = 0;
  assert.deepEqual(await submitSolution("and-gate", "m", "t", { language: "vhdl" }), { accepted: true });
  assert.equal(sent[0].url, "/api/problems/and-gate/submit"); assert.equal(JSON.parse(String(sent[0].init.body)).language, "vhdl");
  assert.equal(await checkHealth(), true);   // it answered a moment ago, so nobody is asked
  console.log("api-client.check: ok");
  process.exit(0);   // the long time limits are still waiting
})().catch((e) => { console.error(e); process.exit(1); });
