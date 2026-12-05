/**
 * POST /api/follow { username, on } — follow or unfollow a public profile (public, adult, not banned, not
 * hidden by reports). Their activity then shows in your Following feed (lib/social-server.ts). They're told,
 * by name unless you're under 18. Returns their follower count.
 */
import { NextResponse } from "next/server";
import { countEvent } from "@/lib/events";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { ownerShown } from "@/lib/repo";
import { visibility } from "@/lib/repo-server";
import { followCounts, notify } from "@/lib/social-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to follow." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 60, windowMs: 10 * 60_000, prefix: "follow", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "Too many changes. Please wait a few minutes." }, { status: 429 });
  const body = await request.json().catch(() => ({}));
  if (typeof body?.username !== "string" || typeof body?.on !== "boolean") return NextResponse.json({ error: "username and on are required." }, { status: 400 });

  const them = await prisma.user.findUnique({ where: { username: body.username }, select: { id: true, username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } });
  if (!them || !ownerShown(them) || (await visibility("user", them.id, them, null)) !== "shown") return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (them.id === me.id) return NextResponse.json({ error: "You can't follow yourself." }, { status: 400 });

  const key = { followerId_followeeId: { followerId: me.id, followeeId: them.id } };
  const had = !!(await prisma.follow.findUnique({ where: key, select: { createdAt: true } }));
  if (body.on && !had) {
    const made = await prisma.follow.create({ data: { followerId: me.id, followeeId: them.id } }).then(() => true, () => false);
    if (made) await Promise.all([notify(them.id, "follow", me, null, null), countEvent("follow")]);
  } else if (!body.on && had) await prisma.follow.deleteMany({ where: { followerId: me.id, followeeId: them.id } });
  const { followers } = await followCounts(them.id);
  return NextResponse.json({ following: body.on, followers });
}
