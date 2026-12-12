/**
 * GET /api/admin/audit?actor=<username>&action=<prefix>&target=<id or username>&before=<iso> — the audit trail
 * (kept a year: lib/privacy.ts), newest first, 100 a page, with who did what. `next` pages back.
 */
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { staffGate } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

const PAGE = 100;

export async function GET(request: Request) {
  const gate = await staffGate("system");
  if (gate.denied) return gate.denied;
  const p = new URL(request.url).searchParams;
  const idOf = async (v: string | null) => {
    const name = v?.trim().replace(/^@/, "");
    if (!name) return undefined;
    return (await prisma.user.findFirst({ where: { OR: [{ id: name }, { username: name }] }, select: { id: true } }))?.id ?? "none";
  };
  const [actorId, targetId] = await Promise.all([idOf(p.get("actor")), idOf(p.get("target"))]);
  const action = p.get("action")?.trim().slice(0, 60);
  const before = p.get("before") ? new Date(p.get("before")!) : null;

  const where: Prisma.AuditLogWhereInput = {
    ...(actorId ? { actorId } : {}),
    ...(targetId ? { targetId } : {}),
    ...(action ? { action: { startsWith: action } } : {}),
    ...(before && !isNaN(+before) ? { createdAt: { lt: before } } : {}),
  };
  const rows = await prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE + 1 });
  const page = rows.slice(0, PAGE);
  const ids = Array.from(new Set(page.flatMap((r) => [r.actorId, r.targetId]).filter((x): x is string => !!x)));
  const names = new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, username: true } })).map((u) => [u.id, u.username]));
  return NextResponse.json({
    entries: page.map((r) => ({
      id: r.id, createdAt: r.createdAt, action: r.action, targetId: r.targetId, detail: r.detail,
      target: r.targetId ? names.get(r.targetId) ?? null : null,
      actor: r.actorId ? names.get(r.actorId) ?? "(deleted account)" : "system or parent link",
    })),
    next: rows.length > PAGE ? page[page.length - 1].createdAt : null,
  });
}
