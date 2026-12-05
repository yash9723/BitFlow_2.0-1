/**
 * PATCH /api/share/[id] { title?, public?, slug?, description?, topics? } — the owner renames a shared design,
 * lists it on /explore, or publishes it as a repo at /u/<username>/<slug> (lib/repo.ts). slug null unpublishes;
 * unlisting (public false) unpublishes too. The link /s/<id> stays the same. Its code is updated by sharing its
 * project again (POST /api/share with projectId).
 */

import { NextResponse } from "next/server";
import { countEvent } from "@/lib/events";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { guardianPending } from "@/lib/privacy";
import { audit } from "@/lib/privacy-server";
import { rateLimit } from "@/lib/rate-limit";
import { publishProblem, repoEdit, repoPath } from "@/lib/repo";
import { recordActivity } from "@/lib/social-server";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to change a shared design." }, { status: 401 });
  const share = await prisma.sharedDesign.findUnique({ where: { id: params.id }, select: { ownerId: true, publishedAt: true } });
  // Someone else's design looks the same as a missing one.
  if (!share || share.ownerId !== user.id) return NextResponse.json({ error: "Shared design not found." }, { status: 404 });
  const { success } = await rateLimit(request, { limit: 30, windowMs: 10 * 60_000, prefix: "share-edit", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ error: "Too many changes. Please wait a few minutes." }, { status: 429 });

  const body = await request.json().catch(() => ({}));
  const data: { title?: string; public?: boolean; slug?: string | null; description?: string | null; topics?: string | null; publishedAt?: Date | null } = {};
  if (typeof body?.title === "string") {
    const title = body.title.trim().slice(0, 80);
    if (!title) return NextResponse.json({ error: "The title can't be empty." }, { status: 400 });
    data.title = title;
  }
  if (typeof body?.public === "boolean") {
    if (body.public && guardianPending(user)) return NextResponse.json({ error: "A parent or guardian needs to approve your account first." }, { status: 403 });
    data.public = body.public;
    if (!body.public) { data.slug = null; data.publishedAt = null; }   // a repo is always listed
  }
  const repo = repoEdit(body);
  if ("error" in repo) return NextResponse.json({ error: repo.error }, { status: 400 });
  Object.assign(data, repo.data);
  if (typeof data.slug === "string") {
    const me = await prisma.user.findUnique({ where: { id: user.id }, select: { publicProfile: true, bannedAt: true } });
    const problem = publishProblem({ ...user, publicProfile: !!me?.publicProfile, bannedAt: me?.bannedAt ?? null });
    if (problem) return NextResponse.json({ error: problem }, { status: 403 });
    // One repo per name per owner (no unique index: see the schema). ponytail: check-then-write race, harmless at this rate.
    const taken = await prisma.sharedDesign.findFirst({ where: { ownerId: user.id, slug: data.slug, NOT: { id: params.id } }, select: { id: true } });
    if (taken) return NextResponse.json({ error: `You already have a repo called ${data.slug}.` }, { status: 409 });
    data.public = true;
    data.publishedAt = share.publishedAt ?? new Date();
  } else if (data.slug === null) data.publishedAt = null;
  if (!Object.keys(data).length) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });

  const updated = await prisma.sharedDesign.update({
    where: { id: params.id }, data,
    select: { id: true, title: true, public: true, slug: true, description: true, topics: true, publishedAt: true },
  });
  if ("slug" in data) await audit(user.id, data.slug ? "repo.publish" : "repo.unpublish", params.id, data.slug ?? undefined);
  if (data.slug && !share.publishedAt) await countEvent("publish");
  if (data.slug && !share.publishedAt) await recordActivity(user.id, "repo", params.id, `${user.username}/${data.slug}`, repoPath(user.username, data.slug));
  return NextResponse.json(updated);
}
