/**
 * scripts/make-live-pins.ts — where a wire can reach each pin of each SkyWater cell, for the live chip's router (lib/live/route.ts).
 *   npx tsx scripts/make-live-pins.ts sky130_fd_sc_hd.lef      writes lib/live/pins.json
 * The grid is the real one: a vertical track in the middle of every 0.46 µm site, eight horizontal tracks to a 2.72 µm row. A point counts
 * (site × 8 + track) when a contact lands wholly on the pin's own metal (li1) there, or with a step of at most half a site sideways and 0.1 µm up or down.
 * Some cells also use the first routing metal (met1) inside. `x` are the points no wire may use there, `o` those only that pin's own wire may.
 * Cells from the open SkyWater library, Apache License 2.0.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CELLS, pinsOf } from "@/lib/chip/tile";

export const SITE = 0.46, TRACK = 0.34, ROW = 2.72;
export interface LiveCell { p: Record<string, number[]>; x?: number[]; o?: Record<string, number[]> }
const lef = readFileSync(process.argv[2], "utf8"), out: Record<string, LiveCell> = {}, none: string[] = [];
type Rect = [number, number, number, number];
const rects = (text: string, layer: string): Rect[] => [...text.matchAll(/LAYER (\w+) ;([\s\S]*?)(?=LAYER|END|$)/g)].filter((m) => m[1] === layer).flatMap((m) => [...m[2].matchAll(/RECT ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)/g)].map((r) => r.slice(1).map(Number) as Rect));
/** Is this box covered by the pin's rectangles together? Checked at its corners, middle and edges: they're all wider than the gaps between those. */
const covered = (x: number, y: number, h: number, metal: Rect[]) => [-h, 0, h].every((dx) => [-h, 0, h].every((dy) => metal.some(([a, b, c, d]) => x + dx >= a - 1e-6 && x + dx <= c + 1e-6 && y + dy >= b - 1e-6 && y + dy <= d + 1e-6)));
/** The points where a wire would come closer than 0.14 µm to this metal, or (reach 0.07) touch it. */
const near = (metal: Rect[], sites: number, reach: number) => { const at: number[] = []; for (let i = 0; i < sites; i++) for (let j = 0; j < 8; j++) { const x = (i + 0.5) * SITE, y = (j + 0.5) * TRACK; if (metal.some(([a, b, c, d]) => x > a - reach && x < c + reach && y > b - reach && y < d + reach)) at.push(i * 8 + j); } return at; };
for (const m of lef.matchAll(/MACRO sky130_fd_sc_hd__(\w+?)_(\d+)\n([\s\S]*?)END sky130_fd_sc_hd__\1_\2\n/g)) {
  const [, kind, drive, body] = m; if (!CELLS[kind] || CELLS[kind].latch || CELLS[kind].gate) continue;
  const w = Number(/SIZE ([\d.]+) BY/.exec(body)![1]), sites = Math.round(w / SITE), pins: Record<string, number[]> = {}, own: Record<string, number[]> = {};
  for (const pin of pinsOf(kind)) {
    const text = new RegExp(`  PIN ${pin}\\n([\\s\\S]*?)  END ${pin}\\n`).exec(body)?.[1]; if (!text) continue;
    const metal = rects(text, "li1"), first = rects(text, "met1"), at: number[] = [];
    if (first.length) { own[pin] = near(first, sites, 0.21); pins[pin] = near(first, sites, 0.07).filter((n) => n % 8 > 0 && n % 8 < 7); continue; }
    const lands = (i: number, j: number, far: boolean) => { for (const dy of far ? [0, 0.05, -0.05, 0.1, -0.1] : [0]) for (let k = 0; k <= (far ? 11 : 0); k++) for (const dx of [k * 0.02, -k * 0.02]) if (covered((i + 0.5) * SITE + dx, (j + 0.5) * TRACK + dy, 0.085, metal)) return true; return false; };
    for (const far of [false, true]) if (!at.length) for (let i = 0; i < sites; i++) for (let j = 1; j < 7; j++) if (lands(i, j, far)) at.push(i * 8 + j);
    pins[pin] = at;
  }
  const bad = pinsOf(kind).filter((p) => !pins[p]?.length);
  if (bad.length) { none.push(`${kind}_${drive}:${bad}`); continue; }
  const taken = near(rects(/\n  OBS\n([\s\S]*?)\n  END\n/.exec(body)?.[1] ?? "", "met1"), sites, 0.21).filter((n) => n % 8 > 0 && n % 8 < 7);
  const under = pinsOf(kind).filter((p) => pins[p].every((n) => taken.includes(n)));      // every way in is under the cell's own metal
  if (under.length) { none.push(`${kind}_${drive}:${under}`); continue; }
  out[`${kind}_${drive}`] = { p: pins, ...(taken.length ? { x: taken } : {}), ...(Object.keys(own).length ? { o: own } : {}) };

}
writeFileSync(join(__dirname, "../lib/live/pins.json"), JSON.stringify(out));
console.log(Object.keys(out).length, "cells with a way in to every pin;", none.length, "without:", none.join(" "));
