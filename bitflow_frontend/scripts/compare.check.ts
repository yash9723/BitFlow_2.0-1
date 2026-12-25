/** scripts/compare.check.ts — /compare keeps its own rules: a source for every fact, on the site's own pages, a real date, and nothing said about anybody that we can't show. Run: npx tsx scripts/compare.check.ts */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { BEHIND, CHECKED, OURS, ROWS, SITES } from "@/lib/compare";

const rows = Object.keys(ROWS), own: Record<string, RegExp> = { hdlbits: /^https:\/\/hdlbits\.01xz\.net\//, codiode: /^https:\/\/codiode\.com\//, quicksilicon: /^https:\/\/quicksilicon\.in\//, hdl2chips: /^https:\/\/hdl2chips\.in\//, "eda-playground": /^https:\/\/(www\.edaplayground\.com|eda-playground\.readthedocs\.io)\// };
for (const s of SITES) {
  assert.deepEqual(Object.keys(s.facts).sort(), [...rows].sort(), `${s.name}: every row`);
  for (const [row, f] of Object.entries(s.facts)) { assert.match(f.from, own[s.id], `${s.name}, ${row}: from its own page`); assert.ok(f.text.length > 2 && f.text.length < 130, `${s.name}, ${row}`); }
}
for (const [row, f] of Object.entries(OURS)) { const page = f.from === "/" ? "app/page.tsx" : `app${f.from}/page.tsx`; assert.ok(existsSync(join(__dirname, "..", page)) || /^\/(guide\/|terms)/.test(f.from), `ours, ${row}: ${f.from} is a page`); }
const all = JSON.stringify([SITES, OURS, BEHIND]); assert.ok(!/\b(the only|the first|best|better than|unlike)\b/i.test(all), "no claim we can't show"); assert.ok(!/open.source/i.test(all));
assert.ok(BEHIND.length >= 4, "says where the others are ahead");
const age = (Date.now() - Date.parse(CHECKED)) / 86_400_000; assert.ok(age >= -1, "read in the past"); if (age > 120) console.warn(`compare: these facts were read ${Math.round(age)} days ago. Read them again.`);
console.log(`compare: ${SITES.length} sites, ${SITES.length * rows.length} facts, each from the site's own page, read ${CHECKED}`);
