/**
 * lib/achievements-server.ts — stats snapshot, unlocks and rarity for the catalogue in lib/achievements.ts.
 *   statsFor(userId)          every number the catalogue tests, from existing tables (no new tracking)
 *   checkAchievements(userId) store newly passed achievements; returns them (for the unlock toast)
 *   rarityPct()               % of active learners (any XP) holding each achievement, cached for an hour
 * Called from GET /api/profile (your own, at most every 5 minutes) and app/achievements.
 */
import { POINTS, RULES as SUMO_RULES, turned, type Ending } from "@/lib/sumo/ring";
import { prisma } from "@/lib/prisma";
import { currentStreak, todayKey } from "@/lib/daily";
import { parseSlugs } from "@/lib/contests";
import { ACADEMY_TOPICS } from "@/lib/academy-content";
import { ACHIEVEMENT_BY_ID, earnedBy, type Achievement, type AchievementStats } from "@/lib/achievements";
import { HOUSE, RULES, programsOf, score } from "@/lib/core/season";
import { challengeById } from "@/lib/heist/challenges";

const BAND: Record<string, string> = { beginner: "Easy", intermediate: "Medium", advanced: "Hard", Easy: "Easy", Medium: "Medium", Hard: "Hard" };
const DAY = 86_400_000;
/** Quiz length per Academy chapter: LessonProgress.quizScore is the number right, so 100% is quizScore === length. */
const QUIZ_LEN = new Map(ACADEMY_TOPICS.map((t) => [t.slug, t.quiz.length]));

/** Longest run of consecutive UTC days with any run or submit. */
export function longestRun(dates: Date[]): number {
  const days = Array.from(new Set(dates.map((d) => d.toISOString().slice(0, 10)))).sort();
  let best = 0, run = 0, prev = 0;
  for (const k of days) {
    const t = Date.parse(`${k}T00:00:00Z`);
    run = prev && t - prev === DAY ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

export async function statsFor(userId: string): Promise<AchievementStats> {
  const now = new Date();
  const yearAgo = new Date(now.getTime() - 366 * DAY);
  const [
    solved, firstTry, submissions, counterexamples, langs, cleanLayouts, positiveSlack, speed, recentSubs, xp,
    beginnerTotal, contests, recruited, lessons, labs, onRealBoard, perfectQuizzes, cards, cardsMature,
    designs, followers, following, starsGiven, comments, repoComments, checksPassed, ipPublished, storms, mocks,
    credentials, certificates, league, promotions, solves, cores, sumo,
  ] = await Promise.all([
    prisma.userProgress.findMany({ where: { userId, solved: true }, select: { question: { select: { difficulty: true, category: true, learningLevel: true } } } }),
    prisma.submission.findMany({ where: { userId, accepted: true, attemptNumber: 1, submissionType: "SUBMIT" }, distinct: ["problemId"], select: { problemId: true } }),
    prisma.submission.count({ where: { userId } }),
    prisma.submission.count({ where: { userId, counterexample: { not: null } } }),
    prisma.submission.findMany({ where: { userId, accepted: true }, distinct: ["language"], select: { language: true } }),
    prisma.submission.findMany({ where: { userId, layoutClean: true }, distinct: ["problemId"], select: { problemId: true } }),
    prisma.submission.findMany({ where: { userId, layoutClean: true, layoutSlackNs: { gt: 0 } }, distinct: ["problemId"], select: { problemId: true } }),
    // Measured speed runs only: a synthesis estimate is not a clock anyone reached.
    prisma.submission.aggregate({ where: { userId }, _max: { speedMhz: true } }),
    prisma.submission.findMany({ where: { userId, createdAt: { gte: yearAgo } }, select: { createdAt: true } }),
    prisma.userXp.findUnique({ where: { userId } }),
    prisma.question.count({ where: { learningLevel: "Verilog Beginner", archived: false } }),
    prisma.contest.findMany({ where: { startsAt: { lte: now } }, select: { startsAt: true, endsAt: true, problemSlugs: true }, take: 200 }),
    prisma.xpEvent.count({ where: { userId, source: { startsWith: "invite:" } } }),
    prisma.lessonProgress.count({ where: { userId, done: true } }),
    prisma.lessonProgress.count({ where: { userId, done: true, kind: "lab" } }),
    prisma.lessonProgress.count({ where: { userId, hwBoard: { not: null } } }),
    prisma.lessonProgress.findMany({ where: { userId, kind: "academy", quizScore: { gt: 0 } }, select: { slug: true, quizScore: true } }),
    prisma.cardReview.aggregate({ where: { userId }, _sum: { reps: true } }),
    prisma.cardReview.count({ where: { userId, stability: { gte: 21 } } }),
    prisma.sharedDesign.findMany({ where: { ownerId: userId, removedAt: null }, select: { publishedAt: true, stars: true, forks: true } }),
    prisma.follow.count({ where: { followeeId: userId } }),
    prisma.follow.count({ where: { followerId: userId } }),
    prisma.star.count({ where: { userId } }),
    prisma.comment.count({ where: { userId } }),
    prisma.repoComment.count({ where: { userId } }),
    prisma.checkRun.count({ where: { userId, status: "pass" } }),
    prisma.ipPackage.count({ where: { ownerId: userId, removedAt: null } }),
    prisma.stormRun.count({ where: { userId } }),
    prisma.mockInterview.count({ where: { userId, OR: [{ finishedAt: { not: null } }, { endsAt: { lte: now } }] } }),
    prisma.credential.count({ where: { userId, revokedAt: null } }),
    prisma.certificate.count({ where: { userId, revokedAt: null } }),
    prisma.userLeague.findUnique({ where: { userId }, select: { bestTier: true } }),
    prisma.leagueMembership.count({ where: { userId, result: "up" } }),
    prisma.heistSolve.findMany({ where: { userId, solvedAt: { not: null } }, select: { challengeId: true, hintsUsed: true, solvedAt: true } }),
    prisma.coreEntry.findMany({ where: { userId, rules: RULES }, select: { season: true, cycles: true, mhz: true, areaUm2: true } }),
    prisma.sumoBot.findMany({ where: { userId, rules: SUMO_RULES }, select: { house: true } }),
  ]);
  const heist = solves.filter((h) => challengeById(h.challengeId)?.season !== 0);   // the famous bugs' steps are kept beside the Heist's, and aren't part of it
  // First blood: the earliest ranked solve of a challenge is yours (same rule as lib/heist/server.ts, read not stored).
  const firsts = heist.length ? await prisma.heistSolve.groupBy({
    by: ["challengeId"],
    where: { challengeId: { in: heist.map((h) => h.challengeId) }, solvedAt: { not: null }, user: { role: { not: "ADMIN" }, bannedAt: null } },
    _min: { solvedAt: true },
  }) : [];
  const firstAt = new Map(firsts.map((f) => [f.challengeId, f._min.solvedAt?.getTime()]));

  const contested = contests.length > 0 && !!(await prisma.submission.findFirst({
    where: { userId, submissionType: "SUBMIT", OR: contests.map((c) => ({ createdAt: { gte: c.startsAt, lt: c.endsAt }, question: { slug: { in: parseSlugs(c.problemSlugs) } } })) },
    select: { id: true },
  }));
  const bandCount = (b: string) => solved.filter((p) => BAND[p.question.difficulty] === b).length;
  const beginnerSolved = solved.filter((p) => p.question.learningLevel === "Verilog Beginner").length;

  return {
    solved: solved.length,
    solvedEasy: bandCount("Easy"), solvedMedium: bandCount("Medium"), solvedHard: bandCount("Hard"),
    categories: new Set(solved.map((p) => p.question.category)).size,
    firstTry: firstTry.length,
    submissions, counterexamples,
    languages: langs.length,
    cleanLayouts: cleanLayouts.length, positiveSlack: positiveSlack.length,
    bestMhz: speed._max.speedMhz ?? 0,
    activeStreakMax: longestRun(recentSubs.map((s) => s.createdAt)),
    dailyStreak: currentStreak(xp, todayKey()),
    totalXp: xp?.totalXp ?? 0,
    beginnerAll: beginnerTotal > 0 && beginnerSolved >= beginnerTotal,
    contested, recruited,
    lessons, labs, onRealBoard,
    perfectQuizzes: perfectQuizzes.filter((q) => q.quizScore === QUIZ_LEN.get(q.slug)).length,
    cardsReviewed: cards._sum.reps ?? 0, cardsMature,
    repos: designs.filter((d) => d.publishedAt).length,
    starsReceived: designs.reduce((n, d) => n + d.stars, 0),
    forksReceived: designs.reduce((n, d) => n + d.forks, 0),
    followers, following, starsGiven,
    comments: comments + repoComments,
    checksPassed, ipPublished, storms, mocksFinished: mocks, credentials, certificates,
    leagueBest: league?.bestTier ?? 0, promotions,
    sumoRobots: sumo.length,
    sumoBeatYokozuna: sumo.filter((b) => { const e = [...((JSON.parse(b.house) as Record<string, string>)["house-yokozuna"] ?? "")] as Ending[], sum = (l: Ending[]) => l.reduce((n, x) => n + POINTS[x], 0); return sum(e) > sum(e.map(turned)); }).length,
    coreEntries: cores.length,
    coreBeatPipeline: cores.filter((c) => {
      const all = programsOf(c.season), house = HOUSE.find((h) => h.id === "house-pipeline")!;
      return score({ cycles: JSON.parse(c.cycles), mhz: c.mhz, areaUm2: c.areaUm2 }, all).time < score(house, all).time;
    }).length,
    heistSolved: heist.length,
    heistNoHint: heist.filter((h) => h.hintsUsed === 0).length,
    heistFirstBlood: heist.filter((h) => firstAt.get(h.challengeId) === h.solvedAt!.getTime()).length,
    heistKinds: new Set(heist.map((h) => challengeById(h.challengeId)?.kind).filter(Boolean)).size,
  };
}

/** Store any achievement the learner now passes; returns the ones that are new. Never throws. */
export async function checkAchievements(userId: string): Promise<Achievement[]> {
  try {
    const [stats, held] = await Promise.all([
      statsFor(userId),
      prisma.userAchievement.findMany({ where: { userId }, select: { achievementId: true } }),
    ]);
    const have = new Set(held.map((h) => h.achievementId));
    const fresh: Achievement[] = [];
    for (const id of earnedBy(stats)) {
      if (have.has(id)) continue;
      try {
        await prisma.userAchievement.create({ data: { userId, achievementId: id } });
        fresh.push(ACHIEVEMENT_BY_ID.get(id)!);
      } catch (err) {
        if ((err as { code?: string })?.code !== "P2002") throw err;   // a parallel check got there first
      }
    }
    return fresh;
  } catch (err) {
    console.error("[achievements] check failed:", err);
    return [];
  }
}

let rarityCache: { at: number; pct: Record<string, number> } | null = null;

/** Share of learners holding any achievement who hold each one (0-100), recomputed at most hourly per instance.
 *  ponytail: only learners whose dashboard has run a check are counted; a backfill job would widen it if needed. */
export async function rarityPct(): Promise<Record<string, number>> {
  if (rarityCache && Date.now() - rarityCache.at < 3_600_000) return rarityCache.pct;
  const [active, counts] = await Promise.all([
    prisma.userAchievement.groupBy({ by: ["userId"] }).then((r) => r.length),
    prisma.userAchievement.groupBy({ by: ["achievementId"], _count: { _all: true } }),
  ]);
  const pct = Object.fromEntries(counts.map((c) => [c.achievementId, active ? Math.min(100, (100 * c._count._all) / active) : 0]));
  rarityCache = { at: Date.now(), pct };
  return pct;
}
