/**
 * /api/wave — Wave of the Day (lib/wave/puzzles.ts).
 *   GET ?n=         a puzzle: today's, or an earlier one. Never its answer.
 *   POST { n, line }  one try: how many cycles it was right for, and what y was that far. Solving today's earns XP, once.
 * How many tries someone has had is kept in their browser: nothing is ranked by it.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { reportError } from "@/lib/error-log";
import { rateLimit } from "@/lib/rate-limit";
import { CYCLES, MAX_CHARS, XP } from "@/lib/wave/game";
import { dayOf, isOut, judge, puzzle, today } from "@/lib/wave/puzzles";
import { awardXp } from "@/lib/xp";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const asked = new URL(request.url).searchParams.get("n"), n = asked === null ? today() : Number(asked);
  return isOut(n) ? NextResponse.json(puzzle(n)) : NextResponse.json({ error: "There's no such puzzle yet." }, { status: 404 });
}

export async function POST(request: Request) {
  // By address, and a whole computer lab can share one: enough for a class, and judging a line is cheap.
  const { success } = await rateLimit(request, { limit: 400, windowMs: 5 * 60_000, prefix: "wave" });
  if (!success) return NextResponse.json({ error: "That's a lot of tries. Please wait a few minutes." }, { status: 429 });
  const body = await request.json().catch(() => null) as { n?: unknown; line?: unknown } | null;
  if (!isOut(body?.n) || typeof body?.line !== "string" || body.line.length > MAX_CHARS + 20) return NextResponse.json({ error: "Send { n, line }." }, { status: 400 });
  const v = judge(body.n, body.line);
  if (!v.ok) return NextResponse.json(v);
  let xp = 0;
  if (v.right === CYCLES && body.n === today()) {
    try { const user = await getSessionUser(); if (user) xp = await awardXp(user.id, XP, `wave:${dayOf(body.n)}`); } catch (err) { await reportError("[wave POST]", err); }
  }
  return NextResponse.json({ ...v, xp });
}
