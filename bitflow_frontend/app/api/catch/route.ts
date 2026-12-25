/**
 * /api/catch — Catch the AI (lib/catch/list.ts).
 *   GET ?n=                        one mistake to find: the newest, or an earlier one. Never where it is.
 *   POST { n, rows, claim }        is that output wrong in that cycle? If so, what was wrong and why. Finding the newest earns XP, once.
 *   POST { n, show: true }         the answer, once a newer one is out.
 * How many tries someone has had is kept in their browser: nothing is ranked by it.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { XP, readClaim, readRows } from "@/lib/catch/game";
import { CATCHES, answer, isOut, judge, latest, view } from "@/lib/catch/list";
import { reportError } from "@/lib/error-log";
import { rateLimit } from "@/lib/rate-limit";
import { awardXp } from "@/lib/xp";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const asked = new URL(request.url).searchParams.get("n"), n = asked === null ? latest() : Number(asked);
  return isOut(n) ? NextResponse.json(view(n)) : NextResponse.json({ error: "There's no such one yet." }, { status: 404 });
}

export async function POST(request: Request) {
  // By address, and a whole computer lab can share one: enough for a class, and running a small design is cheap.
  const { success } = await rateLimit(request, { limit: 300, windowMs: 5 * 60_000, prefix: "catch" });
  if (!success) return NextResponse.json({ error: "That's a lot of tries. Please wait a few minutes." }, { status: 429 });
  const body = await request.json().catch(() => null) as { n?: unknown; rows?: unknown; claim?: unknown; show?: unknown } | null;
  if (!isOut(body?.n)) return NextResponse.json({ error: "Send { n, rows, claim }." }, { status: 400 });
  if (body.show === true) { const a = answer(body.n); return a ? NextResponse.json(a) : NextResponse.json({ error: "The answer comes out with the next one." }, { status: 403 }); }
  const c = CATCHES[body.n - 1], rows = readRows(body.rows, c.inputs), claim = rows && readClaim(body.claim, rows.length, c.outputs);
  if (!rows || !claim) return NextResponse.json({ error: "Send { n, rows, claim }." }, { status: 400 });
  const v = judge(body.n, rows, claim);
  let xp = 0;
  if (v.right && body.n === latest()) try { const user = await getSessionUser(); if (user) xp = await awardXp(user.id, XP, `catch:${c.id}`); } catch (err) { await reportError("[catch POST]", err); }
  return NextResponse.json({ ...v, xp });
}
