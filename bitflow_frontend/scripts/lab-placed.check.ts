/**
 * scripts/lab-placed.check.ts — the chip view (lib/lab/placed.ts, chip.ts): a few logic cells made by hand, and with
 *   YOWASP_YOSYS=<path to @yowasp/yosys> YOWASP_NEXTPNR=<path to @yowasp/nextpnr-ice40> npx tsx scripts/lab-placed.check.ts [i/n]
 * every lesson placed as the browser does it (lib/synth/fpga.ts placeChip): the same outputs as before placement on random
 * inputs, and every wire as drawn leads from the cell that drives it to each cell it feeds. i/n: every nth lesson from the
 * ith, to run parts at the same time. Uses private/lab-solutions.ts where it's there, the starters otherwise.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { BoardNetlist } from "../lib/gate-sim";
import { BoardSim, LabEngine } from "../lib/lab/engine";
import { CHIPS, isFixed, lineOf, pinOf, tableText, type ChipDesign } from "../lib/lab/chip";
import { LESSONS } from "../lib/lab/lessons";
import { placedDesign } from "../lib/lab/placed";
import { grade, simParams, withParams } from "../lib/lab/run";
import { placeChip } from "../lib/synth/fpga";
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
  assert.deepEqual(c2, { name: "c2", x: 5, y: 5, z: 0, table: 0xff00, ff: false, carry: false, by: "table" });
  assert.deepEqual(inputs, [null, null, null, out], "a cell that only passes its input on shares its wire");
  const s = new BoardSim(p.net), q: number[] = [];
  for (const [en, rst] of [[1, 0], [1, 0], [0, 0], [1, 0], [0, 1], [1, 1], [1, 0]]) { s.set("en", en); s.set("rst", rst); s.tick(); q.push(s.get("q")); }
  assert.deepEqual(q, [1, 0, 0, 1, 1, 0, 1], "enable holds, and a synchronous reset waits for it");
  for (let a = 0; a < 4; a++) { s.set("a", a); assert.equal(s.get("both"), Number(a === 3)); assert.equal(s.get("carry"), Number(a === 3), "the carry passes through a cell that doesn't say where it comes from"); }
  assert.deepEqual(placedDesign({ modules: { lab: { cells: { m: { type: "ICESTORM_RAM", connections: {} } } } } }, {}).unknown, ["ICESTORM_RAM"]);
  console.log("lab-placed: logic cells ok");
}

// ── Watching nets, and finding a signal's line ──
{
  const ff = (d: number, q: number) => ({ type: "$_DFF_P_", conn: { D: [d], C: [2], Q: [q] } });
  const net: BoardNetlist = { ports: { clk: { direction: "input", bits: [2] }, watch0: { direction: "output", bits: [3, 4, "1", "0"] } }, cells: [ff(5, 3), { type: "$_NOT_", conn: { A: [3], Y: [5] } }, ff(6, 4), { type: "$_XOR_", conn: { A: [3], B: [4], Y: [6] } }] };
  const e = new LabEngine(net, 1000, []); e.watch(["watch0"]); e.run(400); let w = e.watched()!;
  assert.ok(Math.abs(w.level[0] - 128) < 4 && Math.abs(w.level[1] - 128) < 4, `half of the time: ${w.level.slice(0, 2)}`); assert.deepEqual([w.level[2], w.level[3]], [255, 0]); assert.equal(w.moved[0], 255); assert.ok(w.moved[1] >= 195 && w.moved[1] <= 205); assert.equal(w.moved[3], 0);
  e.run(1); w = e.watched()!; assert.equal(w.moved[0], 1, "counted afresh each time"); e.watch([]); assert.equal(e.watched(), null);
  const code = "module lab (input clk, output [3:0] led);\n  reg [7:0] count = 0;  // count = 1\n  wire more = count == 3;\n  always @(posedge clk)\n    if (more) count <= 0; else count[0] <= 1;\n  assign led = count[3:0];\nendmodule";
  assert.deepEqual(["count[4]", "more", "led[2]", "u1.count", "nothing"].map((s) => lineOf(code, s, 9)), [5, 3, 6, 5, 9]);
}

// ── What a table works out: the text, read back, is the table ──
{
  const rnd = (n: number) => (n * 48271) % 2147483647, some = new Set<number>([0, 0xffff, 0x8000, 0xfffe, 0x6996, 0x9669, 0xcaca, 0xacac, 0xaaaa, 0x5555, 0xff00, 0xe8e8]); for (let k = 0, s = 5; k < 3000; k++) some.add((s = rnd(s)) & 0xffff);
  for (const t of some) for (const inputs of [[1, 2, 3, 4], [1, -1, 3, 4], [-2, 7, -1, 9], [-1, -1, -1, 4], [-1, -2, -1, -1]]) {
    const { text, used } = tableText(t, inputs), js = text.replace("always ", ""), f = new Function(..."abcd".slice(0, used.length), `return ((${js}) & 1)`) as (...v: number[]) => number;
    for (let k = 0; k < 16; k++) { if (inputs.some((n, i) => (n === -1 && (k >> i) & 1) || (n === -2 && !((k >> i) & 1)))) continue; assert.equal(f(...used.map((i) => (k >> i) & 1)), (t >> k) & 1, `table ${t.toString(16)} with ${inputs}: ${text} at ${k}`); }
  }
  const say = (t: number, inputs = [1, 2, 3, -1]) => tableText(t, inputs).text; assert.equal(say(0x6666), "a ^ b"); assert.equal(say(0x9696), "a ^ b ^ c"); assert.equal(say(0x0606), "~c & (a ^ b)"); assert.equal(say(0x8000, [1, 2, 3, 4]), "a & b & c & d"); assert.equal(say(0x7f80, [1, 2, 3, 4]), "d ^ (a & b & c)"); assert.equal(say(0x6669, [1, 2, 3, 4]).length < 30, true, say(0x6669, [1, 2, 3, 4])); assert.equal(say(0xcaca), "c ? b : a"); assert.equal(say(0x8888), "a & b"); assert.equal(say(0x5555), "~a"); assert.equal(say(0, [-1, -1, -1, -1]), "always 0");
}

/** Can you walk along the drawn lines from one pin to another? */
function connected(lines: number[], a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const near = (p: number, q: number) => Math.abs(p - q) < 0.02, on = (k: number, x: number, y: number) => { const [x0, y0, x1, y1] = lines.slice(k, k + 4); return near(x0, x1) ? near(x, x0) && y >= Math.min(y0, y1) - 0.02 && y <= Math.max(y0, y1) + 0.02 : near(y, y0) && x >= Math.min(x0, x1) - 0.02 && x <= Math.max(x0, x1) + 0.02; };
  const todo: number[] = [], seen = new Set<number>(), n = lines.length;
  for (let k = 0; k < n; k += 4) if (on(k, a.x, a.y)) { todo.push(k); seen.add(k); }
  while (todo.length) {
    const k = todo.pop()!; if (on(k, b.x, b.y)) return true;
    for (let j = 0; j < n; j += 4) if (!seen.has(j) && (on(j, lines[k], lines[k + 1]) || on(j, lines[k + 2], lines[k + 3]) || on(k, lines[j], lines[j + 1]) || on(k, lines[j + 2], lines[j + 3]))) { seen.add(j); todo.push(j); }
  }
  return false;
}
/** Every cell-to-cell wire that is drawn leads there. Returns how many were walked, and how many go by the carry instead. */
function walk(d: ChipDesign, name: string): [number, number] {
  let walked = 0, carries = 0;
  for (const c of d.cells) c.inputs.forEach((n, i) => {
    const w = n >= 0 ? d.nets[n] : null; if (!w || w.from < 0) return;
    const from = d.cells.filter((x) => x.net === n), below = d.cells.find((x) => x.x === c.x && x.y * 8 + x.z === c.y * 8 + c.z - 1);
    if (from.some((x) => x.by === "table" && connected(w.lines, pinOf(d.chip, x, -1), pinOf(d.chip, c, i)))) { walked++; return; }   // from another cell, or out and back in
    assert.ok(i === 3 && below?.carry, `${name}: the wire ${w.signal} is drawn from ${from.map((x) => x.name)} to input ${i} of ${c.name}`); carries++;   // up the column, inside the cells
  });
  for (const c of d.cells) assert.ok(c.x > 0 && c.y > 0 && c.x < d.chip.width - 1 && c.y < d.chip.height - 1 && !d.chip.ramColumns.includes(c.x), `${name}: ${c.name} is in a logic tile`);
  if (d.path) for (let k = 0; k < d.path.lines.length; k += 4) assert.ok(d.path.lines.slice(k, k + 4).every(Number.isFinite));
  return [walked, carries];
}

// ── Every lesson, placed ──
async function lessons() {
  const { YOWASP_YOSYS: ys, YOWASP_NEXTPNR: np } = process.env;
  if (!ys || !np) return console.log("lab-placed lessons: skipped (set YOWASP_YOSYS and YOWASP_NEXTPNR)");
  const { runYosys } = await import(pathToFileURL(ys).href), { runNextpnrIce40 } = await import(pathToFileURL(np).href);
  const file = join(__dirname, "..", "private", "lab-solutions.ts"), SOLUTIONS: Record<string, string> = existsSync(file) ? (await import(pathToFileURL(file).href)).SOLUTIONS : {};
  const [i, n] = (process.argv[2] ?? "0/1").split("/").map(Number), tools = { runYosys, runNextpnr: runNextpnrIce40 };
  let runs = 0, slow = 0, most = 0, count = 0, walked = 0, carries = 0, named = 0, all = 0;
  for (const l of LESSONS.filter((_, k) => k % n === i)) {
    const code = withParams(SOLUTIONS[l.slug] ?? l.starter, simParams(l)), before: any = await synthesize(runYosys, "board", code); assert.ok(before.ok, `${l.slug}: ${before.error}`);
    const placed = await placeChip(tools, "hx1k", code); assert.ok(placed.ok, `${l.slug}: ${!placed.ok && placed.error}`); if (!placed.ok) return;
    const chip = placed.design;
    assert.equal(new Set(chip.cells.map((c) => `${c.x},${c.y},${c.z}`)).size, chip.cells.length, `${l.slug}: one design cell per place`);
    const [w, k2] = walk(chip, l.slug); walked += w; carries += k2; all += chip.cells.length; named += chip.cells.filter((c) => c.line !== null).length;
    assert.equal(chip.pads.length, Object.entries((before as BoardNetlist).ports).reduce((s, [, p]) => s + p.bits.length, 0), `${l.slug}: a pad for every port bit`);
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
  if (i === 0) {   // too big for the small chip: it says so, and the big one takes it
    const big = "module lab(input clk, input a, output [5:0] led); reg [1599:0] s = 0; always @(posedge clk) s <= {s[1598:0], a ^ s[7] ^ s[1599]}; assign led = s[1599:1594]; endmodule";
    const no = await placeChip(tools, "hx1k", big); assert.ok(!no.ok && no.tooBig && /needs about 1,60\d logic cells, and the iCE40 HX1K has 1,280/.test(no.error), `too big: ${!no.ok && no.error}`);
    const wide = await placeChip(tools, "hx1k", "module lab(input [99:0] a, output b); assign b = ^a; endmodule"); assert.ok(!wide.ok && wide.tooBig && /101 pins/.test(wide.error));
    const asked: string[] = [], yes = await placeChip({ ...tools, runYosys: () => { throw new Error("Yosys has done its part"); } }, "hx8k", big, (s) => asked.push(s), no.ok ? "" : no.tooBig); assert.deepEqual(asked.map((s) => s.slice(0, 7)), ["Placing"]); assert.ok(yes.ok && yes.design.chip === CHIPS.hx8k); if (yes.ok) walk(yes.design, "big");
    const fixed = await placeChip(tools, "hx1k", "module lab(input [1:0] btn, output [5:0] led); assign led = 6'b000101; endmodule"), wired = await placeChip(tools, "hx1k", "module lab(input [1:0] btn, output [5:0] led); assign led = {5'b0, ^btn}; endmodule");
    assert.ok(fixed.ok && isFixed(fixed.design) && wired.ok && !isFixed(wired.design), "a design with nothing to work out is told apart");
    const bad = await placeChip(tools, "hx1k", "module lab(input a, output b); assign b = c +; endmodule"); assert.ok(!bad.ok && !bad.tooBig && /ERROR/.test(bad.error));
  }
  console.log(`lab-placed wires: ${walked} walked from cell to cell, ${carries} by the carry; ${Math.round((100 * named) / all)}% of cells know their line`);
  console.log(`lab-placed lessons: ${count} placed designs behave like the originals in ${runs} random runs; the largest uses ${most} logic cells; ${slow} on the slow path`);
}
lessons().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
