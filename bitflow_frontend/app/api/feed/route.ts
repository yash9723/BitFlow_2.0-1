/** GET /api/feed?before=<iso> — your Following feed (lib/social-server.ts followingFeed), a page at a time. */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { parseCursor } from "@/lib/social";
import { followingFeed } from "@/lib/social-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const feed = await followingFeed(me.id, parseCursor(new URL(request.url).searchParams.get("before")));
  return NextResponse.json(feed, { headers: { "Cache-Control": "no-store" } });
}
