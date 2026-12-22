/**
 * scripts/kit.check.ts — the six-week CPU lab (lib/core/kit.ts) and its two race milestones (lib/core/milestones.ts):
 * every week sets something that exists, the CPU's steps come in order, dates fall a week apart, a milestone can't be
 * claimed by a browser, and "better" means 10% on a learner's own first entry, never a rewrite of the same thing.
 */
import assert from "node:assert/strict";
import { ACADEMY_TOPIC_META } from "../lib/academy-meta";
import { lessonCatalog } from "../lib/classes";
import { KIT, kitAssignments, startProblem } from "../lib/core/kit";
import { reached, type EntryFacts } from "../lib/core/milestones";
import { RACE_PROGRAMS } from "../lib/core/race-programs";
import { HOUSE } from "../lib/core/season";
import { lessonProblem, parseLessonKey } from "../lib/lessons";
import { RISCV_PROBLEMS } from "../lib/problems/riscv";

// ── The plan ──
const set = KIT.flatMap((w) => w.set), steps = RISCV_PROBLEMS.map((p) => p.slug);
assert.equal(KIT.length, 6);
assert.deepEqual(set.filter((s) => !s.includes(":")), steps, "every CPU step once, in the track's order");
for (const s of set.filter((x) => x.includes(":"))) assert.equal(parseLessonKey(s)?.kind, "core", s);
for (const w of KIT) assert.ok(ACADEMY_TOPIC_META.some((t) => t.slug === w.read) && w.inClass.length && w.ask.length === 2 && w.ask.every((x) => x.q.endsWith("?") && x.a.endsWith(".")), w.title);
const start = new Date("2027-01-04T00:00:00+05:30"), made = kitAssignments(start);
assert.deepEqual(made.map((a) => a.dueAt.toISOString()).slice(0, 2), ["2027-01-10T18:29:00.000Z", "2027-01-17T18:29:00.000Z"], "23:59 on the seventh day, where the teacher is");
assert.equal(made[5].title, "Week 6: Make it better");
assert.equal(startProblem(start, start.getTime()), null);
assert.ok(startProblem(new Date(NaN)) && startProblem(new Date("2036-01-01"), start.getTime()));

// ── Milestones ──
assert.equal(parseLessonKey("core:nothing"), null);
assert.ok(lessonProblem({ kind: "core", slug: "race", done: true }), "a browser can't say it raced");
assert.equal(lessonCatalog().filter((l) => l.slug.startsWith("core:")).length, 2);
const [single, , pipeline] = HOUSE, day = (n: number) => new Date(Date.UTC(2027, 0, n));
const e = (n: number, change: Partial<EntryFacts> = {}): EntryFacts => ({ ...single, rules: 1, createdAt: day(n), ...change });
assert.deepEqual(reached([]), {});
assert.deepEqual(reached([e(1)]), { race: day(1) });
assert.deepEqual(reached([e(1), e(2, { mhz: single.mhz * 1.06 })]), { race: day(1) }, "6% is within what a rewrite does");
assert.deepEqual(reached([e(1), e(2, { mhz: single.mhz * 1.12 })]), { race: day(1), improve: day(2) }, "faster");
assert.deepEqual(reached([e(1), e(2, { areaUm2: single.areaUm2 * 0.9 }), e(3)]), { race: day(1), improve: day(2) }, "smaller, and the first time counts");
assert.deepEqual(reached([e(1), e(2, pipeline)]), { race: day(1), improve: day(2) }, "BitFlow's pipeline would do");
assert.deepEqual(reached([e(1, { mhz: 10 }), e(2, { rules: 2 }), e(3, { rules: 2, mhz: single.mhz * 1.01 })]), { race: day(1) }, "never across rules");
assert.ok(RACE_PROGRAMS.every((p) => p.id in single.cycles));
console.log("kit ok");
