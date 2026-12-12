/**
 * /api/share/[id]/comments — comments on a repo (lib/repo-comments.ts).
 * GET: anyone who can see the repo; hidden comments and banned authors are left out.
 * POST { body }: signed-in adults; the repo's owner is told.
 */
import { isStaff } from "@/lib/admin-rules";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { commentProblem } from "@/lib/discussion";
import { avatarFor, encodeAvatar } from "@/lib/avatar";
import { PRIVACY_SELECT, canComment, publicName } from "@/lib/privacy";
import { commentableRepo } from "@/lib/repo-comments";
import { COMMENTS_PER_10_MIN } from "@/lib/social";
import { notify } from "@/lib/social-server";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const me = await getSessionUser();
  const repo = await commentableRepo(params.id, me);
  if (!repo) return NextResponse.json({ error: "Repo not found." }, { status: 404 });
  const rows = await prisma.repoComment.findMany({
    where: { shareId: repo.id, hidden: false, user: { bannedAt: null } }, orderBy: { createdAt: "asc" }, take: 500,
    select: { id: true, body: true, createdAt: true, userId: true, user: { select: { id: true, username: true, avatar: true, ...PRIVACY_SELECT } },
              reportedBy: { where: { userId: me?.id ?? "-" }, select: { userId: true } } },
  });
  return NextResponse.json({
    comments: rows.map((c) => ({
      id: c.id, body: c.body, createdAt: c.createdAt, username: publicName(c.user, me?.id), avatar: encodeAvatar(avatarFor(c.user, me?.id)),
      mine: c.userId === me?.id, canDelete: !!me && (c.userId === me.id || repo.owner.id === me.id || isStaff(me.role)), reported: c.reportedBy.length > 0,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to comment." }, { status: 401 });
  if (!canComment(me)) return NextResponse.json({ error: "Posting comments isn't available for students under 18." }, { status: 403 });
  const repo = await commentableRepo(params.id, me);
  if (!repo) return NextResponse.json({ error: "Repo not found." }, { status: 404 });
  const body = (await request.json().catch(() => ({})))?.body;
  const problem = commentProblem(body);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const { success } = await rateLimit(request, { limit: COMMENTS_PER_10_MIN, windowMs: 10 * 60_000, prefix: "repo-comment", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "You're posting quickly. Please wait a few minutes." }, { status: 429 });

  const c = await prisma.repoComment.create({ data: { shareId: repo.id, userId: me.id, body: body.trim() }, select: { id: true, body: true, createdAt: true } });
  await notify(repo.owner.id, "comment", me, repo.title, repo.href);
  const mine = await prisma.user.findUnique({ where: { id: me.id }, select: { avatar: true } });
  return NextResponse.json({ comment: { ...c, username: me.username, avatar: mine?.avatar ?? null, mine: true, canDelete: true, reported: false } }, { status: 201 });
}
