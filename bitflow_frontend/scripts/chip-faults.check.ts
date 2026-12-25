/** scripts/chip-faults.check.ts — breaks every cell of every tile but the clock tree's, twice, and counts what the comparison notices (lib/chip/faults.ts). Run: npx tsx scripts/chip-faults.check.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { HOME_TILES } from "@/lib/chip/home";
import { FACTS, FILM, faultsOf, firstWrong, inputs, outputs, stuck } from "@/lib/chip/faults";
import { house, unpack } from "@/lib/chip/server";
import { toNet, treeOf } from "@/lib/chip/tile";
import { compile } from "@/lib/core/compile";

const given = inputs(), when: number[] = []; let tried = 0, left = 0;
assert.deepEqual([...given.slice(0, 4)].map((g) => g >> 8), [1, 1, 1, 0]); assert.ok(given.slice(3, 5000).some((g) => g > 255) && !given.slice(5000).some((g) => g > 255), "resets early, then none");
const tiles = [...house.map((h) => unpack(h.tile)), HOME_TILES[0].tile]; assert.equal(tiles.length, FACTS.tiles);
for (const tile of tiles) {
  const net = toNet(tile), want = outputs(net, given); assert.equal(firstWrong(net, given, want), null, "a tile is the same as itself");
  const broken = new Set(faultsOf(tile).map((f) => f.cell)), clock = treeOf(tile, "clk").cells;
  tile.cells.forEach((_, i) => { if (!broken.has(i)) { left++; assert.ok(clock.has(i), "only the clock tree is left out"); } });
  for (const f of faultsOf(tile)) { tried++; const at = firstWrong(stuck(net, f), given, want); if (at) when.push(at.cycle); }
}
when.sort((a, b) => a - b);
assert.deepEqual([left, tried, when.length, when[when.length >> 1]], [FACTS.clock, FACTS.faults, FACTS.noticed, FACTS.half], "the numbers on /chip/how");
console.log(`chip faults: ${when.length} of ${tried} noticed (${(100 * when.length / tried).toFixed(1)}%), half within ${when[when.length >> 1]} cycles`);

// The film: the counter reaches 7, then says 0 instead of 8, because of that one cell.
const counts = (net: ReturnType<typeof toNet>) => { const s = compile(net), out: number[] = []; for (let i = 0; i < 12; i++) { s.set.rst(i < 2 ? 1 : 0); s.set.in(0); s.settle(0); out.push(s.get.out()); s.clock(); } return out.slice(2, 11); };
const counter = HOME_TILES[0].tile, broken = faultsOf(counter).find((f) => f.cell === FILM.cell && f.value === FILM.value)!;
assert.equal(counter.cells[FILM.cell][0], "a211oi", "the film names the cell"); assert.deepEqual([counts(toNet(counter)), counts(stuck(toNet(counter), broken))], [[0, 1, 2, 3, 4, 5, 6, 7, 8], [0, 1, 2, 3, 4, 5, 6, 7, 0]], "what the film shows");

// The program shown on the page is the one this counter runs as.
const made: string[] = [], real = globalThis.Function;
globalThis.Function = new Proxy(real, { construct: (F, args) => { made.push(String(args[args.length - 1])); return Reflect.construct(F, args); } });
try { compile(toNet(HOME_TILES[0].tile)); } finally { globalThis.Function = real; }
const shown = /\{"(const w\d[^"]+)"\}/.exec(readFileSync(join(__dirname, "..", "components", "chip", "HowItWorks.tsx"), "utf8"))![1].split("\\n");
assert.equal(shown.length, 3); for (const line of shown) assert.ok(made.some((m) => m.includes(line)), `the page shows ${line}`);
