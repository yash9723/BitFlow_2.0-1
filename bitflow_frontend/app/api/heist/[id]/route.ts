/**
 * /api/heist/[id] — one Silicon Heist challenge (lib/heist/server.ts).
 *   GET                       public view, unlocked hints, your progress, the writeup once solved or the season ends
 *   POST { action: "hint" }   unlock the next hint (signed in)
 *   POST { answer }           grade it on the formal checker (signed in; 8 tries a minute per challenge)
 * Answers aren't stored: only attempts, hints taken and the solve.
 */
import { NextResponse } from "next/server";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { heavyBudget } from "@/lib/heavy-limit";
import { reportError } from "@/lib/error-log";
import { detail, submit, takeHint } from "@/lib/heist/server";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = await getSessionUser();
  const d = await detail(params.id, user?.id ?? null);
  return d ? NextResponse.json(d) : NextResponse.json({ error: "No such challenge." }, { status: 404 });
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const user = await getSessionUser();
  if (!user) return signInRequired();
  const body = await request.json().catch(() => ({}));

  if (body?.action === "hint") {
    const r = await takeHint(user.id, params.id);
    return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
  }

  if (typeof body?.answer !== "string") return NextResponse.json({ error: "Send your answer." }, { status: 400 });
  const { success } = await rateLimit(request, { limit: 8, windowMs: 60_000, prefix: `heist:${params.id}`, key: `user:${user.id}` });
  if (!success) return NextResponse.json({ error: "Eight tries a minute. Take a breath and read the design again." }, { status: 429 });
  const busy = await heavyBudget(request, user.id);
  if (busy) return busy;

  try {
    const r = await submit(user.id, params.id, body.answer);
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status ?? 400 });
    return NextResponse.json(r);
  } catch (err) {
    await reportError("[heist] grading failed:", err);
    return NextResponse.json({ error: "The checker is unavailable. Try again in a minute." }, { status: 502 });
  }
}
