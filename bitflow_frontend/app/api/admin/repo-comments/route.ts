/**
 * /api/admin/repo-comments — moderation of comments on repos (lib/repo-comments.ts), like /api/admin/comments.
 * GET: reported or hidden ones, most reported first. PATCH { id, hidden }: hide, or restore (clears its reports).
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { staffGate } from "@/lib/auth-utils";
import { auditAdmin } from "@/lib/privacy-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await staffGate("comments");
  if (gate.denied) return gate.denied;
  const rows = await prisma.repoComment.findMany({
    where: { OR: [{ reports: { gt: 0 } }, { hidden: true }] }, take: 100, orderBy: [{ reports: "desc" }, { createdAt: "desc" }],
    select: { id: true, body: true, hidden: true, reports: true, createdAt: true, user: { select: { username: true } }, shareId: true },
  });
  return NextResponse.json({ comments: rows.map(({ user, shareId, ...c }) => ({ ...c, username: user.username, href: `/s/${shareId}` })) });
}

export async function PATCH(request: Request) {
  const gate = await staffGate("comments");
  if (gate.denied) return gate.denied;
  const { id, hidden } = (await request.json().catch(() => ({}))) ?? {};
  if (typeof id !== "string" || typeof hidden !== "boolean") return NextResponse.json({ error: "id and hidden are required." }, { status: 400 });
  if (!(await prisma.repoComment.findUnique({ where: { id }, select: { id: true } }))) return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  if (hidden) await prisma.repoComment.update({ where: { id }, data: { hidden: true } });
  else await prisma.$transaction([
    prisma.repoCommentReport.deleteMany({ where: { commentId: id } }),
    prisma.repoComment.update({ where: { id }, data: { hidden: false, reports: 0 } }),
  ]);
  await auditAdmin("admin.repo-comment.moderate", id, hidden ? "hidden" : "restored");
  return NextResponse.json({ ok: true });
}
