/**
 * npx tsx scripts/make-house-tiles.ts <folder with <name>.nl.v and <name>.def> — BitFlow's own tiles for the Living Chip:
 * lib/chip/house.json from finished layouts of layout/tiles/house/*.v (layout/tiles/README.md). Refuses a tile that doesn't behave
 * like its Verilog. Needs YOWASP_YOSYS (the path of @yowasp/yosys's bundle.js), like the other Yosys checks.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { checkTile, codeProblem } from "@/lib/chip/rules";
import { differs, pack, type HouseTile } from "@/lib/chip/server";
import { readTile, widthOf } from "@/lib/chip/tile";
import type { BoardNetlist } from "@/lib/gate-sim";
import { synthesize } from "@/lib/synth/run";

/** In the order they sit on the chip, from the middle out. */
const NAMES: [file: string, name: string][] = [
  ["cpu4", "Four-bit processor"], ["rule110", "Rule 110"], ["multiply", "Multiply and add"], ["primes", "Prime finder"], ["collatz", "3n + 1"], ["uart", "Hello, world"],
  ["breathe", "Breathing lights"], ["fibonacci", "Fibonacci"], ["clock7", "Two-digit counter"], ["noise", "Noise"], ["traffic", "Traffic lights"], ["scanner", "Scanner"],
];
async function main() {
  const { runYosys } = await import(pathToFileURL(process.env.YOWASP_YOSYS!).href), out: HouseTile[] = [], dir = process.argv[2];
  for (const [file, name] of NAMES) {
    const code = readFileSync(join(__dirname, "..", "..", "layout", "tiles", "house", `${file}.v`), "utf8"), note = code.split("\n")[0].replace(/^\/\/ /, "");
    const net = await synthesize(runYosys, "gates", code) as unknown as BoardNetlist, c = checkTile(net), bad = codeProblem(code);
    if (bad || !c.ok) throw new Error(`${file}: ${bad ?? (c as { error: string }).error}`);
    const tile = readTile(readFileSync(join(dir, `${file}.nl.v`), "utf8"), readFileSync(join(dir, `${file}.def`), "utf8")), at = differs(tile, net, 20_000);
    if (at !== null) throw new Error(`${file}: the layout differs from the Verilog at cycle ${at}`);
    out.push({ id: `house-${file}`, name, note, weight: c.weight, cells: tile.cells.length, areaUm2: Math.round(tile.cells.reduce((a, [k, d]) => a + widthOf(k, d) * 2.72, 0)), tile: pack(tile) });
    console.log(file.padEnd(10), `${tile.cells.length} cells, ${c.weight} gates, same as its Verilog for 20,000 cycles`);
  }
  writeFileSync(join(__dirname, "..", "lib", "chip", "house.json"), JSON.stringify(out, null, 1) + "\n");
}
main().catch((e) => { console.error(e); process.exit(1); });
