/**
 * /api/prefs — your editor and Sandbox preferences (lib/prefs.ts). GET: the full set (defaults filled in), or null
 * if you never saved any (hooks/usePrefs.ts then uploads what this browser has).
 * PUT { ...prefs }: replaces them; only fields that differ from the defaults are stored.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { diffPrefs, parsePrefs } from "@/lib/prefs";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const u = await prisma.user.findUnique({ where: { id: me.id }, select: { prefs: true } });
  return NextResponse.json(u?.prefs ? parsePrefs(u.prefs) : null, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 60, windowMs: 10 * 60_000, prefix: "prefs", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "Too many changes. Please wait a few minutes." }, { status: 429 });
  const prefs = parsePrefs(await request.json().catch(() => null));
  const diff = diffPrefs(prefs);
  // "{}" (not null) after a reset: null means "never saved", and another device would upload its old settings.
  await prisma.user.update({ where: { id: me.id }, data: { prefs: JSON.stringify(diff) } });
  return NextResponse.json(prefs);
}
