/**
 * scripts/guide.check.ts — the user guide (content/guide): names are unique, every page it starts on exists, every picture is there with
 * its size and none is left over, and the limits it states are the ones the code enforces. e2e/guide.spec.ts does the steps themselves.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { CHAPTERS } from "@/content/guide";
import SHOTS from "@/content/guide/shots.json";
import { GRADED, shotOf } from "@/lib/guide/types";

const root = join(__dirname, ".."), wanted = new Set<string>(), seen = new Set<string>(), sizes = SHOTS as Record<string, number[]>;
/** Is there a page.tsx for this address? A folder in [brackets] stands for anything. */
const page = (dir: string, parts: string[]): boolean => !parts.length ? existsSync(join(dir, "page.tsx")) : readdirSync(dir, { withFileTypes: true }).some((d) => d.isDirectory() && (d.name === parts[0] ? page(join(dir, d.name), parts.slice(1)) : /^\[/.test(d.name) ? page(join(dir, d.name), parts.slice(1)) : /^\(/.test(d.name) && page(join(dir, d.name), parts)));

for (const c of CHAPTERS) {
  assert.match(c.slug, /^[a-z-]+$/); assert.ok(!seen.has(c.slug), `two chapters are called ${c.slug}`); seen.add(c.slug);
  for (const t of c.tasks) {
    const id = `${c.slug}.${t.id}`; assert.match(t.id, /^[a-z0-9-]+$/, id); assert.ok(!seen.has(id), `two tasks are called ${id}`); seen.add(id);
    const path = t.page.split("?")[0]; assert.ok(page(join(root, "app"), path.split("/").filter(Boolean)), `${id} starts on ${path}, which isn't a page`); assert.ok(!GRADED.test(path), `${id} is on a graded page, where there are no tours`);
    assert.ok(t.steps.length > 0, `${id} has no steps`);
    for (const [i, s] of t.steps.entries()) {
      const where = `${id} step ${i + 1}`; assert.ok(s.say.trim(), `${where} says nothing`); assert.ok(!s.do || s.at, `${where} has something to do but nowhere to do it`); assert.ok(!s.shot || s.at, `${where} has a picture of nothing`);
      assert.equal(s.say.split("**").length % 2, 1, `${where}: a ** isn't closed`); assert.equal(s.say.split("`").length % 2, 1, `${where}: a \` isn't closed`);
      if (s.shot) wanted.add(shotOf(c.slug, t.id, i));
    }
  }
}
for (const src of wanted) { const file = join(root, "public", src); assert.ok(existsSync(file), `no picture at public${src}: run e2e/guide.spec.ts with GUIDE_SHOTS=1`); assert.equal(sizes[src]?.length, 2, `${src} has no size in shots.json`); assert.ok(statSync(file).size < 90_000, `${src} is too heavy`); }
for (const dir of readdirSync(join(root, "public/guide"))) for (const f of readdirSync(join(root, "public/guide", dir))) assert.ok(wanted.has(`/guide/${dir}/${f}`), `public/guide/${dir}/${f} isn't used`);
for (const src of Object.keys(sizes)) assert.ok(wanted.has(src), `shots.json has ${src}, which isn't used`);

const text = JSON.stringify(CHAPTERS), daily = /DAILY_LAYOUTS = (\d+)/.exec(readFileSync(join(root, "lib/layout-start.ts"), "utf8"))![1];
assert.deepEqual([...text.matchAll(/(\d+) layouts a day/g)].map((m) => m[1]), [daily], "the guide's daily layouts and the code's differ");
console.log(`guide: ${CHAPTERS.length} chapters, ${CHAPTERS.flatMap((c) => c.tasks).length} tasks, ${wanted.size} pictures: ok`);
