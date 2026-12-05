/**
 * lib/interview-server.ts — mock interviews in the database (rules: lib/interview.ts).
 * activeMock is also what closes the AI tutor, hints and editorials during a mock.
 */
import { prisma } from "@/lib/prisma";
import { parseSlugs } from "@/lib/contests";
import { mockClosesAt, mockResults, tierOf } from "@/lib/interview";
import { problemHref } from "@/lib/problem-href";
import { assessmentPassed } from "@/lib/skills";
import { eventsOf, parseTimeline, summarize } from "@/lib/timeline";
import { parseStrikes } from "@/lib/lock";

export function activeMock(userId: string) {
  return prisma.mockInterview.findFirst({
    where: { userId, finishedAt: null, endsAt: { gt: new Date() } }, orderBy: { startedAt: "desc" },
  });
}

/** True while this user's running mock includes this problem. */
export async function closedByMock(userId: string, slug: string): Promise<boolean> {
  const mock = await activeMock(userId);
  return !!mock && parseSlugs(mock.problems).includes(slug);
}

/** The running locked attempt (lib/lock.ts) that sets this problem, if any: Submits for it need the lease. */
export async function lockedAttemptFor(userId: string, slug: string) {
  const mock = await activeMock(userId);
  return mock?.locked && parseSlugs(mock.problems).includes(slug) ? mock : null;
}

type MockRow = {
  id: string; userId: string; problems: string; startedAt: Date; endsAt: Date; finishedAt: Date | null;
  skill?: string | null; level?: string | null; repeats?: string | null; timeline?: string | null; replayShared?: boolean;
  locked?: boolean; strikes?: number; strikeLog?: string | null; endReason?: string | null;
};

/** A mock's report; for a verified assessment (skill set) also whether it passed and the timeline's signals. */
export async function mockReport(m: MockRow, now: Date = new Date()) {
  const slugs = parseSlugs(m.problems);
  const closesAt = mockClosesAt(m);
  const questions = await prisma.question.findMany({
    where: { slug: { in: slugs } }, select: { id: true, slug: true, title: true, difficulty: true, category: true, learningLevel: true },
  });
  const subs = await prisma.submission.findMany({
    where: {
      userId: m.userId, submissionType: "SUBMIT", problemId: { in: questions.map((q) => q.id) },
      createdAt: { gte: m.startedAt, lt: closesAt },
    },
    select: { accepted: true, createdAt: true, gateCount: true, question: { select: { slug: true } } },
    take: 2000,
  });
  const results = mockResults(slugs, m.startedAt, closesAt, subs.map((s) => ({ ...s, slug: s.question.slug })));
  const bySlug = new Map(questions.map((q) => [q.slug, q]));
  const repeats = new Set(m.skill ? parseSlugs(m.repeats ?? "[]") : []);
  // Assessments always record the editor timeline; plain mocks do when they run in locked mode.
  const recorded = !!m.skill || !!m.locked;
  const timeline = recorded ? parseTimeline(m.timeline) : {};
  const running = closesAt > now;
  const endedByStrikes = m.endReason === "strikes";
  const problems = results.flatMap((r) => {
    const q = bySlug.get(r.slug);
    if (!q) return [];
    const events = recorded ? eventsOf(timeline, r.slug) : [];
    return [{
      ...r, title: q.title, difficulty: tierOf(q.difficulty) ?? q.difficulty, href: problemHref(q),
      repeat: repeats.has(r.slug),
      // Signals only for recorded attempts, and only once the window has closed (a running one is still being written).
      signals: recorded && !running ? summarize(events, closesAt.getTime(), r.attempts > 0).signals : [],
      events: events.length,
    }];
  });
  return {
    id: m.id, startedAt: m.startedAt, endsAt: closesAt,
    running,
    solved: problems.filter((p) => p.solved).length,
    problems,
    skill: m.skill ?? null, level: m.level ?? null,
    // Three strikes end it, and an assessment ended that way fails, whatever was solved before.
    passed: !!m.skill && !running && !endedByStrikes && problems.length === slugs.length && assessmentPassed(problems),
    replayShared: !!m.replayShared,
    locked: !!m.locked, recorded,
    strikes: m.strikes ?? 0, strikeLog: parseStrikes(m.strikeLog), endReason: m.endReason ?? null,
  };
}
