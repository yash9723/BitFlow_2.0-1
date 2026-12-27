/**
 * POST /api/scripts/check { id, ticket, outputs, source } — what the learner's script printed for the files of a ticket (app/api/scripts/draw), compared with what it should be. The script ran in
 * their browser; here it's only kept with the account once it's right. The first right answer earns the task's XP.
 */
import { NextResponse } from "next/server";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { recordChallenge } from "@/lib/lesson-progress";
import { judge, ticketSays } from "@/lib/scripts/judge";
import { taskById } from "@/lib/scripts/tasks";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const MAX_CHARS = 40_000, MAX_OUTPUT = 20_000;

export async function POST(request: Request) {
  const user = await getSessionUser(); if (!user) return signInRequired();
  const { success } = await rateLimit(request, { limit: 40, windowMs: 5 * 60_000, prefix: "scripts-check", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ ok: false, error: "That's a lot of tries. Please wait a few minutes." }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { id?: unknown; ticket?: unknown; outputs?: unknown; source?: unknown } | null, task = taskById(body?.id); if (!body || !task) return NextResponse.json({ ok: false, error: "There's no such task." }, { status: 404 });
  const { outputs, source } = body; if (typeof source !== "string" || source.length > MAX_CHARS || !Array.isArray(outputs) || outputs.length > 10 || !outputs.every((o): o is string => typeof o === "string" && o.length <= MAX_OUTPUT)) return NextResponse.json({ ok: false, error: "That can't be checked: the script or what it printed is too long." }, { status: 400 });
  const sets = ticketSays(body.ticket, user.id, task.id); if (!sets) return NextResponse.json({ ok: false, error: "These files are out of date. Check your script again." }, { status: 409 });
  const v = judge(task.id, sets, outputs); return NextResponse.json({ ok: true, right: v.right, say: v.say, xp: v.right ? await recordChallenge(user.id, `py-${task.id}`, task.xp, source) : 0 });
}
