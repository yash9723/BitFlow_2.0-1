/** DELETE /api/tokens/[id] — revoke one of your tokens; it stops working at once. Website session only. */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const t = await prisma.apiToken.findFirst({ where: { id: params.id, userId: me.id } });
  if (!t) return NextResponse.json({ error: "Token not found." }, { status: 404 });
  const revokedAt = t.revokedAt ?? (await prisma.apiToken.update({ where: { id: t.id }, data: { revokedAt: new Date() } })).revokedAt;
  return NextResponse.json({ revokedAt });
}
