/**
 * scripts/check-page-weight.ts — after `next build`, fail when a page makes the browser download clearly more script
 * before it starts than recorded in scripts/page-weight.json (kB, gzipped). It happens by accident: one import of a small
 * helper once brought the whole design viewer onto Explore and doubled it.
 *
 *   npx tsx scripts/check-page-weight.ts            compare
 *   npx tsx scripts/check-page-weight.ts --write    record today's weights, when a page got heavier for a good reason
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const DIST = process.env.NEXT_DIST_DIR || ".next", RECORD = "scripts/page-weight.json", MORE = 1.1, AT_LEAST_KB = 5;
const manifest = join(DIST, "app-build-manifest.json");
if (!existsSync(manifest)) { console.error(`check-page-weight: no build in ${DIST}, run npm run build first`); process.exit(1); }
const pages = (JSON.parse(readFileSync(manifest, "utf8")) as { pages: Record<string, string[]> }).pages;

const sizes = new Map<string, number>();
const kb = (file: string) => { if (!sizes.has(file)) sizes.set(file, gzipSync(readFileSync(join(DIST, file))).length / 1024); return sizes.get(file)!; };
const now = Object.fromEntries(Object.entries(pages).filter(([name]) => name.endsWith("/page")).sort(([a], [b]) => a.localeCompare(b))
  .map(([name, files]) => [name.replace(/\/page$/, "") || "/", Math.round(files.filter((f) => f.endsWith(".js")).reduce((sum, f) => sum + kb(f), 0))]));

if (process.argv.includes("--write")) { writeFileSync(RECORD, `${JSON.stringify(now, null, 1)}\n`); console.log(`check-page-weight: recorded ${Object.keys(now).length} pages`); process.exit(0); }
const was = JSON.parse(readFileSync(RECORD, "utf8")) as Record<string, number>;
const heavier = Object.entries(now).filter(([name, size]) => size > (was[name] ?? Infinity) * MORE && size - was[name] > AT_LEAST_KB).map(([name, size]) => `${name}: ${was[name]} kB → ${size} kB`);
const unknown = Object.keys(now).filter((name) => !(name in was)), gone = Object.keys(was).filter((name) => !(name in now));
if (heavier.length || unknown.length || gone.length) {
  if (heavier.length) console.error(`Heavier pages:\n  ${heavier.join("\n  ")}`);
  if (unknown.length) console.error(`Not recorded yet: ${unknown.join(", ")}`);
  if (gone.length) console.error(`Recorded, but no longer a page: ${gone.join(", ")}`);
  console.error("If that is on purpose: npx tsx scripts/check-page-weight.ts --write");
  process.exit(1);
}
console.log(`check-page-weight: ${Object.keys(now).length} pages, none heavier than recorded`);
