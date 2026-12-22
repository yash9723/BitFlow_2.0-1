/**
 * /api/bench/runs/[id] — one Bench run (lib/bench/server.ts).
 *   POST { task, answer }  grade one answer; the first one counts, and only how many are answered comes back
 *   DELETE                 staff: take a run off the board
 */
import { NextResponse } from "next/server";
import { requestUser } from "@/lib/api-tokens";
import { getSessionUser } from "@/lib/auth-utils";
import { MAX_ANSWER, answer } from "@/lib/bench/server";
import { reportError } from "@/lib/error-log";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
type Params = { params: { id: string } };

export async function POST(request: Request, { params }: Params) {
  const user = await requestUser(request, "bench");
  if (!user) return NextResponse.json({ error: "Sign in, or send a token with the bench scope." }, { status: 401 });
  if (!(await rateLimit(request, { limit: 40, windowMs: 60_000, prefix: "bench-answer", key: `user:${user.id}` })).success) return NextResponse.json({ error: "Too many answers at once. Wait a moment." }, { status: 429 });
  const body = await request.json().catch(() => null) as { task?: unknown; answer?: unknown } | null;
  if (typeof body?.task !== "string" || typeof body.answer !== "string") return NextResponse.json({ error: "Send { task, answer }." }, { status: 400 });
  try {
    const r = await answer(user.id, params.id, body.task, body.answer.slice(0, 4 * MAX_ANSWER));
    return NextResponse.json(r, { status: "error" in r ? 404 : 200 });
  } catch (err) {
    await reportError("[bench/answer]", err);
    return NextResponse.json({ error: "The simulator didn't answer. This answer wasn't counted; send it again." }, { status: 502 });
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const user = await getSessionUser();
  if (user?.role !== "ADMIN") return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { count } = await prisma.benchRun.updateMany({ where: { id: params.id }, data: { removedAt: new Date() } });
  return NextResponse.json({ removed: count });
}
