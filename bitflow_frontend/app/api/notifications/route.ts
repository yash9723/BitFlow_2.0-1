/**
 * /api/notifications — what happened to your work (lib/social.ts): follows, stars, forks, comments on your repos.
 * GET ?before=<iso>: newest first, with the unread count. POST { read: "all" }: mark everything read.
 * A named actor is shown only while their profile is (otherwise "Someone").
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { ownerShown } from "@/lib/repo";
import { NOTIFY_PAGE, notifyText, parseCursor } from "@/lib/social";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const before = parseCursor(new URL(request.url).searchParams.get("before"));
  const [rows, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: me.id, ...(before ? { createdAt: { lt: before } } : {}) }, orderBy: { createdAt: "desc" }, take: NOTIFY_PAGE + 1 }),
    prisma.notification.count({ where: { userId: me.id, readAt: null } }),
  ]);
  const page = rows.slice(0, NOTIFY_PAGE);
  const actors = await prisma.user.findMany({
    where: { id: { in: page.map((n) => n.actorId).filter((x): x is string => !!x) } },
    select: { id: true, username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT },
  });
  const name = new Map(actors.filter(ownerShown).map((a) => [a.id, a.username]));
  return NextResponse.json({
    unread,
    items: page.map((n) => {
      const actor = n.actorId ? name.get(n.actorId) ?? null : null;
      return { id: n.id, kind: n.kind, text: notifyText(n.kind, actor, n.title), href: n.kind === "follow" && actor ? `/u/${actor}` : n.href,
               read: !!n.readAt, createdAt: n.createdAt.toISOString() };
    }),
    next: rows.length > NOTIFY_PAGE ? page[page.length - 1].createdAt.toISOString() : null,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  if (body?.read !== "all") return NextResponse.json({ error: 'Send { read: "all" }.' }, { status: 400 });
  await prisma.notification.updateMany({ where: { userId: me.id, readAt: null }, data: { readAt: new Date() } });
  return NextResponse.json({ ok: true });
}
