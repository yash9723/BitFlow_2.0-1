/**
 * scripts/compare.check.ts — /compare keeps its own rules: a source for every fact, on the site's own pages, the words there that back it up,
 * a real date, and nothing said about anybody that we can't show.
 *   npx tsx scripts/compare.check.ts            the rules
 *   npx tsx scripts/compare.check.ts --live     and opens every page to look for those words, and for prices where we say there are none
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { BEHIND, CHECKED, CHIPDEV, OURS, ROWS, SITES, type Fact } from "@/lib/compare";

const rows = Object.keys(ROWS), own: Record<string, RegExp> = { hdlbits: /^https:\/\/hdlbits\.01xz\.net\//, codiode: /^https:\/\/codiode\.com\//, quicksilicon: /^https:\/\/quicksilicon\.in\//, hdl2chips: /^https:\/\/hdl2chips\.in\//, "eda-playground": /^https:\/\/(www\.edaplayground\.com|eda-playground\.readthedocs\.io)\// };
for (const s of SITES) {
  assert.deepEqual(Object.keys(s.facts).sort(), [...rows].sort(), `${s.name}: every row`);
  for (const [row, f] of Object.entries(s.facts)) { assert.match(f.from, own[s.id], `${s.name}, ${row}: from its own page`); assert.ok(f.text.length > 2 && f.text.length < 130, `${s.name}, ${row}`); assert.ok(f.seen?.length || /\bWe found no(ne)?\b/.test(f.text), `${s.name}, ${row}: the words that back it up`); }
}
for (const [row, f] of Object.entries(OURS)) { const page = f.from === "/" ? "app/page.tsx" : `app${f.from}/page.tsx`; assert.ok(existsSync(join(__dirname, "..", page)) || /^\/(guide\/|terms)/.test(f.from), `ours, ${row}: ${f.from} is a page`); }
const all = JSON.stringify([SITES, OURS, BEHIND]); assert.ok(!/\b(the only|the first|best|better than|unlike)\b/i.test(all), "no claim we can't show"); assert.ok(!/open.source/i.test(all));
assert.ok(BEHIND.length >= 4, "says where the others are ahead");
const age = (Date.now() - Date.parse(CHECKED)) / 86_400_000; assert.ok(age >= -1, "read in the past"); if (age > 120) console.warn(`compare: these facts were read ${Math.round(age)} days ago. Read them again.`);
console.log(`compare: ${SITES.length} sites, ${SITES.length * rows.length} facts, each from the site's own page, read ${CHECKED}`);

const plain = (html: string) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;|&#39;|&rsquo;|\u2019/g, "'").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").replace(/ ([.,])/g, "$1");
async function live() {
  const facts: [string, Fact][] = [...SITES.flatMap((s): [string, Fact][] => [[`${s.name}, why`, s.whySeen], ...Object.entries(s.facts).map(([r, f]): [string, Fact] => [`${s.name}, ${r}`, f])]), ["ChipDev", CHIPDEV]], pages = new Map<string, string>(); let missing = 0;
  for (const u of new Set(facts.map(([, f]) => f.from))) { const html = await fetch(u).then((r) => (r.ok ? r.text() : "")).catch(() => ""); pages.set(u, `${/<title>([^<]*)/.exec(html)?.[1] ?? ""} ${plain(html)}`); if (!html) { missing++; console.log("couldn't open", u); } }
  const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9$₹+]/g, "");      // tags can split a phrase anywhere
  for (const [what, f] of facts) for (const words of f.seen ?? []) if (!words.split("|").some((w) => squash(pages.get(f.from)!).includes(squash(w)))) { missing++; console.log(`not on the page any more: ${what}: "${words}" (${f.from})`); }
  const hdlbits = pages.get(SITES[0].facts.price.from)!; if (/[$€₹]\s?\d|\bper month\b/i.test(hdlbits)) { missing++; console.log("HDLBits has a price now"); }
  console.log(missing ? `${missing} things to look at by hand` : `every word found, on ${pages.size} pages`); if (missing) process.exitCode = 1;
}
if (process.argv.includes("--live")) void live();
