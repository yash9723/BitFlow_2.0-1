/**
 * lib/leagues-server.ts — weekly leagues against the database (rules in lib/leagues.ts).
 *   standings(userId)  your cohort this week, joining one if you've earned XP and haven't left leagues
 *   closePastWeeks()   settle cohorts from ended weeks (yours on a page view, all from the cron); each row is claimed once
 *   setOptOut(id, on)  leave or rejoin leagues; leaving removes you from this week's board
 * League XP is the week's XpEvent total, so nothing new is tracked. Others in your cohort see your username only when
 * your profile is public, you're 18+ and not banned; otherwise "a learner" (decided here, never sent to the browser).
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { weekStart } from "@/lib/xp";
import { isMinor, PRIVACY_SELECT } from "@/lib/privacy";
import { COHORT, nextTier, ordinal, settle, tierName, zones, type Result } from "@/lib/leagues";
import { pushTo } from "@/lib/push-server";
import { checkAchievements } from "@/lib/achievements-server";

const WEEK = 7 * 86_400_000;

async function weeklyXp(userIds: string[], week: Date): Promise<Map<string, number>> {
  if (!userIds.length) return new Map();
  const rows = await prisma.xpEvent.groupBy({
    by: ["userId"], where: { userId: { in: userIds }, createdAt: { gte: week, lt: new Date(week.getTime() + WEEK) } },
    _sum: { amount: true },
  });
  return new Map(rows.map((r) => [r.userId, r._sum.amount ?? 0]));
}

const RESULT_TEXT: Record<Result, string> = { up: "Promoted to", down: "Moved down to", stay: "Staying in" };

/** Settle one ended cohort. Each membership is claimed with finalRank: null, so a second closer changes nothing. */
async function settleCohort(cohortId: string): Promise<string[]> {
  const members = await prisma.leagueMembership.findMany({ where: { cohortId }, select: { id: true, userId: true, week: true, tier: true, createdAt: true } });
  if (!members.length) return [];
  const { week, tier } = members[0];
  const xp = await weeklyXp(members.map((m) => m.userId), week);
  const ranked = settle(members.map((m) => ({ ...m, xp: xp.get(m.userId) ?? 0, joined: m.createdAt.getTime() })), tier);
  const moved: string[] = [];
  for (const r of ranked) {
    const claimed = await prisma.leagueMembership.updateMany({ where: { id: r.id, finalRank: null }, data: { finalRank: r.rank, result: r.result } });
    if (!claimed.count) continue;
    const next = nextTier(tier, r.result);
    await prisma.userLeague.upsert({ where: { userId: r.userId }, create: { userId: r.userId, tier: next, bestTier: next }, update: { tier: next } });
    await prisma.userLeague.updateMany({ where: { userId: r.userId, bestTier: { lt: next } }, data: { bestTier: next } });
    if (r.result !== "stay") moved.push(r.userId);
    if (r.result === "up") await checkAchievements(r.userId);   // "Promoted", and the tier achievements
    await prisma.notification.create({ data: {
      userId: r.userId, kind: "league", href: "/leagues",
      title: `${RESULT_TEXT[r.result]} ${tierName(next)}: you finished ${ordinal(r.rank)} of ${ranked.length} last week.`,
    } }).catch(() => {});
  }
  return moved;
}

/** Settle cohorts from ended weeks, oldest first (a learner's next week starts from the tier this one gives).
 *  With userId, only that learner's own cohorts (the lazy close on a page view); without, every one (the cron). */
export async function closePastWeeks(now = new Date(), userId?: string): Promise<{ cohorts: number; moved: number }> {
  const open = await prisma.leagueMembership.findMany({
    where: { week: { lt: weekStart(now) }, finalRank: null, ...(userId ? { userId } : {}) }, distinct: ["cohortId"],
    orderBy: { week: "asc" }, select: { cohortId: true }, take: 100,
  });
  const moved: string[] = [];
  for (const { cohortId } of open) moved.push(...await settleCohort(cohortId));
  if (moved.length) await pushTo(moved).catch(() => {});
  return { cohorts: open.length, moved: moved.length };
}

/** Put the learner in a cohort for this week (fills cohorts in order, at most COHORT each). Null when not playing. */
async function join(userId: string, week: Date) {
  const existing = await prisma.leagueMembership.findUnique({ where: { userId_week: { userId, week } } });
  if (existing) return existing;
  const [league, earned] = await Promise.all([
    prisma.userLeague.findUnique({ where: { userId } }),
    prisma.xpEvent.findFirst({ where: { userId, createdAt: { gte: week } }, select: { id: true } }),
  ]);
  if (league?.optOut || !earned) return null;
  const tier = league?.tier ?? 0;
  const day = week.toISOString().slice(0, 10);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const counts = await tx.leagueMembership.groupBy({ by: ["cohortId"], where: { week, tier }, _count: { _all: true } });
        const open = counts.find((c) => c._count._all < COHORT);
        const cohortId = open?.cohortId ?? `${day}-t${tier}-${counts.length}`;
        return tx.leagueMembership.create({ data: { userId, week, tier, cohortId } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "P2002") return prisma.leagueMembership.findUnique({ where: { userId_week: { userId, week } } });
      if (code !== "P2034") throw err;   // a write conflict: someone joined at the same moment, so try again
    }
  }
  return null;
}

export interface Standing { rank: number; name: string; href: string | null; you: boolean; xp: number; zone: Result }
export interface Standings {
  playing: boolean; optOut: boolean; tier: number; tierName: string; bestTier: number;
  endsAt: string; up: number; down: number; rows: Standing[];
  last: { tierName: string; rank: number; result: string; of: number } | null;
}

export async function standings(userId: string, now = new Date()): Promise<Standings> {
  await closePastWeeks(now, userId);
  const week = weekStart(now);
  const me = await join(userId, week);
  const league = await prisma.userLeague.findUnique({ where: { userId } });
  const lastRow = await prisma.leagueMembership.findFirst({ where: { userId, finalRank: { not: null } }, orderBy: { week: "desc" } });
  const last = lastRow ? {
    tierName: tierName(nextTier(lastRow.tier, (lastRow.result ?? "stay") as Result)), rank: lastRow.finalRank!,
    result: lastRow.result ?? "stay", of: await prisma.leagueMembership.count({ where: { cohortId: lastRow.cohortId } }),
  } : null;
  const base = {
    optOut: !!league?.optOut, tier: me?.tier ?? league?.tier ?? 0, bestTier: league?.bestTier ?? 0,
    endsAt: new Date(week.getTime() + WEEK).toISOString(), last,
  };
  if (!me) return { ...base, playing: false, tierName: tierName(base.tier), up: 0, down: 0, rows: [] };

  const members = await prisma.leagueMembership.findMany({
    where: { cohortId: me.cohortId },
    select: { userId: true, createdAt: true, user: { select: { id: true, username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } } },
  });
  const xp = await weeklyXp(members.map((m) => m.userId), week);
  const ranked = settle(members.map((m) => ({ ...m, xp: xp.get(m.userId) ?? 0, joined: m.createdAt.getTime() })), me.tier);
  const { up, down } = zones(ranked.length, me.tier);
  return {
    ...base, playing: true, tierName: tierName(me.tier), up, down,
    rows: ranked.map((r) => {
      const you = r.userId === userId;
      const isPublic = r.user.publicProfile && !r.user.bannedAt && !isMinor(r.user);
      return { rank: r.rank, name: you || isPublic ? r.user.username : "a learner", href: isPublic ? `/u/${r.user.username}` : null, you, xp: r.xp, zone: r.result };
    }),
  };
}

export async function setOptOut(userId: string, optOut: boolean) {
  await prisma.userLeague.upsert({ where: { userId }, create: { userId, optOut }, update: { optOut } });
  if (optOut) await prisma.leagueMembership.deleteMany({ where: { userId, week: weekStart(), finalRank: null } });
}
