/**
 * POST /api/interview/mock/[id]/lock { action, tab, kind? } — locked mode (lib/lock.ts), from components/LockedMode.tsx.
 *   claim   — this tab takes the lease (and the bf_lock cookie that Submits carry). Taking it from another tab whose
 *             lease is still live is a "second-tab" strike: the test is open in two places. Coming back after no tab
 *             held it for longer than a reload takes is a "left" strike (lib/lock.ts claimStrike).
 *   beat    — the holder checks in; a tab that lost the lease gets 409 { takenOver: true }.
 *   strike  — the holder reports a break ("left" or "fullscreen"). Counted at most once per few seconds; the third
 *             ends the attempt (finishedAt, endReason "strikes").
 *   release — the holder is closing or reloading the page (sendBeacon), so its next claim isn't a second tab.
 * Owner only, locked attempts only, only while running. Times are the server's.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { mockClosesAt } from "@/lib/interview";
import { LOCK_COOKIE, addStrike, claimStrike, isStrikeKind, isTabId, parseStrikes, type StrikeKind } from "@/lib/lock";

export const dynamic = "force-dynamic";

type Row = NonNullable<Awaited<ReturnType<typeof prisma.mockInterview.findFirst>>>;

/** Adds a strike unless one was just counted. Concurrent reports race on `strikes`; the loser was the same break. */
async function strike(row: Row, kind: StrikeKind, now: Date) {
  const r = addStrike(parseStrikes(row.strikeLog), kind, now);
  if (!r.counted) return { strikes: row.strikes, ended: false, struck: false };
  const done = await prisma.mockInterview.updateMany({
    where: { id: row.id, strikes: row.strikes, finishedAt: null },
    data: { strikes: r.strikes, strikeLog: JSON.stringify(r.log), ...(r.ended ? { finishedAt: now, endReason: "strikes" } : {}) },
  });
  if (!done.count) {
    const fresh = await prisma.mockInterview.findUnique({ where: { id: row.id }, select: { strikes: true, endReason: true } });
    return { strikes: fresh?.strikes ?? row.strikes, ended: fresh?.endReason === "strikes", struck: false };
  }
  return { strikes: r.strikes, ended: r.ended, struck: true };
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 60, windowMs: 60_000, prefix: "lock", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "Too many requests." }, { status: 429 });

  const body = await request.json().catch(() => null);
  const action = body?.action, tab = body?.tab;
  if (!isTabId(tab)) return NextResponse.json({ error: "Send { action, tab }." }, { status: 400 });

  const row = await prisma.mockInterview.findFirst({ where: { id: params.id, userId: me.id, locked: true } });
  if (!row) return NextResponse.json({ error: "Locked test not found." }, { status: 404 });
  const now = new Date();
  if (now >= mockClosesAt(row)) return NextResponse.json({ ended: true, strikes: row.strikes, endReason: row.endReason }, { status: 409 });

  if (action === "claim") {
    const kind = claimStrike(row, tab, now);
    const s = kind ? await strike(row, kind, now) : { strikes: row.strikes, ended: false, struck: false };
    if (s.ended) return NextResponse.json({ ...s, kind, endReason: "strikes" }, { status: 409 });
    await prisma.mockInterview.update({ where: { id: row.id }, data: { lockTab: tab, lockBeatAt: now } });
    const res = NextResponse.json({ ...s, kind });
    res.cookies.set(LOCK_COOKIE, tab, {
      httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/",
      maxAge: Math.max(60, Math.ceil((mockClosesAt(row).getTime() - now.getTime()) / 1000) + 60),
    });
    return res;
  }
  if (row.lockTab !== tab) return NextResponse.json({ takenOver: true, strikes: row.strikes }, { status: 409 });

  if (action === "beat") {
    await prisma.mockInterview.updateMany({ where: { id: row.id, lockTab: tab }, data: { lockBeatAt: now } });
    return NextResponse.json({ strikes: row.strikes });
  }
  if (action === "strike") {
    if (!isStrikeKind(body?.kind) || body.kind === "second-tab") return NextResponse.json({ error: "Unknown strike." }, { status: 400 });
    const s = await strike(row, body.kind, now);
    return NextResponse.json(s.ended ? { ...s, endReason: "strikes" } : s);
  }
  if (action === "release") {
    // lockBeatAt stays: how long nobody held the test is measured from it at the next claim.
    await prisma.mockInterview.updateMany({ where: { id: row.id, lockTab: tab }, data: { lockTab: null, lockBeatAt: now } });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
