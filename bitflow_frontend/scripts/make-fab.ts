/**
 * scripts/make-fab.ts <final.gds> <design.v> <yowasp bundle.js> : the two chips of /fab, both the same 4-bit processor (layout/tiles/house/cpu4.v). lib/fab/piece.json is a piece of
 * its finished layout; lib/fab/chip.json is its cells and what they're wired to, which the page lays out again as a live chip (lib/live/chip.ts).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { cutOut } from "@/lib/fab/piece";
import { packed, solidOf } from "@/lib/fab/solid";
import { parseGds } from "@/lib/gds/parse";
import { toCells } from "@/lib/live/map";
import type { RunYosys } from "@/lib/synth/run";

void (async () => {
  const [gds, v, yosys] = process.argv.slice(2), g = parseGds(new Uint8Array(readFileSync(gds)).buffer), { runYosys } = (await import(pathToFileURL(yosys).href)) as { runYosys: RunYosys };
  const piece = cutOut(g, "a 4-bit processor", 22.5, 22.5); writeFileSync("lib/fab/piece.json", JSON.stringify(piece)); writeFileSync("public/fab/piece.bin", packed(solidOf(JSON.parse(JSON.stringify(piece)))));
  const m = await toCells(runYosys, readFileSync(v, "utf8")); if (!m.ok) throw new Error(m.error);
  writeFileSync("lib/fab/chip.json", JSON.stringify({ name: "a 4-bit processor", cells: m.cells.map((c) => [c.kind, c.drive, ...c.nets]), ports: m.ports, nets: m.nets, clock: m.clock }));
  console.log(m.cells.length, "cells");
})();
