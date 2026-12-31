/** scripts/public-cache.check.ts — lib/public-cache.ts: answers survive the cache unchanged, and every table has a group. Run: npx tsx scripts/public-cache.check.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groupOf, pack, publicRead, unpack } from "@/lib/public-cache";

const answer = { at: new Date("2026-12-31T11:24:00Z"), list: [{ when: null, n: 1 }, { when: new Date(0), n: 2 }], text: '{"$date":"not a date"}', none: null };
assert.deepEqual(unpack(pack(answer)), answer);
assert.equal(unpack(pack(null)), null);
assert.throws(() => pack({ m: new Map() }), /Map or Set/);

// Tables that say who may be shown, or hold what is shown, must clear the pages that show them.
for (const model of ["User", "SharedDesign", "ContentReport", "UserXp", "XpEvent", "IpPackage", "IpVersion", "SumoBot", "SumoMatch", "CoreEntry", "BenchRun", "HeistSolve", "ChipTile", "UserPhoto", "Star", "UserProgress"])
  assert.equal(groupOf(model), "people", model);
assert.equal(groupOf("Question"), "questions");
assert.equal(groupOf("SiteNotice"), "notice");
// A renamed table must not keep an old "clears nothing" entry by accident.
const models = new Set([...readFileSync("prisma/schema.prisma", "utf8").matchAll(/^model (\w+)/gm)].map((m) => m[1]));
const quiet = [...readFileSync("lib/public-cache.ts", "utf8").matchAll(/(\w+): null/g)].map((m) => m[1]);
assert.ok(quiet.length > 5);
for (const name of quiet) assert.ok(models.has(name), `lib/public-cache.ts names ${name}, which isn't a table`);

// Outside the site (a script) there is no cache: the read just runs, and its own error comes through.
void (async () => {
  let runs = 0;
  assert.equal(await publicRead("people", ["check"], async () => ++runs), 1);
  await assert.rejects(publicRead("people", ["check"], async () => { throw new Error("database is down"); }), /database is down/);
  console.log("public-cache.check: ok");
})();
