/**
 * GET /api/push/pending — what a push should say. Pushes carry no payload (lib/push-server.ts), so the service worker
 * (public/sw.js) asks here after one arrives: league results, then a streak about to end, then a contest starting
 * today, then your latest unread notification. Always answers something the worker can show.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { currentStreak, todayKey } from "@/lib/daily";
import { notifyText } from "@/lib/social";

export const dynamic = "force-dynamic";

const FALLBACK = { title: "BitFlow", body: "There's something new for you.", url: "/dashboard" };

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json(FALLBACK);
  const now = new Date();
  const [league, xp, contest, latest] = await Promise.all([
    prisma.notification.findFirst({ where: { userId: user.id, kind: "league", readAt: null, createdAt: { gte: new Date(now.getTime() - 3 * 86_400_000) } }, orderBy: { createdAt: "desc" } }),
    prisma.userXp.findUnique({ where: { userId: user.id }, select: { lastDailyBonus: true, dailyStreak: true, streakFreezes: true } }),
    prisma.contest.findFirst({ where: { startsAt: { gte: now, lt: new Date(now.getTime() + 86_400_000) } }, orderBy: { startsAt: "asc" } }),
    prisma.notification.findFirst({ where: { userId: user.id, readAt: null }, orderBy: { createdAt: "desc" } }),
  ]);
  if (league) return NextResponse.json({ title: "League results", body: league.title ?? "Your league week has ended.", url: "/leagues" });
  const streak = currentStreak(xp);
  if (streak > 0 && xp?.lastDailyBonus !== todayKey()) {
    return NextResponse.json({ title: `Your ${streak}-day streak ends at midnight UTC`, body: "Solve today's daily challenge to keep it.", url: "/dashboard" });
  }
  if (contest) return NextResponse.json({ title: "Contest today", body: `${contest.title} starts at ${contest.startsAt.toISOString().slice(11, 16)} UTC.`, url: `/contests/${contest.id}` });
  if (latest) return NextResponse.json({ title: "BitFlow", body: notifyText(latest.kind, null, latest.title), url: latest.href ?? "/notifications" });
  return NextResponse.json(FALLBACK);
}
