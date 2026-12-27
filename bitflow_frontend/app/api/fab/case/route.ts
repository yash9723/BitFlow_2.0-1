/**
 * POST /api/fab/case — a case of /fab (lib/fab/cases.ts).
 *   { id, option }        is it this one? If not, one piece of evidence that says so. Solving it earns XP, once.
 *   { id, show: true }    the answer, for someone who's out of tries. How many tries there were is kept in their browser: nothing is ranked by it.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { reportError } from "@/lib/error-log";
import { XP } from "@/lib/fab/case";
import { caseById, judge } from "@/lib/fab/cases";
import { rateLimit } from "@/lib/rate-limit";
import { awardXp } from "@/lib/xp";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { success } = await rateLimit(request, { limit: 300, windowMs: 5 * 60_000, prefix: "fab" });      // by address: enough for a class
  if (!success) return NextResponse.json({ error: "That's a lot of tries. Please wait a few minutes." }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { id?: unknown; option?: unknown; show?: unknown } | null, c = caseById(body?.id);
  if (!c) return NextResponse.json({ error: "There's no such case." }, { status: 404 });
  if (body?.show === true) return NextResponse.json({ answer: c.answer, why: c.why });
  if (typeof body?.option !== "string" || !c.options.includes(body.option)) return NextResponse.json({ error: "Send { id, option }." }, { status: 400 });
  const v = judge(c, body.option); let xp = 0;
  if (v.right) try { const user = await getSessionUser(); if (user) xp = await awardXp(user.id, XP, `fab:${c.id}`); } catch (err) { await reportError("[fab case POST]", err); }
  return NextResponse.json({ ...v, xp });
}
