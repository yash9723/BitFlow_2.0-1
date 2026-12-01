/**
 * POST /api/studio/transistors/[id] { widths: { wn, wp } } — grade a transistor-sizing challenge on the server and award
 * its XP on the first pass. The browser grades too, for instant feedback, but only this one counts. Signed-in users
 * only; the widths are kept in LessonProgress (kind "challenge", like the circuit challenges).
 * lib/studio/transistor-challenges.ts decides the result; lib/lesson-progress.ts awards once.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { reportError } from "@/lib/error-log";
import { recordChallenge } from "@/lib/lesson-progress";
import { rateLimit } from "@/lib/rate-limit";
import { gradeTransistor, snapWidths, transistorChallengeById } from "@/lib/studio/transistor-challenges";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const ch = transistorChallengeById(params.id);
  if (!ch) return NextResponse.json({ error: "No such challenge." }, { status: 404 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to earn XP." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 20, windowMs: 60_000, prefix: "challenge", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ error: "Too many checks. Please wait a moment." }, { status: 429 });

  const raw = await request.text();
  if (raw.length > 200) return NextResponse.json({ error: "That request is too large." }, { status: 413 });
  let body: { widths?: unknown };
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Bad JSON." }, { status: 400 }); }
  const widths = snapWidths(body?.widths);
  if (!widths) return NextResponse.json({ error: "Send the widths as numbers: { widths: { wn, wp } }." }, { status: 400 });

  const grade = gradeTransistor(ch, widths);
  if (!grade.ok) return NextResponse.json({ grade, xpAwarded: 0 });
  try {
    return NextResponse.json({ grade, xpAwarded: await recordChallenge(user.id, ch.id, ch.xp, JSON.stringify(widths)) });
  } catch (err) {
    await reportError("[studio/transistors] error:", err);
    return NextResponse.json({ error: "Your sizes passed, but saving that failed. Try again." }, { status: 500 });
  }
}
