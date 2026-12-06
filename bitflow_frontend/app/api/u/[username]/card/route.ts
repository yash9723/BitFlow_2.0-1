/**
 * GET /api/u/[username]/card — the hover card behind a username (components/UserLink.tsx): avatar, bio and a few
 * counts. 404 for anyone search wouldn't list (private, under 18, banned, hidden by reports). Cached for a minute.
 */
import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { userCard } from "@/lib/search-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: { username: string } }) {
  const { success } = await rateLimit(request, { limit: 120, anonymousLimit: 1200, windowMs: 60_000, prefix: "card" });
  if (!success) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const card = await userCard(decodeURIComponent(params.username).slice(0, 40));
  if (!card) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(card, { headers: { "Cache-Control": "public, max-age=60" } });
}
