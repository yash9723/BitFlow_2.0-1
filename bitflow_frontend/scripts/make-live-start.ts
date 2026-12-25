/** scripts/make-live-start.ts — the chip /live opens on, laid out ahead of time, so nothing has to be downloaded to see it: npx tsx scripts/make-live-start.ts <yowasp bundle.js>. Run it again when lib/live changes. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { layOut } from "@/lib/live/chip";
import { START } from "@/lib/live/code";
import { toCells } from "@/lib/live/map";

void (async () => {
  const { runYosys } = await import(pathToFileURL(process.argv[2]).href), m = await toCells(runYosys, START); if (!m.ok) throw new Error(m.error);
  const { tile, io, wires, failed } = layOut(m); if (failed.length) throw new Error("not wired");
  const round = (v: number) => Math.round(v * 1000) / 1000;
  writeFileSync(join(__dirname, "../lib/live/start.json"), JSON.stringify({ tile: { ...tile, w: round(tile.w), h: round(tile.h), cells: tile.cells.map((c) => [c[0], c[1], round(c[2]), round(c[3]), ...c.slice(4)]) }, io, wires: [...wires].map(round) }));
  console.log(tile.cells.length, "cells,", wires.length / 6, "pieces of wire");
})();
