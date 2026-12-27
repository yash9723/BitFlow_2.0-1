/**
 * POST /api/firmware/check { id, source } — does this C do what the task asks (lib/firmware/judge.ts)? It's compiled by the simulator and run here, on a board with a software CPU, with
 * other moments every time. The first right answer earns the task's XP and is kept with the account.
 */
import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { firmwareOnBackend } from "@/lib/backend";
import { reportError } from "@/lib/error-log";
import { imageOf, type BuildAnswer } from "@/lib/firmware/image";
import { judge } from "@/lib/firmware/judge";
import { taskById } from "@/lib/firmware/tasks";
import { recordChallenge } from "@/lib/lesson-progress";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const MAX_CHARS = 40_000;

export async function POST(request: Request) {
  const user = await getSessionUser(); if (!user) return signInRequired();
  const { success } = await rateLimit(request, { limit: 30, windowMs: 5 * 60_000, prefix: "firmware-check", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ ok: false, error: "That's a lot of tries. Please wait a few minutes." }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { id?: unknown; source?: unknown } | null, task = taskById(body?.id);
  if (!task) return NextResponse.json({ ok: false, error: "There's no such task." }, { status: 404 });
  if (typeof body?.source !== "string" || !body.source.trim() || body.source.length > MAX_CHARS) return NextResponse.json({ ok: false, error: `Send some C, up to ${MAX_CHARS.toLocaleString("en")} characters.` }, { status: 400 });
  try {
    const { status, data } = await firmwareOnBackend(body.source), built = data as BuildAnswer; if (status !== 200) throw new Error(`the compiler answered ${status}`); if (!built.ok) return NextResponse.json(built);
    const v = judge(task.id, imageOf(built), randomInt(1, 1 << 30)); return NextResponse.json({ ok: true, right: v.ok, say: v.say, messages: built.messages, xp: v.ok ? await recordChallenge(user.id, `fw-${task.id}`, task.xp, body.source) : 0 });
  } catch (err) { await reportError("[firmware/check POST]", err); return NextResponse.json({ ok: false, error: "The compiler didn't answer. Try again in a moment." }, { status: 502 }); }
}
