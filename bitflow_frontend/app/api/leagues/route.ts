/**
 * /api/leagues — your weekly league (lib/leagues-server.ts).
 *   GET                    your cohort's standings this week (joins you to one if you've earned XP this week)
 *   POST { optOut: bool }  leave leagues (you leave this week's board too) or rejoin
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { requestUser } from "@/lib/api-tokens";
import { reportError } from "@/lib/error-log";
import { setOptOut, standings } from "@/lib/leagues-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requestUser(request, "learn");
  if (!user) return NextResponse.json({ error: "Sign in to see your league." }, { status: 401 });
  try {
    return NextResponse.json(await standings(user.id));
  } catch (err) {
    await reportError("League standings failed:", err);
    return NextResponse.json({ error: "Couldn't load your league." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => null) as { optOut?: unknown } | null;
  if (typeof body?.optOut !== "boolean") return NextResponse.json({ error: "Send { optOut: true | false }." }, { status: 400 });
  await setOptOut(user.id, body.optOut);
  return NextResponse.json({ optOut: body.optOut });
}
