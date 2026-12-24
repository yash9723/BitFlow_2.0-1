/**
 * lib/chip/run.ts — a tile running: lib/core/compile.ts on its real cells, and which of them changed in the last clock cycle.
 * The compiled circuit only keeps wires someone reads, so every cell's output also goes to a probe: an output port of 32 wires.
 */
import { compile } from "@/lib/core/compile";
import { CELLS, pinsOf, toNet, treeOf, type Tile } from "@/lib/chip/tile";

export interface RunningTile {
  /** One clock cycle; returns the tile's output just after the edge. */
  step(input: number, rst: 0 | 1): number;
  /** New inputs without a clock edge: the output now, which only plain logic can have changed. */
  look(input: number): number;
  /** Calls back with the index of every cell whose output differs from the last call's. */
  changed(each: (cell: number) => void): void;
  reset(): void;
  /** A cell's first output after the last `changed`, or null for a clock cell. */
  value(cell: number): 0 | 1 | null;
  /** The cells of the clock tree, which switch on every edge. */
  clock: number[];
}

export function runTile(tile: Tile): RunningTile {
  const net = toNet(tile), clock = treeOf(tile, "clk").cells;
  // One wire per cell: its first output.
  const cells = tile.cells.map((_, i) => i).filter((i) => !clock.has(i) && Object.keys(CELLS[tile.cells[i][0]].o).length > 0);
  const bits = cells.map((i) => { const [kind, , , , ...nets] = tile.cells[i]; return nets[pinsOf(kind).indexOf(Object.keys(CELLS[kind].o)[0])]; });
  const words = Math.ceil(bits.length / 32);
  for (let w = 0; w < words; w++) net.ports[`p${w}`] = { direction: "output", bits: bits.slice(w * 32, w * 32 + 32).map((b) => (b < 2 ? String(b) : b)) };
  const sim = compile(net), read = Array.from({ length: words }, (_, w) => sim.get[`p${w}`]), last = new Uint32Array(words);
  const place = new Map(cells.map((c, i) => [c, i])), look = (input: number) => { sim.set.in(input); sim.settle(0); return sim.get.out(); };
  return {
    clock: [...clock],
    look,
    step(input, rst) { sim.set.rst(rst); look(input); sim.clock(); return look(input); },
    changed(each) {
      for (let w = 0; w < words; w++) {
        const now = read[w]();
        for (let d = (now ^ last[w]) >>> 0; d; d &= d - 1) each(cells[w * 32 + 31 - Math.clz32(d & -d)]);
        last[w] = now;
      }
    },
    value(cell) { const i = place.get(cell); return i === undefined ? null : (last[i >> 5] >>> (i & 31) & 1) as 0 | 1; },
    reset() { sim.reset(); last.fill(0); },
  };
}
