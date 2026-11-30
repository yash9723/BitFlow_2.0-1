/**
 * /api/credentials/[id] — one of your own credentials.
 * PATCH { shown }: show it on your public profile or not (its /verify link works either way).
 * DELETE: withdraw it. /verify then shows it as withdrawn, and it can't be issued again.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

async function mine(id: string) {
  const me = await getSessionUser();
  return me ? prisma.credential.findFirst({ where: { id, userId: me.id } }) : null;
}
const NOT_FOUND = () => NextResponse.json({ error: "Credential not found." }, { status: 404 });

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const c = await mine(params.id);
  if (!c) return NOT_FOUND();
  const body = await request.json().catch(() => ({}));
  if (typeof body?.shown !== "boolean") return NextResponse.json({ error: "Send { shown: true | false }." }, { status: 400 });
  await prisma.credential.update({ where: { id: c.id }, data: { shown: body.shown } });
  return NextResponse.json({ shown: body.shown });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const c = await mine(params.id);
  if (!c) return NOT_FOUND();
  const revokedAt = c.revokedAt ?? (await prisma.credential.update({ where: { id: c.id }, data: { revokedAt: new Date(), shown: false } })).revokedAt;
  return NextResponse.json({ revokedAt });
}
