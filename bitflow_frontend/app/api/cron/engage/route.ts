/**
 * GET /api/cron/engage?job=leagues|push — called daily by .github/workflows/email.yml (Bearer CRON_SECRET), with the
 * streak email at 14:30 UTC.
 *   leagues  settle cohorts from ended weeks (pages also do this lazily; this makes Monday's results arrive on time)
 *   push     wake devices of learners whose streak ends at midnight UTC, or everyone with notifications on when a
 *            contest starts in the next 24 hours. At most one push a learner a day: the worker shows the most
 *            important thing (app/api/push/pending).
 */
import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentStreak, todayKey } from "@/lib/daily";
import { closePastWeeks } from "@/lib/leagues-server";
import { pushTo } from "@/lib/push-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return NextResponse.json({ error: "CRON_SECRET isn't set." }, { status: 503 });
  if (!same(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const job = new URL(request.url).searchParams.get("job");
  if (job === "leagues") return NextResponse.json(await closePastWeeks());
  if (job === "push") {
    const now = new Date();
    const contest = await prisma.contest.findFirst({ where: { startsAt: { gte: now, lt: new Date(now.getTime() + 86_400_000) } }, select: { id: true } });
    const devices = await prisma.pushSubscription.findMany({
      distinct: ["userId"], select: { userId: true, user: { select: { xp: { select: { lastDailyBonus: true, dailyStreak: true, streakFreezes: true } } } } },
    });
    const today = todayKey();
    const due = devices.filter((d) => contest || (currentStreak(d.user.xp, today) > 0 && d.user.xp?.lastDailyBonus !== today)).map((d) => d.userId);
    return NextResponse.json({ due: due.length, ...(await pushTo(due)) });
  }
  return NextResponse.json({ error: "Unknown job: use leagues or push." }, { status: 400 });
}
