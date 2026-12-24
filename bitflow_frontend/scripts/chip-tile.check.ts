/**
 * npx tsx scripts/chip-tile.check.ts — the Living Chip (lib/chip): BitFlow's tiles behave as their Verilog says, cell by cell and
 * out to the pins; a tile with one wrong cell is noticed; designs that can't be tiles are refused before a layout is spent; and
 * layouts that aren't what a tile may hold are refused after. The parts that need Yosys run when YOWASP_YOSYS is set.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { HOME_TILES } from "@/lib/chip/home";
import { MAX_WEIGHT, STARTER, checkTile, codeProblem, nameProblem, spot } from "@/lib/chip/rules";
import { runTile } from "@/lib/chip/run";
import { differs, house, unpack } from "@/lib/chip/server";
import { CELLS, parseFn, pinsOf, readTile, toNet, treeOf, type Tile, type TileCell } from "@/lib/chip/tile";
import { compile } from "@/lib/core/compile";
import { GateSim, type BoardNetlist } from "@/lib/gate-sim";
import { synthesize } from "@/lib/synth/run";

// Every function in the cell table reads, and a few give the right truth table.
const val = (f: ReturnType<typeof parseFn>, v: Record<string, number>): number => (f.op === "const" ? f.v : f.op === "var" ? v[f.v] : f.op === "!" ? 1 - val(f.a, v) : f.op === "&" ? val(f.a, v) & val(f.b, v) : f.op === "|" ? val(f.a, v) | val(f.b, v) : val(f.a, v) ^ val(f.b, v));
for (const c of Object.values(CELLS)) for (const f of Object.values(c.o)) if (f) parseFn(f);
for (let n = 0; n < 8; n++) {
  const [A, B, C] = [n & 1, n >> 1 & 1, n >> 2 & 1];
  assert.equal(val(parseFn(CELLS.nand2.o.Y), { A, B }), 1 - (A & B)); assert.equal(val(parseFn(CELLS.mux2.o.X), { A0: A, A1: B, S: C }), C ? B : A);
  assert.equal(val(parseFn(CELLS.a21oi.o.Y), { A1: A, A2: B, B1: C }), 1 - (A & B | C)); assert.equal(val(parseFn(CELLS.xor2.o.X), { A, B }), A ^ B);
}
assert.equal(val(parseFn("A' B + C"), { A: 0, B: 1, C: 0 }), 1); assert.throws(() => parseFn("(A"), /Bad function/); assert.throws(() => parseFn("A)"), /Bad function/);

// A layout by hand: a register fed by an inverter of in[0], clocked through an inverter and a falling-edge register, reset through a buffer.
const wire = (extra = "", clk = "sky130_fd_sc_hd__clkbuf_1 cb (.A(clk), .X(ck));", ff = "sky130_fd_sc_hd__dfrtp_1 r (.CLK(ck), .D(d), .RESET_B(rn), .Q(\\out[0] ));") => `module tile (clk, rst, in, out);
  ${clk}
  sky130_fd_sc_hd__inv_1 ri (.A(rst), .Y(rn));
  sky130_fd_sc_hd__inv_1 i0 (.A(\\in[0] ), .Y(d));
  ${ff}
  sky130_fd_sc_hd__fill_1 FILLER_0 ();
  ${extra}
  assign \\out[1]  = \\out[0] ;
endmodule`;
const place = (names: string[], die = 120000) => `UNITS DISTANCE MICRONS 1000 ;\nDIEAREA ( 0 0 ) ( ${die} ${die} ) ;\nCOMPONENTS ${names.length} ;\n${names.map((n, i) => `    - ${n} sky130_fd_sc_hd__x + PLACED ( ${10120 + i * 4600} 10880 ) N ;`).join("\n")}\nEND COMPONENTS\n`;
const five = ["cb", "ri", "i0", "r", "FILLER_0"], hand = readTile(wire(), place(five));
assert.deepEqual([hand.cells.length, hand.w, hand.cells[0].slice(0, 4)], [4, 120, ["clkbuf", "1", 10.12, 10.88]]); assert.deepEqual([...treeOf(hand, "clk").cells], [0]);
{ const s = compile(toNet(hand)); assert.equal(s.slow, false); const step = (rst: number, i: number) => { s.set.rst(rst); s.set.in(i); s.settle(0); const o = s.get.out() & 3; s.clock(); return o; }; step(1, 0); assert.deepEqual([step(0, 0), step(0, 1), step(0, 1), step(1, 0), step(0, 0)], [0, 3, 0, 0, 0], "a register, its reset, and two names for one net"); }
{ const s = compile(toNet(readTile(wire("", "sky130_fd_sc_hd__clkinv_1 cb (.A(clk), .Y(ck));", "sky130_fd_sc_hd__dfrtn_1 r (.CLK_N(ck), .D(d), .RESET_B(rn), .Q(\\out[0] ));"), place(five)))); assert.equal(s.slow, false, "a falling-edge register behind an inverted clock is a rising-edge one"); }
assert.throws(() => toNet(readTile(wire("", "sky130_fd_sc_hd__clkinv_1 cb (.A(clk), .Y(ck));"), place(five))), /rising edge/);
assert.throws(() => toNet(readTile(wire("sky130_fd_sc_hd__and2_1 u (.A(ck), .B(d), .X(\\out[2] ));"), place([...five, "u"]))), /only use clk to clock/);
assert.throws(() => readTile(wire("sky130_fd_sc_hd__dlxtp_1 u (.D(d), .GATE(rst), .Q(\\out[2] ));"), place([...five, "u"])), /latches/);
assert.throws(() => readTile(wire(), place([...five, "ghost"])), /places 6 cells and its netlist names 5/); assert.throws(() => readTile(wire(), place(five.slice(1))), /no place for cb/);
assert.throws(() => readTile(wire(), place(five, 90000)), /120 µm square/);

// Places wind out from the middle, one each.
{ const all = Array.from({ length: 225 }, (_, i) => spot(i)); assert.deepEqual(all[0], { col: 0, row: 0 }); assert.equal(new Set(all.map((p) => `${p.col} ${p.row}`)).size, 225); assert.ok(all.every((p) => Math.abs(p.col) <= 7 && Math.abs(p.row) <= 7), "225 tiles make a 15 by 15 chip"); }
for (const good of ["A", "My tile", "3n + 1", "Yash's 4-bit CPU"]) assert.equal(nameProblem(good), null, good);
for (const bad of ["", " x", "x ", "<b>", "a\nb", "x".repeat(25), "名前"]) assert.ok(nameProblem(bad), bad);
assert.equal(codeProblem(STARTER), null); assert.match(codeProblem("module other; endmodule")!, /module called tile/); assert.match(codeProblem("// module tile\nmodule x; endmodule")!, /module called tile/); assert.match(codeProblem(STARTER + "initial out = 3;")!, /initial/); assert.match(codeProblem(STARTER.replace("out <= 0", '$readmemh("x", out)'))!, /readmem/);

// What the page shows is what the plain simulator has just after the clock's edge, and at once after an input changes. The cells that flash
// are the ones whose output changed, wire by wire.
assert.equal(house.length, 12); assert.equal(new Set(house.map((h) => h.id)).size, 12);
const tiles = house.map((h) => ({ h, tile: unpack(h.tile) }));
for (const { h, tile } of tiles) {
  assert.ok(!("code" in h) && h.cells === tile.cells.length && h.weight <= MAX_WEIGHT, h.id);
  const run = runTile(tile), net = toNet(tile), outNet = tile.cells.map((c) => c.slice(4)[pinsOf(c[0]).indexOf(Object.keys(CELLS[c[0]].o)[0])] as number), names = outNet.map((_, i) => `w${i}`);
  for (const [i, n] of names.entries()) net.ports[n] = { direction: "output", bits: [outNet[i] < 2 ? String(outNet[i]) : outNet[i]] };
  const all = new GateSim(net), clock = new Set(run.clock), was = new Map<number, number>();
  for (let k = 0; k < 60; k++) {
    const rst = k < 2 ? 1 : 0, v = (k * 37) & 255, put = (x: number) => all.set("in", Array.from({ length: 8 }, (_, b) => x >> b & 1));
    const same = (out: number, when: string) => {
      assert.equal(out, all.get("out").reduce((n, b, i) => n | b << i, 0), when);
      const flashed = new Set<number>(); run.changed((c) => flashed.add(c));
      tile.cells.forEach((_, c) => { if (clock.has(c)) { assert.ok(!flashed.has(c)); return; } const x = all.get(`w${c}`)[0]; assert.equal(run.value(c), x, `${when} cell ${c}`); assert.equal(flashed.has(c), x !== (was.get(c) ?? 0), `${when} cell ${c}`); was.set(c, x); });
    };
    all.set("rst", [rst]); put(v); all.set("clk", [1]); all.set("clk", [0]);
    same(run.step(v, rst as 0 | 1), `${h.id} cycle ${k}`);
    put(v ^ 90); same(run.look(v ^ 90), `${h.id} cycle ${k}, a new input and no clock`);
  }
}
// Press a bit, then one clock cycle: the register takes the new input, not the one before it.
{ const run = runTile(hand); run.step(1, 1); assert.equal(run.step(1, 0) & 1, 0); assert.equal(run.look(0) & 1, 0, "a register waits for the clock"); assert.equal(run.step(0, 0) & 1, 1, "and takes what was pressed (this one its inverse)"); }
console.log(`chip: ${house.length} tiles, ${tiles.reduce((n, t) => n + t.tile.cells.length, 0)} cells, every flash is a real change`);

async function synthesized() {
  if (!process.env.YOWASP_YOSYS) return console.log("chip designs: skipped (set YOWASP_YOSYS)");
  const { runYosys } = await import(pathToFileURL(process.env.YOWASP_YOSYS).href);
  const gates = async (code: string) => { const n: any = await synthesize(runYosys, "gates", code); if (!n.ok) throw new Error(n.error); return { ports: n.ports, cells: n.cells } as BoardNetlist; };
  assert.ok(checkTile(await gates(STARTER)).ok, "the starter fits");
  for (const t of HOME_TILES) assert.equal(differs(t.tile, await gates(t.code), 20_000), null, `the home page's ${t.tab} is the code beside it`);
  const mod = (body: string, ports = "input clk, rst, input [7:0] in, output reg [7:0] out") => `module tile (${ports}); ${body} endmodule`;
  for (const [what, code, why] of [
    ["the falling edge", mod("always @(negedge clk) out <= in;"), /rising edge/], ["clk as data", mod("always @(posedge clk) out <= in; ", "input clk, rst, input [7:0] in, output reg [7:0] out").replace("out <= in", "out <= in ^ {8{clk}}"), /rising edge/],
    ["a reset from an input", mod("always @(posedge clk or posedge in[0]) if (in[0]) out <= 0; else out <= in;"), /Only rst/], ["too big", mod("reg [199:0] s; always @(posedge clk) begin s <= {s[191:0], in}; out <= s[199:192]; end"), /holds 800/],
    ["another port", mod("always @(posedge clk) out <= in + x;", "input clk, rst, x, input [7:0] in, output reg [7:0] out"), /Take away x/], ["a narrow output", mod("always @(posedge clk) out <= in[3:0];", "input clk, rst, input [7:0] in, output reg [3:0] out"), /out must be an output of 8 bits/], ["no reset pin", mod("always @(posedge clk) out <= in;", "input clk, input [7:0] in, output reg [7:0] out"), /an input called rst/],
  ] as [string, string, RegExp][]) { const c = checkTile(await gates(code)); assert.ok(!c.ok, what); if (!c.ok) assert.match(c.error, why, what); }
  await assert.rejects(gates(mod("always @* if (rst) out = in;")), /latch/);
  const dir = join(__dirname, "..", "..", "layout", "tiles", "house"); let wrong = 0, tried = 0;
  if (existsSync(dir)) for (const { h, tile } of tiles) {
    const net = await gates(readFileSync(join(dir, `${h.id.slice(6)}.v`), "utf8")); assert.equal(differs(tile, net, 20_000), null, `${h.id} is its Verilog`);
    // One cell of the wrong kind shows.
    const swap: Record<string, string> = { nand2: "nor2", nor2: "nand2", and2: "or2", or2: "and2", xor2: "and2", xnor2: "nand2", a21oi: "o21ai", o21ai: "a21oi" }, i = tile.cells.findIndex((c) => swap[c[0]] && CELLS[swap[c[0]]].i.length === CELLS[c[0]].i.length && !treeOf(tile, "clk").cells.has(tile.cells.indexOf(c)));
    if (i >= 0) { tried++; const bad: Tile = { ...tile, cells: tile.cells.map((c, k) => (k === i ? [swap[c[0]], ...c.slice(1)] as TileCell : c)) }; if (differs(bad, net) !== null) wrong++; }
  }
  assert.ok(tried >= 10 && wrong >= tried - 1, `${wrong} of ${tried} broken tiles noticed`);
  console.log(`chip designs: all 12 tiles match their Verilog for 20,000 cycles, ${wrong} of ${tried} broken ones noticed, 9 bad designs refused`);
}
synthesized().catch((e) => { console.error(e); process.exit(1); });
