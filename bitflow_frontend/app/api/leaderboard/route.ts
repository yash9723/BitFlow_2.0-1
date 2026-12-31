/**
 * GET /api/leaderboard — top students by XP (admins excluded). ?period=week ranks by XP earned
 * since Monday 00:00 UTC instead (the XP log, lib/xp.ts).
 * Returns { entries: [{rank, username, totalXp, solved, isMe, move}], me } where `me`
 * is the signed-in user's own standing (null for guests) and `move` is places won or lost since
 * midnight UTC (lib/rank/standings.ts), null when the week itself began today.
 * Ties share a rank ("1, 2, 2, 4").
 */

import { NextRequest, NextResponse } from "next/server";
import { weekStart } from "@/lib/xp";
import { prisma } from "@/lib/prisma";
import { publicRead } from "@/lib/public-cache";
import { getSessionUser } from "@/lib/auth-utils";
import { reportError } from "@/lib/error-log";
import { PRIVACY_SELECT, isMinor, publicName } from "@/lib/privacy";
import { avatarFor, encodeAvatar } from "@/lib/avatar";
import { hiddenRefs } from "@/lib/repo-server";
import { photoUrl } from "@/lib/photo";
import { movement } from "@/lib/rank/standings";

export const dynamic = "force-dynamic";

const LIMIT = 50;
const MAX_EXTRA = 200;   // how many of today's earners past the top are read to work out who moved
const RANKED = { totalXp: { gt: 0 }, user: { role: { not: "ADMIN" }, bannedAt: null } };   // banned accounts aren't ranked

const USER_SELECT = { id: true, username: true, publicProfile: true, avatar: true, photoAt: true, ...PRIVACY_SELECT };
const WEEK_USERS = { user: { role: { not: "ADMIN" }, bannedAt: null }, NOT: { source: { startsWith: "invite:" } } };   // invite XP (lib/invites.ts) is earned by others' work

/** This week's top: XP log sums since Monday, highest first. */
async function weekTop(since: Date, take: number) {
  const sums = await prisma.xpEvent.groupBy({
    by: ["userId"], where: { createdAt: { gte: since }, ...WEEK_USERS }, _sum: { amount: true },
    orderBy: { _sum: { amount: "desc" } }, take,
  });
  const users = await prisma.user.findMany({ where: { id: { in: sums.map((s) => s.userId) } }, select: USER_SELECT });
  const byId = new Map(users.map((u) => [u.id, u]));
  return sums.filter((s) => byId.has(s.userId)).map((s) => ({ userId: s.userId, totalXp: s._sum.amount ?? 0, user: byId.get(s.userId)! }));
}

export async function GET(req: NextRequest) {
  try {
    const week = req.nextUrl.searchParams.get("period") === "week", me = await getSessionUser();
    // For a visitor this comes from the cache (lib/public-cache.ts), a new entry each day because "climbed today" starts over at midnight.
    return NextResponse.json(me ? await ranking(week, me) : await publicRead("people", ["leaderboard", week ? "week" : "all", new Date().toISOString().slice(0, 10)], () => ranking(week, null)));
  } catch (err) {
    await reportError("[leaderboard] error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

async function ranking(week: boolean, me: Awaited<ReturnType<typeof getSessionUser>>) {
  const since = weekStart();
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  // XP earned since midnight, to say who climbed today. The week board has no yesterday on a Monday.
  const gained = new Map((await prisma.xpEvent.groupBy({
    by: ["userId"], where: { createdAt: { gte: today }, ...(week ? WEEK_USERS : {}) }, _sum: { amount: true },
  })).map((g) => [g.userId, g._sum.amount ?? 0]));
  const take = LIMIT + Math.min(gained.size, MAX_EXTRA);
  const ranked = week ? await weekTop(since, take) : await prisma.userXp.findMany({
    where:   RANKED,
    orderBy: [{ totalXp: "desc" }, { updatedAt: "asc" }],
    take,
    select:  { userId: true, totalXp: true, user: { select: USER_SELECT } },
  });

  const moves = week && today <= since ? null : movement(ranked.map((r) => ({ id: r.userId, score: r.totalXp })), gained, LIMIT);
  const top = ranked.slice(0, LIMIT);

  const solvedCounts = await prisma.userProgress.groupBy({
    by:     ["userId"],
    where:  { solved: true, userId: { in: top.map((t) => t.userId) } },
    _count: { _all: true },
  });
  const solvedBy = new Map(solvedCounts.map((s) => [s.userId, s._count._all]));

  const hidden = await hiddenRefs("user");

  let rank = 0;
  let prevXp = -1;
  const entries = top.map((t, i) => {
    if (t.totalXp !== prevXp) {
      rank = i + 1;
      prevXp = t.totalXp;
    }
    return {
      rank,
      username: publicName(t.user, me?.id),   // under-18s appear as "Student xxxx" (lib/privacy.ts)
      profile:  t.user.publicProfile && !isMinor(t.user) && !hidden.has(t.userId),   // links to /u/<username> only when it's shown
      avatar:   encodeAvatar(avatarFor(t.user, me?.id)),    // under-18s: the default for their pseudonym
      photo:    t.user.photoAt && (t.user.id === me?.id || (t.user.publicProfile && !isMinor(t.user) && !hidden.has(t.userId))) ? photoUrl(t.user.username, t.user.photoAt) : null,
      totalXp:  t.totalXp,
      solved:   solvedBy.get(t.userId) ?? 0,
      isMe:     t.userId === me?.id,
      move:     moves?.get(t.userId) ?? null,
    };
  });

  let mine = null;
  if (me) {
    const [xp, weekXp, solved] = await Promise.all([
      prisma.userXp.findUnique({ where: { userId: me.id }, select: { totalXp: true } }),
      prisma.xpEvent.aggregate({ where: { userId: me.id, createdAt: { gte: since } }, _sum: { amount: true } }),
      prisma.userProgress.count({ where: { userId: me.id, solved: true } }),
    ]);
    const totalXp = week ? weekXp._sum.amount ?? 0 : xp?.totalXp ?? 0;
    // ponytail: weekly rank counts every user's sum; fine at this size, keep a weekly total column if it grows
    const ahead = totalXp <= 0 ? null : week
      ? (await prisma.xpEvent.groupBy({ by: ["userId"], where: { createdAt: { gte: since }, ...WEEK_USERS }, _sum: { amount: true }, having: { amount: { _sum: { gt: totalXp } } } })).length
      : await prisma.userXp.count({ where: { ...RANKED, totalXp: { gt: totalXp } } });
    mine = {
      username: me.username,
      totalXp,
      solved,
      rank: ahead === null ? null : ahead + 1,   // null until you have XP
    };
  }

  return { entries, me: mine, period: week ? "week" : "all", since: week ? since.toISOString() : null };
}
