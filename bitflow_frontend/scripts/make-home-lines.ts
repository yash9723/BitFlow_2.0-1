/**
 * npx tsx scripts/make-home-lines.ts <folder with <name>.nl.v and <name>.def> — the landing page's five laid-out lines:
 * lib/home/lines.json from finished layouts of layout/tiles/home/*.v (layout/tiles/README.md). scripts/home-line.check.ts proves them.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { differs } from "@/lib/chip/server";
import { readTile } from "@/lib/chip/tile";
import { FILES, TAPS, circuitOf, lineOf } from "@/lib/home/line";
import { parseExpr } from "@/lib/studio/expr";

const dir = process.argv[2], out = Object.fromEntries(TAPS.map((op) => {
  const file = FILES[op], tile = readTile(readFileSync(join(dir, `${file}.nl.v`), "utf8"), readFileSync(join(dir, `${file}.def`), "utf8")), at = differs(tile, circuitOf(parseExpr(lineOf(op))).net, 20_000);
  if (at !== null) throw new Error(`${file}: the layout differs from its line at cycle ${at}`);
  console.log(file.padEnd(4), tile.cells.length, "cells"); return [file, tile];
}));
writeFileSync(join(__dirname, "..", "lib", "home", "lines.json"), JSON.stringify(out) + "\n");
