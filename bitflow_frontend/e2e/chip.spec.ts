/**
 * e2e/chip.spec.ts — the Living Chip (/chip): anyone can look inside a tile and set its inputs; mistakes are explained before a layout
 * is spent; a learner's tile goes on, shows as theirs, never gives away its code, and comes off again. The layout machine is a
 * stand-in (the site must run with LAYOUT_URL=http://127.0.0.1:8200), and nothing here depends on what the canvas shows.
 */
import { changeThroughSite } from "./site-write";
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const root = join(__dirname, ".."), stamp = `c${Date.now().toString(36)}`, base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100", ID = "b".repeat(24);
const db = (...args: string[]) => JSON.parse(execFileSync("npx", ["tsx", "e2e/layout-setup.ts", stamp, ...args], { cwd: root, encoding: "utf8", shell: true, env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "file:./dev.db" } }).trim().split("\n").pop()!);
const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
const setCode = async (page: Page, text: string) => {
  await page.waitForFunction(() => (window as any).monaco?.editor.getEditors().length > 0);
  await page.evaluate((t) => { const ed = (window as any).monaco.editor.getEditors()[0]; ed.executeEdits("e2e", [{ range: ed.getModel().getFullModelRange(), text: t }]); }, text);
};
const SECRET = "a_name_only_the_code_has", CODE = `module tile (input clk, rst, input [7:0] in, output [7:0] out);\n  reg [7:0] ${SECRET};\n  always @(posedge clk) ${SECRET} <= in;\n  assign out = ${SECRET};\nendmodule\n`;
/** What the machine would hand over for CODE: eight registers. `wrong` swaps two wires. */
const netlist = (wrong: boolean) => `module tile (clk, rst, in, out);\n${Array.from({ length: 8 }, (_, i) => ` sky130_fd_sc_hd__dfxtp_1 r${i} (.CLK(clk), .D(\\in[${wrong ? i ^ 1 : i}] ), .Q(\\out[${i}] ));`).join("\n")}\nendmodule\n`;
const DEF = `UNITS DISTANCE MICRONS 1000 ;\nDIEAREA ( 0 0 ) ( 120000 120000 ) ;\nCOMPONENTS 8 ;\n${Array.from({ length: 8 }, (_, i) => `    - r${i} sky130_fd_sc_hd__dfxtp_1 + PLACED ( ${10120 + i * 9200} 10880 ) N ;`).join("\n")}\nEND COMPONENTS\n`;

function machine() {
  const seen = { posts: 0, job: null as any, wrong: false }; let polls = 0;
  const server: Server = createServer((req, res) => {
    const say = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": typeof body === "string" ? "text/plain" : "application/json" }); res.end(typeof body === "string" ? body : JSON.stringify(body)); };
    if (req.method === "POST") { let text = ""; req.on("data", (d) => { text += d; }); req.on("end", () => { seen.posts++; seen.job = JSON.parse(text); polls = 0; say(200, { id: ID, state: "queued", cached: false }); }); return; }
    if (req.url!.endsWith("final.nl.v")) return say(200, netlist(seen.wrong));
    if (req.url!.endsWith("final.def")) return say(200, DEF);
    if (polls++ < 1) return say(200, { id: ID, state: "running", stage: "routing" });
    say(200, { id: ID, state: "done", files: [], results: { engine: "librelane", logic_area_um2: 160, slack_ns: 12, drc_violations: 0, drc_deck_violations: 0, antenna_violations: 0, lvs: true, lec: true } });
  });
  return { seen, open: () => new Promise<void>((r) => server.listen(8200, "127.0.0.1", r)), close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}

test("anyone can go inside a tile, and a design that can't fit is stopped early", async ({ page }) => {
  test.slow();   // checking a design downloads Yosys (~6 MB)
  await quiet(page);
  await page.goto("/chip");
  await expect(page.getByRole("heading", { name: /^\d+ tiles, [\d,]+ real cells$/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);      // the page scrolls inside <body>
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: /^Scanner/ }).click();
  const panel = page.getByRole("region", { name: "What you picked" });
  await expect(panel.getByRole("heading", { name: "Scanner" })).toBeVisible();
  const cycle = async () => Number((await panel.getByText(/cycle [\d,]+$/).textContent())!.match(/cycle ([\d,]+)$/)![1].replace(",", "")), was = await cycle();
  await page.getByRole("button", { name: "One clock cycle" }).click();
  await expect.poll(cycle).toBe(was + 1);
  const bit = panel.getByRole("switch", { name: "in[6]" }), on = await bit.getAttribute("aria-checked");
  await bit.click();
  await expect(bit).toHaveAttribute("aria-checked", on === "true" ? "false" : "true");
  await panel.getByRole("button", { name: "Let it count again" }).click();

  await setCode(page, "module tile (input clk, rst, input [7:0] in, output reg [7:0] out);\n  reg [199:0] s;\n  always @(posedge clk) begin s <= {s[191:0], in}; out <= s[199:192]; end\nendmodule\n");
  await page.getByRole("button", { name: "Check the size" }).click();
  await expect(page.getByText(/weighs 1,248 gates and a tile holds 800/)).toBeVisible({ timeout: 120_000 });
  await setCode(page, CODE.replace("posedge", "negedge"));
  await page.getByRole("button", { name: "Check the size" }).click();
  await expect(page.getByText(/must run on the rising edge of clk/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("link", { name: "Sign in" }).last()).toBeVisible();
});

test("a learner's tile goes on the chip, keeps its code to itself, and comes off", async ({ page, context, browser }) => {
  test.slow();
  const { token, full } = db(), m = machine(); await m.open();
  const guest = await (await browser.newContext()).newPage(), others = async () => { const t = await (await guest.request.get(`${base}/api/chip`)).text(); return { text: t, tiles: JSON.parse(t).tiles as { id: string; name: string; owner: string; profile: string | null; you: boolean }[] }; };
  try {
    await quiet(page);
    await context.addCookies([{ name: "bitflow_session", value: token, url: base }]);
    await page.goto("/chip");
    await setCode(page, CODE);
    await page.getByLabel("Name", { exact: true }).fill(`Echo ${stamp}`);
    // A layout that doesn't do what the code says never gets on.
    m.seen.wrong = true;
    await page.getByRole("button", { name: "Lay it out and add" }).click();
    await expect(page.getByText(/doesn't behave like this code/)).toBeVisible({ timeout: 120_000 });
    m.seen.wrong = false;
    await page.getByRole("button", { name: "Lay it out and add" }).click();
    await expect(page.getByText("It's on the chip.")).toBeVisible({ timeout: 60_000 });
    expect(m.seen.job).toMatchObject({ top: "tile", clock: "clk", period_ns: 20, overrides: { DIE_AREA: "0 0 120 120" } });
    await expect(page.getByRole("region", { name: "What you picked" }).getByText("Your tile")).toBeVisible();
    await expect(page.getByRole("button", { name: new RegExp(`^Echo ${stamp}.*you, 8 cells`) })).toBeVisible();

    // It repeats its input: press a bit, one clock cycle, and there it is.
    const panel = page.getByRole("region", { name: "What you picked" }), pause = page.getByRole("button", { name: "Pause" });
    if (await pause.isVisible()) await pause.click();
    await panel.getByRole("switch", { name: "in[6]" }).click(); await expect(panel.getByRole("button", { name: "Let it count again" })).toBeVisible();
    const pressed = await panel.getByRole("switch").evaluateAll((all) => all.reduce((v, b) => v * 2 + (b.getAttribute("aria-checked") === "true" ? 1 : 0), 0));
    await page.getByRole("button", { name: "One clock cycle" }).click();
    await expect(panel.getByText(new RegExp(`^${pressed} · 0x`))).toBeVisible();

    let seen = await others(), mine = seen.tiles.find((t) => t.name === `Echo ${stamp}`)!;
    expect([mine.owner, mine.you]).toEqual([`layout_${stamp}`, false]); expect(seen.text).not.toContain(SECRET);
    // A link to it shows it by name, and stops as soon as the page does.
    const link = async () => (await (await guest.request.get(`${base}/chip?tile=${mine.id}`)).text()).match(/<meta property="og:title" content="([^"]*)"/)![1];
    expect(await link()).toBe(`Echo ${stamp} on the Living Chip · BitFlow`);
    // Under 18: no name.
    db("minor"); await changeThroughSite(base, full); seen = await others(); mine = seen.tiles.find((t) => t.id === mine.id)!;
    expect(mine.owner).toMatch(/^Student /); expect(mine.name).toBe(`${mine.owner}'s tile`); expect(seen.text).not.toContain(`Echo ${stamp}`); expect(mine.profile).toBeNull(); expect(seen.text).not.toContain(`layout_${stamp}`);
    expect(await link()).toMatch(/^Student .*tile on the Living Chip/);

    // Someone else can report it but not take it off, and has no layouts left today.
    const other = await browser.newContext(); await other.addCookies([{ name: "bitflow_session", value: full, url: base }]);
    const said = (r: { status(): number }) => r.status();
    expect(said(await other.request.post(`${base}/api/report`, { data: { kind: "tile", ref: mine.id } }))).toBe(200);
    expect(said(await other.request.delete(`${base}/api/chip`))).toBe(200);
    const no = await other.request.post(`${base}/api/chip`, { data: { name: "One more", code: CODE } }); expect(no.status()).toBe(403); expect((await no.json()).error).toMatch(/10 layouts in a day/);
    expect(said(await guest.request.post(`${base}/api/chip`, { data: { name: "x", code: CODE } }))).toBe(401);
    expect((await others()).tiles.some((t) => t.id === mine.id)).toBe(true);

    // Three reports hide it from everyone but its owner and staff, and a new tile in its place doesn't shed them.
    db("hide", mine.id); await changeThroughSite(base, full); expect((await others()).tiles.some((t) => t.id === mine.id)).toBe(false);
    expect(await link()).toBe("The Living Chip · BitFlow"); expect((await guest.request.get(`${base}/share/tile/${mine.id}`)).status()).toBe(404);
    const staff = (await (await other.request.get(`${base}/api/chip`)).json()).tiles.find((t: { id: string }) => t.id === mine.id); expect(staff.hidden).toBe(true);
    const queue = (await (await other.request.get(`${base}/api/admin/reports`)).json()).reports.find((r: { ref: string }) => r.ref === mine.id); expect([queue.kind, queue.title, queue.href]).toEqual(["tile", mine.name, `/chip?tile=${mine.id}`]);
    page.on("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Take it off" }).click();
    await expect(page.getByText("Your tile is off the chip.")).toBeVisible();
    await page.getByRole("button", { name: "Lay it out and add" }).click();
    await expect(page.getByText(/Reported, and hidden from everyone but you/)).toBeVisible({ timeout: 60_000 });
    expect((await others()).tiles.some((t) => t.id === mine.id)).toBe(false);
    await page.getByRole("button", { name: "Take it off" }).click();
    await expect(page.getByText("Your tile is off the chip.")).toBeVisible();
    expect((await others()).tiles.some((t) => t.id === mine.id)).toBe(false);
  } finally { await m.close(); await guest.context().close(); }
});
