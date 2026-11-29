/**
 * lib/path/state.ts — the Learning path's state, worked out in one place (pure, no React, no fetch):
 * which lessons are done, which module is locked and why, and the lesson "Continue learning" opens.
 *
 * Lessons:
 *   read      an Academy chapter, /academy/<slug>. Never locked (the Academy is open to everyone).
 *             Done once its quiz is passed (LessonProgress.done, lib/lesson-progress.ts).
 *   practice  a problem, /problems/<slug>. Done once solved (UserProgress.solved). Locked while its
 *             module is: the same rule /learn has always shown, which the server does not enforce —
 *             a module needs `xpToUnlock` XP, and each prerequisite module must be in
 *             UserXp.unlockedModules, which happens as soon as any one of its problems is solved.
 *
 * When progress couldn't be loaded (`progress: null`), nothing is shown as locked or done: the page
 * says so and offers a retry instead.
 * Tested by scripts/learning-path.check.ts.
 */
import type { AcademyTopicMeta } from "@/lib/academy-types";
import { LEVELS, MODULE_OUTCOME, MODULE_READING, MODULE_REREAD, CHAPTERS_WITH_DRAWING, type LevelDef, type ModuleDef } from "./curriculum";

export type LessonKind = "read" | "practice";
export type LessonStatus = "done" | "current" | "open" | "locked";
export type ModuleStatus = "locked" | "done" | "in-progress" | "not-started";

/** A problem as /api/problems lists it (list fields only). */
export interface PathProblem {
  id: string;
  slug: string;
  title: string;
  difficulty: string;
  xpReward: number;
  moduleId: string;
  orderIndex: number;
  learningLevel: string;
}

export interface PathProgress {
  totalXp: number;
  unlockedModules: string[];
  problems: Record<string, { solved: boolean; firstSolvedAt: number | null }>;
}

/** Chapters the account has passed: slug → quiz score and when (ms). */
export type ChaptersDone = Record<string, { quizScore: number | null; completedAt: number | null }>;

export interface PathInput {
  problems: PathProblem[];
  progress: PathProgress | null;
  chaptersDone: ChaptersDone;
  chapters: AcademyTopicMeta[];
}

export interface Lesson {
  key: string;
  kind: LessonKind;
  slug: string;
  title: string;
  href: string;
  moduleId: string;
  status: LessonStatus;
  /** 1-based position in its module. */
  index: number;
  minutes?: number;
  summary?: string;
  xp?: number;
  difficulty?: string;
  quizScore?: number | null;
  hasDrawing?: boolean;
  /** When it was finished (ms), for "pick up where you left off". */
  doneAt?: number | null;
}

export interface ModuleView {
  def: ModuleDef;
  outcome: string;
  lessons: Lesson[];
  done: number;
  total: number;
  status: ModuleStatus;
  /** Why practice is locked, in the learner's words; empty when it isn't. */
  lockReasons: string[];
  reread: { slug: string; title: string } | null;
}

export interface LevelView { def: LevelDef; modules: ModuleView[] }

export interface PathView {
  levels: LevelView[];
  /** Every lesson in path order. */
  lessons: Lesson[];
  current: Lesson | null;
  /** Every lesson is done. */
  complete: boolean;
  done: number;
  total: number;
  /** false when progress couldn't be loaded: no locks, no ticks. */
  progressKnown: boolean;
}

export const chapterKey = (slug: string) => `academy:${slug}`;
export const problemKey = (id: string) => `problem:${id}`;

/** The reasons a module's practice is locked (empty: open). */
export function lockReasons(def: ModuleDef, progress: PathProgress | null, titleOf: (id: string) => string): string[] {
  if (!progress) return [];
  const out: string[] = [];
  if (def.xpToUnlock > progress.totalXp) out.push(`Needs ${def.xpToUnlock} XP (you have ${progress.totalXp}).`);
  for (const id of def.prerequisites ?? [])
    if (!progress.unlockedModules.includes(id)) out.push(`Solve any problem in ${titleOf(id)} first.`);
  return out;
}

export function buildPath(input: PathInput): PathView {
  const { problems, progress, chaptersDone, chapters } = input;
  const meta = new Map(chapters.map((c) => [c.slug, c]));
  const titleOf = (id: string) => LEVELS.flatMap((l) => l.modules).find((m) => m.id === id)?.title ?? id;

  const levels: LevelView[] = LEVELS.map((level) => ({
    def: level,
    modules: level.modules.map((def): ModuleView => {
      const reasons = lockReasons(def, progress, titleOf);
      const locked = reasons.length > 0;
      const reads: Lesson[] = (MODULE_READING[def.id] ?? []).flatMap((slug) => {
        const c = meta.get(slug);
        if (!c) return [];
        const d = chaptersDone[slug];
        return [{
          key: chapterKey(slug), kind: "read" as const, slug, title: c.title, href: `/academy/${slug}`, moduleId: def.id,
          status: progress && d ? "done" as const : "open" as const, index: 0,
          minutes: c.estimatedMinutes, summary: c.summary, quizScore: d?.quizScore ?? null,
          hasDrawing: CHAPTERS_WITH_DRAWING.has(slug), doneAt: d?.completedAt ?? null,
        }];
      });
      const practice: Lesson[] = problems
        .filter((p) => p.moduleId === def.id && p.learningLevel === level.learningLevel)
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((p) => {
          const pr = progress?.problems[p.id];
          const status: LessonStatus = pr?.solved ? "done" : locked ? "locked" : "open";
          return {
            key: problemKey(p.id), kind: "practice" as const, slug: p.slug, title: p.title, href: `/problems/${p.slug}`, moduleId: def.id,
            status, index: 0, xp: p.xpReward, difficulty: p.difficulty, doneAt: pr?.solved ? pr.firstSolvedAt : null,
          };
        });
      const lessons = [...reads, ...practice].map((l, i) => ({ ...l, index: i + 1 }));
      const done = lessons.filter((l) => l.status === "done").length;
      const status: ModuleStatus = locked ? "locked"
        : lessons.length > 0 && done === lessons.length ? "done"
        : done > 0 ? "in-progress" : "not-started";
      const rr = MODULE_REREAD[def.id];
      return {
        def, outcome: MODULE_OUTCOME[def.id] ?? def.description, lessons, done, total: lessons.length, status, lockReasons: reasons,
        reread: rr && meta.get(rr) ? { slug: rr, title: meta.get(rr)!.title } : null,
      };
    }),
  }));

  const modules = levels.flatMap((l) => l.modules);
  const lessons = modules.flatMap((m) => m.lessons);
  const done = lessons.filter((l) => l.status === "done").length;
  const current = progress ? continueTarget(modules) : null;
  if (current) current.status = "current";
  return { levels, lessons, current, complete: !!progress && lessons.length > 0 && done === lessons.length, done, total: lessons.length, progressKnown: !!progress };
}

const firstUndone = (m: ModuleView) => m.lessons.find((l) => l.status === "open") ?? null;

/**
 * The lesson "Continue learning" opens: the next lesson in the module the learner finished something
 * in most recently (if it still has an open lesson), else the first open lesson in path order — practice
 * in a locked module isn't open, but its chapters are. null when nothing is left to open.
 */
export function continueTarget(modules: ModuleView[]): Lesson | null {
  let recent: { at: number; module: ModuleView } | null = null;
  for (const m of modules) for (const l of m.lessons)
    if (l.status === "done" && l.doneAt != null && (!recent || l.doneAt > recent.at)) recent = { at: l.doneAt, module: m };
  const fromRecent = recent ? firstUndone(recent.module) : null;
  if (fromRecent) return fromRecent;
  for (const m of modules) {
    const l = firstUndone(m);
    if (l) return l;
  }
  return null;
}

/** Lessons done now that weren't when the learner last saw the path. Nothing on a first visit. */
export function newlyDone(seen: string[] | null, doneKeys: string[]): string[] {
  if (!seen) return [];
  const before = new Set(seen);
  return doneKeys.filter((k) => !before.has(k));
}

/**
 * Which practice lessons a collapsed module shows: `size` of them starting just before the first
 * one not done (so the current lesson is always in view). Returns [start, end) into the practice list.
 */
export function practiceWindow(practice: Lesson[], size = 6): [number, number] {
  if (practice.length <= size) return [0, practice.length];
  const next = practice.findIndex((l) => l.status !== "done");
  const start = Math.max(0, Math.min((next < 0 ? practice.length : next) - 1, practice.length - size));
  return [start, start + size];
}

/** What a screen reader hears for a lesson node. */
export function lessonLabel(l: Lesson, m: ModuleView): string {
  const kind = l.kind === "read" ? "Read" : "Practice";
  const state = l.status === "done" ? "Completed." : l.status === "current" ? "Up next." : l.status === "locked" ? `Locked. ${m.lockReasons.join(" ")}` : "Not started.";
  return `Lesson ${l.index} of ${m.total} in ${m.def.title}. ${kind}: ${l.title}. ${state}`;
}

/** The link back to a lesson's place on the path. */
export const pathHref = (key: string) => `/learn?lesson=${encodeURIComponent(key)}`;
