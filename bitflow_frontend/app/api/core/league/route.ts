/**
 * /api/core/league — the Core League (lib/core/league-server.ts).
 *   GET ?season=n     boards, programs and your own entries; anyone may look
 *   POST { code }     enter a CPU: checked, raced and measured, which takes about twenty seconds
 */
import { NextResponse } from "next/server";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { MAX_CODE_CHARS, enter, league } from "@/lib/core/league-server";
import { reportError } from "@/lib/error-log";
import { heavyBudget } from "@/lib/heavy-limit";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(request: Request) {
  try {
    const user = await getSessionUser(), season = Number(new URL(request.url).searchParams.get("season"));
    return NextResponse.json(await league(user?.id ?? null, Number.isInteger(season) ? season : undefined));
  } catch (err) {
    await reportError("[core/league GET]", err);
    return NextResponse.json({ error: "Couldn't load the league." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return signInRequired();
  const { success } = await rateLimit(request, { limit: 8, windowMs: 10 * 60_000, prefix: "core-league", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ error: "That's a lot of entries. Please wait a few minutes." }, { status: 429 });
  const busy = await heavyBudget(request, user.id);
  if (busy) return busy;
  const body = await request.json().catch(() => null) as { code?: unknown } | null;
  if (typeof body?.code !== "string") return NextResponse.json({ error: "Send { code }." }, { status: 400 });
  if (body.code.length > MAX_CODE_CHARS) return NextResponse.json({ error: `The design is over ${MAX_CODE_CHARS / 1000} KB.` }, { status: 413 });
  try {
    return NextResponse.json(await enter(user.id, body.code));
  } catch (err) {
    await reportError("[core/league POST]", err);
    return NextResponse.json({ error: "The simulator didn't answer. Your CPU wasn't entered; try again in a minute." }, { status: 502 });
  }
}
