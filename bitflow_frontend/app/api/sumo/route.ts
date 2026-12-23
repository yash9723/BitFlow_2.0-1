/**
 * /api/sumo — Gate Sumo (lib/sumo/server.ts).
 *   GET                    the three classes and your own robots, with their code; anyone may look
 *   POST { code, kind }    enter a robot in a class: synthesised, weighed and matched, which takes a few seconds
 */
import { NextResponse } from "next/server";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { reportError } from "@/lib/error-log";
import { heavyBudget } from "@/lib/heavy-limit";
import { rateLimit } from "@/lib/rate-limit";
import { MAX_CODE_CHARS, isClass } from "@/lib/sumo/robot";
import { enter, standings } from "@/lib/sumo/server";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET() {
  try {
    return NextResponse.json(await standings((await getSessionUser())?.id ?? null));
  } catch (err) {
    await reportError("[sumo GET]", err);
    return NextResponse.json({ error: "Couldn't load the standings." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return signInRequired();
  const { success } = await rateLimit(request, { limit: 12, windowMs: 10 * 60_000, prefix: "sumo", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ error: "That's a lot of robots. Please wait a few minutes." }, { status: 429 });
  const busy = await heavyBudget(request, user.id);
  if (busy) return busy;
  const body = await request.json().catch(() => null) as { code?: unknown; kind?: unknown } | null;
  if (typeof body?.code !== "string" || (body.kind !== undefined && !isClass(body.kind))) return NextResponse.json({ error: "Send { code, kind }." }, { status: 400 });
  if (body.code.length > MAX_CODE_CHARS) return NextResponse.json({ error: `The robot's code is over ${MAX_CODE_CHARS / 1000} KB.` }, { status: 413 });
  try {
    return NextResponse.json(await enter(user.id, body.code, body.kind));
  } catch (err) {
    await reportError("[sumo POST]", err);
    return NextResponse.json({ error: "The simulator didn't answer. Your robot wasn't entered; try again in a minute." }, { status: 502 });
  }
}
