/**
 * scripts/learning-path.check.ts — the Learning path's state (lib/path): every chapter is on the path
 * once, ids and links are the existing ones, lock reasons tell the real rule, chapters are never
 * locked, "Continue learning" picks the right lesson, and a failed progress load locks nothing.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ACADEMY_TOPIC_META } from "../lib/academy-meta";
import { ALL_MODULES, LEVELS, MODULE_OUTCOME, MODULE_READING, MODULE_REREAD } from "../lib/path/curriculum";
import { buildPath, newlyDone, practiceWindow, pathHref, lessonLabel, type PathProblem, type PathProgress } from "../lib/path/state";

// ── Curriculum ──
const mapped = Object.values(MODULE_READING).flat();
assert.equal(new Set(mapped).size, mapped.length, "a chapter is read in two modules");
assert.deepEqual([...mapped].sort(), ACADEMY_TOPIC_META.map((c) => c.slug).sort(), "every Academy chapter is on the path exactly once");
const moduleIds = new Set(ALL_MODULES.map((m) => m.id));
for (const id of [...Object.keys(MODULE_READING), ...Object.keys(MODULE_REREAD), ...Object.keys(MODULE_OUTCOME)]) assert.ok(moduleIds.has(id), `unknown module ${id}`);
for (const m of ALL_MODULES) {
  assert.ok(MODULE_OUTCOME[m.id], `${m.id} has no outcome`);
  for (const p of m.prerequisites) assert.ok(moduleIds.has(p), `${m.id}: unknown prerequisite ${p}`);
}
assert.equal(LEVELS.length, 3);
// The routes lessons link to exist.
const app = path.join(__dirname, "..", "app");
for (const r of ["academy/[slug]/page.tsx", "problems/[slug]/page.tsx", "learn/page.tsx"]) assert.ok(fs.existsSync(path.join(app, r)), `missing route ${r}`);

// ── Fixtures ──
const P = (id: string, moduleId: string, orderIndex: number, learningLevel = "Verilog Beginner"): PathProblem =>
  ({ id, slug: `slug-${id}`, title: `Problem ${id}`, difficulty: "beginner", xpReward: 10, moduleId, orderIndex, learningLevel });
const problems: PathProblem[] = [
  P("g2", "mod_logic_gates", 2), P("g1", "mod_logic_gates", 1),
  P("c1", "mod_combinational", 1), P("c2", "mod_combinational", 2),
  P("s1", "mod_sequential_basics", 1),
  P("l1", "mod_latches", 1, "Verilog Intermediate"),
  P("x1", "mod_logic_gates", 3, "Verilog Advanced"),   // wrong level for its module: not on the path (as before)
];
const progress = (o: Partial<PathProgress> = {}): PathProgress => ({ totalXp: 0, unlockedModules: [], problems: {}, ...o });
const solved = (at: number) => ({ solved: true, firstSolvedAt: at });
const chapters = ACADEMY_TOPIC_META;
const mod = (v: ReturnType<typeof buildPath>, id: string) => v.levels.flatMap((l) => l.modules).find((m) => m.def.id === id)!;

// ── A new learner ──
let v = buildPath({ problems, progress: progress(), chaptersDone: {}, chapters });
assert.equal(v.current?.key, "academy:what-is-digital", "a new learner starts at chapter 1");
assert.equal(v.current?.href, "/academy/what-is-digital");
assert.equal(v.complete, false);
const gates = mod(v, "mod_logic_gates");
assert.deepEqual(gates.lessons.map((l) => l.key), [
  "academy:what-is-digital", "academy:number-systems", "academy:gates", "academy:boolean-algebra", "academy:logic-families", "problem:g1", "problem:g2",
], "reads first, then problems by orderIndex");
assert.deepEqual(gates.lessons.map((l) => l.index), [1, 2, 3, 4, 5, 6, 7]);
assert.equal(gates.lessons[5].href, "/problems/slug-g1", "problem links are unchanged");
assert.ok(!v.lessons.some((l) => l.key === "problem:x1"), "a problem only appears in its own level");
assert.equal(gates.status, "not-started");
assert.equal(gates.lessons[2].hasFigure, true, "the Logic Gates chapter has an interactive figure");

// ── Lock reasons: XP, prerequisite, both; chapters stay open ──
const comb = mod(v, "mod_combinational");
assert.equal(comb.status, "locked");
assert.deepEqual(comb.lockReasons, ["Needs 50 XP (you have 0).", "Solve any problem in Logic Gates first."]);
assert.ok(comb.lessons.filter((l) => l.kind === "read").every((l) => l.status === "open"), "chapters are never locked");
assert.ok(comb.lessons.filter((l) => l.kind === "practice").every((l) => l.status === "locked"));
v = buildPath({ problems, progress: progress({ totalXp: 60 }), chaptersDone: {}, chapters });
assert.deepEqual(mod(v, "mod_combinational").lockReasons, ["Solve any problem in Logic Gates first."]);
v = buildPath({ problems, progress: progress({ unlockedModules: ["mod_logic_gates"] }), chaptersDone: {}, chapters });
assert.deepEqual(mod(v, "mod_combinational").lockReasons, ["Needs 50 XP (you have 0)."]);
v = buildPath({ problems, progress: progress({ totalXp: 50, unlockedModules: ["mod_logic_gates"] }), chaptersDone: {}, chapters });
assert.equal(mod(v, "mod_combinational").status, "not-started", "exactly enough XP unlocks");
assert.match(lessonLabel(mod(v, "mod_sequential_basics").lessons[1], mod(v, "mod_sequential_basics")), /^Lesson 2 of 2 in Sequential Basics\. Practice: Problem s1\. Locked\. Needs 100 XP/);

// ── Mid-path: continue where the learner last finished something ──
const allGatesReads = Object.fromEntries(MODULE_READING.mod_logic_gates.map((s, i) => [s, { quizScore: 9, completedAt: 1000 + i }]));
v = buildPath({ problems, progress: progress({ totalXp: 10, unlockedModules: ["mod_logic_gates"], problems: { g1: solved(5000) } }), chaptersDone: allGatesReads, chapters });
assert.equal(v.current?.key, "problem:g2", "next problem in the module just worked in");
assert.equal(mod(v, "mod_logic_gates").status, "in-progress");
assert.equal(mod(v, "mod_logic_gates").done, 6);
// Recent activity in a later module wins over an earlier module's gaps.
v = buildPath({
  problems,
  progress: progress({ totalXp: 200, unlockedModules: ["mod_logic_gates", "mod_combinational"], problems: { g1: solved(1000), c1: solved(9000) } }),
  chaptersDone: { "what-is-digital": { quizScore: 10, completedAt: 500 } }, chapters,
});
assert.equal(v.current?.key, "academy:binary-arithmetic", "resumes the module of the latest activity, reading first");
// The most recent module is finished: go to the first open lesson in path order.
const combReads = Object.fromEntries(MODULE_READING.mod_combinational.map((s) => [s, { quizScore: 9, completedAt: 100 }]));
v = buildPath({
  problems,
  progress: progress({ totalXp: 200, unlockedModules: ["mod_logic_gates", "mod_combinational"], problems: { c1: solved(9000), c2: solved(9100) } }),
  chaptersDone: combReads, chapters,
});
assert.equal(mod(v, "mod_combinational").status, "done");
assert.equal(v.current?.key, "academy:what-is-digital", "a finished module sends the learner to the first gap");
// The recent module is locked for practice: its chapters still count, its problems don't.
v = buildPath({
  problems,
  progress: progress({ totalXp: 0, problems: { c1: solved(9000) } }),   // solved through a direct link
  chaptersDone: combReads, chapters,
});
assert.equal(mod(v, "mod_combinational").status, "locked");
assert.equal(v.current?.key, "academy:what-is-digital", "locked practice is never the continue target");
assert.equal(mod(v, "mod_combinational").lessons.find((l) => l.key === "problem:c1")?.status, "done", "a solved problem shows done even in a locked module");

// ── All done ──
const everyChapter = Object.fromEntries(ACADEMY_TOPIC_META.map((c) => [c.slug, { quizScore: 10, completedAt: 1 }]));
const allSolved = Object.fromEntries(problems.map((p) => [p.id, solved(2)]));
v = buildPath({ problems, progress: progress({ totalXp: 9999, unlockedModules: ALL_MODULES.map((m) => m.id), problems: allSolved }), chaptersDone: everyChapter, chapters });
assert.equal(v.complete, true);
assert.equal(v.current, null);
assert.equal(v.done, v.total);

// ── Progress couldn't load: nothing locked, nothing done, no continue ──
v = buildPath({ problems, progress: null, chaptersDone: everyChapter, chapters });
assert.equal(v.progressKnown, false);
assert.ok(v.lessons.every((l) => l.status === "open"), "a failed load never shows a lesson as locked (or done)");
assert.ok(v.levels.flatMap((l) => l.modules).every((m) => m.status !== "locked" && m.lockReasons.length === 0));
assert.equal(v.current, null);
assert.equal(v.complete, false);

// ── Exactly one current lesson ──
v = buildPath({ problems, progress: progress(), chaptersDone: {}, chapters });
assert.equal(v.lessons.filter((l) => l.status === "current").length, 1);

// ── What changed since the last visit ──
assert.deepEqual(newlyDone(null, ["a", "b"]), [], "first visit: nothing animates");
assert.deepEqual(newlyDone(["a"], ["a", "b"]), ["b"]);
assert.deepEqual(newlyDone(["a", "b"], ["a"]), []);

// ── A big module shows the current lesson in its window ──
const many = Array.from({ length: 38 }, (_, i) => ({ status: i < 20 ? "done" : "open" }) as never);
assert.deepEqual(practiceWindow(many), [19, 25], "starts one before the next open problem");
assert.deepEqual(practiceWindow(many.slice(0, 4)), [0, 4]);
assert.deepEqual(practiceWindow(Array.from({ length: 10 }, () => ({ status: "done" }) as never)), [4, 10], "all done: the last few");
assert.deepEqual(practiceWindow(Array.from({ length: 10 }, () => ({ status: "open" }) as never)), [0, 6]);

assert.equal(pathHref("academy:gates"), "/learn?lesson=academy%3Agates");
console.log("learning-path: ok");
