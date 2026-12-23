/** scripts/reveal.check.ts — the Chip Reveal's facts (lib/reveal/draw.ts): which cells count, their kinds, which waves are shown, and scenes without gaps. */
import assert from "node:assert/strict";
import type { Gds } from "../lib/gds/parse";
import { busiest, kindsOf, placedCells, scenes, wavesOf } from "../lib/reveal/draw";

const cell = (name: string) => ({ name, layers: {}, refs: [], labels: [], box: [0, 0, 2, 3] as [number, number, number, number] });
const at = (c: string, x: number) => ({ cell: c, m: [1, 0, 0, 1, x, 5] as [number, number, number, number, number, number] });
const n = (s: string) => `sky130_fd_sc_hd__${s}`, names = ["nand2_1", "nand2_4", "dfxtp_1", "tapvpwrvgnd_1", "fill_2", "decap_3"].map(n);
const gds = { lib: "t", dbuPerUm: 1000, top: "top", polygons: 0, instances: 0, cells: Object.fromEntries([...names, "via_1"].map((c) => [c, cell(c)])) } as unknown as Gds;
gds.cells.top = { ...cell("top"), refs: [at(n("nand2_1"), 0), at(n("nand2_4"), 10), at(n("dfxtp_1"), 20), at(n("tapvpwrvgnd_1"), 30), at(n("fill_2"), 40), at(n("decap_3"), 50), at("via_1", 60)] };
const { logic, support } = placedCells(gds);
assert.deepEqual(kindsOf(logic), [["nand2", 2], ["dfxtp", 1]], "drive strengths are one kind; taps, fill and vias aren't cells of the design");
assert.equal(support.length, 3); assert.deepEqual(logic[1].box, [10, 5, 12, 8], "where the layout put it");

assert.equal(busiest([], 5), null);
assert.deepEqual(busiest([0, 1, 2, 90].map((x) => ({ type: "a", box: [x, 0, x + 2, 2] as [number, number, number, number] })), 5), [2, 1], "the crowd, not the loner");

for (const w of [true, false]) {
  const s = scenes(w); assert.equal(s[0].from, 0); s.slice(1).forEach((x, i) => assert.equal(x.from, s[i].to)); assert.equal(s.some((x) => x.id === "wave"), w);
  assert.ok(s[s.length - 1].to > 15 && s[s.length - 1].to <= 23, "about twenty seconds");
}
const sig = (name: string, width: number, changes: number) => ({ id: name, name, width, type: "wire", changes: Array.from({ length: changes }, (_, time) => ({ time, value: "0" })) });
assert.deepEqual(wavesOf({ timescale: "1ns", maxTime: 9, signals: [sig("q", 4, 9), sig("still", 1, 1), sig("en", 1, 5), sig("clk", 1, 9), sig("clk", 1, 9)] }).map((s) => s.name), ["clk", "en", "q"]);
assert.deepEqual(wavesOf(null), []);
console.log("reveal: cells, kinds, waves and scenes OK");
