/**
 * POST /api/report { kind: "design" | "user" | "tile", ref, reason? } — report a shared design or repo (ref = its id) or a
 * public profile (ref = the username). One report per person per item; REPORTS_TO_HIDE open ones hide it until
 * an admin reviews it (lib/repo.ts, lib/repo-server.ts, /admin#reports). Not your own work.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { isReportKind } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to report." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 10, windowMs: 60 * 60_000, prefix: "content-report", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "That's a lot of reports. Try again later." }, { status: 429 });

  const body = await request.json().catch(() => ({}));
  if (!isReportKind(body?.kind) || typeof body?.ref !== "string" || body.ref.length > 64) {
    return NextResponse.json({ error: "kind and ref are required." }, { status: 400 });
  }
  const target = body.kind === "tile"
    ? await prisma.chipTile.findUnique({ where: { id: body.ref }, select: { id: true, userId: true } }).then((t) => t && { id: t.id, ownerId: t.userId })
    : body.kind === "design"
    ? await prisma.sharedDesign.findUnique({ where: { id: body.ref }, select: { id: true, ownerId: true } })
    : await prisma.user.findUnique({ where: { username: body.ref }, select: { id: true, publicProfile: true } }).then((u) => u?.publicProfile ? { id: u.id, ownerId: u.id } : null);
  if (!target) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (target.ownerId === me.id) return NextResponse.json({ error: "You can't report your own work." }, { status: 400 });

  const reason = typeof body.reason === "string" ? body.reason.replace(/\s+/g, " ").trim().slice(0, 200) || null : null;
  // Once per person: reporting again (even after an admin kept it) changes nothing.
  await prisma.contentReport.upsert({
    where: { kind_ref_userId: { kind: body.kind, ref: target.id, userId: me.id } },
    create: { kind: body.kind, ref: target.id, userId: me.id, reason },
    update: {},
  });
  return NextResponse.json({ ok: true });
}
