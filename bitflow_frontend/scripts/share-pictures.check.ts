/**
 * scripts/share-pictures.check.ts — the pictures posted links show (lib/share-pictures.tsx), as far as they go without a database or
 * the drawing library: every address leads to one or to nothing, they're drawn from the real thing, and none gives away an answer.
 * Tiles by learners, and the drawing itself, are in e2e/share.spec.ts. Run: npx tsx scripts/share-pictures.check.ts
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import { HOME_TILES } from "@/lib/chip/home";

(globalThis as { React?: typeof React }).React = React;      // tsx compiles JSX the classic way
async function main() {
  const { beside, picture, tilesSvg } = await import("@/lib/share-pictures"), { answer, puzzle, today } = await import("@/lib/wave/puzzles");
  const text = (e: unknown) => JSON.stringify(e), art = (e: unknown) => [...text(e).matchAll(/"svg":("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1]) as string).join("");

  for (const t of HOME_TILES) { const svg = tilesSvg([{ tile: t.tile, col: 0, row: 0 }], 5); assert.equal(svg.match(/<rect /g)!.length, 1 + t.tile.cells.length, `${t.tab}: its floor and every cell`); assert.match(svg, /rgb\(92,255,148\)/, `${t.tab}: something is switching`); assert.ok(!/NaN|undefined/.test(svg)); }
  assert.match(text(beside("x".repeat(24), "", "<svg/>")), /"fontSize":40/, "one long word is set smaller");

  const fight = await picture(["sumo", "house-yokozuna", "house-understudy"]); assert.match(text(fight), /Yokozuna against Understudy/); assert.equal(art(fight).match(/<polyline /g)!.length, 2); assert.ok(!/NaN|undefined/.test(art(fight)));
  assert.ok(!/\b(wins|beats|3–0|0–3)\b/.test(text(fight)), "who wins isn't given away");
  const race = text(await picture(["race", "house-single", "house-pipeline"])); assert.match(race, /BitFlow single-cycle/); assert.match(race, /µs/);
  assert.ok(art(await picture(["core"])).match(/#00e87a/g)!.length > 5, "a snake that has eaten");

  // Every wave so far: the inputs and what's shown of y, never the answer or the cycles after it.
  for (let n = 1; n <= today(); n++) {
    const p = puzzle(n), told = text(await picture(["wave", String(n)])), a = answer(n);
    assert.ok(told.includes(`Wave of the Day ${n}`) && told.includes('"?"')); if (a) assert.ok(!told.includes(a), `wave ${n}`);
    assert.ok(p.shown.length < 16);
  }
  for (const bad of [["wave", String(today() + 1)], ["wave", "0"], ["wave", "x"], ["wave", "1", "2"], ["core", "x"], ["sumo", "house-yokozuna"], ["sumo", "house-yokozuna", "house-yokozuna"], ["race", "house-single"], ["nothing"], ["chip", "x"], ["sumo", "house-yokozuna", "house-understudy", "x"]]) assert.equal(await picture(bad), null, bad.join("/"));

  // A page that sets its own openGraph without a picture shows none; and pageMeta's picture hides an opengraph-image file beside it.
  const app = join(__dirname, "..", "app"), pages = (readdirSync(app, { recursive: true }) as string[]).filter((f) => f.endsWith("page.tsx")); assert.ok(pages.length > 80);
  for (const f of pages) { const src = readFileSync(join(app, f), "utf8"); if (/\bopenGraph:/.test(src)) assert.match(src, /images|\.\.\.\w+\.openGraph/, `${f} sets openGraph without a picture`); if (src.includes("pageMeta(")) assert.ok(!existsSync(join(app, f, "..", "opengraph-image.tsx")), `${f}: give pageMeta the picture instead`); }
  console.log(`share pictures: tiles, fights, races, Snake and ${today()} waves, none gives anything away; ${pages.length} pages checked`);
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
