/**
 * scripts/lab-placed.check.ts — the chip view's circuit (lib/lab/placed.ts): a few logic cells made by hand, and with
 *   YOWASP_YOSYS=<path to @yowasp/yosys> YOWASP_NEXTPNR=<path to @yowasp/nextpnr-ice40> npx tsx scripts/lab-placed.check.ts [i/n]
 * every lesson placed on an iCE40 HX8K and compared with the same design before placement, on random inputs. i/n: every nth
 * lesson from the ith, to run parts at the same time. Uses private/lab-solutions.ts where it's there, the starters otherwise.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { BoardNetlist } from "../lib/gate-sim";
import { BoardSim } from "../lib/lab/engine";
import { LESSONS } from "../lib/lab/lessons";
import { placedDesign } from "../lib/lab/placed";
import { grade, simParams, withParams } from "../lib/lab/run";
import { synthesize } from "../lib/synth/run";

// ── By hand: a counter bit with enable and reset, an AND in a table, a two-cell carry chain that passes through a third ──
{
  const lc = (bel: string, parameters: object, connections: Record<string, (number | string)[]>) => ({ type: "ICESTORM_LC", attributes: { NEXTPNR_BEL: bel }, parameters, connections });
  const io = (connections: Record<string, (number | string)[]>) => ({ type: "SB_IO", attributes: {}, parameters: {}, connections });
  const table = (f: (a: number, b: number, c: number, d: number) => number) => Array.from({ length: 16 }, (_, k) => f(k & 1, (k >> 1) & 1, (k >> 2) & 1, (k >> 3) & 1)).reverse().join("");
  const cells = {
    "clk$sb_io": io({ GLOBAL_BUFFER_OUTPUT: [2] }), "en$sb_io": io({ D_IN_0: [3] }), "rst$sb_io": io({ D_IN_0: [4] }), "a[0]$sb_io": io({ D_IN_0: [5] }), "a[1]$sb_io": io({ D_IN_0: [6] }),
    "q$sb_io": io({ D_OUT_0: [7] }), "both$sb_io": io({ D_OUT_0: [8] }), "carry$sb_io": io({ D_OUT_0: [11] }),
    flip: lc("X3/Y4/lc0", { LUT_INIT: table((a) => 1 - a), DFF_ENABLE: "1" }, { I0: [7], O: [7], CLK: [2], CEN: [3], SR: [4] }),
    and: lc("X3/Y4/lc1", { LUT_INIT: table((a, b) => a & b) }, { I0: [5], I1: [6], I2: [8], O: [8] }),          // I2 is wired to its own output and ignored
    c0: lc("X5/Y4/lc6", { CARRY_ENABLE: "1", CIN_CONST: "1", CIN_SET: "0" }, { I1: [5], I2: [6], COUT: [9] }),
    c1: lc("X5/Y4/lc7", { CARRY_ENABLE: "1" }, { I1: ["1"], I2: ["0"], COUT: [10] }),                             // its carry-in isn't in the file
    c2: lc("X5/Y5/lc0", { LUT_INIT: table((_a, _b, _c, d) => d) }, { I3: [10], O: [11] }),
  };
  const p = placedDesign({ modules: { lab: { attributes: { top: 1 }, cells } } }, { clk: { direction: "input", width: 1 }, en: { direction: "input", width: 1 }, rst: { direction: "input", width: 1 }, a: { direction: "input", width: 2 }, q: { direction: "output", width: 1 }, both: { direction: "output", width: 1 }, carry: { direction: "output", width: 1 } });
  assert.deepEqual(p.unknown, []); 
  const { inputs, out, ...c2 } = p.cells.find((c) => c.name === "c2")!;
  assert.deepEqual(c2, { name: "c2", x: 5, y: 5, z: 0, table: 0xff00, ff: false, carry: false });
  assert.deepEqual(inputs, [null, null, null, out], "a cell that only passes its input on shares its wire");
  const s = new BoardSim(p.net), q: number[] = [];
  for (const [en, rst] of [[1, 0], [1, 0], [0, 0], [1, 0], [0, 1], [1, 1], [1, 0]]) { s.set("en", en); s.set("rst", rst); s.tick(); q.push(s.get("q")); }
  assert.deepEqual(q, [1, 0, 0, 1, 1, 0, 1], "enable holds, and a synchronous reset waits for it");
  for (let a = 0; a < 4; a++) { s.set("a", a); assert.equal(s.get("both"), Number(a === 3)); assert.equal(s.get("carry"), Number(a === 3), "the carry passes through a cell that doesn't say where it comes from"); }
  assert.deepEqual(placedDesign({ modules: { lab: { cells: { m: { type: "ICESTORM_RAM", connections: {} } } } } }, {}).unknown, ["ICESTORM_RAM"]);
  console.log("lab-placed: logic cells ok");
}

// ── Every lesson, placed ──
const text = (v: unknown) => (typeof v === "string" ? v : new TextDecoder().decode(v as Uint8Array));
async function lessons() {
  const { YOWASP_YOSYS: ys, YOWASP_NEXTPNR: np } = process.env;
  if (!ys || !np) return console.log("lab-placed lessons: skipped (set YOWASP_YOSYS and YOWASP_NEXTPNR)");
  const { runYosys } = await import(pathToFileURL(ys).href), { runNextpnrIce40 } = await import(pathToFileURL(np).href);
  const file = join(__dirname, "..", "private", "lab-solutions.ts"), SOLUTIONS: Record<string, string> = existsSync(file) ? (await import(pathToFileURL(file).href)).SOLUTIONS : {};
  const [i, n] = (process.argv[2] ?? "0/1").split("/").map(Number), quiet = { stdout: null, stderr: null };
  let runs = 0, slow = 0, most = 0, count = 0;
  for (const l of LESSONS.filter((_, k) => k % n === i)) {
    const code = withParams(SOLUTIONS[l.slug] ?? l.starter, simParams(l)), before: any = await synthesize(runYosys, "board", code); assert.ok(before.ok, `${l.slug}: ${before.error}`);
    const top = text((await runYosys(["-q", "-p", "read_verilog -sv design.v; hierarchy -auto-top; synth_ice40 -json top.json"], { "design.v": code }, quiet))["top.json"]);
    const ports = Object.fromEntries(Object.entries<any>(Object.values<any>(JSON.parse(top).modules).find((m) => m.attributes?.top).ports).map(([k, p]) => [k, { direction: p.direction, width: p.bits.length }]));
    const out = await runNextpnrIce40(["--hx8k", "--package", "ct256", "--json", "top.json", "--write", "placed.json", "--seed", "1", "--timing-allow-fail", "--pcf-allow-unconstrained", "-q"], { "top.json": top }, quiet);
    const chip = placedDesign(JSON.parse(text(out["placed.json"])), ports);
    assert.deepEqual(chip.unknown, [], `${l.slug} uses only logic cells`);
    assert.equal(new Set(chip.cells.map((c) => `${c.x},${c.y},${c.z}`)).size, chip.cells.length, `${l.slug}: one design cell per place`);
    if (SOLUTIONS[l.slug]) assert.deepEqual(grade(l, chip.net).filter((g) => !g.ok), [], `${l.slug}: the placed design passes its own lesson`);
    const names = Object.entries((before as BoardNetlist).ports); let seed = 11;
    const rnd = () => (seed = (seed * 48271) % 2147483647);
    for (let r = 0; r < 6; r++, runs++) {
      const a = new BoardSim(before), b = new BoardSim(chip.net); if (!r) slow += Number(b.slow);
      for (let c = 0; c < 500; c++) {
        if (c % (r + 1) === 0) for (const [k, p] of names) if (p.direction === "input" && k !== "clk") { const v = rnd() % 2 ** p.bits.length; a.set(k, v); b.set(k, v); }
        if (a.clock) { a.tick(); b.tick(); }
        for (const [k, p] of names) if (p.direction !== "input") assert.equal(b.get(k), a.get(k), `${l.slug}: ${k} at cycle ${c} of run ${r}`);
      }
    }
    count++; most = Math.max(most, chip.cells.length);
  }
  console.log(`lab-placed lessons: ${count} placed designs behave like the originals in ${runs} random runs; the largest uses ${most} logic cells; ${slow} on the slow path`);
}
lessons().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
