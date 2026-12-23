/**
 * scripts/achievements.check.ts — the catalogue is sound: unique ids, every achievement reachable, none earned
 * from nothing, the original badge ids kept, tiers in order, rarity labels right.
 */
import assert from "node:assert/strict";
import { ACHIEVEMENTS, earnedBy, rarity, type AchievementStats } from "../lib/achievements";
import { BADGE_ICON } from "../lib/pixel/icons";

const zero: AchievementStats = {
  solved: 0, solvedEasy: 0, solvedMedium: 0, solvedHard: 0, categories: 0, firstTry: 0, submissions: 0, counterexamples: 0,
  languages: 0, cleanLayouts: 0, positiveSlack: 0, bestMhz: 0, activeStreakMax: 0, dailyStreak: 0, totalXp: 0,
  beginnerAll: false, contested: false, recruited: 0, lessons: 0, labs: 0, onRealBoard: 0, perfectQuizzes: 0,
  cardsReviewed: 0, cardsMature: 0, repos: 0, starsReceived: 0, forksReceived: 0, followers: 0, following: 0,
  starsGiven: 0, comments: 0, checksPassed: 0, ipPublished: 0, storms: 0, mocksFinished: 0, credentials: 0,
  certificates: 0, leagueBest: 0, promotions: 0, coreEntries: 0, coreBeatPipeline: 0, sumoRobots: 0, sumoBeatYokozuna: 0, heistSolved: 0, heistNoHint: 0, heistFirstBlood: 0, heistKinds: 0,
};
const max = Object.fromEntries(Object.entries(zero).map(([k, v]) => [k, typeof v === "boolean" ? true : 1e9])) as unknown as AchievementStats;

const ids = ACHIEVEMENTS.map((a) => a.id);
assert.equal(new Set(ids).size, ids.length, "duplicate achievement id");
assert.ok(ACHIEVEMENTS.length >= 60, `catalogue has ${ACHIEVEMENTS.length}, want 60+`);
assert.deepEqual(earnedBy(zero), [], "something is earned with no activity");
assert.equal(earnedBy(max).length, ACHIEVEMENTS.length, "some achievement can never be earned");
for (const id of Object.keys(BADGE_ICON)) assert.ok(ids.includes(id), `original badge ${id} dropped`);
for (const a of ACHIEVEMENTS) {
  assert.ok(a.title && a.description && !a.description.includes("—"), `${a.id}: title/description`);
}

// Each tier needs strictly more than the one below it.
const one = (k: keyof AchievementStats, n: number) => earnedBy({ ...zero, [k]: n });
assert.ok(one("solved", 1).includes("first-solve") && !one("solved", 9).includes("solved-10") && one("solved", 10).includes("solved-10"));
assert.ok(one("solvedHard", 1).includes("hard-1") && !one("solvedHard", 1).includes("hard-10"));
assert.ok(!one("leagueBest", 8).includes("league-graphene") && one("leagueBest", 9).includes("league-graphene"));
assert.ok(one("heistSolved", 1).includes("heist-1") && !one("heistSolved", 17).includes("heist-18") && one("heistSolved", 18).includes("heist-18"));
assert.ok(!one("heistKinds", 3).includes("heist-toolkit") && one("heistKinds", 4).includes("heist-toolkit"));

assert.equal(rarity(0.5), "Legendary");
assert.equal(rarity(3), "Epic");
assert.equal(rarity(10), "Rare");
assert.equal(rarity(30), "Uncommon");
assert.equal(rarity(70), "Common");

console.log(`achievements ok (${ACHIEVEMENTS.length})`);
