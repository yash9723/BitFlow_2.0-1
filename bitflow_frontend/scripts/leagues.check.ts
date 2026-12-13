/** scripts/leagues.check.ts — league zones for every cohort size and tier, ranking, tier moves, ordinals. */
import assert from "node:assert/strict";
import { COHORT, TOP, TIERS, nextTier, ordinal, settle, zones } from "../lib/leagues";

assert.equal(TIERS.length, 10);
assert.deepEqual(zones(30, 3), { up: 7, down: 5 }, "full cohort");
assert.deepEqual(zones(1, 3), { up: 0, down: 0 }, "alone: nobody moves");
for (let size = 1; size <= COHORT; size++) {
  for (const tier of [0, 4, TOP]) {
    const { up, down } = zones(size, tier);
    assert.ok(up >= 0 && down >= 0 && up + down <= size, `size ${size} tier ${tier}`);
    if (size >= 3) assert.ok(up + down < size, `size ${size}: someone stays`);
    if (tier === 0) assert.equal(down, 0, "no demotion from Copper");
    if (tier === TOP) assert.equal(up, 0, "no promotion from Graphene");
    if (size >= 2 && tier < TOP) assert.ok(up >= 1, `size ${size}: someone can move up`);
  }
}

const rows = [
  { userId: "a", xp: 50, joined: 2 }, { userId: "b", xp: 90, joined: 3 }, { userId: "c", xp: 50, joined: 1 },
  { userId: "d", xp: 0, joined: 4 },
];
const r = settle(rows, 4);
assert.deepEqual(r.map((x) => x.userId), ["b", "c", "a", "d"], "XP first, then who joined first");
assert.deepEqual(r.map((x) => x.rank), [1, 2, 3, 4]);
assert.equal(r[0].result, "up");
assert.equal(r[3].result, "down");
assert.equal(settle([{ userId: "z", xp: 0, joined: 1 }, { userId: "y", xp: 0, joined: 2 }], 2)[0].result, "stay", "no promotion on 0 XP");

assert.equal(nextTier(0, "down"), 0);
assert.equal(nextTier(TOP, "up"), TOP);
assert.equal(nextTier(3, "up"), 4);
assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st"]);

console.log("leagues ok");
