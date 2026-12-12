/** DELETE /api/share/[id]/comments/[cid] — remove a comment on a repo: its author, the repo's owner, or an admin. */
import { isStaff } from "@/lib/admin-rules";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { auditAdmin } from "@/lib/privacy-server";

export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, { params }: { params: { id: string; cid: string } }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const c = await prisma.repoComment.findUnique({ where: { id: params.cid }, select: { userId: true, shareId: true, share: { select: { ownerId: true } } } });
  if (!c || c.shareId !== params.id) return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  const admin = isStaff(me.role) && c.userId !== me.id && c.share.ownerId !== me.id;
  if (c.userId !== me.id && c.share.ownerId !== me.id && me.role !== "ADMIN") return NextResponse.json({ error: "You can't delete this comment." }, { status: 403 });
  await prisma.repoComment.delete({ where: { id: params.cid } });
  if (admin) await auditAdmin("admin.repo-comment.delete", params.cid);
  return NextResponse.json({ ok: true });
}
