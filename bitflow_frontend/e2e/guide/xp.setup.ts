/**
 * e2e/guide/xp.setup.ts — what "XP, streaks and leagues" (content/guide/xp.ts) needs beforehand, made for one learner in the e2e database: a
 * dozen solved problems and an 8-day streak; finished quests; or a league and a leaderboard with other people in them. Run by e2e/guide.spec.ts.
 * No answers in it: the submissions hold a line of text. Safe to run again: everything is keyed to the learner and made afresh.
 * Usage: npx tsx e2e/guide/xp.setup.ts <taskId> <username>
 */
import { checkAchievements } from "@/lib/achievements-server";
import { previousDay, todayKey } from "@/lib/daily";
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";
import { weekStart } from "@/lib/xp";

const DAY = 86_400_000, NO_ANSWER = "// left out", STREAK = 8, WEEK_XP = 820;
/** Made-up people: XP this week, and in all. The last one is 14, so others see "a learner" and "Student" with four characters. */
const PEOPLE: [name: string, week: number, all: number][] = [
  ["maya_rao", 1240, 6240], ["tomas_r", 1085, 5480], ["ines_k", 960, 3960], ["kofi_b", 905, 5905], ["lena_w", 745, 2870], ["omar_s", 710, 4745], ["yuki_t", 690, 1690], ["noah_d", 640, 2610], ["priya_n", 780, 3640],
];

(async () => {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
  const [task, username] = process.argv.slice(2), today = todayKey(), week = weekStart(), before = new Date(week.getTime() - 3 * DAY);
  const { id: userId } = await prisma.user.findUniqueOrThrow({ where: { username }, select: { id: true } });
  for (const t of [prisma.userProgress, prisma.submission, prisma.xpEvent, prisma.leagueMembership, prisma.userAchievement] as { deleteMany: (a: object) => Promise<unknown> }[]) await t.deleteMany({ where: { userId } });

  // Everyone in this chapter: twelve problems solved before this week, something submitted on each of the last eight days, the daily challenge solved up to yesterday.
  const solved = await prisma.question.findMany({ where: { learningLevel: "Verilog Beginner", archived: false }, orderBy: { orderIndex: "asc" }, take: 12, select: { id: true, xpReward: true } });
  await prisma.userProgress.createMany({ data: solved.map((q) => ({ userId, problemId: q.id, solved: true, attempts: 1, firstSolvedAt: before, xpEarned: q.xpReward })) });
  await prisma.submission.createMany({ data: solved.map((q, i) => ({ userId, problemId: q.id, designCode: NO_ANSWER, testbenchCode: "", submissionType: "SUBMIT", simStatus: "SUCCESS", accepted: true, createdAt: new Date(Date.now() - (1 + (i % STREAK)) * DAY) })) });
  const events: { amount: number; source: string; createdAt: Date }[] = solved.map((q) => ({ amount: q.xpReward, source: `problem:${q.id}`, createdAt: before }));
  const streak = { lastDailyBonus: previousDay(today), dailyStreak: STREAK, streakFreezes: 1 };

  if (task === "quests") {
    // Whichever three quests today has, they're finished: three problems, a lesson, a Studio challenge, the daily challenge, and over 100 XP.
    const now = new Date();
    events.push(...["problem:guide-1", "problem:guide-2", "problem:guide-3", "lesson:academy:guide", "lesson:challenge:guide"].map((source) => ({ amount: 25, source, createdAt: now })), { amount: 50, source: `daily:${today}`, createdAt: now });
    Object.assign(streak, { lastDailyBonus: today, dailyStreak: STREAK + 1 });
  }
  if (task === "leagues" || task === "leaderboard") {
    // 120 of it since midnight, so that some have moved. In the pictures the others have plain names; in a test, ones of its own. Whoever earlier runs left behind goes first.
    await prisma.user.deleteMany({ where: { xpEvents: { some: { source: "guide:week" } }, createdAt: { lt: new Date(Date.now() - 5 * 60_000) }, NOT: { id: userId } } });
    events.push({ amount: WEEK_XP - 120, source: "guide:week", createdAt: week }, { amount: 120, source: "guide:today", createdAt: new Date() });
    const others = PEOPLE.map(([name, wk, all]) => ({ name: username.startsWith("ada_") ? name : `${name}_${username}`, wk, all })), cohortId = `guide-${username}`, tier = 1;
    await prisma.user.deleteMany({ where: { username: { in: others.map((o) => o.name) } } });
    for (const [i, o] of others.entries()) await prisma.user.create({ data: {
      username: o.name, password: "none", publicProfile: i < others.length - 1, birthYear: i < others.length - 1 ? 1998 : new Date().getUTCFullYear() - 14, birthMonth: 1, guardianStatus: "granted", consentVersion: CONSENT_VERSION, consentAt: new Date(),
      xp: { create: { totalXp: o.all } }, xpEvents: { create: { amount: o.wk, source: "guide:week", createdAt: week } }, league: { create: { tier, bestTier: tier } }, leagueMemberships: { create: { week, tier, cohortId } },
    } });
    await prisma.userLeague.upsert({ where: { userId }, create: { userId, tier, bestTier: tier }, update: { tier, bestTier: tier, optOut: false } });
    await prisma.leagueMembership.create({ data: { userId, week, tier, cohortId } });
  }
  await prisma.xpEvent.createMany({ data: events.map((e) => ({ userId, ...e })) });
  const xp = { totalXp: events.reduce((n, e) => n + e.amount, 0) + (task === "leaderboard" ? 3000 : 0), ...streak };
  await prisma.userXp.upsert({ where: { userId }, create: { userId, ...xp }, update: xp });
  if (task === "achievements") await checkAchievements(userId);
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
