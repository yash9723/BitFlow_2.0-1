/**
 * POST /api/share/[id]/comments/[cid]/report — flag a repo comment. One report per person; at HIDE_AFTER_REPORTS
 * it's hidden until an admin decides (Admin → Reports).
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { HIDE_AFTER_REPORTS } from "@/lib/discussion";
import { commentableRepo } from "@/lib/repo-comments";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: { id: string; cid: string } }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to report." }, { status: 401 });
  if (!(await commentableRepo(params.id, me))) return NextResponse.json({ error: "Repo not found." }, { status: 404 });
  const c = await prisma.repoComment.findUnique({ where: { id: params.cid }, select: { shareId: true, userId: true } });
  if (!c || c.shareId !== params.id) return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  if (c.userId === me.id) return NextResponse.json({ error: "You can't report your own comment." }, { status: 400 });
  const made = await prisma.repoCommentReport.create({ data: { commentId: params.cid, userId: me.id } }).then(() => true, () => false);   // once per person
  if (made) {
    const { reports } = await prisma.repoComment.update({ where: { id: params.cid }, data: { reports: { increment: 1 } }, select: { reports: true } });
    if (reports >= HIDE_AFTER_REPORTS) await prisma.repoComment.update({ where: { id: params.cid }, data: { hidden: true } });
  }
  return NextResponse.json({ ok: true });
}
