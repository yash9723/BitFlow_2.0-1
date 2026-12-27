/**
 * e2e/layout.spec.ts — chip layouts with one machine (lib/layout-start.ts, layout/cloudrun): the page waits its turn and starts by
 * itself, survives a machine that ends between two jobs, keeps the pictures after the machine has forgotten them, and a start is
 * counted once. The machine is a stand-in that keeps layout/app.py's rules; the site must run with LAYOUT_URL=http://127.0.0.1:8200.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const root = join(__dirname, ".."), stamp = Date.now().toString(36), base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";
const db = (...args: string[]) => JSON.parse(execFileSync("npx", ["tsx", "e2e/layout-setup.ts", stamp, ...args], { cwd: root, encoding: "utf8", shell: true, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" } }).trim().split("\n").pop()!);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"), ID = "a".repeat(24);

/** layout/app.py's manners, without a layout: `busy` starts are someone else's turn, then one finds the machine ending. */
function machine(busy: number) {
  const seen = { posts: 0, bad: 0, forgotten: false }, stages = ["synthesis", "placement", "routing"];
  let polls = 0;
  const server: Server = createServer((req, res) => {
    const say = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
    const claims = JSON.parse(Buffer.from((req.headers.authorization ?? "").split(".")[1] ?? "e30=", "base64url").toString() || "{}");
    if (claims.purpose !== "layout" || !claims.sub) { seen.bad++; return say(401, { detail: "no" }); }
    if (req.method === "POST") {
      seen.posts++;
      if (seen.posts <= busy) return say(429, { detail: "Someone else's layout is running. There is one machine, so yours has to wait." });
      if (seen.posts === busy + 1) return say(503, { detail: "Starting a clean machine. Ask again." });
      return say(200, { id: ID, state: "queued", cached: false });
    }
    if (seen.forgotten) return say(404, { detail: "No such job." });
    if (req.url!.endsWith("/6_final.gds")) { res.writeHead(200, { "Content-Type": "application/octet-stream" }); return res.end(gds()); }
    if (req.url!.includes("/files/")) { res.writeHead(200, { "Content-Type": "image/png" }); return res.end(PNG); }
    const stage = stages[polls++];
    if (stage) return setTimeout(() => say(200, { id: ID, state: "running", stage }), 400);
    say(200, { id: ID, state: "done", stage: null, message: null, period_ns: 10, clock: "clk", top: "counter", files: ["6_final.gds", "view_final.png", "view_routing.png"],
      results: { engine: "librelane", area_um2: 422.9, utilization_pct: 6.7, wns_ns: 0, tns_ns: 0, slack_ns: 7.1, cells: 14, drc_violations: 0, drc_deck_violations: 0, antenna_violations: 0, lvs: true, lec: true, core_um: 80, seconds: 78,
        views: [{ id: "final", label: "Finished chip", blurb: null, file: "view_final.png", px: 1, bbox_um: [0, 0, 100, 100] }, { id: "routing", label: "Wires", blurb: null, file: "view_routing.png", px: 1, bbox_um: [0, 0, 100, 100] }] } });
  });
  return { seen, open: () => new Promise<void>((r) => server.listen(8200, "127.0.0.1", r)), close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}

/** A small real layout as a GDS file: the piece of a chip that /fab ships (lib/fab/piece.json), as one cell. */
function gds(): Buffer {
  const piece = JSON.parse(readFileSync(join(__dirname, "../lib/fab/piece.json"), "utf8")) as { layers: Record<string, number[][]> }, out: Buffer[] = [];
  const rec = (id: number, data = Buffer.alloc(0)) => { const h = Buffer.alloc(4); h.writeUInt16BE(data.length + 4, 0); h.writeUInt16BE(id, 2); out.push(h, data); }, shorts = (...v: number[]) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeInt16BE(x, i * 2)); return b; }, text = (t: string) => Buffer.from(t.length % 2 ? `${t}\0` : t);
  rec(0x0002, shorts(600)); rec(0x0102, shorts(...Array(12).fill(1))); rec(0x0206, text("LIB")); rec(0x0305, Buffer.from("3e4189374bc6a7f03944b82fa09b5a54", "hex")); rec(0x0502, shorts(...Array(12).fill(1))); rec(0x0606, text("counter"));
  for (const [key, shapes] of Object.entries(piece.layers)) for (const xy of shapes) { const [l, t] = key.split("/").map(Number), b = Buffer.alloc(xy.length * 4 + 8); [...xy, xy[0], xy[1]].forEach((v, i) => b.writeInt32BE(v, i * 4)); rec(0x0800); rec(0x0d02, shorts(l)); rec(0x0e02, shorts(t)); rec(0x1003, b); rec(0x1100); }
  rec(0x0700); rec(0x0400); return Buffer.concat(out);
}

/** The Sandbox's ASIC panel, with its pre-layout numbers made up: this is about what comes after them. */
async function panel(page: Page) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  const slack = { slack: 7, met: true, stages: [], arrival: 3, required: 10 };
  await page.route("**/api/asic", (r) => r.fulfill({ json: { ok: true, top: "counter", corner: "typical", areaUm2: 300, cells: 14, registers: 4, byType: {}, timing: { clock: "clk", periodNs: 10, setup: slack, hold: slack, wnsNs: 0, tnsNs: 0, fmaxMhz: 333, delayNs: null }, power: { internal: 0, switching: 0, leakage: 0, total: 0, sequential: 0, combinational: 0, activitySource: "default", activity: {}, defaultActivity: 0.1 }, gls: null, netlist: null, gates: null } }));
  await page.route("**/api/synthesize", (r) => r.fulfill({ json: { ok: false, error: "not in this test" } }));
  await page.goto("/sandbox", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "ASIC", exact: true }).click();
  return page.getByRole("region", { name: "Place and route" });
}

test("a layout waits its turn, starts by itself, and stays in the page", async ({ page, context }) => {
  test.slow();
  const { token } = db(), before = db("count"), m = machine(1); await m.open();
  try {
    await context.addCookies([{ name: "bitflow_session", value: token, url: base }]);
    const part = await panel(page);
    await part.getByRole("button", { name: "Lay out counter" }).click();
    await expect(part.getByText(/Someone else's layout is running\..*It starts by itself\./)).toBeVisible();
    await expect(part.getByRole("button", { name: "Waiting…" })).toBeDisabled();
    await expect(part.getByText("placement")).toBeVisible({ timeout: 30_000 });
    await expect(part.getByText("422.9 µm²")).toBeVisible({ timeout: 30_000 });
    const picture = part.getByRole("img", { name: /Finished chip view of the layout/ }).locator("img");
    await expect(picture).toHaveAttribute("src", /^blob:/);
    await expect(part.getByRole("link", { name: "Download the GDS" })).toHaveAttribute("download", "counter.gds");

    // The machine goes on to someone else and forgets this one: the page still has all of it.
    m.seen.forgotten = true;
    await part.getByRole("tab", { name: "Wires" }).click();
    await expect(part.getByRole("img", { name: /Wires view of the layout/ }).locator("img")).toHaveJSProperty("naturalWidth", 1);
    const [saved] = await Promise.all([page.waitForEvent("download"), part.getByRole("link", { name: "Download the GDS" }).click()]);
    expect(saved.suggestedFilename()).toBe("counter.gds");
    // A piece of it goes along to the fab, in a tab of its own.
    const [fab] = await Promise.all([context.waitForEvent("page"), part.getByRole("button", { name: "See it being made" }).click()]);
    await expect(fab).toHaveURL(/\/fab#mine$/, { timeout: 30_000 }); await expect(fab.getByRole("img", { name: /^A slice through counter after step 58 of 58/ })).toBeVisible({ timeout: 30_000 });
    await fab.getByRole("button", { name: "Use ours", exact: true }).click(); await expect(fab.getByRole("img", { name: /^A slice through a 4-bit processor/ })).toBeVisible(); await fab.close();
    // Busy, a machine that was ending, then the start: three requests, one layout counted.
    expect(m.seen).toMatchObject({ posts: 3, bad: 0 });
    const after = db("count"); expect([after.month - before.month, after.mine]).toEqual([1, 1]);
  } finally { await m.close(); }
});

test("a learner who has used up the day is told, and the machine isn't asked", async ({ page, context }) => {
  const { full } = JSON.parse(execFileSync("npx", ["tsx", "e2e/layout-setup.ts", `${stamp}x`], { cwd: root, encoding: "utf8", shell: true, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./e2e.db" } }).trim().split("\n").pop()!), m = machine(0); await m.open();
  try {
    await context.addCookies([{ name: "bitflow_session", value: full, url: base }]);
    const part = await panel(page);
    await part.getByRole("button", { name: "Lay out counter" }).click();
    await expect(part.getByRole("alert")).toHaveText(/That's 10 layouts in a day/);
    expect(m.seen.posts).toBe(0);
  } finally { await m.close(); }
});
