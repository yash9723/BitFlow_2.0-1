/**
 * POST /api/stars { kind: "repo" | "ip", ref, on } — star or unstar a repo (ref = its share id) or an IP block
 * (ref = its name). Only what's shown: a published repo (lib/repo-server.ts) or a block whose owner isn't
 * banned. The owner is told (lib/social.ts; an under-18 shows as "Someone"). Returns the new count.
 */
import { NextResponse } from "next/server";
import { countEvent } from "@/lib/events";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { isRepo, ownerShown, repoPath } from "@/lib/repo";
import { visibility } from "@/lib/repo-server";
import { isStarKind } from "@/lib/social";
import { notify, setStar } from "@/lib/social-server";

export const dynamic = "force-dynamic";

const OWNER = { select: { id: true, username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } } as const;

export async function POST(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to star." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 60, windowMs: 10 * 60_000, prefix: "star", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "Too many stars. Please wait a few minutes." }, { status: 429 });
  const body = await request.json().catch(() => ({}));
  if (!isStarKind(body?.kind) || typeof body?.ref !== "string" || body.ref.length > 64 || typeof body?.on !== "boolean") {
    return NextResponse.json({ error: "kind, ref and on are required." }, { status: 400 });
  }

  let target: { ownerId: string; title: string; href: string } | null = null;
  if (body.kind === "repo") {
    const s = await prisma.sharedDesign.findUnique({ where: { id: body.ref }, select: { id: true, public: true, slug: true, publishedAt: true, owner: OWNER } });
    if (s && isRepo(s) && ownerShown(s.owner) && (await visibility("design", s.id, s.owner, me)) !== "hidden") {
      target = { ownerId: s.owner.id, title: `${s.owner.username}/${s.slug}`, href: repoPath(s.owner.username, s.slug!) };
    }
  } else {
    const p = await prisma.ipPackage.findUnique({ where: { name: body.ref }, select: { name: true, removedAt: true, owner: OWNER } });
    if (p && !p.owner.bannedAt && !p.removedAt) target = { ownerId: p.owner.id, title: p.name, href: `/ip/${p.name}` };
  }
  if (!target) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const changed = await setStar(me.id, body.kind, body.ref, body.on);
  if (changed && body.on) await Promise.all([notify(target.ownerId, "star", me, target.title, target.href), countEvent("star")]);
  const row = body.kind === "repo"
    ? await prisma.sharedDesign.findUnique({ where: { id: body.ref }, select: { stars: true } })
    : await prisma.ipPackage.findUnique({ where: { name: body.ref }, select: { stars: true } });
  return NextResponse.json({ starred: body.on, stars: row?.stars ?? 0 });
}
