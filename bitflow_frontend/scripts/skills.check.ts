/**
 * scripts/skills.check.ts — self-check for lib/skills.ts (npx tsx scripts/skills.check.ts).
 */
import assert from "node:assert/strict";
import { assessable, assessmentPassed, computeSkills, offeredLevels, pickAssessment, SKILLS, skillById, type SkillProblem, type Solve } from "../lib/skills";
import { LEARNING_PATH } from "../lib/problems/index";
import { ALL_ARENA_PROBLEMS } from "../lib/arena/index";

const toProblem = (p: any, learningLevel: string): SkillProblem => ({
  slug: p.slug, title: p.title, difficulty: p.difficulty ?? "Easy", category: p.category ?? "General", tags: p.tags ?? [],
  learningLevel, problemType: p.problemType ?? "design", unlockAfter: p.unlockAfter ?? null,
});
const bank: SkillProblem[] = [
  ...LEARNING_PATH.levels.flatMap((l) => l.modules.flatMap((m) => m.problems.map((p: any) => toProblem(p, l.title)))),
  ...ALL_ARENA_PROBLEMS.map((p) => toProblem(p, "Arena")),
];

// What the real bank supports today (printed, so a shrinking bank shows up in CI logs).
const now = computeSkills(bank, [], []);
for (const s of now) console.log(`  ${s.id.padEnd(14)} pool ${String(s.pool).padStart(3)}  practice [${s.offered.join(", ")}]  assessments [${s.assessments.join(", ")}]`);
// The core skills must stay fully supported; thin ones may offer less, but never a level the bank can't back.
for (const id of ["combinational", "sequential", "fsm"]) {
  const s = now.find((x) => x.id === id)!;
  for (const lvl of ["Foundation", "Practitioner"] as const) {
    assert.ok(s.offered.includes(lvl), `${id}: practice ${lvl}`);
    assert.ok(s.assessments.includes(lvl), `${id}: assessment ${lvl}`);
  }
}
for (const s of now) {
  assert.equal(s.level, null);
  assert.equal(s.next?.level ?? null, s.offered[0] ?? null);
  // Every offered assessment can actually be set, with two different problems, from a learner who solved nothing.
  for (const lvl of s.assessments) {
    const pick = pickAssessment(bank, skillById(s.id)!, lvl, new Set(), () => 0.5);
    assert.ok(pick && new Set(pick.slugs).size === pick.slugs.length, `${s.id} ${lvl}: assessment`);
    for (const slug of pick!.slugs) assert.ok(assessable(skillById(s.id)!, bank.find((p) => p.slug === slug)!));
  }
}

// Skill membership: a one-hot encoder or ring counter isn't a state machine; a sequence detector is.
const member = (id: string, slug: string) => skillById(id)!.match(bank.find((p) => p.slug === slug)!);
assert.equal(member("fsm", "octal-encoder"), false);
assert.equal(member("fsm", "ring-counter"), false);
assert.equal(member("fsm", "seq-detect-1011-moore"), true);
assert.equal(member("sequential", "ring-counter"), true);
assert.equal(member("combinational", "octal-encoder"), true);

// Levels from evidence (a synthetic bank, so the thresholds are what's tested).
const fake = (n: number, difficulty: string): SkillProblem[] => Array.from({ length: n }, (_, i) => ({
  slug: `${difficulty}-${i}`, title: `${difficulty} ${i}`, difficulty, category: "FSM", tags: [], learningLevel: "Verilog Intermediate",
  problemType: "design", unlockAfter: null,
}));
const small = [...fake(6, "beginner"), ...fake(6, "intermediate"), ...fake(4, "advanced")];
assert.deepEqual(offeredLevels(small), ["Foundation", "Practitioner", "Advanced"]);
assert.deepEqual(offeredLevels(fake(5, "beginner")), ["Foundation"]);
const solve = (p: SkillProblem, hints = 0, day = 1): Solve => ({ slug: p.slug, title: p.title, difficulty: p.difficulty, solvedAt: `2026-11-${String(day).padStart(2, "0")}T00:00:00.000Z`, hints });
const fsm = (solved: Solve[]) => computeSkills(small, solved, []).find((s) => s.id === "fsm")!;

assert.equal(fsm(small.slice(0, 2).map((p) => solve(p))).level, null);
assert.equal(fsm(small.slice(0, 2).map((p) => solve(p))).next?.missing, "1 more solved");
assert.equal(fsm(small.slice(0, 3).map((p) => solve(p))).level, "Foundation");
// Six beginner solves: still Foundation (Practitioner wants two at Medium or harder).
const six = small.slice(0, 6).map((p) => solve(p));
assert.equal(fsm(six).level, "Foundation");
assert.equal(fsm(six).next?.missing, "2 more at Medium or harder");
assert.equal(fsm([...six.slice(0, 4), ...small.slice(6, 8).map((p) => solve(p))]).level, "Practitioner");
// Advanced: ten, five at Medium+, three Hard, two of them without hints.
const adv = [...small.slice(0, 5), ...small.slice(6, 8), ...small.slice(12, 15)].map((p) => solve(p));
assert.equal(fsm(adv).level, "Advanced");
const hinted = adv.map((s, i) => (i >= 8 ? { ...s, hints: 1 } : s));   // two of the three Hard used hints
assert.equal(fsm(hinted).level, "Practitioner");
assert.equal(fsm(hinted).next?.missing, "1 Hard without hints");
// Evidence: newest first, and only the skill's problems.
const ev = fsm([solve(small[0], 0, 1), solve(small[1], 0, 9), { slug: "not-in-bank", title: "x", difficulty: "beginner", solvedAt: "2026-11-20T00:00:00.000Z", hints: 0 }]).evidence;
assert.deepEqual(ev.map((e) => e.slug), [small[1].slug, small[0].slug]);
// Another skill's problems don't count.
assert.equal(computeSkills(small, six, []).find((s) => s.id === "memory")!.evidence.length, 0);

// Passed assessments: the highest level counts, per skill.
const passed = computeSkills(small, [], [
  { skill: "fsm", level: "Foundation", id: "a", at: "2026-11-01" }, { skill: "fsm", level: "Advanced", id: "b", at: "2026-11-02" },
  { skill: "memory", level: "Practitioner", id: "c", at: "2026-11-03" },
]);
assert.equal(passed.find((s) => s.id === "fsm")!.assessed, "Advanced");
assert.equal(passed.find((s) => s.id === "memory")!.assessed, "Practitioner");
assert.equal(passed.find((s) => s.id === "sequential")!.assessed, null);

// Picking: unsolved first, a repeat only when nothing else is left, never the same problem twice.
const fsmSkill = SKILLS.find((s) => s.id === "fsm")!;
const solvedAllButOne = new Set(small.filter((p) => p.difficulty === "advanced").slice(1).map((p) => p.slug));
const pick = pickAssessment(small, fsmSkill, "Advanced", solvedAllButOne, () => 0)!;
assert.equal(pick.slugs[0], small.find((p) => p.difficulty === "advanced")!.slug);
assert.notEqual(pick.slugs[0], pick.slugs[1]);
assert.deepEqual(pick.repeats, [pick.slugs[1]]);
assert.equal(pickAssessment(fake(3, "beginner"), fsmSkill, "Advanced", new Set()), null);
// Capstones, find-the-bug and Arena problems are never set.
const odd: SkillProblem[] = [
  { ...fake(1, "advanced")[0], slug: "cap", tags: ["capstone"] }, { ...fake(1, "advanced")[0], slug: "bug", unlockAfter: "x" },
  { ...fake(1, "advanced")[0], slug: "arena", learningLevel: "Arena" },
];
for (const p of odd) assert.equal(assessable(fsmSkill, p), false, p.slug);

assert.equal(assessmentPassed([{ solved: true }, { solved: true }]), true);
assert.equal(assessmentPassed([{ solved: true }, { solved: false }]), false);
assert.equal(assessmentPassed([]), false);

console.log("skills: all checks passed");
