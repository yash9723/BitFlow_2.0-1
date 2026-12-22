/**
 * lib/lessons.ts — Board Lab lessons and Academy chapters as one list of things a learner can
 * finish: their slugs, titles, XP, and the "lab:blink" keys class assignments store next to
 * problem slugs (a problem slug never contains a colon). Class milestones on a learner's own CPU ("core:race",
 * lib/core/milestones.ts) are keys of the same kind, but no lesson: only the server can finish them.
 * Self-check: scripts/lessons.check.ts.
 */
import { LESSONS } from "@/lib/lab/lessons";
import { ACADEMY_TOPICS } from "@/lib/academy-content";
import { quizPassed } from "@/lib/academy-progress-storage";
import { HW_CHECKS } from "@/lib/lab/hardware";
import { BOARDS } from "@/lib/synth/boards";
import { MILESTONES } from "@/lib/core/milestones";

export type LessonKind = "lab" | "academy";
/** Everything a class can assign besides problems. */
export type KeyKind = LessonKind | "core";
export const LESSON_XP: Record<LessonKind, number> = { lab: 20, academy: 15 };
export const LESSON_LEVEL: Record<KeyKind, string> = { lab: "Board Lab", academy: "Academy", core: "Core League" };
export const MAX_DRAFT_CHARS = 64_000;

const LISTS: Record<KeyKind, readonly { slug: string; title: string }[]> = { lab: LESSONS, academy: ACADEMY_TOPICS, core: MILESTONES };
export const lessonSlugs = (kind: KeyKind): string[] => LISTS[kind].map((l) => l.slug);
export const lessonTitle = (kind: KeyKind, slug: string): string | null => LISTS[kind].find((l) => l.slug === slug)?.title ?? null;

export const lessonHref = (kind: KeyKind, slug: string) => (kind === "core" ? "/core/league" : `/${kind}/${slug}`);
export const lessonKey = (kind: KeyKind, slug: string) => `${kind}:${slug}`;

/** The lesson or milestone behind a key like "lab:blink", or null when there is none. */
export function parseLessonKey(key: string): { kind: KeyKind; slug: string; title: string } | null {
  const [kind, slug, ...rest] = key.split(":");
  if ((kind !== "lab" && kind !== "academy" && kind !== "core") || !slug || rest.length) return null;
  const title = lessonTitle(kind, slug);
  return title ? { kind, slug, title } : null;
}

export interface LessonItem { kind: LessonKind; slug: string; done?: boolean; quizScore?: number; draft?: string | null; hwBoard?: string }

/** Why a client-sent item can't be stored, or null. */
export function lessonProblem(item: unknown): string | null {
  const i = item as Partial<LessonItem> | null;
  if (!i || (i.kind !== "lab" && i.kind !== "academy")) return "Unknown lesson kind.";
  if (typeof i.slug !== "string" || !lessonTitle(i.kind, i.slug)) return "Unknown lesson.";
  if (i.quizScore !== undefined && (!Number.isInteger(i.quizScore) || i.quizScore < 0 || i.quizScore > 1000)) return "Bad quiz score.";
  if (i.draft !== undefined && i.draft !== null && (typeof i.draft !== "string" || i.draft.length > MAX_DRAFT_CHARS)) return "Draft too large.";
  if (i.hwBoard !== undefined && (i.kind !== "lab" || !HW_CHECKS[i.slug] || typeof i.hwBoard !== "string" || !Object.keys(BOARDS).includes(i.hwBoard))) return "Bad board.";
  return null;
}

/** An Academy chapter counts as finished only with a passing quiz; a Lab lesson when its goals pass. */
export function counts(kind: LessonKind, slug: string, bestQuizScore: number | null | undefined): boolean {
  if (kind === "lab") return true;
  const total = ACADEMY_TOPICS.find((t) => t.slug === slug)?.quiz.length ?? 0;
  return total > 0 && bestQuizScore != null && quizPassed(bestQuizScore, total);
}
