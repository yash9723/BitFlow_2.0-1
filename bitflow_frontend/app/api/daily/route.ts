/**
 * GET /api/daily — today's daily challenge (same problem for everyone, UTC day).
 * Solving it today via /api/problems/[slug]/submit awards DAILY_BONUS_XP once.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requestUser } from "@/lib/api-tokens";
import { DAILY_BONUS_XP, currentStreak, getDailyQuestion, todayKey } from "@/lib/daily";
import { problemHref } from "@/lib/problem-href";
import { reportError } from "@/lib/error-log";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const day = todayKey();
    const q = await getDailyQuestion(day);
    if (!q) return NextResponse.json({ date: day, problem: null });

    const user = await requestUser(request, "learn");
    let claimedToday = false;
    let streak = 0;
    let freezes = 0;
    if (user) {
      const xp = await prisma.userXp.findUnique({
        where:  { userId: user.id },
        select: { lastDailyBonus: true, dailyStreak: true, streakFreezes: true },
      });
      claimedToday = xp?.lastDailyBonus === day;
      streak = currentStreak(xp, day);
      freezes = xp?.streakFreezes ?? 0;
    }

    return NextResponse.json({
      date:    day,
      bonusXp: DAILY_BONUS_XP,
      claimedToday,
      streak,      // consecutive days the daily challenge was solved (0 if lapsed)
      freezes,     // missed days the streak can survive (lib/daily.ts)
      problem: {
        slug:          q.slug,
        title:         q.title,
        difficulty:    q.difficulty,
        category:      q.category,
        learningLevel: q.learningLevel,
        xpReward:      q.xpReward,
        href:          problemHref(q),
      },
    });
  } catch (err) {
    await reportError("[daily] error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
