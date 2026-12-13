/**
 * /api/review — Academy flashcards on an FSRS-5 schedule (lib/fsrs.ts), signed in only.
 *   GET  ?topic=<slug>   that chapter's cards with their schedule (the deck on the chapter page)
 *   GET                  today's queue for /review: cards due now, then up to NEW_PER_DAY unseen cards
 *   GET ?count           just { dueCount, seen, total } (the dashboard)
 *   POST {key, grade}    record a review (grade 1 Again … 4 Easy); returns the new schedule.
 * A review earns 1 XP the first time each card is reviewed in a UTC day, at most REVIEW_XP_CAP a day.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { requestUser } from "@/lib/api-tokens";
import { rateLimit } from "@/lib/rate-limit";
import { awardXp } from "@/lib/xp";
import { todayKey } from "@/lib/daily";
import { isGrade, preview, review, type CardState } from "@/lib/fsrs";
import { ALL_CARDS, NEW_PER_DAY, cardByKey } from "@/lib/flashcards";

export const dynamic = "force-dynamic";
const REVIEW_XP_CAP = 30;

type Row = { cardId: string; due: Date; stability: number; difficulty: number; reps: number; lapses: number; lastReview: Date };
const stateOf = (r: Row | undefined): CardState | null => r ? { ...r } : null;
const shown = (r: Row | undefined) => r ? { due: r.due.toISOString(), reps: r.reps, lapses: r.lapses } : null;

export async function GET(request: Request) {
  const user = await requestUser(request, "learn");
  if (!user) return NextResponse.json({ error: "Sign in to review." }, { status: 401 });
  const topic = new URL(request.url).searchParams.get("topic");
  const now = new Date();

  if (topic) {
    const cards = ALL_CARDS.filter((c) => c.topic === topic);
    const rows = await prisma.cardReview.findMany({ where: { userId: user.id, cardId: { in: cards.map((c) => c.key) } } });
    const byKey = new Map(rows.map((r) => [r.cardId, r]));
    return NextResponse.json({
      cards: cards.map((c) => ({ key: c.key, schedule: shown(byKey.get(c.key)), preview: preview(stateOf(byKey.get(c.key)), now) })),
    });
  }

  if (new URL(request.url).searchParams.has("count")) {   // the dashboard's "This week" card
    const [dueCount, seen] = await Promise.all([
      prisma.cardReview.count({ where: { userId: user.id, due: { lte: now } } }),
      prisma.cardReview.count({ where: { userId: user.id } }),
    ]);
    return NextResponse.json({ dueCount, seen, total: ALL_CARDS.length });
  }

  const rows = await prisma.cardReview.findMany({ where: { userId: user.id }, orderBy: { due: "asc" } });
  const seen = new Set(rows.map((r) => r.cardId));
  const dayStart = new Date(`${todayKey()}T00:00:00Z`);
  const newToday = rows.filter((r) => r.reps === 1 && r.lastReview >= dayStart && r.due.getTime() > now.getTime()).length;
  const due = rows.filter((r) => r.due <= now && cardByKey(r.cardId));
  const fresh = ALL_CARDS.filter((c) => !seen.has(c.key)).slice(0, Math.max(0, NEW_PER_DAY - newToday));
  const queue = [
    ...due.map((r) => ({ card: cardByKey(r.cardId)!, row: r as Row | undefined })),
    ...fresh.map((card) => ({ card, row: undefined })),
  ];
  const nextDue = rows.find((r) => r.due > now)?.due ?? null;
  return NextResponse.json({
    cards: queue.map(({ card, row }) => ({ ...card, isNew: !row, preview: preview(stateOf(row), now) })),
    dueCount: due.length,
    newCount: fresh.length,
    seen: seen.size,
    total: ALL_CARDS.length,
    nextDue: nextDue?.toISOString() ?? null,
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to review." }, { status: 401 });
  if (!(await rateLimit(request, { limit: 240, windowMs: 60_000, prefix: "review", key: user.id })).success) {
    return NextResponse.json({ error: "Too many reviews at once; slow down a little." }, { status: 429 });
  }
  const body = await request.json().catch(() => null) as { key?: unknown; grade?: unknown } | null;
  const key = typeof body?.key === "string" ? body.key : "";
  if (!cardByKey(key) || !isGrade(body?.grade)) return NextResponse.json({ error: "Unknown card or grade." }, { status: 400 });

  const now = new Date();
  const prev = await prisma.cardReview.findUnique({ where: { userId_cardId: { userId: user.id, cardId: key } } });
  const next = review(stateOf(prev ?? undefined), body!.grade as 1 | 2 | 3 | 4, now);
  const data = { due: next.due, stability: next.stability, difficulty: next.difficulty, reps: next.reps, lapses: next.lapses, lastReview: now };
  await prisma.cardReview.upsert({ where: { userId_cardId: { userId: user.id, cardId: key } }, create: { userId: user.id, cardId: key, ...data }, update: data });

  const day = todayKey();
  let xp = 0;
  const today = await prisma.xpEvent.count({ where: { userId: user.id, source: { startsWith: `review:${day}:` } } });
  if (today < REVIEW_XP_CAP) xp = await awardXp(user.id, 1, `review:${day}:${key}`);

  return NextResponse.json({ schedule: { due: next.due.toISOString(), reps: next.reps, lapses: next.lapses }, preview: preview(next, now), xp });
}
